import { crearTareaParaAlumnos } from '@/lib/destinatarios-server'
import { quedaAfuera } from '@/lib/fuera-del-cupo'
import type { RepartoDelGrupo } from '@/lib/fuera-del-cupo-server'
import { sql } from '@/lib/db'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { tipoPorTitulo } from '@/lib/diagnostico-alumnos'
import { preguntasAEvitar } from '@/lib/valoraciones-server'
import { etiquetaDeMateriaDe } from '@/lib/etiqueta-materia-server'
import { invitacionDe } from '@/lib/alumnos-docente'
import { leerInvitaciones, leerMiembros } from '@/lib/alumnos-docente-server'
import { fichaDesdeFila } from '@/lib/fichas'
import { faltaLa027, perfilSinRomper, type Destino } from '@/lib/fichas-server'
import { pedagogyProfileToContext, normalizeUnits } from '@/lib/teacher-programs'
import type { CuestionarioPlaneado, ModoDiagnostico } from '@/lib/diagnostico'
import type { QuizRequestParams } from '@/lib/quiz-generation'
import type { PedagogyProfile, ProgramUnit, QuestionType } from '@/lib/types'
import { avisarFalloDeValvula, recordarElSi } from '@/lib/valvula-de-migracion'

/**
 * El diagnóstico inicial en el servidor (J4): de qué grupo, crearlo, y armar
 * cada cuestionario. El reparto de preguntas es lib/diagnostico.ts.
 *
 * Un diagnóstico vive en un GRUPO: una fila de `diagnosticos` y N
 * `teacher_quizzes` con tipo = 'diagnostico', cada uno asignado con un intento.
 *
 * L0: el que se arma desde la ficha de un alumno (o de una invitación) es SÓLO
 * para esa persona: `diagnosticos.user_id`/`invitation_id` y, en cada
 * asignación, `solo_user_id`/`solo_invitacion_id`. El grupo entero de un
 * profesorado no ve el diagnóstico de un alumno particular que comparte la
 * materia. Con destinatario null es del grupo (L4). Sin la 028 no se puede
 * guardar un destinatario: el individual responde 409 (lo decide la ruta).
 *
 * LA VÁLVULA: sin las tablas de la 027, `estadoDelDiagnostico` dice
 * `disponible: false` y la ficha no ofrece "Armar diagnóstico".
 */

type Fila = Record<string, unknown>

export interface GrupoDelDiagnostico {
  classroomId: number
  materiaId: number
  materia: string
  /** K6: "Matemática · 3.º Sec." si el docente tiene otra materia que se llama igual. Sólo para mostrar. */
  etiqueta: string
  unidades: ProgramUnit[]
  nivel: string | null
  grado: string | null
  carrera: string
  pedagogia: string
}

/**
 * El grupo de un alumno para armarle el diagnóstico: el de la materia que dice
 * su ficha si está en ese grupo; si no, el primero. Para una invitación, su
 * grupo.
 */
export async function grupoDe(teacherId: string, destino: Destino, materiaDeLaFicha: number | null): Promise<GrupoDelDiagnostico | null> {
  let candidatos: { grupoId: number; materiaId: number }[]
  if ('invitacionId' in destino) {
    const invitacion = (await leerInvitaciones(teacherId)).find((i) => i.id === destino.invitacionId)
    candidatos = invitacion ? [{ grupoId: invitacion.grupoId, materiaId: invitacion.materiaId }] : []
  } else {
    candidatos = (await leerMiembros(teacherId, null, destino.userId))
      .map((m) => ({ grupoId: m.grupoId, materiaId: m.materiaId }))
  }
  const elegido = candidatos.find((c) => c.materiaId === materiaDeLaFicha) ?? candidatos[0]
  if (!elegido) return null

  return cargarGrupo(teacherId, elegido.grupoId, elegido.materiaId)
}

/** Los temas que le cuestan, de la ficha (propia o de su invitación), si es de esa materia. */
export async function temasDificilesDe(teacherId: string, destino: Destino): Promise<{ temas: string[]; materiaId: number | null }> {
  try {
    let filas: Fila[] = []
    if ('userId' in destino) {
      filas = (await sql`SELECT * FROM fichas_alumno WHERE teacher_id = ${teacherId} AND user_id = ${destino.userId} LIMIT 1`) as Fila[]
      if (!filas[0]) {
        const membresias = await leerMiembros(teacherId, null, destino.userId)
        const suya = invitacionDe(membresias, await leerInvitaciones(teacherId))
        if (suya) {
          filas = (await sql`SELECT * FROM fichas_alumno WHERE teacher_id = ${teacherId} AND invitation_id = ${suya.id} LIMIT 1`) as Fila[]
        }
      }
    } else {
      filas = (await sql`SELECT * FROM fichas_alumno WHERE teacher_id = ${teacherId} AND invitation_id = ${destino.invitacionId} LIMIT 1`) as Fila[]
    }
    const ficha = filas[0] ? fichaDesdeFila(filas[0]) : null
    return { temas: ficha?.temasDificiles ?? [], materiaId: ficha?.materiaId ?? null }
  } catch (error) {
    if (faltaLa027(error)) return { temas: [], materiaId: null }
    throw error
  }
}

