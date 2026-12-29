/**
 * K1: cómo se MUESTRA un número en MaestrIA. Una sola función para todo lo que
 * ve un alumno o un docente: coma decimal, punto de miles, como máximo cuatro
 * decimales y sin ceros sobrantes. `0.9166666666666666` → `0,9167`.
 *
 * Cómo se LEE lo que escribe el alumno es de `lib/numeric-answer.ts`; las dos
 * reglas están pensadas juntas: todo lo que mostramos vuelve a entrar igual
 * (`12.500` se lee 12500, `0,75` y `0.75` se leen 0,75).
 *
 * Lo único que no pasa por acá es la exportación a Moodle: el formato GIFT
 * exige punto decimal en las respuestas numéricas (`{#0.75:0.01}`).
 */

import { fraccionDeDecimal, fraccionEnLatex, leerRespuesta } from '@/lib/fraccion'
import { esFactorizacion, factorizacionEnLatex, leerProducto, productoEscrito } from '@/lib/factorizacion'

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

/**
 * Un número escrito en un texto de la IA (enunciado, opción, explicación) con
 * punto decimal. Sólo se toca un punto entre dígitos que no sea parte de una
 * cadena (`1.2.3`, `192.168.0.1`, una fecha `19.11.2026`) y que no sea
 * ambiguo: `1.500` con tres cifras después del punto es, en un texto en
 * español, mil quinientos, así que queda como está.
 */
const DECIMAL_CON_PUNTO = /(?<![\d.,])(-?)(\d+)\.(\d+)(?![\d]|[.,]\d)/g

/** Funciones de la escuela: «sen(0.5)» es matemática, «range(0.5)» es código. */
const FUNCIONES_DE_AULA = new Set(['sen', 'sin', 'cos', 'tan', 'tg', 'cot', 'sec', 'csc', 'cosec', 'arcsen', 'arcsin', 'arccos', 'arctan', 'arctg', 'log', 'ln', 'exp', 'lim', 'max', 'min', 'mcd', 'mcm', 'raiz', 'abs'])
/** Nombres que, pegados a «=», solo se escriben así en código o en una etiqueta. */
const ATRIBUTOS = /^(width|height|scale|size|alpha|beta|rate|lr|step|timeout|ratio|margin|padding|opacity|zoom|delay|version)$/i

/**
 * EQD7.3 · ¿El número con punto es de código o de una versión? Solo con señales claras: ante la duda es matemática.
 * `antes` y `despues` son lo que lo rodea en su renglón.
 */
