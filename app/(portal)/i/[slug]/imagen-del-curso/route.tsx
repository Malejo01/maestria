import { imagenParaCompartir } from '@/lib/imagen-compartir'
import { textosDeLaImagenDelPortal } from '@/lib/imagen-del-portal'
import { PORTAL_VUELTA } from '@/lib/textos'

// ux66 (L62) · La vista previa del link de un curso (1200 × 630): la de la portada diría «Sin cuenta», y ese link pide entrar con
// Google. Es una ruta y no `opengraph-image` dentro de `c/[token]`: Next pondría el token en la URL de la imagen.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return imagenParaCompartir(await textosDeLaImagenDelPortal((await params).slug, PORTAL_VUELTA.ogBajadaDelCurso))
}
