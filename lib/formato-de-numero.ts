/**
 * EQF2 · Escribir un número (coma decimal, punto de miles) sin nada más: aparte de `lib/numeros.ts`, que además lee fracciones y
 * factorizaciones, para que la pantalla que solo muestra una nota no baje eso. Quien ya importa de `numeros` sigue igual.
 */

const MAX_DECIMALES = 4

const conDecimales = new Map<string, Intl.NumberFormat>()
function formato(min: number, max: number, agrupar = true): Intl.NumberFormat {
  const clave = `${min}-${max}-${agrupar}`
  let f = conDecimales.get(clave)
  if (!f) {
    f = new Intl.NumberFormat('es-AR', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: agrupar })
    conDecimales.set(clave, f)
  }
  return f
}

/**
 * Para un valor muy chico (0,00001), cuatro decimales imprimirían "0", que es
 * mentirle al lector sobre el número. Ahí se muestran cuatro cifras
 * significativas.
 */
const chico = new Intl.NumberFormat('es-AR', { maximumSignificantDigits: 4 })

export interface OpcionesDeNumero {
  /** Decimales fijos (una nota: `7,0`). Sin esto: hasta cuatro, sin ceros de más. */
  decimales?: number
  /** Hasta cuántos decimales, sin ceros de más (un gráfico: `2,5`). Solo cuenta sin `decimales`. */
  maximoDecimales?: number
  /** Sin punto de miles (`12345,5`): para lo que sale a Moodle/GIFT, donde «12.345» se leería como decimal. */
  sinMiles?: boolean
}

export function formatearNumero(n: number, opciones: OpcionesDeNumero = {}): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return ''
  if (opciones.decimales !== undefined) return formato(opciones.decimales, opciones.decimales).format(n)
  const maximo = opciones.maximoDecimales ?? MAX_DECIMALES
  if (n !== 0 && Math.abs(n) < 10 ** -maximo) return maximo === MAX_DECIMALES ? chico.format(n) : '0'
  const texto = formato(0, maximo, !opciones.sinMiles).format(n)
  // `-0,00001` redondeado a cuatro decimales da "-0".
  return texto === '-0' ? '0' : texto
}

const formatoPesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })

/** LS366 · «$ 20.000»: un precio, siempre en pesos argentinos y sin centavos. */
export function formatearPesos(monto: number): string {
  return formatoPesos.format(monto)
}

/** LS366 · «$ 1.234,5» o «—»: el gasto y los costos del embudo, con hasta dos decimales. */
export function formatearPesosConCentavos(valor: number | null): string {
  if (valor === null || !Number.isFinite(valor)) return '—'
  return `$ ${valor.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}
