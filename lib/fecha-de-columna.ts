/**
 * LS361 · De una columna DATE de Postgres a «AAAA-MM-DD», sin pasar por la zona horaria.
 *
 * El driver la entrega como texto o como Date. Ese Date es medianoche UTC o medianoche de la zona del proceso
 * (`pg-types` usa `new Date(a, m, d)`): con `toISOString().slice(0, 10)` el segundo caso corre un día en una
 * zona con signo contrario (y `new Date('AAAA-MM-DD')` lee el día como UTC). Acá, si el Date cae justo en una
 * medianoche UTC se leen sus partes UTC; si no, sus partes locales.
 */
export function fechaDeColumna(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') return null
  if (valor instanceof Date) return deUnDate(valor)
  if (typeof valor !== 'string') return null
  const texto = valor.trim()
  if (/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(texto)) return texto.slice(0, 10)
  const d = new Date(texto)
  return Number.isNaN(d.getTime()) ? null : deUnDate(d)
}

function deUnDate(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null
  const medianocheUtc = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0
  const [a, m, dia] = medianocheUtc ? [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()] : [d.getFullYear(), d.getMonth(), d.getDate()]
  return `${String(a).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}
