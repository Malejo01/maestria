import { sql } from '@/lib/db'
import {
  armarVistaDeCoordinacion,
  hashDelToken,
  institucionesActivas,
  nuevoTokenDeInvitacion,
  tokenConForma,
  venceElDe,
  type CursoCrudo,
  type RolEnInstitucion,
  type TemaCrudo,
  type VistaDeCoordinacion,
} from '@/lib/instituciones'

/**
 * BC2 · Escuelas e institutos, la parte que toca la base (migración 066).
 *
 * LAS DOS VÁLVULAS, EN ORDEN: sin `MAESTRIA_INSTITUCIONES=1` ninguna función de acá
 * consulta nada (devuelven «no hay»); y sin la 066 (`tieneLa066()` en falso) tampoco.
 *
 * LA PRIVACIDAD: las consultas de la coordinación devuelven solo conteos. Ninguna
 * selecciona el id, el nombre ni el mail de un alumno, ni el texto de una pregunta ni
 * una respuesta; el umbral de 5 alumnos se aplica después, en lib/instituciones.ts.
 * Lo comprueba lib/instituciones-server.test.ts leyendo este archivo.
 */

let confirmada = false
let sinTablaDesde = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000

/** Si la 066 corrió. Recuerda el sí para siempre y el no unos 5 minutos; si la consulta falla, es «no». */
export async function tieneLa066(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`SELECT to_regclass('instituciones') AS tabla`) as { tabla: string | null }[]
    confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined
    sinTablaDesde = confirmada ? 0 : ahora
    return confirmada
  } catch {
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa066(): void {
  confirmada = false
  sinTablaDesde = 0
}

/** Las dos válvulas juntas: la variable y la migración. Sin la variable, ni siquiera consulta. */
export async function institucionesDisponibles(): Promise<boolean> {
  if (!institucionesActivas()) return false
  return tieneLa066()
}

export interface MiInstitucion {
  id: number
  nombre: string
  rol: RolEnInstitucion
}

/** La institución de un docente y su rol, o null (sin válvulas, sin institución). */
export async function miInstitucion(userId: string): Promise<MiInstitucion | null> {
  if (!(await institucionesDisponibles())) return null
  const filas = (await sql`
    SELECT i.id, i.nombre, m.rol
    FROM miembros_institucion m
    JOIN instituciones i ON i.id = m.institucion_id
    WHERE m.user_id = ${userId}
    LIMIT 1
  `) as { id: number; nombre: string; rol: RolEnInstitucion }[]
  const f = filas[0]
  return f ? { id: Number(f.id), nombre: f.nombre, rol: f.rol } : null
}

/**
 * Crea una institución y deja a quien la pidió como coordinación. Es de administración
 * (ADMIN_EMAILS): en este primer corte nadie se arma una institución solo.
 */
export async function crearInstitucion(nombre: string, coordinacionUserId: string, creadaPor: string): Promise<number | null> {
  if (!(await institucionesDisponibles())) return null
  const limpio = nombre.trim().slice(0, 120)
  if (!limpio) return null
  const filas = (await sql`
    WITH nueva AS (
      INSERT INTO instituciones (nombre, creada_por) VALUES (${limpio}, ${creadaPor}) RETURNING id
    )
    INSERT INTO miembros_institucion (institucion_id, user_id, rol)
    SELECT id, ${coordinacionUserId}, 'coordinacion' FROM nueva
    RETURNING institucion_id
  `) as { institucion_id: number }[]
  return filas[0] ? Number(filas[0].institucion_id) : null
}

/**
 * Una invitación nueva para la institución. Devuelve el token UNA vez (para armar el link);
 * en la base queda su hash. Solo la coordinación puede pedirla: se comprueba acá, no se confía
 * en quien llama.
 */
export async function crearInvitacion(
  userId: string,
  ahora: Date = new Date(),
): Promise<{ token: string; venceEl: Date } | null> {
  const mia = await miInstitucion(userId)
  if (!mia || mia.rol !== 'coordinacion') return null
  const token = nuevoTokenDeInvitacion()
  const venceEl = venceElDe(ahora)
  await sql`
    INSERT INTO invitaciones_institucion (institucion_id, token_hash, creada_por, vence_el)
    VALUES (${mia.id}, ${hashDelToken(token)}, ${userId}, ${venceEl.toISOString()})
  `
  return { token, venceEl }
}

export type ResultadoDeUnirse =
  | { ok: true; institucion: string }
  | { ok: false; motivo: 'apagado' | 'invalido' | 'ya_integra' }

/** Lo que se muestra antes de aceptar: a qué institución te invitan. Sin sumarte. */
export async function institucionDeLaInvitacion(token: string): Promise<{ nombre: string } | null> {
  if (!tokenConForma(token) || !(await institucionesDisponibles())) return null
  const filas = (await sql`
    SELECT i.nombre
    FROM invitaciones_institucion v
    JOIN instituciones i ON i.id = v.institucion_id
    WHERE v.token_hash = ${hashDelToken(token)} AND v.usada_el IS NULL AND v.vence_el > NOW()
    LIMIT 1
  `) as { nombre: string }[]
  return filas[0] ? { nombre: filas[0].nombre } : null
}

/**
 * Aceptar una invitación: en una sola sentencia se gasta el token (si sigue vigente y sin
 * usar) y se suma al docente. Si ya integra una institución, el token no se gasta.
 */
export async function unirseConInvitacion(userId: string, token: string): Promise<ResultadoDeUnirse> {
  if (!(await institucionesDisponibles())) return { ok: false, motivo: 'apagado' }
  if (!tokenConForma(token)) return { ok: false, motivo: 'invalido' }
  const filas = (await sql`
    WITH gastada AS (
      UPDATE invitaciones_institucion
      SET usada_el = NOW(), usada_por = ${userId}
      WHERE token_hash = ${hashDelToken(token)}
        AND usada_el IS NULL
        AND vence_el > NOW()
        AND NOT EXISTS (SELECT 1 FROM miembros_institucion WHERE user_id = ${userId})
      RETURNING institucion_id
    ),
    sumado AS (
      INSERT INTO miembros_institucion (institucion_id, user_id, rol)
      SELECT institucion_id, ${userId}, 'docente' FROM gastada
      RETURNING institucion_id
    )
    SELECT i.nombre FROM sumado s JOIN instituciones i ON i.id = s.institucion_id
  `) as { nombre: string }[]
  if (filas[0]) return { ok: true, institucion: filas[0].nombre }
  return { ok: false, motivo: (await miInstitucion(userId)) ? 'ya_integra' : 'invalido' }
}

/**
 * Los agregados de la coordinación. Solo para quien es coordinación de esa institución:
 * si no, null (la página responde 404). Las consultas devuelven conteos, nunca personas.
 */
export async function vistaDeCoordinacion(userId: string): Promise<VistaDeCoordinacion | null> {
  const mia = await miInstitucion(userId)
  if (!mia || mia.rol !== 'coordinacion') return null

  const cursos = (await sql`
    SELECT c.id,
           c.name AS curso,
           tp.subject_name AS materia,
           COALESCE(NULLIF(TRIM(u.name), ''), 'Docente') AS docente,
           (SELECT COUNT(*) FROM classroom_members m WHERE m.classroom_id = c.id AND m.status = 'active') AS alumnos,
           (SELECT COUNT(*) FROM classroom_assignments a WHERE a.classroom_id = c.id) AS tareas,
           (SELECT COUNT(*) FROM quiz_attempts q WHERE q.classroom_id = c.id AND q.assignment_id IS NOT NULL) AS entregas,
           (SELECT COUNT(DISTINCT q.user_id) FROM quiz_attempts q WHERE q.classroom_id = c.id AND q.assignment_id IS NOT NULL) AS alumnos_con_entrega
    FROM classrooms c
    JOIN miembros_institucion mi ON mi.user_id = c.teacher_id AND mi.institucion_id = ${mia.id}
    JOIN teacher_programs tp ON tp.id = c.teacher_program_id
    JOIN users u ON u.id = c.teacher_id
    WHERE c.status = 'open'
    ORDER BY c.name
  `) as { id: number; curso: string; materia: string; docente: string; alumnos: string | number; tareas: string | number; entregas: string | number; alumnos_con_entrega: string | number }[]

  const temas = (await sql`
    SELECT ra.topic_name AS tema,
           COUNT(DISTINCT q.user_id) AS alumnos,
           COUNT(*) AS respuestas,
           COUNT(*) FILTER (WHERE ra.is_correct) AS correctas
    FROM quiz_attempts q
    JOIN quiz_answers ra ON ra.quiz_attempt_id = q.id
    JOIN classrooms c ON c.id = q.classroom_id
    JOIN miembros_institucion mi ON mi.user_id = c.teacher_id AND mi.institucion_id = ${mia.id}
    WHERE c.status = 'open'
    GROUP BY ra.topic_name
  `) as { tema: string; alumnos: string | number; respuestas: string | number; correctas: string | number }[]

  const crudosCursos: CursoCrudo[] = cursos.map((f) => ({
    id: Number(f.id),
    curso: f.curso,
    materia: f.materia,
    docente: f.docente,
    alumnos: Number(f.alumnos),
    tareas: Number(f.tareas),
    entregas: Number(f.entregas),
    alumnosConEntrega: Number(f.alumnos_con_entrega),
  }))
  const crudosTemas: TemaCrudo[] = temas.map((f) => ({
    tema: f.tema,
    alumnos: Number(f.alumnos),
    respuestas: Number(f.respuestas),
    correctas: Number(f.correctas),
  }))
  return armarVistaDeCoordinacion({ id: mia.id, nombre: mia.nombre }, crudosCursos, crudosTemas)
}
