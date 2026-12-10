import { PracticarCliente, type PracticarInicial } from './practicar-cliente'
import { getViewer } from '@/lib/auth-session'
import { aulasDelAlumno } from '@/lib/aulas-del-alumno-server'
import { leerAutodidacta } from '@/lib/autodidacta-server'
import { captureRouteFailure } from '@/lib/observability'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.practicar }

export const dynamic = 'force-dynamic'

/**
 * Practicar. AQ1: para un alumno con cuenta, los grupos («Temas de tu profe») y
 * la entrada al modo autodidacta se leen acá, en el servidor, y la pantalla
 * llega con el selector dibujado. Antes mostraba «Cargando…» hasta que el
 * navegador bajaba el JavaScript y pedía `/api/student/classrooms`. El
 * invitado y el docente no pasan por acá; si una lectura falla, la pantalla
 * cae al camino de siempre (pedirlas desde el navegador).
 */
export default async function PracticarPage() {
  let inicial: PracticarInicial | undefined
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && viewer.role !== 'DOCENTE') {
      const [aulas, autodidacta] = await Promise.all([aulasDelAlumno(viewer), leerAutodidacta(viewer.id)])
      inicial = {
        classrooms: (aulas.classrooms ?? []) as unknown as PracticarInicial['classrooms'],
        autodidactaDisponible: autodidacta.disponible,
        // BK7: sin ningún grupo y con materias para el examen, «Volver» lleva a «Mis materias».
        sinGrupoConMaterias: (aulas.classrooms ?? []).length === 0 && autodidacta.materias.length > 0,
      }
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/practicar', operation: 'lectura-inicial' })
  }
  return <PracticarCliente inicial={inicial} />
}
