import { usosDelBasicoParaConservar } from '@/lib/autodidacta-server'
import { sql } from '@/lib/db'
import { identificador } from '@/lib/ingreso-email'
import { beneficiosAntesDeBorrar, consultasQueConservanLosBeneficios } from '@/lib/beneficios-de-cuentas-borradas-server'
import { consultasQueConservanElConsumo } from '@/lib/consumo-de-cuentas-borradas-server'
import { bloqueosDeBaja, type LoQueSePierde, type MotivoDeBloqueo } from '@/lib/baja-de-cuenta'
import { fechaDeDiaAR, fechaLargaConAnioAR } from '@/lib/fecha-ar'
import { hoyArgentino } from '@/lib/preparacion'

/**
 * EQE2.2 (G3) · Lo que toca la base al borrar una cuenta: contar, frenar y borrar (en una sola transacción).
 *
 * El inventario está en docs/tandas/tanda-eqe2-2026-12-28.md. Casi todo cuelga de `users` en cascada; acá va lo que no.
 * La válvula: se pregunta qué tablas y columnas hay. Si la pregunta falla, el error sube y no se borra nada.
 */

type Fila = Record<string, unknown>

/**
 * Un checkout abandonado queda «pendiente» para siempre: pasado este tiempo ya no frena el borrado. El que Mercado Pago ya cobró y
 * volvió a «pendiente» para que alguien lo mire (`detalle.revisar`) frena siempre.
 */
const DIAS_DE_UN_PENDIENTE = 30

interface Esquema {
  pagos: boolean
  /** `pagos.user_id` admite NULL: los pagos se conservan sin la persona. */
  pagosSeConservan: boolean
  instituciones: boolean
  cursos: boolean
  pasesDelInstituto: boolean
  reparto: boolean
  reportes: boolean
  resueltoPor: boolean
  ensayos: boolean
  /** La 087: el consumo de IA queda sin la persona. */
  consumoSeConserva: boolean
  /** La 088: lo que ya usó de beneficios no vuelve. */
  beneficiosSeConservan: boolean
}

async function leerEsquema(): Promise<Esquema> {
  const filas = (await sql`
    SELECT
      to_regclass('pagos') IS NOT NULL AS pagos,
      EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'pagos' AND column_name = 'user_id' AND is_nullable = 'YES') AS pagos_se_conservan,
      to_regclass('miembros_institucion') IS NOT NULL AS instituciones,
      to_regclass('cursos_institucion') IS NOT NULL AS cursos,
      to_regclass('pases_del_instituto') IS NOT NULL AS pases_del_instituto,
      to_regclass('reparto_practicas') IS NOT NULL AS reparto,
      to_regclass('feedback_reports') IS NOT NULL AS reportes,
      EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'student_misconceptions' AND column_name = 'resolved_by') AS resuelto_por,
      to_regclass('correcciones_ensayo') IS NOT NULL AS ensayos,
      -- La 087 crea esta tabla al final: si está, las columnas y las claves también.
      to_regclass('cuentas_borradas') IS NOT NULL AS consumo_se_conserva,
      -- La 088 la crea al final.
      EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'cuentas_borradas' AND column_name = 'beneficios') AS beneficios_se_conservan
  `) as Fila[]
  const f = filas[0] ?? {}
  return {
    pagos: f.pagos === true,
    pagosSeConservan: f.pagos_se_conservan === true,
    instituciones: f.instituciones === true,
    cursos: f.cursos === true,
    pasesDelInstituto: f.pases_del_instituto === true,
    reparto: f.reparto === true,
    reportes: f.reportes === true,
    resueltoPor: f.resuelto_por === true,
    ensayos: f.ensayos === true,
    consumoSeConserva: f.consumo_se_conserva === true,
    beneficiosSeConservan: f.beneficios_se_conservan === true,
  }
}

export interface PersonaQueSeBorra {
  id: string
  email: string | null
  rol: string | null
}

/** La fila de la persona, leída en el servidor. `null`: la cuenta ya no está. */
export async function personaQueSeBorra(userId: string): Promise<PersonaQueSeBorra | null> {
  const filas = (await sql`SELECT id, email, role FROM users WHERE id = ${userId} AND is_guest = false LIMIT 1`) as Fila[]
  const f = filas[0]
  if (!f) return null
  return { id: String(f.id), email: f.email ? String(f.email) : null, rol: f.role ? String(f.role) : null }
}

