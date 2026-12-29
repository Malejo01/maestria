import { sql } from '@/lib/db'
import { esDocenteDePrueba } from '@/lib/aviso-semanal'
import { diaArgentino } from '@/lib/avisos-guardados-server'
import { enviarMailAlDocente, produccionRealAhora, type ResultadoDeEnvio } from '@/lib/email/enviar-server'
import { DESTINATARIO_DE_PRUEBA } from '@/lib/ingreso-email'
import { armarMail } from '@/lib/email/plantillas'
import { captureRouteFailure } from '@/lib/observability'
import { resumenDelPlan } from '@/lib/planes-server'
import { urlDelSitio } from '@/lib/sitio'
import { faltaLaTabla } from '@/lib/valvula-de-migracion'
import {
  clavePractico,
  diaAnterior,
  diaSiguiente,
  esNombreUtil,
  pendientesDelDia,
  primerNombreDe,
  temaDelIntento,
  temaQueMasLeCuesta,
  type PrimerIntento,
} from '@/lib/mail-practico'

/**
 * Tanda AI · AI3 — «Tu alumno practicó». Sólo para docentes con plan `gratis`,
 * a lo sumo un mail por día por docente (clave `practico|<día argentino>`): el
 * resto de los primeros intentos del día se juntan en un resumen que manda el
 * cron diario con `juntarPendientesDelDia`. Nada de acá lanza ni demora el guardado.
 */

type Fila = Record<string, unknown>

interface DatosDelIntento {
  intentoId: number
  alumnoId: string
  alumno: string
  docenteId: string
  tema: string
  aciertos: number
  total: number
  leCuesta: string | null
}

interface Docente {
  id: string
  nombre: string | null
  email: string | null
}


async function hayDestinoDePrueba(): Promise<boolean> {
  if (process.env.MAESTRIA_MAILS_DESTINO_PRUEBA?.trim().toLowerCase() !== DESTINATARIO_DE_PRUEBA) return false
  return !(await produccionRealAhora())
}

/** El docente real con plan gratis, o el de prueba si hay destino de prueba; si no, null. */
async function docenteQueRecibe(docenteId: string): Promise<Docente | null> {
  const filas = (await sql`
    SELECT id, name, email, COALESCE((to_jsonb(users) ->> 'ejemplo')::boolean, false) AS ejemplo
    FROM users WHERE id = ${docenteId} AND role = 'DOCENTE' LIMIT 1
  `) as Fila[]
  const f = filas[0]
  if (!f) return null
  const nombre = (f.name as string | null) ?? null
  // Un docente de prueba sólo cuenta fuera de producción real y con MAESTRIA_MAILS_DESTINO_PRUEBA
  // (la puerta lo redirige a esa dirección); en producción real, nunca.
  if (esDocenteDePrueba({ id: docenteId, nombre, ejemplo: Boolean(f.ejemplo) }) && !(await hayDestinoDePrueba())) return null
  const plan = await resumenDelPlan(docenteId, (f.email as string | null) ?? null)
  if (plan.estado !== 'gratis') return null
  return { id: docenteId, nombre, email: (f.email as string | null) ?? null }
}