/** ¿Están las tablas del diagnóstico? (la 027) Solo se recuerda el sí (EQB7.2). */
export const diagnosticoDisponible = recordarElSi(async () => {
  try {
    await sql`SELECT 1 FROM diagnosticos LIMIT 0`
    await sql`SELECT tipo, diagnostico_id, unidad_id FROM teacher_quizzes LIMIT 0`
    return true
  } catch (error) {
    if (faltaLa027(error)) return false
    throw error
  }
})

/** A quién va un diagnóstico: un alumno, una invitación, o (null) el grupo entero. */
export type DestinatarioDiagnostico = Destino | null

/**
 * Crea la fila del diagnóstico. Con destinatario, necesita la 028: la ruta
 * mira antes `destinatarioDisponible()` y responde 409 si falta.
 */
export async function crearDiagnostico(params: {
  teacherId: string
  classroomId: number
  materiaId: number
  modo: ModoDiagnostico
  destinatario: DestinatarioDiagnostico
}): Promise<number> {
  const { teacherId, classroomId, materiaId, modo, destinatario } = params
  const filas = (destinatario === null
    ? await sql`
        INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo)
        VALUES (${teacherId}, ${classroomId}, ${materiaId}, ${modo})
        RETURNING id
      `
    : await sql`
        INSERT INTO diagnosticos (teacher_id, classroom_id, teacher_program_id, modo, user_id, invitation_id)
        VALUES (${teacherId}, ${classroomId}, ${materiaId}, ${modo},
                ${'userId' in destinatario ? destinatario.userId : null},
                ${'invitacionId' in destinatario ? destinatario.invitacionId : null})
        RETURNING id
      `) as Fila[]
  return Number(filas[0].id)
}

export interface DiagnosticoGuardado {
  id: number
  classroomId: number
  materiaId: number
  modo: ModoDiagnostico
  /** L0: null si es del grupo (o si falta la 028, que es lo mismo que hasta ahora). */
  destinatario: DestinatarioDiagnostico
}

/** El destinatario de una fila de `diagnosticos` leída con to_jsonb (sin la 028, las claves no están). */
export function destinatarioDeDiagnostico(fila: Fila): DestinatarioDiagnostico {
  if (typeof fila.user_id === 'string' && fila.user_id !== '') return { userId: fila.user_id }
  if (fila.invitation_id !== null && fila.invitation_id !== undefined && fila.invitation_id !== '') {
    return { invitacionId: Number(fila.invitation_id) }
  }
  return null
}

/** La fila del diagnóstico, si es de ese docente. */
export async function leerDiagnostico(teacherId: string, diagnosticoId: number): Promise<DiagnosticoGuardado | null> {
  const filas = (await sql`
    SELECT id, classroom_id, teacher_program_id, modo,
           to_jsonb(d) ->> 'user_id' AS user_id, to_jsonb(d) ->> 'invitation_id' AS invitation_id
    FROM diagnosticos d
    WHERE id = ${diagnosticoId} AND teacher_id = ${teacherId} LIMIT 1
  `) as Fila[]
  const fila = filas[0]
  if (!fila) return null
  return {
    id: Number(fila.id),
    classroomId: Number(fila.classroom_id),
    materiaId: Number(fila.teacher_program_id),
    modo: fila.modo === 'integral' ? 'integral' : 'por_unidad',
    destinatario: destinatarioDeDiagnostico(fila),
  }
}

/** Sobre todo opción múltiple y numérica: se corrigen solas y los distractores son errores típicos. */
export const TIPOS_DIAGNOSTICO: QuestionType[] = ['multiple_choice', 'numeric']

/**
 * Lo que el diagnóstico le dice a la IA, además del prompt de siempre: cuántas
 * preguntas de cada tema, dificultad pareja, sin pistas, distractores con los
 * errores típicos. Va como preferencia del docente (pedagogyContext).
 */
