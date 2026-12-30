import { imagenParaCompartir } from '@/lib/imagen-compartir'
import { textosDeLaImagenDelPortal } from '@/lib/imagen-del-portal'
import { MARCA, PORTAL_VUELTA } from '@/lib/textos'

// ux66 (L62) · La vista previa del link del portal (1200 × 630), para el alumno. Sin esto se usa la de la portada, que habla al docente.
export const runtime = 'nodejs'
export const alt = `${MARCA.nombre}: ${PORTAL_VUELTA.ogSinInstituto}`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function Imagen({ params }: { params: Promise<{ slug: string }> }) {
  return imagenParaCompartir(await textosDeLaImagenDelPortal((await params).slug))
}
