import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** AU1: el reel de /profes se muestra solo si el archivo está en public/ (lo decide el build). */
export function hayVideo(): boolean {
  try {
    return existsSync(join(process.cwd(), 'public', 'profes', 'reel.mp4'))
  } catch {
    return false
  }
}