async function leerBloqueos(esquema: Esquema, userId: string, esAdmin: boolean): Promise<MotivoDeBloqueo[]> {
  const pagos = esquema.pagos
    ? ((await sql`
        SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE estado = 'pendiente' AND (creado_el > NOW() - make_interval(days => ${DIAS_DE_UN_PENDIENTE})
                 OR mp_payment_id IS NOT NULL OR detalle ->> 'revisar' IS NOT NULL))::int AS pendientes
        FROM pagos WHERE user_id = ${userId}
      `) as Fila[])[0]
    : undefined
  const sola = esquema.instituciones
    ? ((await sql`
        SELECT 1 FROM miembros_institucion m
        WHERE m.user_id = ${userId} AND m.rol = 'coordinacion'
          AND NOT EXISTS (SELECT 1 FROM miembros_institucion o
                          WHERE o.institucion_id = m.institucion_id AND o.rol = 'coordinacion' AND o.user_id <> ${userId})
        LIMIT 1
      `) as Fila[])
    : []
  return bloqueosDeBaja({
    esAdmin,
    pagos: Number(pagos?.total ?? 0),
    pagosPendientes: Number(pagos?.pendientes ?? 0),
    pagosSeConservan: esquema.pagosSeConservan,
    unicaCoordinacion: sola.length > 0,
  })
}

export async function bloqueosDeLaCuenta(userId: string, esAdmin: boolean): Promise<MotivoDeBloqueo[]> {
  return leerBloqueos(await leerEsquema(), userId, esAdmin)
}

