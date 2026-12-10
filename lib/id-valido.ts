/** Un id de ruta válido es un entero positivo escrito solo con dígitos ("abc", "1.5", "-3" o "0" no lo son). */
export function idPositivoDeRuta(valor: string): number | null {
  if (!/^\d+$/.test(valor)) return null
  const n = Number(valor)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}