export function notaDeDiagnostico(cuestionario: CuestionarioPlaneado): string {
  const reparto = cuestionario.temas.map((t) => `- ${t.nombre}: ${t.preguntas} ${t.preguntas === 1 ? 'pregunta' : 'preguntas'}`).join('\n')
  return `ESTE CUESTIONARIO ES UN DIAGNÓSTICO INICIAL, no una práctica.
Sirve para saber dónde está el alumno antes de empezar las clases, no para enseñarle.
- Repartí las preguntas EXACTAMENTE así, una o dos por tema, sin saltear ninguno:
${reparto}
- Cada pregunta lleva en "topic" el tema que evalúa, con el nombre tal cual figura arriba.
- Dificultad intermedia y PAREJA en todo el cuestionario: ni regalos ni trampas.
- Sin pistas en el enunciado: nada de "recordá que…", ni la fórmula dada, ni el primer paso hecho.
- Los distractores son los errores típicos de ese tema: son lo que diagnostica.`
}

/** Los parámetros de generación de un cuestionario del diagnóstico. */
export async function parametrosDeGeneracion(
  teacherId: string,
  grupo: Pick<GrupoDelDiagnostico, 'materia' | 'unidades' | 'nivel' | 'grado' | 'carrera' | 'pedagogia' | 'materiaId'>,
  cuestionario: CuestionarioPlaneado,
): Promise<QuizRequestParams> {
  return {
    subject: grupo.materia,
    subjectUnits: grupo.unidades,
    topics: cuestionario.temas.map((t) => ({ id: t.id, name: t.nombre })),
    mode: 'practico',
    previousQuestions: [],
    pedagogyContext: [grupo.pedagogia, notaDeDiagnostico(cuestionario)].filter(Boolean).join('\n\n'),
    questionCount: cuestionario.total,
    nivel: grupo.nivel ?? undefined,
    grado: grupo.grado ?? undefined,
    carrera: grupo.carrera,
    difficulty: 'intermedio',
    explicitQuestionTypes: TIPOS_DIAGNOSTICO,
    // Ronda T · A4: el área y el carácter de las unidades salen del programa;
    // los tipos del diagnóstico son un valor del código, no una elección: en
    // lo conceptual no habilitan la numérica.
    teacherProgramId: grupo.materiaId,
    tiposPorDefecto: true,
    perfilAlumnos: await perfilSinRomper(teacherId, grupo.materiaId),
    // O8: "Evitá esto", con los pulgares abajo de esta materia.
    evitar: await preguntasAEvitar(grupo.materiaId),
  }
}

/**
 * El título de cada cuestionario: "Diagnóstico · Unidad II · Ecuaciones" o
 * "Diagnóstico integral · Matemática". L4: con un título propio del docente
 * ("Práctica parcial"), "Práctica parcial · Unidad III" o "Práctica parcial ·
 * Matemática".
 */
export function tituloDeCuestionario(materia: string, cuestionario: CuestionarioPlaneado, propio?: string): string {
  const base = propio?.trim()
  if (base) return cuestionario.unidadId ? `${base} · ${cuestionario.titulo}` : `${base} · ${materia}`
  return cuestionario.unidadId ? `Diagnóstico · ${cuestionario.titulo}` : `Diagnóstico integral · ${materia}`
}

let con062 = false
/** AQ5 · ¿Está la columna `teacher_quizzes.variante` (062)? Sólo se recuerda el sí. */
export async function tieneLa062(): Promise<boolean> {
  if (con062) return true
  try {
    await sql`SELECT variante FROM teacher_quizzes LIMIT 0`
    con062 = true
  } catch (error) {
    avisarFalloDeValvula('tieneLa062', error)
    return false
  }
  return true
}

/**
 * AD1: guarda el cuestionario generado como `teacher_quizzes` tipo diagnóstico
 * SIN asignarlo. Queda `pending_share`: es el mismo estado de «Compartir» sin
 * revisar (AC2), así que aparece como «Sin aprobar» y nada le llega al alumno
 * hasta que la docente lo aprueba en «Revisá y aprobá» (`aprobarYAsignar`).
 * Devuelve el id del cuestionario.
 */
