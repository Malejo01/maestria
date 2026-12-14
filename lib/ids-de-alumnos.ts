/** O7: los ids de alumnos que vienen del cliente (null = todos). */
export function idsDeAlumnos(valor: unknown): string[] | null {
  if (valor === undefined || valor === null) return null
  if (!Array.isArray(valor)) return []
  return [...new Set(valor.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim()))].slice(0, 500)
}
