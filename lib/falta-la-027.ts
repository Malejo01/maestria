import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/** CC5 · Módulo hoja. 42P01: la tabla no existe. 42703: la columna no existe. La 027 no corrió. `fichas-server` la vuelve a exportar. */
export function faltaLa027(error: unknown): boolean {
  return esFaltaDeMigracion(error)
}