function esDeCodigo(antes: string, despues: string): boolean {
  // Pegado a letras («v1.5», «1.5em») o detrás de «HTTP/».
  if (/\p{L}$/u.test(antes) || /^(em|rem|px|vh|vw|vmin|vmax|fr)(?![\p{L}])/u.test(despues) || /\p{L}{2,}\/$/u.test(antes)) return true
  // `width=2.5`, `max_value=0.5`, `stepSize=0.5`; no «x=2.5» ni «AB=2.5».
  const atributo = /(?<![\p{L}\d_])([A-Za-z_]\w*)=["']?$/u.exec(antes)?.[1]
  if (atributo && (ATRIBUTOS.test(atributo) || /_|[a-z][A-Z]/.test(atributo))) return true
  // Adentro del paréntesis de un llamado (`range(0.5)`, `if (x > 2.5)`), no de «f(2.5)» ni «sen(0.5)».
  const llamado = /(?<![\p{L}\d_])(?:(if|while|for|elif)\s*|([A-Za-z_][\w.]*[A-Za-z_]))\((?:[^()]*)$/u.exec(antes)
  if (llamado && (llamado[1] || !FUNCIONES_DE_AULA.has(llamado[2].toLowerCase()))) return true
  // El renglón es una instrucción: termina en «;» y asigna o declara, o abre o cierra un bloque.
  const renglon = `${antes}0${despues}`.trim()
  if (/;$/.test(renglon) && (renglon.includes('=') || /^(return|float|double|int|var|let|const)\b/.test(renglon))) return true
  return /\{$/.test(renglon) || (renglon.includes('{') && /;\s*\}/.test(renglon))
}

/**
 * Pasa a coma decimal los números con punto de un texto generado. Respeta lo
 * que está entre comillas invertidas (código: `x = 3.14` en un ejercicio de
 * programación es punto). Dentro de una fórmula (`$…$`) la coma va como `{,}`
 * para que KaTeX no le agregue el espacio de un signo de puntuación.
 *
 * Un decimal largo de máquina (`0.9166666666666666`, ocho cifras o más) se
 * redondea con `formatearNumero`: nadie lo escribió así a propósito.
 */
export function comaDecimal(texto: string): string {
  if (typeof texto !== 'string' || !texto.includes('.')) return texto
  // Dónde va cada tramo, para mirar su renglón entero.
  let hasta = 0
  return texto
    .split(/(`[^`]*`)/)
    .map((tramo) => {
      const inicio = hasta
      hasta += tramo.length
      let corrido = inicio
      if (tramo.startsWith('`') && tramo.endsWith('`') && tramo.length > 1) return tramo
      return tramo
        .split(/(\$\$[\s\S]*?\$\$|\$(?:\\[$]|[^$])+?\$)/)
        .map((parte) => {
          const esFormula = parte.startsWith('$') && parte.endsWith('$') && parte.length > 1
          const base = corrido
          corrido += parte.length
          return parte.replace(DECIMAL_CON_PUNTO, (todo, signo: string, entera: string, decimal: string, donde: number) => {
            if (!esFormula) {
              const en = base + donde
              const antes = texto.slice(texto.lastIndexOf('\n', en - 1) + 1, en)
              const salto = texto.indexOf('\n', en + todo.length)
              if (esDeCodigo(antes, texto.slice(en + todo.length, salto < 0 ? texto.length : salto))) return todo
            }
            if (decimal.length === 3 && entera !== '0' && entera.length <= 3) return todo
            let resultado: string
            if (decimal.length >= 8) {
              resultado = formatearNumero(Number(`${signo}${entera}.${decimal}`))
            } else {
              resultado = `${signo}${entera},${decimal}`
            }
            return esFormula ? resultado.replace(/,/g, '{,}') : resultado
          })
        })
        .join('')
    })
    .join('')
}

/**
 * La respuesta correcta de una pregunta numérica, como se le muestra al
 * docente o al alumno: `0,75`, o `3,5 (± 0,1)` si la pregunta trae margen.
 */
export function respuestaNumerica(
  correcta: number,
  tolerancia?: number | null,
  fraccion?: { numerador: number; denominador: number } | null,
  /** L49 (C603): un decimal que termina se muestra como se escribió, sin la fracción deducida (la revisión de la docente). */
  opciones: { sinFraccionDeducida?: boolean } = {},
): string {
  // K2: si la respuesta es una fracción, se muestra como fracción (KaTeX).
  if (fraccion && Number.isInteger(fraccion.numerador) && Number.isInteger(fraccion.denominador) && fraccion.denominador !== 0) {
    return fraccionEnLatex(fraccion)
  }
  const valor = formatearNumero(Number(correcta))
  const margen = typeof tolerancia === 'number' && tolerancia > 0 ? ` ± ${formatearNumero(tolerancia)}` : ''
  // O5: las preguntas de antes de K2 no traen `fraccion`. Si el decimal es una
  // fracción simple, se muestra la fracción además del decimal: "3/4 (0,75)".
  // Con margen, sólo si es periódica ("5/12 (0,4167 ± 0,001)": ahí el margen
  // es el redondeo); "3,5 ± 0,1" es una medida y queda como está. Sólo al
  // mostrar: el dato guardado no se toca.
  const simple = fraccionSimple(Number(correcta))
  // EQC1.8: un decimal que termina y pasa de 10 va solo («280,5»): «561/2» no se reconoce como la misma cuenta.
  const seReconoce = simple !== null && (esPeriodica(simple) || (!opciones.sinFraccionDeducida && !margen && Math.abs(Number(correcta)) <= 10))
  if (simple && seReconoce) return `${fraccionEnLatex(simple)} (${valor}${margen})`
  return margen ? `${valor} (±${margen.slice(2)})` : valor
}

/** ¿El decimal de esta fracción no termina? (el denominador tiene otro primo que 2 y 5) */
function esPeriodica({ denominador }: { denominador: number }): boolean {
  let d = Math.abs(denominador)
  while (d % 2 === 0) d /= 2
  while (d % 5 === 0) d /= 5
  return d > 1
}

/** O5: el denominador más grande que cuenta como "fracción simple". */
export const DENOMINADOR_SIMPLE = 20

/**
 * La fracción simple de un decimal (denominador hasta 20, irreducible), si la
 * hay: `0.75` → 3/4; `0.9166666666666666` (lo que guarda la máquina de 11/12)
 * → 11/12. Un entero, o un decimal que no es una fracción chica, da null.
 */
export function fraccionSimple(valor: number): { numerador: number; denominador: number } | null {
  if (!Number.isFinite(valor) || Number.isInteger(valor)) return null
  const f = fraccionDeDecimal(valor, DENOMINADOR_SIMPLE)
  return f && f.denominador > 1 ? f : null
}

/**
 * La respuesta correcta de una numérica, lista para KaTeX. L3: una
 * factorización va como producto de potencias (`2^{2} \cdot 3 \cdot 5`), también
 * las guardadas sin `forma` cuya consigna pide factorizar.
 */
export function respuestaCorrectaNumerica(pregunta: {
  correctAnswer: number
  tolerance?: number | null
  fraccion?: { numerador: number; denominador: number } | null
  forma?: unknown
  question?: unknown
}, opciones: { sinFraccionDeducida?: boolean } = {}): string {
  if (esFactorizacion(pregunta)) return factorizacionEnLatex(Number(pregunta.correctAnswer))
  return respuestaNumerica(Number(pregunta.correctAnswer), pregunta.tolerance, pregunta.fraccion, opciones)
}

/**
 * K2: la respuesta del alumno como la escribió cuando es una fracción (`6/8`
 * se muestra `\frac{6}{8}`, no `0,75`: si no la simplificó, tiene que verse).
 * Sin texto guardado (las respuestas de antes) o con un decimal, el número.
 */
export function respuestaEscrita(valor: number, texto?: string | null): string {
  if (typeof texto === 'string' && texto.trim()) {
    const lectura = leerRespuesta(texto, { admiteMixto: true })
    // L3: lo que no es un número pero sí un producto (`2x2x3x5`, `2.2.3.5`)
    // se muestra como producto, no como 60. Primero el número: `0.75` es 0,75.
    if (!lectura) {
      const producto = leerProducto(texto)
      if (producto && (producto.factores.length > 1 || producto.factores[0].exponente > 1)) return productoEscrito(texto) ?? texto
    }
    if (lectura?.fraccion) return lectura.mixto ? texto.trim().replace(/\s+/g, ' ') : fraccionEnLatex(lectura.fraccion)
  }
  return formatearNumero(valor)
}
