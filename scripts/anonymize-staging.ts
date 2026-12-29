/**
 * Replaces every piece of personal data in a freshly-cloned Neon branch with
 * synthetic equivalents, then marks the branch as `staging`.
 *
 * This is a mandatory step of the refresh procedure, not an optional cleanup:
 * `markEnvironment` refuses to write the 'staging' marker while any real
 * address survives, so a branch that skipped this script keeps identifying as
 * production and keeps demanding the production confirmation prompt.
 *
 * ─── Why it can never touch production ──────────────────────────────────────
 * A clone and the original both carry `environment='production'`; they differ
 * in `origin_host` (see scripts/017-deployment-env.sql). This script hard-stops
 * on `isRealProduction` with no override flag, because there is no legitimate
 * reason to scramble the real users table and an escape hatch would eventually
 * get used.
 *
 * ─── If it dies halfway ─────────────────────────────────────────────────────
 * The neon HTTP driver runs each statement in its own transaction, so a crash
 * between "drop FK" and "restore FK" leaves the branch with ON UPDATE CASCADE
 * still in place — a schema that no longer matches production, which defeats
 * the point of staging. Do not repair it by hand: delete the branch and clone
 * it again. On Neon that is seconds, and it is the only way to be sure.
 */
import { faltaTablaOColumna } from './lib/omitir-si-no-existe'
import { markEnvironment, resolveDbTarget, ANONYMIZED_EMAIL_DOMAIN } from './lib/db-target'

interface ForeignKey {
  table_name: string
  conname: string
  def: string
}