/** Lo que se pierde, con sus números. Lo de la materia de ejemplo no se cuenta. */
export async function loQueSePierde(userId: string): Promise<LoQueSePierde> {
  const esquema = await leerEsquema()
  const hoy = hoyArgentino()
  const [materias, tareas, grupos, alumnos, deAlumnos, propios, enGrupos, plan] = (await Promise.all([
    sql`
      SELECT COUNT(*) FILTER (WHERE COALESCE(to_jsonb(p) ->> 'personal', 'false') <> 'true')::int AS docentes,
             COUNT(*) FILTER (WHERE to_jsonb(p) ->> 'personal' = 'true')::int AS personales,
             MAX(to_jsonb(p) ->> 'pase_hasta') FILTER (WHERE (to_jsonb(p) ->> 'pase_hasta')::date >= ${hoy}::date) AS pase_hasta
      FROM teacher_programs p
      WHERE p.user_id = ${userId} AND COALESCE(to_jsonb(p) ->> 'ejemplo', 'false') <> 'true'
    `,
    sql`
      SELECT COUNT(*)::int AS n FROM teacher_quizzes q
      JOIN teacher_programs p ON p.id = q.teacher_program_id
      WHERE q.user_id = ${userId} AND COALESCE(to_jsonb(p) ->> 'ejemplo', 'false') <> 'true'
    `,
    sql`SELECT COUNT(*)::int AS n FROM classrooms c WHERE c.teacher_id = ${userId} AND COALESCE(to_jsonb(c) ->> 'ejemplo', 'false') <> 'true'`,
    sql`
      SELECT COUNT(DISTINCT m.user_id)::int AS n
      FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
      WHERE c.teacher_id = ${userId} AND m.user_id <> ${userId} AND m.status = 'active' AND COALESCE(to_jsonb(c) ->> 'ejemplo', 'false') <> 'true'
    `,
    sql`
      SELECT COUNT(*) FILTER (WHERE u.is_guest = false)::int AS n, COUNT(*) FILTER (WHERE u.is_guest)::int AS invitados
      FROM quiz_attempts a JOIN classrooms c ON c.id = a.classroom_id JOIN users u ON u.id = a.user_id
      WHERE c.teacher_id = ${userId} AND a.user_id <> ${userId} AND COALESCE(to_jsonb(c) ->> 'ejemplo', 'false') <> 'true'
    `,
    // Un intento de tarea lleva `attempt_number` aunque la tarea ya no esté: cada tarea se cuenta una vez.
    sql`
      SELECT COUNT(*)::int AS intentos,
             COUNT(DISTINCT COALESCE(assignment_id, -id)) FILTER (WHERE assignment_id IS NOT NULL OR attempt_number IS NOT NULL)::int AS entregadas
      FROM quiz_attempts WHERE user_id = ${userId}
    `,
    sql`
      SELECT COUNT(*)::int AS n FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
      WHERE m.user_id = ${userId} AND c.teacher_id <> ${userId} AND m.status = 'active'
    `,
    sql`
      SELECT (to_jsonb(u) ->> 'plan_nivel')::int > 0
               AND ((to_jsonb(u) ->> 'plan_vence_el') IS NULL OR (to_jsonb(u) ->> 'plan_vence_el')::timestamptz > NOW()) AS vigente,
             to_jsonb(u) ->> 'plan_vence_el' AS hasta
      FROM users u WHERE u.id = ${userId}
    `,
  ])) as Fila[][]
  const cursos = esquema.cursos
    ? ((await sql`SELECT COUNT(*)::int AS n FROM cursos_institucion WHERE docente_id = ${userId} AND cerrado_el IS NULL`) as Fila[])
    : []
  const paseDelInstituto = esquema.pasesDelInstituto
    ? ((await sql`SELECT MAX(hasta)::text AS hasta FROM pases_del_instituto WHERE user_id = ${userId} AND hasta >= ${hoy}::date`) as Fila[])
    : []

  const n = (filas: Fila[] | undefined, campo = 'n') => Number(filas?.[0]?.[campo] ?? 0)
  const pase = (paseDelInstituto[0]?.hasta ?? materias[0]?.pase_hasta) as string | null | undefined
  return {
    docente: {
      materias: n(materias, 'docentes'),
      tareas: n(tareas),
      grupos: n(grupos),
      cursosDelInstituto: n(cursos),
      alumnos: n(alumnos),
      intentosDeAlumnos: n(deAlumnos),
      intentosDeInvitados: n(deAlumnos, 'invitados'),
    },
    alumno: {
      tareasEntregadas: n(propios, 'entregadas'),
      intentos: n(propios, 'intentos'),
      materiasPersonales: n(materias, 'personales'),
      grupos: n(enGrupos),
    },
    planVigente:
      plan[0]?.vigente === true
        ? { hasta: plan[0].hasta ? fechaLargaConAnioAR(String(plan[0].hasta)) : null }
        : pase
          ? { hasta: fechaDeDiaAR(String(pase).slice(0, 10)) }
          : null,
    consumoSeConserva: esquema.consumoSeConserva,
    beneficiosSeConservan: esquema.beneficiosSeConservan,
  }
}

export type ResultadoDeLaBaja = { ok: true } | { ok: false; motivo: MotivoDeBloqueo }

/** Los invitados que esta cuenta reclamó, y los que se habían unido a ellos. */
async function invitadosReclamados(userId: string): Promise<string[]> {
  const filas = (await sql`
    WITH RECURSIVE reclamados AS (
      SELECT id FROM users WHERE claimed_by_user_id = ${userId} AND is_guest = true
      UNION
      SELECT u.id FROM users u JOIN reclamados r ON u.claimed_by_user_id = r.id WHERE u.is_guest = true
    )
    SELECT id FROM reclamados
  `) as Fila[]
  return filas.map((f) => String(f.id)).filter((id) => id !== userId)
}

/**
 * Borra la cuenta. Todo en UNA transacción: o se va todo o nada. La primera sentencia toma la fila de la persona (un pago que
 * entre en el medio espera) y la segunda vuelve a mirar los frenos con esa fila tomada: si apareció alguno, divide por cero y
 * no se borra nada.
 */
