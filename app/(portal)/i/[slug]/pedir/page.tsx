import { notFound, permanentRedirect } from 'next/navigation'
import { PedirMateria } from '@/components/portal/pedir-materia'
import { getViewer } from '@/lib/auth-session'
import { direccionEnMinusculas } from '@/lib/portal-institucion'
import { elAvisoPuedeSalir } from '@/lib/pedido-de-materia-server'
import { leerPortal } from '@/lib/portal-institucion-server'
import { PEDIR_MATERIA as T, TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.portalPedir }

export const dynamic = 'force-dynamic'

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * BW1b · «Pedí tu materia» (`/i/<slug>/pedir?anio=N&carrera=…`): el link «¿Tu materia no está?» de la portada. Sin cuenta, como el resto
 * del portal. Con el portal apagado o un slug que no existe, la 404 de siempre. El año y la carrera vienen precargados de la portada.
 */
export default async function PedirMateriaPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params
  const consulta = await searchParams
  const enMinusculas = direccionEnMinusculas(slug, consulta, 'pedir')
  if (enMinusculas) permanentRedirect(enMinusculas)
  const portal = await leerPortal(slug)
  if (!portal) notFound()
  const anio = Number(primero(consulta.anio))
  const viewer = await getViewer()
  // COM8c: la casilla se ofrece solo si el mail puede salir.
  const conAviso = await elAvisoPuedeSalir()
  return (
    <div className="flex w-full max-w-[480px] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </header>
      <PedirMateria
        slug={portal.slug}
        instituto={portal.nombre}
        carreras={portal.carreras.map((c) => c.nombre).filter(Boolean)}
        anioInicial={Number.isInteger(anio) && anio > 0 ? anio : null}
        carreraInicial={primero(consulta.carrera)?.slice(0, 120) ?? ''}
        yaEntro={Boolean(viewer)}
        conAviso={conAviso}
      />
    </div>
  )
}
