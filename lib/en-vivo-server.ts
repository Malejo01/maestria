import { sql } from '@/lib/db'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { tieneLa057 } from '@/lib/respuestas-reveladas-server'
import { preguntasGuardadas } from '@/lib/tarea-alumno-server'
import { pistasDeLaTarea } from '@/lib/pistas-en-tareas-server'
import { numerarPreguntas, type FilaEnVivo, type PreguntaNumerada, type ProgresoDeFila, type ReveladaDeFila } from '@/lib/en-vivo'
import { armarFilas } from '@/lib/en-vivo-filas'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * AO1 · Seguimiento en vivo, parte que toca la base.
 *
 * LA VÁLVULA: sin la 060 (`tieneLa060()` en falso) el alumno no manda ni
 * guarda nada y la vista en vivo se arma sólo con la 057: las tareas muestran
 * lo respondido, ✓/✗ y la respuesta; no hay «pregunta abierta» ni diagnóstico
 * en curso. Sin ninguna de las dos, todo anda como antes.
 */

let confirmada = false
let sinTablaDesde = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000

/** Si la 060 corrió. Recuerda el sí para siempre y el no unos 5 minutos; si la consulta falla, es «no». */
export async function tieneLa060(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`SELECT to_regclass('progreso_en_vivo') AS tabla`) as { tabla: string | null }[]
    confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined
    sinTablaDesde = confirmada ? 0 : ahora
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa060', error)
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa060(): void {
  confirmada = false
  sinTablaDesde = 0
}

// ── Límite de frecuencia del latido ──────────────────────────────────────────
// Un latido por pregunta abierta y por respuesta: 40 por minuto sobra para quien
// responde rápido, y frena a un cliente roto. Es por instancia (en memoria): no
// necesita ser exacto, sólo evitar que un bucle llene la tabla.
const VENTANA_MS = 60 * 1000
export const LATIDOS_POR_MINUTO = 40
const recientes = new Map<string, number[]>()

/** ¿Este alumno puede mandar un latido ahora? Si puede, lo cuenta. */
export function latidoPermitido(userId: string, ahora: number = Date.now()): boolean {
  const lista = (recientes.get(userId) ?? []).filter((t) => ahora - t < VENTANA_MS)
  if (lista.length >= LATIDOS_POR_MINUTO) {
    recientes.set(userId, lista)
    return false
  }
  lista.push(ahora)
  recientes.set(userId, lista)
  if (recientes.size > 5000) for (const [clave, tiempos] of recientes) if (tiempos.every((t) => ahora - t >= VENTANA_MS)) recientes.delete(clave)
  return true
}

export function olvidarLatidos(): void {
  recientes.clear()
}

// ── Escritura ────────────────────────────────────────────────────────────────

export interface Latido {
  userId: string
  assignmentId: number
  /** `intentos guardados + 1`, igual que en la 057. */
  intentoClave: number
  questionId: string
  /** `abre`: la pregunta se abrió. `responde`: contestó (con su selección). */
  evento: 'abre' | 'responde'
  respuesta?: unknown
}

/**
 * Guarda el latido. Abrir de nuevo una pregunta sin responder reinicia el «hace
 * cuánto»; una respondida conserva su primera respuesta (igual que la 057).
 */
export async function guardarLatido(l: Latido): Promise<void> {
  if (l.evento === 'abre') {
    await sql`
      INSERT INTO progreso_en_vivo (user_id, assignment_id, intento_clave, question_id)
      VALUES (${l.userId}, ${l.assignmentId}, ${l.intentoClave}, ${l.questionId})
      ON CONFLICT (user_id, assignment_id, intento_clave, question_id)
      DO UPDATE SET abierta_desde = NOW(), actualizada_el = NOW()
    `
    return
  }
  await sql`
    INSERT INTO progreso_en_vivo (user_id, assignment_id, intento_clave, question_id, respuesta, respondida)
    VALUES (${l.userId}, ${l.assignmentId}, ${l.intentoClave}, ${l.questionId}, ${JSON.stringify(l.respuesta ?? null)}::jsonb, TRUE)
    ON CONFLICT (user_id, assignment_id, intento_clave, question_id)
    DO UPDATE SET
      respuesta = CASE WHEN progreso_en_vivo.respondida THEN progreso_en_vivo.respuesta ELSE EXCLUDED.respuesta END,
      respondida = TRUE,
      actualizada_el = NOW()
  `
}

// ── Lectura (sólo para el docente dueño del grupo; quien llama lo verifica) ──

export interface EnVivoDeLaTarea {
  tipo: 'tarea' | 'diagnostico'
  /** Si la 060 corrió: sin ella no hay «pregunta abierta» ni diagnóstico en curso. */
  conProgreso: boolean
  preguntas: PreguntaNumerada[]
  alumnos: FilaEnVivo[]
}

const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString())

async function leerMiembrosDeLaTarea(classroomId: number, assignmentId: number) {
  return (await sql`
    SELECT m.user_id, m.display_name, COUNT(a.id)::int AS intentos
    FROM classroom_members m
    LEFT JOIN quiz_attempts a ON a.user_id = m.user_id AND a.assignment_id = ${assignmentId}
    WHERE m.classroom_id = ${classroomId} AND m.status = 'active' AND m.user_id <> (SELECT teacher_id FROM classrooms WHERE id = m.classroom_id)
    GROUP BY m.id, m.user_id, m.display_name
    ORDER BY m.display_name
  `) as { user_id: string; display_name: string; intentos: number }[]
}

