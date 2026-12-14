import { imagenParaCompartir } from '@/lib/imagen-compartir'
import { cupoGratis } from '@/lib/planes'
import { COMPARTIR } from '@/lib/textos'

// BF1 · La vista previa del link (1200 × 630). Los textos salen de lib/textos.ts.
export const runtime = 'nodejs'
export const alt = COMPARTIR.profes.titular(cupoGratis())
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function Imagen() {
  return imagenParaCompartir({ titular: COMPARTIR.profes.titular(cupoGratis()), bajada: COMPARTIR.profes.bajada })
}
