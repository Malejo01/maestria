import { sql } from '@/lib/db'
import { assignmentState, canStartAssignment } from '@/lib/classrooms'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { avisarFalloDeValvula, recordarElSi } from '@/lib/valvula-de-migracion'

/**
 * EQE6.1 (J11) · Otro intento a un solo alumno (migración 089).
 *
 * Lo que la docente le dio a esa persona se suma acá, sobre la fila de la tarea, y de ahí en más todo sigue igual: `assignmentState`
 * recibe la ventana que le toca. Lo tienen que usar TODOS los lugares que deciden si el alumno puede rendir (o ver la clave); el
 * guardián `tests/intentos-de-mas.guardia.test.ts` lo exige.
 *
 * LA VÁLVULA: sin la 089 (o si no se pudo saber) las filas quedan como vienen.
 */
const leerSiEsta = recordarElSi(async () => {
  const [f] = (await sql`SELECT to_regclass('intentos_de_mas') IS NOT NULL AS esta`) as { esta: boolean }[]
  return f?.esta === true
})

export async function tieneLa089(): Promise<boolean> {
  try {
    return await leerSiEsta()
  } catch (error) {
    avisarFalloDeValvula('tieneLa089', error)
    return false
  }
}

interface Ventana {
  /** Cuándo su docente le dio el último intento de más (para la campanita). */
  otro_intento_el?: unknown
  id?: unknown
  max_attempts?: unknown
  due_at?: unknown
}

/** La ventana de la tarea con lo que se le dio a esa persona: más intentos, y el cierre más tardío de los dos. Pura. */
export function conLoDeMas<T extends Ventana>(fila: T, deMas: { cuantos: number; hasta: Date | string | null; creado_el?: Date | string | null } | undefined): T {
  if (!deMas) return fila
  const tope = fila.max_attempts === null || fila.max_attempts === undefined ? fila.max_attempts : Number(fila.max_attempts) + Number(deMas.cuantos)
  const cierre = fila.due_at ? new Date(fila.due_at as string | Date) : null
  const suyo = deMas.hasta ? new Date(deMas.hasta) : null
  return { ...fila, max_attempts: tope, due_at: cierre && suyo && suyo > cierre ? suyo : fila.due_at, ...(deMas.creado_el ? { otro_intento_el: deMas.creado_el } : {}) }
}

/** Las filas de tareas (con `id`, `max_attempts` y `due_at`) como le tocan a este alumno. Una consulta por llamada. */
export async function conIntentosDeMas<T extends Ventana>(filas: T[], userId: string): Promise<T[]> {
  if (filas.length === 0 || !(await tieneLa089())) return filas
  const dados = (await sql`
    SELECT assignment_id, cuantos, hasta, creado_el FROM intentos_de_mas WHERE user_id = ${userId} AND assignment_id = ANY(${filas.map((f) => Number(f.id))}::int[])
  `) as { assignment_id: number; cuantos: number; hasta: Date | string | null; creado_el: Date | string | null }[]
  if (dados.length === 0) return filas
  const porTarea = new Map(dados.map((d) => [Number(d.assignment_id), d]))
  return filas.map((f) => conLoDeMas(f, porTarea.get(Number(f.id))))
}

/** Las tareas donde a esta persona le dieron otro intento en los últimos días (ninguna sin la 089). */
export async function tareasConOtroIntento(userId: string, dias: number): Promise<number[]> {
  if (!(await tieneLa089())) return []
  const filas = (await sql`
    SELECT assignment_id FROM intentos_de_mas WHERE user_id = ${userId} AND creado_el > NOW() - make_interval(days => ${dias})
  `) as { assignment_id: number }[]
  return filas.map((f) => Number(f.assignment_id))
}

/**
 * Las entregas que todavía no vencieron para alguien: a esa persona le dieron su propio plazo, aunque la tarea haya cerrado. La
 * usan las cuentas de la docente («vencida sin entregar», «Recordarle»). Con `userId`, solo las suyas.
 */