export async function guardarParaAprobar(params: {
  teacherId: string
  diagnostico: DiagnosticoGuardado
  materia: string
  /** K6: la etiqueta de la materia, para el título ("Diagnóstico integral · Matemática · 3.º Sec."). */
  etiqueta?: string
  cuestionario: CuestionarioPlaneado
  preguntas: unknown[]
  /** L4: el título que eligió el docente antes de generar. */
  titulo?: string
}): Promise<number> {
  const { teacherId, diagnostico, materia, etiqueta, cuestionario, preguntas, titulo } = params
  // AQ5: con la 062 se guarda la variante con la misma regla del título (la del relleno); sin ella se sigue leyendo del título.
  if (await tieneLa062()) {
    const variante = tipoPorTitulo([tituloDeCuestionario(etiqueta ?? materia, cuestionario, titulo)])
    const conVariante = (await sql`
      INSERT INTO teacher_quizzes (
        user_id, teacher_program_id, title, subject_name, mode, status, selected_topics,
        question_count, questions, pedagogy_context, tipo, diagnostico_id, unidad_id, variante, created_at, updated_at
      ) VALUES (
        ${teacherId}, ${diagnostico.materiaId}, ${tituloDeCuestionario(etiqueta ?? materia, cuestionario, titulo)}, ${materia}, 'practico', 'pending_share',
        ${JSON.stringify(cuestionario.temas.map((t) => ({ id: t.id, name: t.nombre })))}, ${preguntas.length}, ${JSON.stringify(preguntas)}, NULL,
        'diagnostico', ${diagnostico.id}, ${cuestionario.unidadId}, ${variante}, NOW(), NOW()
      )
      RETURNING id
    `) as { id: number | string }[]
    return Number(conVariante[0].id)
  }
  const temas = cuestionario.temas.map((t) => ({ id: t.id, name: t.nombre }))
  const filas = (await sql`
    INSERT INTO teacher_quizzes (
      user_id, teacher_program_id, title, subject_name, mode, status, selected_topics,
      question_count, questions, pedagogy_context, tipo, diagnostico_id, unidad_id, created_at, updated_at
    ) VALUES (
      ${teacherId}, ${diagnostico.materiaId}, ${tituloDeCuestionario(etiqueta ?? materia, cuestionario, titulo)}, ${materia}, 'practico', 'pending_share',
      ${JSON.stringify(temas)}, ${preguntas.length}, ${JSON.stringify(preguntas)}, NULL,
      'diagnostico', ${diagnostico.id}, ${cuestionario.unidadId}, NOW(), NOW()
    )
    RETURNING id
  `) as Fila[]
  return Number(filas[0].id)
}

export type ResultadoDeAprobar = 'asignado' | 'ya_asignado' | 'no_es_tuyo' | 'sin_aprobar' | 'fuera_del_cupo'

/**
 * AD1: la asignación, recién cuando la docente aprobó. Pide que el
 * cuestionario sea de ese diagnóstico y de ese docente, y que ya no esté
 * `pending_share` (la aprobación la guarda `TeacherQuizReview` al aprobar:
 * acá se vuelve a comprobar, no se confía en el cliente). Es idempotente: una
 * segunda llamada no duplica la asignación. Con un intento, al grupo o sólo al
 * destinatario del diagnóstico (L0).
 *
 * Si el diagnóstico ya se cerró (todo lo asignado venció), el que se aprueba
 * tarde nace cerrado: cerrar no se deshace por aprobar otro cuestionario.
 */
