import { notFound } from 'next/navigation'
import { SeguimientoEjemplo } from '@/components/institucion/seguimiento/seguimiento-ejemplo'
import { getAdminViewer, getTeacherViewer } from '@/lib/auth-session'
import { miInstitucion } from '@/lib/instituciones-server'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { materiasDelInstitutoParaEjemplo } from '@/lib/portal-institucion-server'
import { generarSeguimiento, MATERIAS_FICTICIAS, type MateriaDeEntrada } from '@/lib/seguimiento-ejemplo'
import { SEGUIMIENTO_EJEMPLO as T, TITULOS } from '@/lib/textos'

export const dynamic = 'force-dynamic'
export const metadata = { title: TITULOS.seguimientoEjemplo }

/** Quién puede verla: el administrador (aunque no integre ninguna institución) o la coordinación de una institución. */
async function puedeVerla(): Promise<boolean> {
  if (await getAdminViewer()) return true
  const viewer = await getTeacherViewer()
  if (!viewer) return false
  const mia = await miInstitucion(viewer.id)
  return mia?.rol === 'coordinacion'
}

/**
 * BV6 · /teacher/institucion/seguimiento?i=<slug> — cómo se vería el seguimiento de los alumnos del instituto, con datos
 * inventados (cartel «Ejemplo» siempre a la vista). De la base solo salen los nombres de las materias y sus temas; ningún alumno.
 * 404 sin MAESTRIA_PORTAL_INSTITUCION y para quien no es admin ni coordinación.
 */
export default async function SeguimientoEjemploPage({ searchParams }: { searchParams: Promise<{ i?: string | string[] }> }) {
  if (!portalGlobalActivo()) notFound()
  if (!(await puedeVerla())) notFound()
  const { i } = await searchParams
  const slug = typeof i === 'string' && i ? i : null

  let leidas: Awaited<ReturnType<typeof materiasDelInstitutoParaEjemplo>> = null
  try {
    leidas = await materiasDelInstitutoParaEjemplo(slug)
  } catch {
    leidas = null
  }
  const entrada: MateriaDeEntrada[] = leidas ? leidas.materias : MATERIAS_FICTICIAS
  const instituto = leidas?.instituto.nombre ?? T.institutoDeEjemplo
  const materias = generarSeguimiento(leidas?.instituto.slug ?? 'ejemplo', entrada)

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div role="note" data-cartel-ejemplo className="cuerpo-s sticky top-0 z-20 flex min-h-9 items-center border-b border-accion-tenue-borde bg-accion-tenue px-4 py-1.5 font-semibold text-texto">
        {T.cartel}
      </div>
      <div className="space-y-4 px-1 py-4">
        <header className="space-y-1">
          <h1 className="titulo-l text-texto">{T.titulo}</h1>
          <p className="cuerpo-s text-texto-suave">{T.detalle(instituto)}</p>
        </header>
        <SeguimientoEjemplo materias={materias} />
      </div>
    </div>
  )
}
