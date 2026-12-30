import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CursosDocente } from '@/components/institucion/cursos-docente'
import { YaNoSosDocente } from '@/components/institucion/ya-no-sos-docente'
import { getTeacherViewer } from '@/lib/auth-session'
import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { cursosCerradosDeLaDocente, cursosDeLaDocente, cursosDisponibles, programasParaCurso, sugerenciasDeMisCursos } from '@/lib/cursos-institucion-server'
import { institucionDeLaQueSalio } from '@/lib/institucion-anterior-server'
import { programasSoloImprimir } from '@/lib/solo-imprimir-server'
import { programasConPuenteAArmar } from '@/lib/materia-del-programa-server'
import { captureRouteFailure } from '@/lib/observability'
import { puedeDarCursos } from '@/lib/instituciones'
import { miInstitucion } from '@/lib/instituciones-server'
import { CURSOS_INSTITUTO as T, NAVEGACION } from '@/lib/textos'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: T.docente.titulo }

/**
 * BZ2 · /teacher/institucion/cursos — la docente de un instituto arma sus cursos y su link. Un 404 (como si no existiera) sin las dos
 * variables o sin la 076, para quien no es docente y para quien nunca integró un instituto (L37, C516: la que quitaron ve por qué). E11: la coordinación que da clases también arma cursos.
 */
export default async function CursosDelInstitutoPage() {
  if (!(await cursosDisponibles())) notFound()
  const viewer = await getTeacherViewer()
  if (!viewer) notFound()
  const mia = await miInstitucion(viewer.id)
  if (!mia) {
    const antes = await institucionDeLaQueSalio(viewer.id)
    if (!antes) notFound()
    return <YaNoSosDocente titulo={T.docente.titulo} instituto={antes.nombre} />
  }
  if (!puedeDarCursos(mia.rol)) notFound()
  // CR2: la sugerencia de temas de cada curso; si la lectura falla, la lista sale sin esa línea.
  const [cursos, cerrados, programas, sugerencias, programasParaArmar] = await Promise.all([
    cursosDeLaDocente(viewer.id),
    // L37-a (C510): si falla, la pantalla sale sin la lista de cerrados.
    cursosCerradosDeLaDocente(viewer.id).catch((error) => {
      captureRouteFailure(error, { endpoint: '/teacher/institucion/cursos', operation: 'cerrados' })
      return []
    }),
    programasParaCurso(viewer.id),
    sugerenciasDeMisCursos(viewer.id).catch((error) => {
      captureRouteFailure(error, { endpoint: '/teacher/institucion/cursos', operation: 'sugerencias' })
      return new Map()
    }),
    // L11-3: sobre qué programas se ofrece armar una tarea (nunca lanza).
    programasConPuenteAArmar(viewer.id),
  ])
  const soloImprimir = await programasSoloImprimir(viewer.id, cursos.map((c) => c.programaId))
  // L21-b: una sola hora, la del servidor, para el aviso del link (como en /teacher, EQB9.1b).
  const ahoraDelServidor = new Date().toISOString()
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 py-6" data-cursos-del-instituto>
      <Link href="/teacher" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {NAVEGACION.docente.hoy}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.docente.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.docente.instituto(mia.nombre)}</p>
        <p className="cuerpo-s text-texto-suave">{T.docente.detalle}</p>
        <p className="nota text-texto-suave">{T.docente.nota}</p>
      </header>
      <CursosDocente cursosIniciales={cursos} cerradosIniciales={cerrados} programas={programas} sugerencias={Object.fromEntries(sugerencias)} programasParaArmar={programasParaArmar} programasSoloImprimir={soloImprimir} ahoraDelServidor={ahoraDelServidor} coordinacionVeTotales={totalesDeLinkActivos()} />
    </div>
  )
}