export async function borrarCuenta(persona: PersonaQueSeBorra, esAdmin: boolean): Promise<ResultadoDeLaBaja> {
  const userId = persona.id
  const esquema = await leerEsquema()
  const [motivo] = await leerBloqueos(esquema, userId, esAdmin)
  if (motivo) return { ok: false, motivo }

  const invitados = await invitadosReclamados(userId)
  const todos = [userId, ...invitados]
  const consultas = [sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`]

  if (esquema.pagos) {
    consultas.push(sql`
      SELECT 1 / (CASE WHEN EXISTS (
        SELECT 1 FROM pagos WHERE user_id = ${userId} AND ((estado = 'pendiente' AND (creado_el > NOW() - make_interval(days => ${DIAS_DE_UN_PENDIENTE})
                                                                        OR mp_payment_id IS NOT NULL OR detalle ->> 'revisar' IS NOT NULL)) OR ${!esquema.pagosSeConservan}::boolean)
      ) THEN 0 ELSE 1 END) AS libre
    `)
  }
  if (esquema.instituciones) {
    // Dos coordinaciones que se borran a la vez: la segunda espera, y al revisar ya se ve sola.
    consultas.push(sql`
      SELECT m.user_id FROM miembros_institucion m
      WHERE m.rol = 'coordinacion' AND m.institucion_id IN (SELECT institucion_id FROM miembros_institucion WHERE user_id = ${userId} AND rol = 'coordinacion')
      ORDER BY m.institucion_id, m.user_id FOR UPDATE
    `)
    consultas.push(sql`
      SELECT 1 / (CASE WHEN EXISTS (
        SELECT 1 FROM miembros_institucion m
        WHERE m.user_id = ${userId} AND m.rol = 'coordinacion'
          AND NOT EXISTS (SELECT 1 FROM miembros_institucion o
                          WHERE o.institucion_id = m.institucion_id AND o.rol = 'coordinacion' AND o.user_id <> ${userId})
      ) THEN 0 ELSE 1 END) AS libre
    `)
  }
  // Los alumnos ficticios de la materia de ejemplo: nadie más los borraría.
  consultas.push(sql`
    DELETE FROM users u
    WHERE u.is_guest = true AND to_jsonb(u) ->> 'ejemplo' = 'true'
      AND EXISTS (SELECT 1 FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
                  WHERE m.user_id = u.id AND c.teacher_id = ${userId} AND to_jsonb(c) ->> 'ejemplo' = 'true')
  `)
  // Lo que no cuelga con clave foránea.
  if (esquema.reparto) {
    consultas.push(sql`
      UPDATE reparto_practicas SET user_ids = ARRAY(SELECT x FROM unnest(user_ids) x WHERE x <> ALL(${todos}))
      WHERE user_ids && ${todos}::text[]
    `)
  }
  // El reporte queda (sin la persona: la clave foránea pone NULL), pero sin el dato del aparato.
  if (esquema.reportes) consultas.push(sql`UPDATE feedback_reports SET user_agent = NULL WHERE user_id = ANY(${todos})`)
  if (esquema.resueltoPor) consultas.push(sql`UPDATE student_misconceptions SET resolved_by = NULL WHERE resolved_by = ${userId}`)
  if (persona.email) {
    const email = persona.email.trim().toLowerCase()
    consultas.push(sql`DELETE FROM verification_tokens WHERE identifier IN (${identificador('codigo', email)}, ${identificador('pedido', email)}, ${identificador('intento', email)})`)
  }
  // Con `pagos.user_id` en NULL el pago queda, sin la persona.
  if (esquema.pagos && esquema.pagosSeConservan) consultas.push(sql`UPDATE pagos SET user_id = NULL WHERE user_id = ${userId}`)
  if (esquema.consumoSeConserva) consultas.push(...consultasQueConservanElConsumo(persona, todos, persona.email ? await usosDelBasicoParaConservar(userId) : []))
  if (esquema.beneficiosSeConservan && persona.email) consultas.push(...consultasQueConservanLosBeneficios(persona.email, await beneficiosAntesDeBorrar(userId)))
  // Antes que la cuenta: si no, `claimed_by_user_id` quedaría en NULL y el invitado volvería a andar.
  if (invitados.length > 0) consultas.push(sql`DELETE FROM users WHERE id = ANY(${invitados}) AND is_guest = true`)
  consultas.push(sql`DELETE FROM users WHERE id = ${userId}`)

  try {
    await sql.transaction(consultas)
  } catch (error) {
    // 22012: uno de los frenos apareció entre la lectura y el borrado.
    if ((error as { code?: unknown } | null)?.code !== '22012') throw error
    const [ahora] = await leerBloqueos(esquema, userId, esAdmin)
    if (!ahora) throw error
    return { ok: false, motivo: ahora }
  }
  return { ok: true }
}
