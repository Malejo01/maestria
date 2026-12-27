'use client'

import { CargaFallida } from '@/components/carga-fallida'
import { REVISION_DEL_ALUMNO as T } from '@/lib/textos'

/** L15-a · El estado de error del sistema, para la pantalla (de servidor): «Reintentar» vuelve a pedirla. */
export function LecturaDelAlumnoFallida() {
  return <CargaFallida compacta que={T.queCargamos} onReintentar={() => window.location.reload()} />
}
