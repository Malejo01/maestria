import { getViewer } from '@/lib/auth-session'

/**
 * AW3 · El id del píxel solo para quien no tiene sesión (ni docente, ni alumno,
 * ni invitado). Con sesión, o si no se puede saber, devuelve undefined: sin
 * píxel y sin aviso. Se usa en /precios y /sign-in; /profes es estática y no
 * tiene sesión que mirar.
 */
export async function pixelParaVisitante(): Promise<string | undefined> {
  const id = process.env.META_PIXEL_ID
  if (!id?.trim()) return undefined
  try {
    return (await getViewer()) ? undefined : id
  } catch {
    return undefined
  }
}
