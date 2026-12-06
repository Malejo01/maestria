import { getTeacherViewer, getViewer, type Viewer } from '@/lib/auth-session'

/**
 * Las rutas de /api/teacher/quizzes distinguen dos cosas: sin sesión (401) y con
 * sesión pero sin ser docente (403; en la lista, una lista vacía). `getTeacherViewer`
 * sola da null para las dos.
 */
export async function leerDocente(): Promise<{ teacher: Viewer | null; haySesion: boolean }> {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return { teacher: null, haySesion: false }
  return { teacher: await getTeacherViewer(), haySesion: true }
}
