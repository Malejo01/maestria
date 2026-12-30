import { buscadorDeUnidad } from '@/lib/diagnostico-unidad'
import { sql } from '@/lib/db'
import { getOwnedClassroom } from '@/lib/classrooms-server'
import { cargarGrupo, type GrupoDelDiagnostico } from '@/lib/diagnostico-server'
import { destinatarioDisponible } from '@/lib/destinatario-server'
import {
  marcasDeLaApp,
  preguntasDelCuestionario,
  resultadoPorTema,
  sumarPorGrupo,
  type ResultadoDeTema,
  type TemaDelGrupo,
} from '@/lib/diagnostico-resultados'
import {
  estadoDeCuestionario,
  estadoDeDiagnostico,
  resultadosPorAlumno,
  type AlumnoDelGrupo,
  type EstadoDeCuestionario,
  type EstadoDeDiagnostico,
  type ResultadoDeAlumno,
  type TemaDelDiagnostico,
} from '@/lib/diagnostico-alumnos'
import type { ModoDiagnostico } from '@/lib/diagnostico'

/**
 * L4: el diagnóstico (o la práctica) de un GRUPO entero: destinatario NULL,
 * asignado al grupo. Armarlo es el mismo `ArmarDiagnostico` con destino
 * `{ grupo }`; esto es el lado del servidor: de qué grupo, y el seguimiento
 * (cuántos lo hicieron y la lectura por tema sumada por grupo).
 */

type Fila = Record<string, unknown>

/** El grupo con su materia, sólo si es de ese docente. */
export async function grupoPropio(teacherId: string, classroomId: number): Promise<GrupoDelDiagnostico | null> {
  const aula = await getOwnedClassroom(classroomId, teacherId)
  if (!aula) return null
  return cargarGrupo(teacherId, classroomId, Number(aula.teacher_program_id))
}

export interface CuestionarioDelGrupo {
  id: number
  titulo: string
  /** AQ5 · `variante` guardada (062); null sin la migración o en filas viejas. */
  variante: string | null
  preguntas: number
  /** Alumnos que lo hicieron (al menos un intento en la app). */
  hicieron: number
  /** Alumnos activos del grupo. */
  total: number
  /** AD1: por aprobar (todavía no le llega a nadie), abierto o cerrado. */
  estado: EstadoDeCuestionario
}

export interface DiagnosticoDelGrupo {
  id: number
  modo: ModoDiagnostico
  creadoEl: string
  cuestionarios: CuestionarioDelGrupo[]
  temas: TemaDelGrupo[]
  /** AD1: por aprobar, abierto o cerrado (a mano o por la fecha límite). */
  estado: EstadoDeDiagnostico
  /** AD1: alumno por alumno, y quién no lo rindió. */
  alumnos: ResultadoDeAlumno[]
  rindieron: number
  noRindieron: number
}

/**
 * Los diagnósticos y prácticas del grupo (los individuales no: esos van en la
 * ficha de cada alumno, L0), con el seguimiento. Sin la 028 no hay forma de
 * distinguirlos y se muestran todos los del grupo, como antes.
 */