async function run() {
  const target = await resolveDbTarget({ action: 'anonimización de staging' })
  const { sql } = target

  if (target.isRealProduction) {
    console.error('')
    console.error('⛔ ABORTADO — este database es PRODUCCIÓN REAL.')
    console.error(`   host actual = origin_host = ${target.host}`)
    console.error('')
    console.error('   Este script reescribe users.id, users.email y users.name de todas las filas.')
    console.error('   No tiene flag para forzarlo contra producción, y no se le va a agregar.')
    console.error('   Corrélo apuntando a la branch clonada: --env=staging')
    process.exit(1)
  }

  const before = (await sql`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE email IS NOT NULL)::int AS con_email,
           count(*) FILTER (WHERE is_guest)::int AS invitados
    FROM users
  `) as { total: number; con_email: number; invitados: number }[]

  console.log(
    `\nAnonimizando ${before[0].total} usuarios (${before[0].con_email} con email, ${before[0].invitados} invitados)...\n`,
  )

  // ─── 1. Let the primary key move ──────────────────────────────────────────
  // users.id IS the Google `sub` in this app (auth.ts stores it verbatim), so
  // anonymizing means changing a primary key that a dozen tables point at.
  // The FKs are declared ON DELETE CASCADE but not ON UPDATE, so the update
  // would fail; rather than hardcode the child list — which silently goes stale
  // every time a migration adds a table — discover it and grant the cascade
  // temporarily. pg_get_constraintdef gives back the exact original text, so
  // restoring in step 5 is faithful rather than a guess.
  const foreignKeys = (await sql`
    SELECT con.conrelid::regclass::text AS table_name,
           con.conname,
           pg_get_constraintdef(con.oid) AS def
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.confrelid
    WHERE con.contype = 'f' AND rel.relname = 'users'
    ORDER BY 1, 2
  `) as ForeignKey[]

  console.log(`  · ${foreignKeys.length} claves foráneas apuntan a users(id):`)
  for (const fk of foreignKeys) console.log(`      ${fk.table_name}.${fk.conname}`)

  for (const fk of foreignKeys) {
    const cascading = fk.def.includes('ON UPDATE') ? fk.def : `${fk.def} ON UPDATE CASCADE`
    await sql.query(`ALTER TABLE ${fk.table_name} DROP CONSTRAINT "${fk.conname}"`)
    await sql.query(`ALTER TABLE ${fk.table_name} ADD CONSTRAINT "${fk.conname}" ${cascading}`)
  }
  console.log('  ✔ Cascada temporal habilitada\n')

  try {
    // ─── 2. Identity ────────────────────────────────────────────────────────
    // One statement for id + name + email + image so they all derive from the
    // same row_number(). Doing them separately would renumber between updates
    // (the ordering key changes the moment id changes) and pair a user with
    // someone else's fake name.
    //
    // Guests keep email NULL — migration 015 made the column nullable precisely
    // so a guest is a real user row without an address, and inventing one here
    // would erase the distinction the teacher's roster relies on.
    await sql.query(
      `
      WITH numbered AS (
        SELECT id AS old_id,
               row_number() OVER (ORDER BY created_at NULLS FIRST, id) AS rn
        FROM users
      )
      UPDATE users u
      SET id    = 'stg-user-' || lpad(n.rn::text, 4, '0'),
          name  = (ARRAY['Ana','Bruno','Carla','Diego','Elena','Facundo','Gabriela',
                         'Hernán','Irina','Joaquín','Karina','Lucas','Malena','Nicolás',
                         'Olivia','Pablo'])[1 + (n.rn % 16)::int]
                  || ' ' ||
                  (ARRAY['Álvarez','Benítez','Cabrera','Domínguez','Escobar','Ferreyra',
                         'Gutiérrez','Herrera','Ibáñez','Juárez','Ledesma','Medina',
                         'Navarro','Ocampo','Paredes','Quiroga'])[1 + ((n.rn / 16) % 16)::int],
          email = CASE WHEN u.email IS NULL THEN NULL
                       ELSE 'usuario' || n.rn || '@${ANONYMIZED_EMAIL_DOMAIN}' END,
          -- Google profile photo URL: identifies the person as directly as the
          -- name does, and stays live on googleusercontent.com.
          image = NULL
      FROM numbered n
      WHERE u.id = n.old_id
      `,
    )
    console.log('  ✔ users: id (Google sub), name, email, image')

    // ─── 3. OAuth linkage and live credentials ──────────────────────────────
    // provider_account_id is the Google sub again. The token columns are worse:
    // they are WORKING Google credentials, and cloning prod into a lower-trust
    // environment copies them along. Nulling them is not hygiene, it is the
    // reason this step is not optional.
    await sql`
      UPDATE accounts
      SET provider_account_id = 'google-' || user_id,
          access_token        = NULL,
          refresh_token       = NULL,
          id_token            = NULL,
          session_state       = NULL,
          scope               = NULL,
          expires_at          = NULL
    `
    console.log('  ✔ accounts: provider_account_id + tokens OAuth vivos anulados')

    // ─── 4. Denormalized copies ─────────────────────────────────────────────
    // classroom_members keeps its own display_name, so the roster the teacher
    // sees would still show real names even with users.name scrubbed.
    await sql`
      UPDATE classroom_members cm
      SET display_name = u.name
      FROM users u
      WHERE cm.user_id = u.id
    `
    console.log('  ✔ classroom_members: display_name')

    // AQ6 · Alumnos agregados por nombre (los invitados que todavía no entraron):
    // el nombre vive en classroom_invitations.nombre y nada de lo de arriba lo
    // toca, así que un invitado con un nombre de persona real sobrevivía a la
    // anonimización (AF5). Se reemplaza por uno ficticio y estable por fila.
    // Costo conocido: la lista funde una invitación con el miembro que tiene el
    // mismo nombre; como los miembros ya tienen nombre nuevo, esa fusión se pierde
    // y quien había entrado puede verse repetido en staging. Es aceptable.
    await sql`
      UPDATE classroom_invitations
      SET nombre = 'Alumno invitado ' || id
    `
    console.log('  ✔ classroom_invitations: nombre')

    // AQ6 · Las fichas guardan texto libre y datos de contacto de terceros
    // (el alumno y su familia): teléfono o mail, nombre del responsable,
    // escuela y observaciones. Ninguno se preserva.
    await sql`
      UPDATE fichas_alumno
      SET contacto = NULL, responsable = NULL, institucion = NULL, observaciones = NULL
    `
    await sql`UPDATE fichas_alumno SET como_evalua = NULL, temas_dificiles = '[]'::jsonb`
    await sql`UPDATE classroom_invitations SET contexto = NULL`
    await sql`UPDATE classroom_members SET contexto = NULL`
    // preparacion_otro es de la migración 051: si esta branch no la tiene, no es un error.
    try {
      await sql`UPDATE classroom_invitations SET preparacion_otro = NULL`
      await sql`UPDATE classroom_members SET preparacion_otro = NULL`
    } catch {
      console.log('  · preparacion_otro no existe en esta branch (migración 051): se omite')
    }
    console.log('  ✔ fichas_alumno: contacto, responsable, institución, observaciones, como_evalua, temas_dificiles · contexto de invitaciones y miembros')

    // BL2 · Tablas de las migraciones 063–073 (BR: 071 y 072). Cada bloque va solo: si la branch no tiene la
    // migración, la tabla no existe y se omite sin cortar la anonimización.
    //  - gasto_anuncios.cargado_por guarda el EMAIL del admin que cargó el gasto (064): dato real
    //    que assertAnonymized (solo mira users) no vería.
    //  - hitos_docente.ref es el código de referido del link de origen (un nombre o apodo).
    //  - instituciones.nombre es el nombre de la escuela que escribió el docente.
    //  - invitaciones_institucion guarda el hash del token de invitación: es una credencial.
    const deLa06x: [string, () => Promise<unknown>][] = [
      ['gasto_anuncios.cargado_por (064)', () => sql`UPDATE gasto_anuncios SET cargado_por = NULL`],
      ['hitos_docente.ref (064)', () => sql`UPDATE hitos_docente SET ref = NULL`],
      ['instituciones.nombre (066)', () => sql`UPDATE instituciones SET nombre = 'Institución ' || id`],
      // BV1 (074): slug, descripción y orden de carreras del portal los escribe el admin y pueden nombrar al instituto real;
      // el portal queda apagado en staging hasta que alguien lo prenda a mano para probar.
      ['instituciones del portal (074)', () => sql`UPDATE instituciones SET slug = 'instituto-' || id, descripcion = '', carreras = '[]'::jsonb, portal_activo = FALSE`],
      ['invitaciones_institucion (066)', () => sql`DELETE FROM invitaciones_institucion`],
      // BS0b (075): links_personales guarda el hash del token de un link que reconoce a un alumno invitado: es una credencial.
      ['links_personales (075)', () => sql`DELETE FROM links_personales`],
      // BZ1 (076): el nombre del curso lo escribe el docente (puede nombrar a la materia o al grupo real) y token_hash es la credencial
      // del link multiuso del curso. Sin hash no hay link vigente: el CHECK de la tabla exige también anular el vencimiento.
      ['cursos_institucion (076)', () => sql`UPDATE cursos_institucion SET nombre = 'Curso ' || id, token_hash = NULL, vence_el = NULL`],
      // BR (071): creado_por es el EMAIL del admin que cargó el programa; archivo_nombre es el nombre del archivo original
      // (puede traer el nombre de la institución o de un docente). El temario y el perfil son contenido del
      // programa, no datos de una persona.
      // BR3f: nombre y carrera identifican al instituto (el nombre de la carrera o de la materia), así que también se reemplazan.
      // El temario y el perfil quedan: son contenido del programa y staging los necesita para probar.
      ['programas_compartidos: creado_por, archivo_nombre, nombre y carrera (071)', () => sql`UPDATE programas_compartidos SET creado_por = 'Admin ' || id, archivo_nombre = NULL, nombre = 'Programa ' || id, carrera = 'Carrera ' || id`],
      // BR4 (072): el comentario es texto libre de alumnos reales (puede traer su nombre o el de su profe). El puntaje y
      // «recomendaría» no identifican a nadie y se conservan.
      // BO3 (070): lo que la IA le dijo al alumno al corregir una respuesta corta; puede citar lo que el alumno escribió.
      ['respuestas_reveladas.feedback (070)', () => sql`UPDATE respuestas_reveladas SET feedback = NULL`],
      ['opiniones_materia.comentario (072)', () => sql`UPDATE opiniones_materia SET comentario = NULL`],
      // COM8a (083): el email de quien pidió que le avisen cuando se publique su materia (vive solo hasta mandar el aviso; en staging no sirve de nada).
      ['avisos_de_pedido.email (083)', () => sql`UPDATE avisos_de_pedido SET email = NULL`],
      // EQE4 (087): la marca es un HMAC del email de quien borró su cuenta. No sirve en staging, donde el secreto es otro.
      ['ai_usage_log.cuenta_borrada (087)', () => sql`UPDATE ai_usage_log SET cuenta_borrada = NULL WHERE cuenta_borrada IS NOT NULL`],
      ['practicas_extra.cuenta_borrada (087)', () => sql`UPDATE practicas_extra SET cuenta_borrada = NULL WHERE cuenta_borrada IS NOT NULL`],
      ['cuentas_borradas (087)', () => sql`DELETE FROM cuentas_borradas`],
    ]
    for (const [que, correr] of deLa06x) {
      try {
        await correr()
        console.log(`  ✔ ${que}`)
      } catch (error) {
        // Solo «no existe la tabla / la columna» se omite; cualquier otra falla corta la anonimización.
        if (!faltaTablaOColumna(error)) throw error
        console.log(`  · ${que}: no existe en esta branch, se omite`)
      }
    }

    // identifier is an email address; the table is unused in the Google-only
    // JWT flow, so there is nothing to preserve.
    await sql`DELETE FROM verification_tokens`

    // The uploaded programs themselves: real PDFs and Word files from real
    // teachers, stored as bytes. They already expire on their own (expires_at),
    // which is the app telling us they are disposable cache — so staging has no
    // claim on them, and dropping them keeps the branch small.
    const uploads = (await sql`DELETE FROM teacher_program_uploads RETURNING 1`) as unknown[]

    // Texto libre escrito por alumnos y docentes reales. No tiene columna de
    // email, pero es dato personal de hecho: quien reporta un problema escribe
    // lo que se le ocurre, incluido su nombre o el de su docente. No se
    // anonimiza fila por fila porque no hay nada que preservar acá — un reporte
    // sirve para volver a preguntarle a quien lo escribió, y en staging no hay
    // a quién preguntarle.
    const reports = (await sql`DELETE FROM feedback_reports RETURNING 1`) as unknown[]
    console.log(
      `  ✔ verification_tokens vaciada · teacher_program_uploads: ${uploads.length} archivo(s) borrado(s)` +
        ` · feedback_reports: ${reports.length} reporte(s) borrado(s)`,
    )
  } finally {
    // ─── 5. Put the schema back ─────────────────────────────────────────────
    // In `finally` so a failure mid-anonymization still restores the original
    // constraints. Staging exists to rehearse migrations against a production
    // shaped schema; leaving ON UPDATE CASCADE behind would quietly invalidate
    // every rehearsal run on this branch.
    for (const fk of foreignKeys) {
      await sql.query(`ALTER TABLE ${fk.table_name} DROP CONSTRAINT "${fk.conname}"`)
      await sql.query(`ALTER TABLE ${fk.table_name} ADD CONSTRAINT "${fk.conname}" ${fk.def}`)
    }
    console.log('  ✔ Claves foráneas restauradas a su definición original\n')
  }

  // ─── 6. Claim the branch ──────────────────────────────────────────────────
  // Runs assertAnonymized internally: if anything above missed a row, this
  // throws and the branch stays marked production rather than being certified
  // clean on the strength of the script having reached the end.
  await markEnvironment(target, 'staging', `Anonimizada desde ${target.host}`)

  const sample = (await sql`SELECT id, name, email, role, is_guest FROM users ORDER BY id LIMIT 5`) as Record<
    string,
    unknown
  >[]
  console.log('\nMuestra del resultado:')
  console.table(sample)
  console.log('\n✅ Branch anonimizada y marcada como staging.')
}

run().catch((err) => {
  console.error('\n❌ Error durante la anonimización:', err.message ?? err)
  console.error('   La branch quedó en un estado intermedio: borrala y volvé a clonarla.')
  process.exit(1)
})
