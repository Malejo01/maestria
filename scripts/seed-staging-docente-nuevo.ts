/**
 * Tanda AA · AA4 — Un docente RECIÉN registrado en staging (sin rol, sin
 * materias, sin plan arrancado), para recorrer el registro de punta a punta
 * con el ingreso de desarrollo. Datos ficticios: nombre de prueba y email en
 * `staging.invalid`. Imprime el id.
 *
 *   npx tsx scripts/seed-staging-docente-nuevo.ts --env=staging [--fundador]
 *
 * `--fundador` además crea en staging el código FUNDADOR que propone el
 * análisis Founder (33 %, Particular, mensual, 3 meses, 20 usos), si no existe.
 * LS6 · Por defecto nace con rol DOCENTE y onboarding hecho (`--modalidad=particular|curso`
 * además fija la modalidad). `--sin-rol` lo deja SIN rol, como un registro recién hecho: lo
 * necesitan los e2e que pasan por «Soy docente» (aa4, ae5, af7, ai6).
 * `--plan-pago` (AQ6) lo deja con un plan pago vigente (nivel 3, 90 días) en
 * lugar del plan que trae por defecto.
 *
 * Por qué un docente del seed «vence enseguida» (AK4): no vence por tiempo. La
 * columna plan_nivel tiene DEFAULT 0 y sin fechas, y desde AA1
 * (MAESTRIA_PRUEBA_DIAS = 0) una prueba que nunca arrancó cuenta como terminada,
 * así que decide el plan gratis (2 alumnos particulares + 1 curso de hasta 35;
 * lib/planes.ts: estadoDelPlan → cabeEnElGratis). Un docente reusado en
 * corridas seguidas acumula alumnos y grupos; al pasar el cupo queda «vencido»
 * y crear la materia responde «Tu plan venció». Con un docente nuevo en cada
 * corrida nunca se llega al tope. Un plan pago vigente lo evita.
 *
 * Se niega a correr fuera de staging.
 */
import { resolveDbTarget } from './lib/db-target'
import { opcionesDelDocenteNuevo } from './lib/docente-nuevo'

async function main() {
  if (!process.argv.includes('--env=staging')) throw new Error('Sólo corre contra staging: agregá --env=staging.')
  const target = await resolveDbTarget({ action: 'alta de un docente de prueba en staging' })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)
  const { sql } = target

  const opciones = opcionesDelDocenteNuevo(process.argv)
  const sello = Date.now().toString(36)
  const id = `aa4-docente-${sello}`
  await sql`
    INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at)
    VALUES (${id}, ${`aa4-${sello}@staging.invalid`}, ${`Docente Nueva AA4 ${sello.slice(-4)}`}, ${opciones.role}, ${opciones.isOnboarded}, NOW(), NOW())
  `
  // La columna modalidad es de la 050: sólo se toca si se pidió.
  if (opciones.modalidad) await sql`UPDATE users SET modalidad = ${opciones.modalidad} WHERE id = ${id}`

  if (opciones.planPago) {
    await sql`UPDATE users SET plan_nivel = 3, plan_vence_el = NOW() + INTERVAL '90 days' WHERE id = ${id}`
  }

  if (opciones.fundador) {
    await sql`
      INSERT INTO codigos_descuento (codigo, porcentaje, aplica, forma, meses, usos_maximos, nota, creado_por, activo)
      SELECT 'FUNDADOR', 33, 'particular', 'mensual', 3, 20, 'AA4: el código fundador del análisis Founder (staging)', 'aa4', TRUE
      WHERE NOT EXISTS (SELECT 1 FROM codigos_descuento WHERE codigo = 'FUNDADOR')
    `
  }
  console.log(id)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
