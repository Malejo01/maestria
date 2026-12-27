import { LinkDeGrupo } from '@/components/entrada/link-de-grupo'
import { vistaDelGrupo } from '@/lib/vista-del-grupo-server'
import { TITULOS as TIT } from '@/lib/textos'

// LS293: el código del grupo es la llave de entrada (y la vista previa muestra el docente y los nombres que sumó): ni se indexa ni sale en el Referer.
export const metadata = { title: TIT.unirseAUnGrupo, robots: { index: false, follow: false }, referrer: 'no-referrer' as const }

export const dynamic = 'force-dynamic'

/**
 * El link de un grupo. AM8: la vista previa (materia, docente, alumnos
 * esperando) se lee acá, en el servidor, y la pantalla llega dibujada; antes
 * llegaba un «Buscando el grupo…» y el navegador pedía los datos después de
 * bajar y ejecutar el JavaScript. La sesión baja en el layout (`app/(aula)/layout.tsx`).
 */
export default async function LinkDeGrupoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params
  const resultado = await vistaDelGrupo(codigo)
  // El detalle de un error de la base no baja al navegador.
  const inicial = resultado.ok ? resultado : { ok: false as const, status: resultado.status, error: resultado.error, eraParte: resultado.eraParte }
  return (
    <LinkDeGrupo key={codigo} codigo={codigo} inicial={inicial} />
  )
}
