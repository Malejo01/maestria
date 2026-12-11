/**
 * LS335 · Los códigos de error de Postgres que las lecturas con válvula tratan como «todavía no corrió esa migración».
 * Estaban copiados en 18 archivos; la regla es una sola.
 *
 *  - 42P01: la tabla no existe.
 *  - 42703: la columna no existe.
 */

/** Falta la tabla o la columna (la migración todavía no corrió). */
export const faltaLaMigracion = (e: unknown) => ['42703', '42P01'].includes((e as { code?: string })?.code ?? '')

/** Falta la tabla (42P01). */
export const faltaLaTabla = (e: unknown) => (e as { code?: string })?.code === '42P01'
