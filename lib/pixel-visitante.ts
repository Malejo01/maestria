import { cookies } from 'next/headers'
import { getViewer } from '@/lib/auth-session'
import { COOKIE_DE_ORIGEN } from '@/lib/origen'
import { pixelPermitido, sesionParaPixel, type PaginaConPixel } from '@/lib/pixel-guardia'

/**
 * AW3 + BU1 (C16) · El id del píxel para /sign-in y /precios, o undefined (sin píxel y sin aviso).
 * La regla —quién, desde dónde— está en `lib/pixel-guardia.ts`. Si no se puede saber quién mira, no hay píxel.
 * /profes es estática y no tiene sesión que mirar: ahí decide el navegador con la marca del proxy.
 */
export async function pixelParaPagina(
  pagina: Exclude<PaginaConPixel, 'profes'>,
  params: Record<string, string | string[] | undefined> | undefined,
): Promise<string | undefined> {
  const id = process.env.META_PIXEL_ID
  if (!id?.trim()) return undefined
  try {
    const viewer = await getViewer()
    const cookieDeOrigen = (await cookies()).get(COOKIE_DE_ORIGEN)?.value
    return pixelPermitido({ pagina, sesion: sesionParaPixel(viewer), params, cookieDeOrigen }) ? id : undefined
  } catch {
    return undefined
  }
}
