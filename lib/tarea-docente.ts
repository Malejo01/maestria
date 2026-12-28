import { esBorrador } from '@/lib/borrador-docente'
import type { EntregasDelCurso } from '@/lib/entregas-por-curso'
import { fechaYHoraNumAR } from '@/lib/fecha-ar'
import { MIS_TAREAS, type Vocabulario } from '@/lib/textos'
import type { QuizConfig, TeacherQuiz } from '@/lib/types'

/**
 * LS16 · Los temas de una tarea, sólo los que tienen nombre (texto no vacío). `selected_topics` es JSONB y alguna fila
 * trae temas sin `name`: sin esto, cada `.map((t) => t.name)` de la pantalla llevaba un `undefined` y rompía con `.trim()`.
 *
 * La lista que devuelve es para MOSTRAR y armar (es una copia normalizada, con objetos nuevos): la fuente de verdad es
 * el JSONB de la fila, que esta función no corrige.
 */
export function temasConNombre(crudos: unknown): TeacherQuiz['selectedTopics'] {
  if (!Array.isArray(crudos)) return []
  const salida: TeacherQuiz['selectedTopics'] = []
  for (const t of crudos) {
    // Filas viejas o sembradas a mano guardaron el tema como texto suelto: es el nombre.
    if (typeof t === 'string') {
      if (t.trim()) salida.push({ id: t, name: t })
    } else if (typeof t === 'object' && t !== null) {
      const { id, name, delBancoSinElegir } = t as { id?: unknown; name?: unknown; delBancoSinElegir?: unknown }
      if (typeof name === 'string' && name.trim() !== '') salida.push({ id: String(id ?? name), name, ...(delBancoSinElegir === true ? { delBancoSinElegir: true as const } : {}) })
    }
  }
  return salida
}

/**
 * Una tarea del docente tal como llega de /api/teacher/quizzes (filas de
 * `teacher_quizzes`), y cómo se la corre. Antes vivía en use-panel-docente; L1
 * la saca para que la ficha y el diálogo del diagnóstico abran una tarea igual
 * que *Mis tareas*.
 */
export function tareaDesdeFila(quiz: Record<string, unknown>): TeacherQuiz {
  const rawMode = quiz.mode
  const normalizedMode = rawMode === 'practico' ? 'practico' : rawMode === 'mixto' ? 'mixto' : 'teorico'

  return {
    id: Number(quiz.id),
    userId: String(quiz.user_id || ''),
    teacherProgramId: Number(quiz.teacher_program_id || 0),
    title: String(quiz.title || 'Cuestionario docente'),
    subjectName: String(quiz.subject_name || ''),
    mode: normalizedMode,
    status: quiz.status === 'pending_share' ? 'pending_share' : 'saved',
    selectedTopics: temasConNombre(quiz.selected_topics),
    questionCount: Number(quiz.question_count || 0),
    questions: Array.isArray(quiz.questions) ? (quiz.questions as TeacherQuiz['questions']) : [],
    pedagogyContext: quiz.pedagogy_context ? String(quiz.pedagogy_context) : undefined,
    createdAt: String(quiz.created_at || new Date().toISOString()),
    updatedAt: String(quiz.updated_at || new Date().toISOString()),
    // L1: sin la 027 la columna no existe y todo es tarea.
    tipo: quiz.tipo === 'diagnostico' ? 'diagnostico' : 'tarea',
    // AM5: sin la 058 la columna no existe y nada es borrador.
    ...(esBorrador(quiz.borrador) ? { borrador: true } : {}),
    // CG6: a quién se mandó (solo viene sin `?resumen=1`).
    ...(mandadasDeFila(quiz.mandadas) ? { mandadas: mandadasDeFila(quiz.mandadas) } : {}),
  }
}

/**
 * La configuración con la que el docente corre una tarea, para probarla o
 * verla como alumno. Un diagnóstico se ve como lo rinde el alumno: sin
 * devolución hasta el final (J5). No lleva grupo ni asignación: nunca cuenta
 * como intento de un alumno.
 */
export function configDeTarea(quiz: TeacherQuiz): QuizConfig {
  return {
    subject: `teacher-${quiz.teacherProgramId}`,
    subjectName: quiz.subjectName,
    topics: quiz.selectedTopics,
    mode: quiz.mode,
    questionCount: quiz.questionCount,
    pedagogyContext: quiz.pedagogyContext,
    teacherQuizId: quiz.id,
    quizTitle: quiz.title,
    ...(quiz.tipo === 'diagnostico' ? { devolucion: 'al_final' as const } : {}),
  }
}

export type FiltroDeTipo = 'todas' | 'tarea' | 'diagnostico'

/** L1: el filtro *Tareas · Diagnósticos* de Mis tareas. */
export function filtrarPorTipo<T extends Pick<TeacherQuiz, 'tipo'>>(tareas: T[], filtro: FiltroDeTipo): T[] {
  if (filtro === 'todas') return tareas
  return tareas.filter((t) => (t.tipo ?? 'tarea') === filtro)
}