async function leerIntento(intentoId: number): Promise<DatosDelIntento | null> {
  const filas = (await sql`
    SELECT att.id, att.user_id, att.subject, att.topics, att.correct_answers, att.total_questions,
           c.teacher_id,
           COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) AS ejemplo,
           COALESCE(
             (SELECT m.display_name FROM classroom_members m WHERE m.classroom_id = att.classroom_id AND m.user_id = att.user_id LIMIT 1),
             (SELECT u.name FROM users u WHERE u.id = att.user_id)
           ) AS alumno
    FROM quiz_attempts att
    JOIN classrooms c ON c.id = att.classroom_id
    WHERE att.id = ${intentoId}
  `) as Fila[]
  const f = filas[0]
  if (!f || f.ejemplo || f.teacher_id === f.user_id) return null
  const alumno = String(f.alumno ?? '')
  if (!esNombreUtil(alumno)) return null
  const respuestas = (await sql`
    SELECT topic_name, is_correct FROM quiz_answers WHERE quiz_attempt_id = ${intentoId} AND answer_payload -> 'noCuenta' IS NULL
  `) as Fila[]
  const temas = Array.isArray(f.topics) ? (f.topics as unknown[]).map(String) : []
  return {
    intentoId,
    alumnoId: String(f.user_id),
    alumno,
    docenteId: String(f.teacher_id),
    tema: temaDelIntento(temas, f.subject as string | null),
    aciertos: Number(f.correct_answers ?? 0),
    total: Number(f.total_questions ?? 0),
    leCuesta: temaQueMasLeCuesta(respuestas.map((r) => ({ tema: (r.topic_name as string | null) ?? null, correcta: (r.is_correct as boolean | null) ?? null }))),
  }
}

async function enviarResumen(docente: Docente, d: DatosDelIntento, otros: number, clave: string): Promise<ResultadoDeEnvio> {
  return enviarMailAlDocente({
    userId: docente.id,
    tipo: 'practico',
    clave,
    armar: ({ nombre, urlDeBaja }) =>
      armarMail(
        {
          tipo: 'practico',
          nombre,
          alumno: primerNombreDe(d.alumno),
          tema: d.tema,
          aciertos: d.aciertos,
          total: d.total,
          leCuesta: d.leCuesta,
          otros,
          urlDelBoton: `${urlDelSitio()}/teacher`,
        },
        { urlDeBaja },
      ),
  })
}

/** ¿Ya salió el mail `practico` con esta clave? (Un 'error' no cuenta: la puerta lo deja reintentar.) */
async function claveTomada(docenteId: string, clave: string): Promise<boolean> {
  const filas = (await sql`
    SELECT 1 FROM mails_enviados WHERE user_id = ${docenteId} AND tipo = 'practico' AND clave = ${clave} AND estado = 'enviado' LIMIT 1
  `) as unknown[]
  return filas.length > 0
}

/** Los docentes de un intento, sin leer nada más: para cortar rápido. */
async function docenteDelIntento(intentoId: number): Promise<string | null> {
  const filas = (await sql`
    SELECT c.teacher_id FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id WHERE att.id = ${intentoId}
  `) as Fila[]
  return filas[0] ? String(filas[0].teacher_id) : null
}

/**
 * Llamada desde save-result, sin bloquear el guardado. Si es el PRIMER intento de
 * ese alumno con ese docente y hoy todavía no salió un mail `practico`, lo manda
 * (con «además, otros N» por los pendientes de ayer, que así quedan cubiertos);
 * si ya salió uno hoy, el alumno queda como pendiente para el mail de mañana.
 * Nunca lanza.
 *
 * Carrera aceptada: dos primeros intentos casi simultáneos pueden terminar antes
 * de que se reserve la clave; uno manda el mail y el otro (si su `completed_at`
 * quedó antes de `creado_el`) no se cuenta como pendiente. Es un aviso, no un registro.
 */
export async function avisarQuePractico(intentoId: number, ahora: Date = new Date()): Promise<ResultadoDeEnvio | null> {
  try {
    const hoy = diaArgentino(ahora)
    // Corta rápido: si el mail de hoy ya salió, no hay nada que mandar ni que leer.
    const docenteId = await docenteDelIntento(intentoId)
    if (!docenteId) return null
    if (await claveTomada(docenteId, clavePractico(hoy))) return null
    const intento = await leerIntento(intentoId)
    if (!intento) return null
    // Primer intento completo de este alumno con este docente (el que se acaba de guardar es el único).
    const previos = (await sql`
      SELECT COUNT(*)::int AS n FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id
      WHERE c.teacher_id = ${intento.docenteId} AND att.user_id = ${intento.alumnoId} AND att.id <> ${intentoId}
        AND att.completed_at IS NOT NULL
    `) as { n: number }[]
    if (Number(previos[0]?.n ?? 0) > 0) return null
    const docente = await docenteQueRecibe(intento.docenteId)
    if (!docente) return null
    const deAyer = await pendientesDe(docente.id, diaAnterior(hoy))
    return await enviarResumen(docente, intento, deAyer.length, clavePractico(hoy))
  } catch (error) {
    if (!faltaLaTabla(error)) captureRouteFailure(error, { endpoint: 'lib/mail-practico-server', operation: 'avisarQuePractico' })
    return null
  }
}

