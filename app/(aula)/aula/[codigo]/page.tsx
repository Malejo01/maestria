import { LinkDeGrupo } from '@/components/entrada/link-de-grupo'
import { vistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { TITULOS as TIT, vocabularioDe } from '@/lib/textos'
import { cache } from 'react'

export const dynamic = 'force-dynamic'

// Una sola lectura por pedido para el título y la pantalla.
const leerVista = cache(vistaDelGrupo)

type Props = { params: Promise<{ codigo: string }> }

// LS293: el código del grupo es la llave de entrada (y la vista previa muestra el docente y los nombres que sumó): ni se indexa ni sale en el Referer.
// EQB31.1 · En un curso la pestaña dice «curso».
export async function generateMetadata({ params }: Props) {
  const resultado = await leerVista((await params).codigo)
  const modalidad = resultado.ok && resultado.vista.classroom.modalidad === 'curso' ? 'curso' : null
  return { title: vocabularioDe(modalidad)(TIT.unirseAUnGrupo), robots: { index: false, follow: false }, referrer: 'no-referrer' as const }
}

/**
 * El link de un grupo. AM8: la vista previa (materia, docente, alumnos
 * esperando) se lee acá, en el servidor, y la pantalla llega dibujada; antes
 * llegaba un «Buscando el grupo…» y el navegador pedía los datos después de
 * bajar y ejecutar el JavaScript. La sesión baja en el layout (`app/(aula)/layout.tsx`).
 */
export default async function LinkDeGrupoPage({ params }: Props) {
  const { codigo } = await params
  const resultado = await leerVista(codigo)
  // El detalle de un error de la base no baja al navegador.
  const inicial = resultado.ok ? resultado : { ok: false as const, status: resultado.status, error: resultado.error }
  return (
    <LinkDeGrupo key={codigo} codigo={codigo} inicial={inicial} />
  )
}