/**
 * A dónde vuelve la revisión de una tarea: sólo a una pantalla del docente.
 * Llega por la URL (`?volver=`), así que cualquiera la puede escribir.
 */
export function destinoDeVuelta(crudo: string | string[] | null | undefined): string {
  // LS360: `?volver=a&volver=b` llega como array (y a mano puede venir cualquier cosa): vale el primero si es texto.
  const volver = Array.isArray(crudo) ? crudo[0] : crudo
  if (typeof volver !== 'string' || !volver.startsWith('/teacher')) return '/teacher'
  if (/[\u0000-\u001f\u007f\\]/.test(volver)) return '/teacher'
  return volver
}

/** La ruta que revisa y edita una tarea, volviendo a donde se estaba. EQE5 · Con `pregunta` (su índice) abre la edición de esa. */
export function rutaDeRevision(quizId: number, volver: string, pregunta?: number): string {
  return `/teacher/tareas/${quizId}/revisar?volver=${encodeURIComponent(volver)}${pregunta === undefined ? '' : `&pregunta=${pregunta + 1}`}`
}

/**
 * CG6 · A quién se mandó una tarea, tal como lo resume `GET /api/teacher/quizzes` (sin `?resumen=1`).
 * Una entrada por grupo (una asignación por tarea y grupo): `alumnos` es null si fue a todo el grupo y
 * un número si fue a algunos (individual o «para varios»). `hasta` es el cierre real, en ISO, o null.
 */
export interface MandadaA {
  classroomId: number
  grupo: string
  hasta: string | null
  alumnos: number | null
  /** CG7c · Cuándo abre (ISO), o null si abre al mandarla. Con una fecha futura, la tarea está «programada». */
  desde: string | null
  /** EQB1.3 · El grupo oculto de la materia de una docente particular: se dice a quiénes llegó, no el nombre del grupo. */
  oculto?: boolean
  /** EQB38.1 · Fue a alumnos elegidos y ninguno sigue en el grupo. */
  ausentes?: boolean
  /** Solo con `oculto`: cuántos la reciben (exacto) y los nombres de los primeros (uno por destinatario, sin juntar iguales). */
  total?: number
  nombres?: string[]
  /** EQD7.2 · Solo en las que fueron a varios cursos: las cuentas de la página de ese curso. */
  entregas?: EntregasDelCurso
}

/** EQB1.3 · Minúsculas, sin tildes ni espacios de más: para comparar el nombre del grupo con el de la materia. */
const normalizarNombre = (t: string) => t.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
/** EQB1.3 · El grupo oculto: la docente es particular Y el grupo se llama como la materia. Con otra modalidad (curso, ambas, sin dato) no. */
export const esGrupoOculto = (grupo: string, materia: string, docenteParticular: boolean) =>
  docenteParticular && materia.trim() !== '' && normalizarNombre(grupo) === normalizarNombre(materia)

/** CG6: tope de asignaciones que se leen para el resumen «Mandada a…» (una por tarea y grupo). */
export const TOPE_DE_MANDADAS = 2000

/** Las filas agrupadas de la consulta del resumen, por id de tarea. Tolera valores raros: lo que no se entiende se descarta. */
export function mandadasDesdeFilas(filas: Record<string, unknown>[], docenteParticular = false): Map<number, MandadaA[]> {
  const porTarea = new Map<number, MandadaA[]>()
  for (const f of filas) {
    const tarea = Number(f.teacher_quiz_id)
    const grupoId = Number(f.classroom_id)
    if (!Number.isInteger(tarea) || !Number.isInteger(grupoId)) continue
    const individual = f.individual === true
    const paraVarios = f.para_varios === true
    const destinatarios = Math.max(0, Number(f.destinatarios) || 0)
    const hasta = f.due_at ? new Date(f.due_at as string | Date) : null
    const desde = f.opens_at ? new Date(f.opens_at as string | Date) : null
    const lista = porTarea.get(tarea) ?? []
    const oculto = esGrupoOculto(String(f.name ?? ''), typeof f.subject_name === 'string' ? f.subject_name : '', docenteParticular)
    lista.push({
      classroomId: grupoId,
      grupo: String(f.name ?? ''),
      hasta: hasta && !Number.isNaN(hasta.getTime()) ? hasta.toISOString() : null,
      desde: desde && !Number.isNaN(desde.getTime()) ? desde.toISOString() : null,
      // EQB38.2: de varios, los que siguen; si no queda nadie, cuántos eran (`ausentes`).
      alumnos: individual ? 1 : paraVarios ? (f.sin_nadie === true ? destinatarios : Math.max(0, Number(f.destinatarios_activos ?? destinatarios) || 0)) : null,
      ...(f.sin_nadie === true && (individual || paraVarios) ? { ausentes: true } : {}),
      ...(oculto
        ? {
            oculto: true,
            total: Math.max(0, Number(f.total) || 0),
            nombres: Array.isArray(f.nombres) ? f.nombres.filter((n): n is string => typeof n === 'string' && n.trim() !== '') : [],
          }
        : {}),
    })
    porTarea.set(tarea, lista)
  }
  return porTarea
}