export async function leerSeguimientoDelGrupo(teacherId: string, grupo: GrupoDelDiagnostico): Promise<DiagnosticoDelGrupo[]> {
  const conDestinatario = await destinatarioDisponible()
  const todos = (await sql`
    SELECT id, modo, created_at,
           to_jsonb(d) ->> 'user_id' AS user_id, to_jsonb(d) ->> 'invitation_id' AS invitation_id
    FROM diagnosticos d
    WHERE teacher_id = ${teacherId} AND classroom_id = ${grupo.classroomId}
    ORDER BY created_at DESC, id DESC
  `) as Fila[]
  const diagnosticos = conDestinatario ? todos.filter((d) => !d.user_id && !d.invitation_id) : todos
  if (diagnosticos.length === 0) return []
  const ids = diagnosticos.map((d) => Number(d.id))

  const [cuestionarios, miembros] = await Promise.all([
    sql`
      SELECT q.id, q.title, to_jsonb(q) ->> 'variante' AS variante,
             COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p -> 'id', 'topic', p -> 'topic', 'topicName', p -> 'topicName') ORDER BY n)
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END) WITH ORDINALITY AS e(p, n)), '[]'::jsonb) AS questions,
             q.selected_topics, q.diagnostico_id, a.id AS assignment_id, a.due_at
      FROM teacher_quizzes q
      LEFT JOIN classroom_assignments a ON a.teacher_quiz_id = q.id AND a.classroom_id = ${grupo.classroomId}
      WHERE q.diagnostico_id = ANY(${ids}) AND q.user_id = ${teacherId}
      ORDER BY q.id ASC
    ` as unknown as Promise<Fila[]>,
    sql`
      SELECT m.user_id, m.display_name, COALESCE(u.is_guest, false) AS is_guest
      FROM classroom_members m
      JOIN users u ON u.id = m.user_id
      WHERE m.classroom_id = ${grupo.classroomId} AND m.status = 'active' AND m.user_id <> ${teacherId}
      ORDER BY m.joined_at ASC, m.id ASC
    ` as unknown as Promise<Fila[]>,
  ])
  const total = miembros.length
  // AD1: los invitados (sin cuenta) son miembros como cualquiera y cuentan igual.
  const alumnosDelGrupo: AlumnoDelGrupo[] = miembros.map((m) => ({
    userId: String(m.user_id),
    nombre: String(m.display_name ?? '').trim() || 'Alumno/a',
    invitado: Boolean(m.is_guest),
  }))
  const ahora = new Date()
  const asignaciones = cuestionarios.map((q) => q.assignment_id).filter((a) => a !== null && a !== undefined).map(Number)

  // El último intento de cada alumno en cada asignación.
  const intentos = asignaciones.length
    ? ((await sql`
        SELECT DISTINCT ON (assignment_id, user_id) id, assignment_id, user_id
        FROM quiz_attempts
        WHERE assignment_id = ANY(${asignaciones})
        ORDER BY assignment_id, user_id, completed_at DESC
      `) as Fila[])
    : []
  const intentoIds = intentos.map((i) => Number(i.id))
  const respuestas = intentoIds.length
    ? ((await sql`
        SELECT quiz_attempt_id, question_index, question_id, is_correct
        FROM quiz_answers WHERE quiz_attempt_id = ANY(${intentoIds})
      `) as Fila[])
    : []

  const unidadDeTema = buscadorDeUnidad(grupo.unidades)

  return diagnosticos
    .map((d) => {
      const propios = cuestionarios.filter((q) => Number(q.diagnostico_id) === Number(d.id))
      // Por alumno, lo que resultó en cada tema de todos los cuestionarios del diagnóstico.
      const porAlumno = new Map<string, ResultadoDeTema[]>()
      const temasDelDiagnostico: TemaDelDiagnostico[] = []
      const lista: CuestionarioDelGrupo[] = propios.map((q) => {
        const temasDelQuiz = (Array.isArray(q.selected_topics) ? q.selected_topics : []) as { id: string; name: string }[]
        const preguntas = preguntasDelCuestionario(Array.isArray(q.questions) ? q.questions : [], temasDelQuiz)
        // Sólo cuentan los temas de lo ya asignado: lo que está por aprobar nadie lo pudo rendir.
        if (q.assignment_id !== null && q.assignment_id !== undefined) {
          for (const p of preguntas) {
            temasDelDiagnostico.push({ temaId: p.temaId, nombre: p.temaNombre, unidadId: unidadDeTema(p.temaId) })
          }
        }
        const deEsta = intentos.filter((i) => Number(i.assignment_id) === Number(q.assignment_id))
        for (const intento of deEsta) {
          const marcas = marcasDeLaApp(
            preguntas,
            respuestas
              .filter((r) => Number(r.quiz_attempt_id) === Number(intento.id))
              .map((r) => ({
                questionId: String(r.question_id ?? ''),
                questionIndex: Number(r.question_index),
                isCorrect: r.is_correct === null ? null : Boolean(r.is_correct),
              })),
          )
          const userId = String(intento.user_id)
          porAlumno.set(userId, [...(porAlumno.get(userId) ?? []), ...resultadoPorTema(preguntas, marcas, unidadDeTema)])
        }
        const estado = estadoDeCuestionario({ asignado: q.assignment_id !== null && q.assignment_id !== undefined, venceEl: (q.due_at as string | null) ?? null }, ahora)
        return { id: Number(q.id), titulo: String(q.title), variante: q.variante === null || q.variante === undefined ? null : String(q.variante), preguntas: preguntas.length, hicieron: deEsta.length, total, estado }
      })
      const reporte = resultadosPorAlumno(alumnosDelGrupo, temasDelDiagnostico, porAlumno)
      return {
        id: Number(d.id),
        modo: (d.modo === 'integral' ? 'integral' : 'por_unidad') as ModoDiagnostico,
        creadoEl: new Date(d.created_at as string).toISOString(),
        cuestionarios: lista,
        temas: sumarPorGrupo([...porAlumno.values()]),
        estado: estadoDeDiagnostico(lista.map((c) => c.estado)),
        alumnos: reporte.alumnos,
        rindieron: reporte.rindieron,
        noRindieron: reporte.noRindieron,
      }
    })
    .filter((d) => d.cuestionarios.length > 0)
}
