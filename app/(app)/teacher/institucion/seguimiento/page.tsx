import { notFound } from 'next/navigation'
import { SeguimientoEjemplo } from '@/components/institucion/seguimiento/seguimiento-ejemplo'
import { getAdminViewer, getTeacherViewer } from '@/lib/auth-session'
import { miInstitucion } from '@/lib/instituciones-server'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { materiasDelInstitutoParaEjemplo } from '@/lib/portal-institucion-server'
import { captureRouteFailure } from '@/lib/observability'
import { generarSeguimiento, MATERIAS_FICTICIAS, type MateriaDeEntrada } from '@/lib/seguimiento-ejemplo'
import { SEGUIMIENTO_EJEMPLO as T, TITULOS } from '@/lib/textos'

export const dynamic = 'force-dynamic'
export const metadata = { title: TITULOS.seguimientoEjemplo }

/**
 * Quién puede verla: el administrador (aunque no integre ninguna institución; puede pedir cualquier instituto con `?i=`) o la
 * coordinación de una institución (que ve SOLO la suya: `?i=` no vale para ella).
 */
async function puedeVerla(): Promise<{ admin: boolean; institucionId: number | null } | null> {
  if (await getAdminViewer()) return { admin: true, institucionId: null }
  const viewer = await getTeacherViewer()
  if (!viewer) return null
  const mia = await miInstitucion(viewer.id)
  return mia?.rol === 'coordinacion' ? { admin: false, institucionId: mia.id } : null
}

/**
 * BV6 · /teacher/institucion/seguimiento?i=<slug> — cómo se vería el seguimiento de los alumnos del instituto, con datos
 * inventados (cartel «Ejemplo» siempre a la vista). De la base solo salen los nombres de las materias y sus temas; ningún alumno.
 * 404 sin MAESTRIA_PORTAL_INSTITUCION y para quien no es admin ni coordinación.
 */
export default async function SeguimientoEjemploPage({ searchParams }: { searchParams: Promise<{ i?: string | string[] }> }) {
  if (!portalGlobalActivo()) notFound()
  const quien = await puedeVerla()
  if (!quien) notFound()
  const { i } = await searchParams
  const slugPedido = quien.admin && typeof i === 'string' && i ? i : undefined

  let leidas: Awaited<ReturnType<typeof materiasDelInstitutoParaEjemplo>> = null
  try {
    leidas = await materiasDelInstitutoParaEjemplo(
      quien.admin ? { slug: slugPedido } : { institucionId: quien.institucionId ?? undefined },
      { soloPublicados: !quien.admin },
    )
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/institucion/seguimiento', operation: 'materias-de-ejemplo' })
    leidas = null
  }
  const entrada: MateriaDeEntrada[] = leidas ? leidas.materias : MATERIAS_FICTICIAS
  const instituto = leidas?.instituto.nombre ?? ''
  const materias = generarSeguimiento(leidas?.instituto.slug ?? 'ejemplo', entrada)

  const noEncontrado = quien.admin && slugPedido !== undefined && !leidas

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div role="note" data-cartel-ejemplo className="sticky top-0 z-20 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-0 border-b-2 border-accion bg-accion-tenue px-6 py-1 text-texto">
        <span className="titulo-m rounded-md bg-accion px-3 py-0.5 text-texto-sobre-accion">{T.cartelEtiqueta}</span>
        <span className="cuerpo">{T.cartel}</span>
      </div>
      <div className="space-y-1 px-1 pb-24 pt-2">
        {/* BV10: la leyenda «Cómo se ve el seguimiento…» en la misma línea que el título (se parte en pantallas angostas). */}
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0" data-encabezado>
          <h1 className="titulo-l text-texto">{T.titulo}</h1>
          <p className="cuerpo-s text-texto-suave">{leidas ? T.detalle(instituto) : T.detalleFicticio}</p>
        </header>
        {noEncontrado && (
          <p data-instituto-no-encontrado className="cuerpo-s rounded-md border border-borde bg-superficie-suave p-3 text-texto">
            {T.institutoNoEncontrado}
          </p>
        )}
        <SeguimientoEjemplo materias={materias} />
      </div>
    </div>
  )
}