const esEntregas = (e: unknown): e is NonNullable<MandadaA['entregas']> => {
  if (typeof e !== 'object' || e === null) return false
  const { entregaron, de, promedio } = e as Record<string, unknown>
  return typeof entregaron === 'number' && typeof de === 'number' && (promedio === null || typeof promedio === 'number')
}

/** Lee `mandadas` de la fila de la ruta; sin ellas (lista resumida o ruta vieja) es undefined: no se afirma nada. */
export function mandadasDeFila(crudo: unknown): MandadaA[] | undefined {
  if (!Array.isArray(crudo)) return undefined
  const salida: MandadaA[] = []
  for (const m of crudo) {
    if (typeof m !== 'object' || m === null) continue
    const { classroomId, grupo, hasta, alumnos, desde, oculto, total, nombres, ausentes, entregas } = m as Record<string, unknown>
    if (!Number.isInteger(Number(classroomId))) continue
    salida.push({
      classroomId: Number(classroomId),
      grupo: typeof grupo === 'string' ? grupo : '',
      hasta: typeof hasta === 'string' ? hasta : null,
      desde: typeof desde === 'string' ? desde : null,
      alumnos: alumnos === null || alumnos === undefined ? null : Number(alumnos),
      ...(ausentes === true ? { ausentes: true } : {}),
      ...(esEntregas(entregas) ? { entregas } : {}),
      ...(oculto === true
        ? { oculto: true, total: Math.max(0, Number(total) || 0), nombres: Array.isArray(nombres) ? nombres.filter((n): n is string => typeof n === 'string') : [] }
        : {}),
    })
  }
  return salida
}

/** EQB4.3 · La tarea ya se mandó (a un grupo o a un solo alumno): el botón dice «Mandar de nuevo». */
export const yaSeMando = (mandadas: MandadaA[] | undefined): boolean => (mandadas?.length ?? 0) > 0

/** CG6 · El grupo (de los dados) que ya tiene la tarea, o null. */
export function yaMandadaAlGrupo(mandadas: MandadaA[] | undefined, grupoId: number | null): MandadaA | null {
  if (!mandadas || grupoId === null) return null
  return mandadas.find((m) => m.classroomId === grupoId) ?? null
}

/**
 * CG6 · «Mandada a 3.º B», «Mandada a 3 grupos: 3.º B, 2.º A y +1», «Mandada a 3 alumnos»; null si nunca se mandó (o no se sabe).
 * CG7c · Si TODAS las asignaciones todavía no abren, «Programada para el 21/12/26, 08:00, en …» (la más próxima).
 */
export function lineaMandada(mandadas: MandadaA[] | undefined, ahora: Date = new Date(), v?: Vocabulario): string | null {
  if (!mandadas || mandadas.length === 0) return null
  // EQB1.3 · Del grupo oculto de una materia particular se dice a quiénes: el total es exacto (de la base) y los nombres, uno por destinatario.
  const ocultos = mandadas.filter((m) => m.oculto && (m.total ?? 0) > 0)
  const deLaMateria = ocultos.length > 0 ? { total: ocultos.reduce((suma, m) => suma + (m.total ?? 0), 0), nombres: ocultos.flatMap((m) => m.nombres ?? []) } : null
  const resto = mandadas.filter((m) => !(m.oculto && (m.total ?? 0) > 0))
  const grupos = resto.filter((m) => m.alumnos === null).map((m) => m.grupo)
  const sumar = (ausentes: boolean) => resto.filter((m) => Boolean(m.ausentes) === ausentes).reduce((suma, m) => suma + (m.alumnos ?? 0), 0)
  const aperturas = mandadas.map((m) => (m.desde ? new Date(m.desde) : null))
  const todasFuturas = aperturas.every((d) => d !== null && !Number.isNaN(d.getTime()) && d.getTime() > ahora.getTime())
  const proxima = todasFuturas ? aperturas.reduce((a, d) => (a && a.getTime() <= d!.getTime() ? a : d), null as Date | null) : null
  return MIS_TAREAS.mandadaA(grupos, sumar(false), proxima ? fechaYHoraNumAR(proxima) : null, deLaMateria, v, sumar(true))
}

/** EQB1.3 · Las tareas listas primero y los borradores (sin terminar) juntos al final; cada grupo conserva su orden. */
export function separarBorradores<T extends Pick<TeacherQuiz, 'borrador'>>(tareas: T[]): { listas: T[]; borradores: T[] } {
  const listas: T[] = []
  const borradores: T[] = []
  for (const t of tareas) (t.borrador ? borradores : listas).push(t)
  return { listas, borradores }
}