export async function plazosPropiosVigentes(de: { tareas: number[] } | { userId: string }): Promise<{ assignmentId: number; userId: string }[]> {
  if (('tareas' in de && de.tareas.length === 0) || !(await tieneLa089())) return []
  const filas = (
    'tareas' in de
      ? await sql`SELECT assignment_id, user_id FROM intentos_de_mas WHERE hasta > NOW() AND assignment_id = ANY(${de.tareas}::int[])`
      : await sql`SELECT assignment_id, user_id FROM intentos_de_mas WHERE hasta > NOW() AND user_id = ${de.userId}`
  ) as { assignment_id: number; user_id: string }[]
  return filas.map((f) => ({ assignmentId: Number(f.assignment_id), userId: f.user_id }))
}

/** Saca los plazos propios de una tarea: el de una persona («Quitarle el plazo») o los de todas («Cerrar tarea» cierra para todos). */
export async function quitarPlazos(assignmentId: number, userId: string | null = null): Promise<void> {
  if (!(await tieneLa089())) return
  await sql`UPDATE intentos_de_mas SET hasta = NULL WHERE assignment_id = ${assignmentId} AND (${userId}::text IS NULL OR user_id = ${userId})`
}

/** Lo que la docente ve de una tarea para ofrecer «Darle otro intento». null: sin la 089, o no corresponde (diagnóstico, curso cerrado). */
export interface OtroIntento {
  /** La tarea venció: hay que elegir hasta cuándo la puede hacer. */
  vencida: boolean
  /** Le queda algo por hacer en la tarea (no se le ofrece). */
  puedeRendir: (userId: string, intentos: number) => boolean
  /** La tarea cerró, pero esta persona tiene hasta esta fecha (ISO). null: le corre la del curso. */
  plazoPropio: (userId: string) => string | null
}

interface TareaParaOtroIntento extends Ventana {
  opens_at: Date | string | null
  classroom_status: 'open' | 'closed'
  tipo: string | null
}

async function leerTarea(classroomId: number, assignmentId: number): Promise<TareaParaOtroIntento | null> {
  const [tarea] = (await sql`
    SELECT a.id, a.opens_at, a.due_at, a.max_attempts, c.status AS classroom_status, to_jsonb(q) ->> 'tipo' AS tipo,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id, to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.id = ${assignmentId} AND a.classroom_id = ${classroomId}
    LIMIT 1
  `) as TareaParaOtroIntento[]
  return tarea ?? null
}

const estadoCon = (t: TareaParaOtroIntento, intentos: number, ahora: Date) =>
  assignmentState(
    {
      opensAt: t.opens_at ? new Date(t.opens_at).toISOString() : null,
      dueAt: t.due_at ? new Date(t.due_at as string | Date).toISOString() : null,
      maxAttempts: t.max_attempts === null || t.max_attempts === undefined ? null : Number(t.max_attempts),
    },
    intentos,
    ahora,
    t.classroom_status,
  )

/** Un diagnóstico se rinde una vez; en un curso cerrado o antes de abrir no hay a quién darle otro intento. */
const admiteOtro = (t: TareaParaOtroIntento, ahora: Date) =>
  t.tipo !== 'diagnostico' && t.classroom_status === 'open' && !(t.opens_at && ahora < new Date(t.opens_at))

const vencio = (t: TareaParaOtroIntento, ahora: Date) => Boolean(t.due_at && ahora > new Date(t.due_at as string | Date))