async function leerReveladasDeLaTarea(assignmentId: number): Promise<ReveladaDeFila[]> {
  if (!(await tieneLa057())) return []
  const filas = (await sql`
    SELECT user_id, question_id, intento_clave, seleccion, is_correct, creado_el
    FROM respuestas_reveladas
    WHERE assignment_id = ${assignmentId}
  `) as { user_id: string; question_id: string; intento_clave: number; seleccion: unknown; is_correct: boolean | null; creado_el: unknown }[]
  return filas.map((f) => ({
    userId: f.user_id,
    questionId: f.question_id,
    intentoClave: Number(f.intento_clave),
    seleccion: f.seleccion,
    isCorrect: f.is_correct,
    creadoEl: iso(f.creado_el),
  }))
}

async function leerProgresoDeLaTarea(assignmentId: number): Promise<{ conProgreso: boolean; progreso: ProgresoDeFila[] }> {
  const conProgreso = await tieneLa060()
  if (!conProgreso) return { conProgreso, progreso: [] }
  const filas = (await sql`
    SELECT user_id, question_id, intento_clave, respuesta, respondida, abierta_desde, actualizada_el
    FROM progreso_en_vivo
    WHERE assignment_id = ${assignmentId}
  `) as { user_id: string; question_id: string; intento_clave: number; respuesta: unknown; respondida: boolean; abierta_desde: unknown; actualizada_el: unknown }[]
  return {
    conProgreso,
    progreso: filas.map((f) => ({
      userId: f.user_id,
      questionId: f.question_id,
      intentoClave: Number(f.intento_clave),
      respuesta: f.respuesta,
      respondida: Boolean(f.respondida),
      abiertaDesde: iso(f.abierta_desde),
      actualizadaEl: iso(f.actualizada_el),
    })),
  }
}

/**
 * La docente mira «en vivo» y la pantalla pregunta cada 10 s: el cuestionario (~20 KB) casi nunca cambia mientras rinden. Se trae una
 * vez y, después, sólo su huella: si cambió (editó una pregunta), se vuelve a leer.
 */
const cuestionarios = new Map<number, { huella: string; preguntas: ReturnType<typeof preguntasGuardadas> }>()
const CUESTIONARIOS_RECORDADOS = 50

async function preguntasDelCuestionario(quizId: number, huella: string): Promise<ReturnType<typeof preguntasGuardadas>> {
  const recordado = cuestionarios.get(quizId)
  if (recordado?.huella === huella) return recordado.preguntas
  // La huella sale de la misma lectura: si lo editaron entre una consulta y otra, no queda guardado con la anterior.
  const [fila] = (await sql`SELECT questions, md5(questions::text) AS huella FROM teacher_quizzes WHERE id = ${quizId}`) as { questions: unknown; huella: string }[]
  const preguntas = preguntasGuardadas(fila?.questions)
  if (fila) {
    if (cuestionarios.size >= CUESTIONARIOS_RECORDADOS) cuestionarios.delete(cuestionarios.keys().next().value!)
    cuestionarios.set(quizId, { huella: fila.huella, preguntas })
  }
  return preguntas
}

/** Para los tests. */
export function olvidarCuestionarios(): void {
  cuestionarios.clear()
}

/** `null` si la tarea no es de ese grupo. */
export async function leerEnVivo(classroomId: number, assignmentId: number): Promise<EnVivoDeLaTarea | null> {
  const tareas = (await sql`
    SELECT a.id, q.id AS quiz_id, md5(q.questions::text) AS huella,
           to_jsonb(q) ->> 'tipo'               AS tipo,
           to_jsonb(a) ->> 'solo_user_id'       AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.id = ${assignmentId} AND a.classroom_id = ${classroomId}
    LIMIT 1
  `) as Record<string, unknown>[]
  if (!tareas[0]) return null
  const [tarea] = await conDestinatarios([tareas[0]])
  const destinatario = destinatarioDeFila(tarea)
  const tipo = tarea.tipo === 'diagnostico' ? 'diagnostico' : 'tarea'

  // LS313 · P2: lo que sigue sólo depende de la tarea y del grupo, no una de otra: sale junto. Las válvulas
  // (057, 060, 063) se preguntan dentro de cada lectura: si una falta, esa lectura queda vacía como antes.
  const [preguntas, miembros, reveladas, { conProgreso, progreso }, pistas] = await Promise.all([
    preguntasDelCuestionario(Number(tarea.quiz_id), String(tarea.huella)),
    leerMiembrosDeLaTarea(classroomId, assignmentId),
    tipo === 'tarea' ? leerReveladasDeLaTarea(assignmentId) : Promise.resolve<ReveladaDeFila[]>([]),
    leerProgresoDeLaTarea(assignmentId),
    // AS3: las pistas pedidas (sin la 063, nada).
    pistasDeLaTarea(assignmentId),
  ])
  const alumnos = miembros.filter((m) => visibleParaAlumno(destinatario, m.user_id)).map((m) => ({ userId: m.user_id, nombre: m.display_name, intentosGuardados: Number(m.intentos) }))

  return {
    tipo,
    conProgreso,
    preguntas: numerarPreguntas(preguntas),
    alumnos: armarFilas({ preguntas, tipo, alumnos, reveladas, progreso, pistas, ahora: Date.now() }),
  }
}
