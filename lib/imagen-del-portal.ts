import { captureRouteFailure } from '@/lib/observability'
import { leerPortal } from '@/lib/portal-institucion-server'
import { PORTAL_VUELTA as T } from '@/lib/textos'

/** ux66 (L62) · Lo que dice la vista previa del link de `/i/<slug>`: le habla al alumno, con el nombre del instituto si el portal está. */
export async function textosDeLaImagenDelPortal(slug: string): Promise<{ titular: string; bajada: string }> {
  let nombre: string | null = null
  try {
    nombre = (await leerPortal(slug))?.nombre ?? null
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'imagen-del-portal', operation: 'leer-portal' })
  }
  return { titular: nombre ? T.metaTitulo(nombre) : T.ogSinInstituto, bajada: T.ogBajada }
}
