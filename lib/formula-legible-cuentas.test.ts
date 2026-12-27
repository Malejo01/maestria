import { describe, expect, it } from 'vitest'
import { textoLegible } from './formula-legible'

/**
 * EQD7.1 (revisión) · Fórmulas generadas: lo que se lee tiene que dar la misma cuenta. El valor esperado se arma junto
 * con la fórmula; la salida la calcula un evaluador estricto, que además rechaza lo que se puede leer de dos maneras.
 */
const VARIABLES: Record<string, number> = { x: 1.7, y: 2.3, a: 1.3, m: 3, n: 2, π: Math.PI }
const SUBIDOS = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ'
const BAJADOS = '0123456789+-n'

function evaluar(texto: string): number {
  let i = 0
  /** Barras de valor absoluto abiertas: la que sigue cierra. */
  let barras = 0
  const espacios = () => {
    while (texto[i] === ' ') i += 1
  }
  const mira = () => {
    espacios()
    return texto[i] ?? ''
  }
  const fallar = (por: string): never => {
    throw new Error(`${por} en «${texto}» (posición ${i})`)
  }
  const empiezaFactor = (c: string) => /[\d\p{L}([{|√∛]/u.test(c)

  function suma(): number {
    let v = termino()
    while (mira() === '+' || mira() === '-') v = texto[i++] === '+' ? v + termino() : v - termino()
    return v
  }
  function termino(): number {
    let v = conSigno()
    let dividio = false
    for (;;) {
      const c = mira()
      if (c === '·' || c === '×') {
        i += 1
        v *= conSigno()
        dividio = false
      } else if (c === '/' || c === ':' || c === '÷') {
        i += 1
        v /= conSigno()
        dividio = true
      } else if (empiezaFactor(c) && !(c === '|' && barras > 0)) {
        if (dividio) fallar('pegado después de dividir')
        v *= factor()
      } else return v
    }
  }
  function conSigno(): number {
    if (mira() === '-') {
      i += 1
      return -conSigno()
    }
    return factor()
  }
  function factor(): number {
    const c = mira()
    const funcion = /^(sin|log)/.exec(texto.slice(i))
    if (funcion) {
      i += 3
      const v = (funcion[1] === 'sin' ? Math.sin : Math.log)(factor())
      if (empiezaFactor(texto[i] ?? '') && !(texto[i] === '|' && barras > 0)) fallar('pegado después de una función')
      return v
    }
    // Raíz enésima: «⁵√x».
    const indice = new RegExp(`^([${SUBIDOS}]+)√`).exec(texto.slice(i))
    if (indice) {
      i += indice[0].length
      const k = evaluarAparte([...indice[1]].map((s) => BAJADOS[SUBIDOS.indexOf(s)]).join(''))
      const v = primario() ** (1 / k)
      if (empiezaFactor(texto[i] ?? '') && !(texto[i] === '|' && barras > 0)) fallar('pegado después de una raíz')
      return v
    }
    let v = primario()
    let caret = false
    for (;;) {
      if (SUBIDOS.includes(texto[i] ?? ' ')) {
        let exponente = ''
        while (SUBIDOS.includes(texto[i] ?? ' ')) exponente += BAJADOS[SUBIDOS.indexOf(texto[i++])]
        v **= evaluarAparte(exponente)
      } else if (texto[i] === '^') {
        i += 1
        v **= primario()
        caret = true
      } else break
    }
    // Signos y unidades no cambian el número que acompañan.
    const cola = /^( ?%|°| km)/.exec(texto.slice(i))
    if (cola) i += cola[0].length
    if (caret && empiezaFactor(texto[i] ?? '') && !(texto[i] === '|' && barras > 0)) fallar('pegado después de ^')
    return v
  }
  function primario(): number {
    const c = mira()
    const numero = /^\d+/.exec(texto.slice(i))
    if (numero) {
      i += numero[0].length
      // Número mixto: «1 1/2», y lo que venga después («1 1/2 km»).
      const mixto = /^ (\d+)\/(\d+)/.exec(texto.slice(i))
      if (mixto) {
        i += mixto[0].length
        return Number(numero[0]) + Number(mixto[1]) / Number(mixto[2])
      }
      if (/^ +\d/.test(texto.slice(i))) fallar('dos números seguidos')
      return Number(numero[0])
    }
    if (c === '√' || c === '∛') {
      i += 1
      const v = primario() ** (1 / (c === '√' ? 2 : 3))
      if (empiezaFactor(texto[i] ?? '') && !(texto[i] === '|' && barras > 0)) fallar('pegado después de una raíz')
      return v
    }
    if (c === '(' || c === '[' || c === '{' || c === '|') {
      i += 1
      const afuera = barras
      barras = c === '|' ? afuera + 1 : 0
      const v = suma()
      barras = afuera
      const cierre = { '(': ')', '[': ']', '{': '}', '|': '|' }[c]
      if (mira() !== cierre) fallar('sin cerrar')
      i += 1
      return c === '|' ? Math.abs(v) : v
    }
    if (c in VARIABLES) {
      i += 1
      return VARIABLES[c]
    }
    return fallar('no se entiende')
  }
  const v = suma()
  if (mira()) fallar('sobra')
  return v
}
const evaluarAparte = (t: string) => evaluar(t)

interface Formula {
  tex: string
  valor: number
  /** Para saber cuándo dos pegadas son un número mixto. */
  entero?: boolean
  deEnteros?: boolean
}
function azar(semilla: number) {
  let s = semilla
  return (n: number) => {
    s = (s * 48271) % 2147483647
    return s % n
  }
}
function generar(r: (n: number) => number, hondo: number): Formula {
  if (hondo <= 0 || r(5) === 0) {
    const hoja = r(10)
    if (hoja >= 6) {
      // Mixtos, solos o con unidad, %, grado, letra o paréntesis.
      const [k, p, q] = [1 + r(9), 1 + r(8), 2 + r(8)]
      const [cola, por] = ([['', 1], ['\\%', 1], ['^\\circ', 1], ['\\,\\text{km}', 1], ['\\text{ km}', 1], ['x', VARIABLES.x], ['\\left(y\\right)', VARIABLES.y]] as const)[r(7)]
      return { tex: `${k}\\frac{${p}}{${q}}${cola}`, valor: (k + p / q) * por }
    }
    if (hoja === 0) return { tex: 'x', valor: VARIABLES.x }
    if (hoja === 1) return { tex: 'y', valor: VARIABLES.y }
    if (hoja === 2) return { tex: '\\pi', valor: Math.PI }
    const k = 2 + r(8)
    return { tex: String(k), valor: k, entero: true }
  }
  const A = generar(r, hondo - 1)
  const B = generar(r, hondo - 1)
  const a = `{${A.tex}}`
  const b = `{${B.tex}}`
  const junto = A.entero && B.deEnteros ? A.valor + B.valor : A.valor * B.valor
  switch (r(18)) {
    case 0:
      return { tex: `\\frac${a}${b}`, valor: A.valor / B.valor, deEnteros: A.entero && B.entero }
    case 13:
{
      const k = r(2) ? 3 : 5
      return { tex: `\\sqrt[${k}]${a}`, valor: A.valor ** (1 / k) }
    }
    case 14:
      return { tex: `${a} \\times ${b}`, valor: A.valor * B.valor }
    case 15:
      return { tex: `${a}/${b}`, valor: A.valor / B.valor }
    case 16:
      return { tex: `\\sin${a}`, valor: Math.sin(A.valor) }
    case 17: {
      if (r(2)) return { tex: `\\log${a}`, valor: Math.log(A.valor) }
      const suma = r(2) === 0
      const s = Math.sin(-VARIABLES.x)
      return { tex: `\\sin -x ${suma ? '+' : '\\cdot'} ${b}`, valor: suma ? s + B.valor : s * B.valor }
    }
    case 1: {
      const [e, v] = ([['2', 2], ['3', 3], ['-1', -1], ['m', VARIABLES.m], ['\\pi', Math.PI], ['{n+1}', VARIABLES.n + 1]] as const)[r(6)]
      return { tex: `${a}^{${e}}`, valor: A.valor ** v }
    }
    case 2:
      return { tex: `\\sqrt{${A.tex}}`, valor: Math.sqrt(A.valor) }
    case 3:
      return { tex: `${a}${b}`, valor: junto }
    case 4:
      return { tex: `${a} \\cdot ${b}`, valor: A.valor * B.valor }
    case 5:
      return { tex: `${a}:${b}`, valor: A.valor / B.valor }
    case 6:
      return { tex: `${a} \\div ${b}`, valor: A.valor / B.valor }
    case 7:
      return { tex: `${a}+${b}`, valor: A.valor + B.valor }
    case 8:
      return { tex: `${a}-${b}`, valor: A.valor - B.valor }
    case 9:
      return { tex: `{-${a}}`, valor: -A.valor }
    case 10:
      return { tex: `\\left(${A.tex}\\right)${b}`, valor: A.valor * B.valor }
    case 11:
      return { tex: `\\left|${A.tex}\\right|`, valor: Math.abs(A.valor) }
    default:
      return { tex: `\\frac${a}${b} \\left[${A.tex}\\right]`, valor: (A.valor / B.valor) * A.valor }
  }
}

/** Sin llaves ni paréntesis se lee como está dibujado: se compara la transcripción, no la cuenta. */
function lineal(r: (n: number) => number): [string, string] {
  const operando = (): [string, string] => ([['6', '6'], ['2x', '2x'], ['ab', 'ab'], ['x^2y', 'x²y'], ['a^mb', '(a^m)b'], ['10', '10']] as [string, string][])[r(6)]
  let [tex, leido] = operando()
  for (let k = 0; k < 1 + r(3); k += 1) {
    const [op, signo] = ([[':', ':'], ['/', '/'], ['+', '+'], ['-', '-'], [' \\div ', ' ÷ '], [' \\times ', ' × ']] as [string, string][])[r(6)]
    const [t, l] = operando()
    tex += op + t
    leido += signo + l
  }
  return [`$$${tex}$$`, leido]
}

const cerca = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(b))

describe('textoLegible · la cuenta no cambia', () => {
  it('el evaluador rechaza lo ambiguo y entiende lo demás', () => {
    for (const malo of ['1/2x', '√2x', 'a^mn', '2 3', '(1']) expect(() => evaluar(malo)).toThrow()
    expect(evaluar('1 1/2')).toBe(1.5)
    expect(evaluar('-2²')).toBe(-4)
  })

  it.each([2026, 7, 99, 12345])('6000 fórmulas generadas (semilla %i)', (semilla) => {
    const r = azar(semilla)
    const mal: string[] = []
    let revisadas = 0
    for (let k = 0; k < 6000 && mal.length < 8; k += 1) {
      const f = generar(r, 1 + r(4))
      // Borde con el texto: a veces pegada a un número o a una letra.
      const borde = r(6)
      const entrada = borde === 0 ? `2$${f.tex}$` : borde === 1 ? `$${f.tex}$x` : `$${f.tex}$`
      const esperado = borde === 1 ? f.valor * VARIABLES.x : f.valor
      if (!Number.isFinite(esperado) || Math.abs(esperado) > 1e9) continue
      const salida = textoLegible(entrada)
      // «2 1/2» pegado desde el texto es un número mixto, como se ve dibujado.
      if (borde === 0 && /^ ?\d+\/\d+$/.test(salida.slice(1))) continue
      revisadas += 1
      try {
        const valor = evaluar(salida.replace(/(\d),(\d)/g, '$1.$2'))
        const quiere = borde === 0 ? 2 * f.valor : esperado
        if (!cerca(valor, quiere)) mal.push(`${entrada} → ${salida} = ${valor}, era ${quiere}`)
      } catch (error) {
        mal.push(`${entrada} → ${(error as Error).message}`)
      }
    }
    expect(mal).toEqual([])
    expect(revisadas).toBeGreaterThan(4000)
  })

  it('operandos sin llaves: se leen como están escritos', () => {
    const r = azar(31)
    for (let k = 0; k < 2000; k += 1) {
      const [entrada, leido] = lineal(r)
      expect(textoLegible(entrada), entrada).toBe(leido)
    }
  })
})
