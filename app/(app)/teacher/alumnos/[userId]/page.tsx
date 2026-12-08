import { FichaAlumno } from '@/components/docente/ficha-alumno'
import { getTeacherViewer } from '@/lib/auth-session'
import { leerFichaInicial } from '@/lib/ficha-inicial-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * La ficha de un alumno. El proxy ya deja pasar sólo a docentes en /teacher/*.
 *
 * BD4: la ficha, los botones de acción y el diagnóstico se leen acá, en el servidor, y
 * llegan en el primer pintado. Si algo falla, el componente los pide como antes.
 */
export default async function FichaAlumnoPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId: crudo } = await params
  const userId = decodeURIComponent(crudo)
  let inicial = null
  try {
    const docente = await getTeacherViewer()
    if (docente) inicial = await leerFichaInicial({ id: docente.id, email: docente.email }, userId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/alumnos/[userId]', operation: 'inicial' })
  }
  return <FichaAlumno userId={userId} inicial={inicial ?? undefined} />
}