/** Los alumnos con primer intento ese día (argentino) con este docente. */
async function primerosDelDia(docenteId: string, dia: string): Promise<(PrimerIntento & { intentoId: number })[]> {
  const desde = new Date(`${dia}T03:00:00Z`)
  const hasta = new Date(desde.getTime() + 24 * 60 * 60 * 1000)
  const filas = (await sql`
    WITH primeros AS (
      SELECT DISTINCT ON (att.user_id) att.user_id, att.id, att.completed_at, att.classroom_id
      FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id
      WHERE c.teacher_id = ${docenteId} AND att.user_id <> ${docenteId} AND att.completed_at IS NOT NULL
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
      ORDER BY att.user_id, att.completed_at, att.id
    )
    SELECT p.user_id, p.id, p.completed_at,
           COALESCE(
             (SELECT m.display_name FROM classroom_members m WHERE m.classroom_id = p.classroom_id AND m.user_id = p.user_id LIMIT 1),
             (SELECT u.name FROM users u WHERE u.id = p.user_id), ''
           ) AS nombre
    FROM primeros p
    WHERE p.completed_at >= ${desde.toISOString()} AND p.completed_at < ${hasta.toISOString()}
  `) as Fila[]
  return filas.map((f) => ({ alumnoId: String(f.user_id), intentoId: Number(f.id), nombre: String(f.nombre ?? ''), cuando: new Date(f.completed_at as string).toISOString() }))
}

/** Los pendientes del día `dia`: primeros intentos posteriores al mail `practico|dia` que salió ese día. */
async function pendientesDe(docenteId: string, dia: string): Promise<(PrimerIntento & { intentoId: number })[]> {
  const mail = (await sql`
    SELECT creado_el FROM mails_enviados WHERE user_id = ${docenteId} AND tipo = 'practico' AND clave = ${clavePractico(dia)} AND estado = 'enviado' LIMIT 1
  `) as Fila[]
  if (mail.length === 0) return []
  const primeros = await primerosDelDia(docenteId, dia)
  const validos = new Set(pendientesDelDia(primeros, dia, mail[0].creado_el as string).map((p) => p.alumnoId))
  return primeros.filter((p) => validos.has(p.alumnoId)).sort((a, b) => a.cuando.localeCompare(b.cuando))
}

/**
 * Para el cron diario (10 h del día D+1): el resumen de los pendientes del día
 * `dia` (D). Los pendientes de D se cubren con el PRIMER mail `practico` de D+1:
 * si esa clave (`practico|<D+1>`) ya salió (un alumno practicó y el mail en vivo
 * los incluyó), no hace nada; si no, manda el resumen con esa clave. Devuelve
 * null si no hay nada que juntar. Nunca lanza.
 */
export async function juntarPendientesDelDia(docenteId: string, dia: string): Promise<ResultadoDeEnvio | null> {
  try {
    const clave = clavePractico(diaSiguiente(dia))
    if (await claveTomada(docenteId, clave)) return null
    const pendientes = await pendientesDe(docenteId, dia)
    if (pendientes.length === 0) return null
    const docente = await docenteQueRecibe(docenteId)
    if (!docente) return null
    const datos = await leerIntento(pendientes[0].intentoId)
    if (!datos) return null
    return await enviarResumen(docente, datos, pendientes.length - 1, clave)
  } catch (error) {
    if (!faltaLaTabla(error)) captureRouteFailure(error, { endpoint: 'lib/mail-practico-server', operation: 'juntarPendientesDelDia' })
    return null
  }
}
