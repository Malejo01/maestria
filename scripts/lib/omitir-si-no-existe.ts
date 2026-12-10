/**
 * BL2 · En scripts/anonymize-staging.ts, los bloques de las migraciones 063–068 se omiten SOLO si la tabla
 * (42P01) o la columna (42703) no existe en esa branch. Cualquier otro error corta la anonimización: si no,
 * una branch con datos reales quedaría marcada como staging.
 */
export function faltaTablaOColumna(error: unknown): boolean {
  const codigo = (error as { code?: unknown } | null)?.code
  return codigo === '42P01' || codigo === '42703'
}
