/**
 * L69-5 · La lista de tareas del panel llega SIN las preguntas (`?resumen=1&mandadas=1`): con cientos de tareas acumuladas, traerlas
 * todas en cada carga era lo que más tráfico gastaba entre la base y el servidor. Las de una tarea se piden recién cuando se la usa.
 */
import { contarMarcadas } from '@/lib/corregir-tipos'
import { pedirJson } from '@/lib/pedir-json'
import { useAppStore } from '@/lib/store'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import type { TeacherQuiz } from '@/lib/types'

export const faltanPreguntas = (tarea: Pick<TeacherQuiz, 'questions' | 'questionCount'>) => tarea.questions.length === 0 && tarea.questionCount > 0

/** Cuántas preguntas tienen un tipo que no encaja: se cuentan si están, y si no vale la cuenta que mandó el servidor. */
export const marcadasDe = (tarea: Pick<TeacherQuiz, 'questions' | 'marcadas'>) => (tarea.questions.length > 0 ? contarMarcadas(tarea.questions) : (tarea.marcadas ?? 0))

/** Corre `hacer` con la tarea entera. Si ya lo está, en el acto; si no, pide sus preguntas y las deja en la lista. */
export function conPreguntas(tarea: TeacherQuiz, hacer: (completa: TeacherQuiz) => void, alFallar: (error: string) => void): void {
  if (!faltanPreguntas(tarea)) {
    hacer(tarea)
    return
  }
  void pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${tarea.id}`).then((res) => {
    if ('error' in res) {
      alFallar(res.error)
      return
    }
    const { questions, updatedAt } = tareaDesdeFila(res.data.quiz)
    useAppStore.getState().updateTeacherQuiz(tarea.id, { questions })
    hacer({ ...tarea, questions, updatedAt })
  })
}