export async function otroIntentoDeLaTarea(classroomId: number, assignmentId: number, ahora = new Date()): Promise<OtroIntento | null> {
  if (!(await tieneLa089())) return null
  const tarea = await leerTarea(classroomId, assignmentId)
  if (!tarea || !admiteOtro(tarea, ahora)) return null
  const dados = (await sql`SELECT user_id, cuantos, hasta FROM intentos_de_mas WHERE assignment_id = ${assignmentId}`) as { user_id: string; cuantos: number; hasta: Date | string | null }[]
  const porAlumno = new Map(dados.map((d) => [d.user_id, d]))
  const vencida = vencio(tarea, ahora)
  return {
    vencida,
    plazoPropio: (userId) => {
      const hasta = vencida ? porAlumno.get(userId)?.hasta : null
      return hasta && new Date(hasta) > ahora ? new Date(hasta).toISOString() : null
    },
    puedeRendir: (userId, intentos) => canStartAssignment(estadoCon(conLoDeMas(tarea, porAlumno.get(userId)), intentos, ahora)),
  }
}

/**
 * La tarea que el alumno está abriendo, con lo suyo solo si sin eso no la puede hacer: una abierta (lo de siempre) no suma ninguna
 * consulta. No sirve para mostrar cuántos intentos o qué fecha le tocan: para eso, `conIntentosDeMas`.
 */
export async function conIntentosDeMasSiHaceFalta<T extends Ventana & { opens_at?: unknown; classroom_status?: unknown }>(fila: T, userId: string, usados: number): Promise<T> {
  if (canStartAssignment(estadoCon(fila as unknown as TareaParaOtroIntento, usados, new Date()))) return fila
  const [suya] = await conIntentosDeMas([fila], userId)
  return suya
}

export type ResultadoDeOtroIntento = 'ok' | 'sin-migracion' | 'no-encontrada' | 'no-corresponde' | 'falta-hasta' | 'no-hace-falta'

/**
 * Le da a UN alumno del curso un intento más del que ya usó (y, si la tarea venció, hasta `hasta`). El permiso sobre el curso lo miró
 * la ruta. Dos clics seguidos dejan un solo intento de más: el número sale de los intentos usados, no de sumar uno.
 */
export async function darOtroIntento(classroomId: number, assignmentId: number, userId: string, hasta: Date | null, ahora = new Date()): Promise<ResultadoDeOtroIntento> {
  if (!(await tieneLa089())) return 'sin-migracion'
  const tarea = await leerTarea(classroomId, assignmentId)
  if (!tarea) return 'no-encontrada'
  if (!admiteOtro(tarea, ahora)) return 'no-corresponde'
  const [conLista] = await conDestinatarios([tarea])
  if (!visibleParaAlumno(destinatarioDeFila(conLista as unknown as Record<string, unknown>), userId)) return 'no-encontrada'
  const [alumno] = (await sql`
    SELECT (SELECT COUNT(*)::int FROM quiz_attempts q WHERE q.assignment_id = ${assignmentId} AND q.user_id = m.user_id) AS usados
    FROM classroom_members m WHERE m.classroom_id = ${classroomId} AND m.user_id = ${userId} AND m.status = 'active' LIMIT 1
  `) as { usados: number }[]
  if (!alumno) return 'no-encontrada'
  const [suya] = await conIntentosDeMas([tarea], userId)
  if (canStartAssignment(estadoCon(suya, Number(alumno.usados), ahora))) return 'no-hace-falta'
  if (vencio(suya, ahora) && !hasta) return 'falta-hasta'
  await sql`
    INSERT INTO intentos_de_mas (assignment_id, user_id, cuantos, hasta)
    SELECT a.id, ${userId},
           CASE WHEN a.max_attempts IS NULL THEN 0
                ELSE LEAST(50, GREATEST(0, (SELECT COUNT(*) FROM quiz_attempts q WHERE q.assignment_id = a.id AND q.user_id = ${userId}) + 1 - a.max_attempts)) END,
           ${hasta ? hasta.toISOString() : null}::timestamptz
    FROM classroom_assignments a WHERE a.id = ${assignmentId}
    ON CONFLICT (assignment_id, user_id) DO UPDATE
      SET cuantos = GREATEST(intentos_de_mas.cuantos, EXCLUDED.cuantos), hasta = COALESCE(EXCLUDED.hasta, intentos_de_mas.hasta), creado_el = NOW()
  `
  return 'ok'
}