export async function aprobarYAsignar(params: {
  teacherId: string
  diagnostico: DiagnosticoGuardado
  quizId: number
  /** L59 (O3): quiénes del grupo quedan fuera del cupo y quiénes sí reciben. */
  fuera?: RepartoDelGrupo | null
}): Promise<ResultadoDeAprobar> {
  const { teacherId, diagnostico, quizId, fuera } = params
  const quiz = (await sql`
    SELECT status FROM teacher_quizzes
    WHERE id = ${quizId} AND user_id = ${teacherId} AND diagnostico_id = ${diagnostico.id} AND tipo = 'diagnostico'
    LIMIT 1
  `) as Fila[]
  if (!quiz[0]) return 'no_es_tuyo'
  // Sólo un cuestionario aprobado (`saved`) se asigna: cualquier otro estado es «sin aprobar».
  if (quiz[0].status !== 'saved') return 'sin_aprobar'

  const ya = (await sql`
    SELECT 1 FROM classroom_assignments WHERE classroom_id = ${diagnostico.classroomId} AND teacher_quiz_id = ${quizId} LIMIT 1
  `) as Fila[]
  if (ya[0]) return 'ya_asignado'

  const hermanas = (await sql`
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE a.due_at IS NOT NULL AND a.due_at <= NOW())::int AS vencidas
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.classroom_id = ${diagnostico.classroomId} AND q.diagnostico_id = ${diagnostico.id}
  `) as Fila[]
  const cerrado = Number(hermanas[0]?.total ?? 0) > 0 && Number(hermanas[0]?.vencidas) === Number(hermanas[0]?.total)

  const destinatario = diagnostico.destinatario
  if (fuera) {
    if (destinatario ? quedaAfuera(fuera, destinatario) : fuera.adentro.length === 0) return 'fuera_del_cupo'
    if (!destinatario) {
      // Para la lista de los que tienen cupo (052), con lo mismo que abajo: un intento, cerrado si ya se cerró.
      const lista = await crearTareaParaAlumnos(
        teacherId,
        diagnostico.classroomId,
        { teacherQuizId: quizId, dueAt: cerrado ? new Date() : null, maxAttempts: 1 },
        fuera.adentro,
      )
      if (lista.ok) return 'asignado'
      if (lista.motivo === 'yaAsignada') return 'ya_asignado'
      throw new Error(`No se pudo asignar el diagnóstico: ${lista.motivo}`)
    }
  }

  // UNIQUE (classroom_id, teacher_quiz_id): dos «Aprobar» a la vez no duplican ni dan 500.
  const creada = (await sql`
    INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, opens_at, due_at, max_attempts,
                                       solo_user_id, solo_invitacion_id, created_at, updated_at)
    VALUES (${diagnostico.classroomId}, ${quizId}, NULL, ${cerrado ? new Date().toISOString() : null}, 1,
            ${destinatario && 'userId' in destinatario ? destinatario.userId : null},
            ${destinatario && 'invitacionId' in destinatario ? destinatario.invitacionId : null}, NOW(), NOW())
    ON CONFLICT (classroom_id, teacher_quiz_id) DO NOTHING
    RETURNING id
  `) as Fila[]
  if (creada[0]) marcarHitoDespues(teacherId, 'primera_tarea', { deGrupo: diagnostico.classroomId }) // AW1
  return creada[0] ? 'asignado' : 'ya_asignado'
}

/**
 * AD1: «Cerrar diagnóstico». Pone la fecha límite en este momento en cada
 * asignación del diagnóstico que siga abierta: desde ahí el estado es `vencida`
 * y nadie puede rendirlo (lo mismo que cuando la fecha límite pasa sola). No
 * borra nada: los intentos y el reporte quedan. Devuelve cuántas cerró.
 */
export async function cerrarDiagnostico(teacherId: string, diagnostico: DiagnosticoGuardado): Promise<number> {
  const filas = (await sql`
    UPDATE classroom_assignments a
       SET due_at = NOW(),
           opens_at = CASE WHEN a.opens_at > NOW() THEN NULL ELSE a.opens_at END,
           updated_at = NOW()
      FROM teacher_quizzes q
     WHERE q.id = a.teacher_quiz_id
       AND q.diagnostico_id = ${diagnostico.id}
       AND q.user_id = ${teacherId}
       AND a.classroom_id = ${diagnostico.classroomId}
       AND (a.due_at IS NULL OR a.due_at > NOW())
    RETURNING a.id
  `) as Fila[]
  return filas.length
}

export interface CuestionarioDeDiagnostico {
  id: number
  titulo: string
  unidadId: string | null
  preguntas: number
}

export interface DiagnosticoListado {
  id: number
  modo: ModoDiagnostico
  creadoEl: string
  cuestionarios: CuestionarioDeDiagnostico[]
}

/** El grupo (con su materia) de un diagnóstico ya creado. */
export function grupoDelDiagnostico(teacherId: string, diagnostico: DiagnosticoGuardado): Promise<GrupoDelDiagnostico | null> {
  return cargarGrupo(teacherId, diagnostico.classroomId, diagnostico.materiaId)
}

export async function cargarGrupo(teacherId: string, classroomId: number, materiaId: number): Promise<GrupoDelDiagnostico | null> {
  const filas = (await sql`
    SELECT id, subject_name, units, nivel, grado, pedagogy_profile
    FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${teacherId} LIMIT 1
  `) as Fila[]
  const programa = filas[0]
  if (!programa) return null
  const perfil = (programa.pedagogy_profile ?? {}) as PedagogyProfile
  return {
    classroomId,
    materiaId,
    materia: String(programa.subject_name),
    etiqueta: await etiquetaDeMateriaDe(teacherId, materiaId, String(programa.subject_name)),
    unidades: normalizeUnits(programa.units),
    nivel: typeof programa.nivel === 'string' ? programa.nivel : null,
    grado: typeof programa.grado === 'string' ? programa.grado : null,
    carrera: typeof perfil?.degree === 'string' ? perfil.degree : '',
    pedagogia: pedagogyProfileToContext(perfil),
  }
}
