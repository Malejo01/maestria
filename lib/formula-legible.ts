import { comaDecimal } from '@/lib/numeros'
import { partirFormulas } from '@/lib/partir-formulas'

/**
 * EQD7.1 · Una fórmula en texto corrido, para donde no se puede dibujar (un `<option>`, un nombre accesible). La regla:
 * ante la duda se agregan paréntesis, y lo que no se sabe convertir queda como estaba escrito. Nunca algo que diga otra cosa.
 */

const SIMBOLOS: Record<string, string> = {
  cdot: '·', pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', theta: 'θ', lambda: 'λ', mu: 'μ', sigma: 'σ',
  Sigma: 'Σ', phi: 'φ', omega: 'ω', Omega: 'Ω', infty: '∞', angle: '∠', degree: '°', emptyset: '∅', ldots: '…', dots: '…', cdots: '⋯',
}
/** Van con aire a los lados. */
const OPERADORES: Record<string, string> = {
  times: '×', div: '÷', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', to: '→', rightarrow: '→',
  Rightarrow: '⇒', in: '∈', cup: '∪', cap: '∩', subset: '⊂',
}
const FUNCIONES = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'lim', 'max', 'min', 'exp', 'arcsin', 'arccos', 'arctan'])
const SIN_DIBUJO = new Set(['left', 'right', 'displaystyle', 'limits'])
const DE_TEXTO = new Set(['text', 'textbf', 'textit', 'mathrm', 'mathbf', 'mathbb', 'operatorname'])
const MARCAS: Record<string, string> = { overline: '̅', vec: '⃗', hat: '̂' }
const ARRIBA: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ' }
const ABAJO: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' }

interface Pieza {
  t: string
  tipo?: 'fraccion' | 'raiz'
}

class NoSe extends Error {}

const ATOMO = /^(\d+([.,]\d+)?|\p{L}|π|√(\d+|\p{L}))[²³]?$/u
const entre = (t: string) => `(${t})`

/** El argumento que empieza en `i`: un grupo `{…}`, un comando o un carácter. */
function argumento(s: string, i: number): [string, number] {
  while (s[i] === ' ') i += 1
  if (i >= s.length) throw new NoSe()
  if (s[i] === '{') {
    let nivel = 0
    for (let j = i; j < s.length; j += 1) {
      if (s[j] === '\\') j += 1
      else if (s[j] === '{') nivel += 1
      else if (s[j] === '}' && --nivel === 0) return [s.slice(i + 1, j), j + 1]
    }
    throw new NoSe()
  }
  if (s[i] === '\\') {
    const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i))
    if (!m) throw new NoSe()
    return [m[0], i + m[0].length]
  }
  return [s[i], i + 1]
}

function convertir(s: string): string {
  const piezas: Pieza[] = []
  const poner = (t: string, tipo?: Pieza['tipo']) => piezas.push({ t, ...(tipo ? { tipo } : {}) })
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (s.startsWith('{,}', i)) {
      poner(',')
      i += 3
    } else if (c === '{') {
      const [dentro, sigue] = argumento(s, i)
      poner(convertir(dentro))
      i = sigue
    } else if (c === '}' || c === '&') {
      throw new NoSe()
    } else if (c === '~') {
      poner(' ')
      i += 1
    } else if (c === '^' || c === '_') {
      const [crudo, sigue] = argumento(s, i + 1)
      i = sigue
      const base = piezas[piezas.length - 1]
      if (!base) throw new NoSe()
      if (c === '^' && base.tipo) piezas[piezas.length - 1] = { t: entre(base.t) }
      if (c === '^' && crudo.trim() === '\\circ') {
        poner('°')
        continue
      }
      const valor = convertir(crudo)
      const mapa = c === '^' ? ARRIBA : ABAJO
      if ([...valor].every((x) => mapa[x])) poner([...valor].map((x) => mapa[x]).join(''))
      else poner(c + (ATOMO.test(valor) ? valor : entre(valor)))
    } else if (c !== '\\') {
      poner(c)
      i += 1
    } else {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i))
      if (!m) throw new NoSe()
      const nombre = m[1]
      i += m[0].length
      // El espacio que separa un comando de lo que sigue no se dibuja.
      if (/^[a-zA-Z]+$/.test(nombre)) while (s[i] === ' ') i += 1
      if (nombre === 'frac' || nombre === 'dfrac' || nombre === 'tfrac') {
        const [a, j] = argumento(s, i)
        const [b, k] = argumento(s, j)
        i = k
        const arriba = convertir(a)
        const abajo = convertir(b)
        poner(`${ATOMO.test(arriba.replace(/^-/, '')) ? arriba : entre(arriba)}/${ATOMO.test(abajo) ? abajo : entre(abajo)}`, 'fraccion')
      } else if (nombre === 'sqrt') {
        let indice = '2'
        if (s[i] === '[') {
          const fin = s.indexOf(']', i)
          if (fin < 0) throw new NoSe()
          indice = convertir(s.slice(i + 1, fin))
          i = fin + 1
        }
        const [a, j] = argumento(s, i)
        i = j
        const dentro = convertir(a)
        const signo = indice === '2' ? '√' : indice === '3' ? '∛' : indice === '4' ? '∜' : [...indice].every((x) => ARRIBA[x]) ? `${[...indice].map((x) => ARRIBA[x]).join('')}√` : null
        if (!signo) throw new NoSe()
        poner(signo + (/^(\d+([.,]\d+)?|\p{L}|π)$/u.test(dentro) ? dentro : entre(dentro)), 'raiz')
      } else if (nombre in SIMBOLOS) poner(SIMBOLOS[nombre])
      else if (nombre in OPERADORES) poner(` ${OPERADORES[nombre]} `)
      else if (FUNCIONES.has(nombre)) poner(`${nombre} `)
      else if (SIN_DIBUJO.has(nombre)) continue
      else if (DE_TEXTO.has(nombre)) {
        const [a, j] = argumento(s, i)
        i = j
        poner(a)
      } else if (nombre in MARCAS) {
        const [a, j] = argumento(s, i)
        i = j
        poner([...convertir(a)].map((x) => x + MARCAS[nombre]).join(''))
      } else if ([',', ';', ':', ' ', 'quad', 'qquad'].includes(nombre)) poner(' ')
      else if (nombre === '!') continue
      else if (['%', '$', '{', '}', '#', '_'].includes(nombre)) poner(nombre)
      else throw new NoSe()
    }
  }
  return unir(piezas)
}

/** Junta las piezas: una fracción pegada a otra cosa va entre paréntesis, y tras una raíz un «·». */
function unir(piezas: Pieza[]): string {
  let salida = ''
  piezas.forEach((pieza, i) => {
    const antes = salida.trimEnd().slice(-1)
    const despues = piezas.slice(i + 1).map((p) => p.t).join('').trimStart()
    const pegadoDespues = /^[\p{L}\d(√∛∜!/]/u.test(despues)
    if (pieza.tipo === 'fraccion') {
      if (/\d/.test(antes) && /^\d+\/\d+$/.test(pieza.t) && !pegadoDespues) salida = `${salida.trimEnd()} ${pieza.t}`
      else salida += /[\p{L}\d)\]/÷^²³]/u.test(antes) || pegadoDespues ? entre(pieza.t) : pieza.t
    } else {
      salida += pieza.tipo === 'raiz' && /^[\p{L}\d(]/u.test(despues) ? `${pieza.t}·` : pieza.t
    }
  })
  return salida.replace(/ {2,}/g, ' ').trim()
}

function formulaLegible(pedazo: string): string {
  const signos = pedazo.startsWith('$$') ? 2 : 1
  const fuente = pedazo.slice(signos, -signos)
  try {
    return convertir(fuente)
  } catch (error) {
    if (!(error instanceof NoSe)) throw error
    return fuente.trim()
  }
}

export function textoLegible(texto: string): string {
  return comaDecimal(
    partirFormulas(texto)
      .map((p) => (p.formula ? formulaLegible(p.texto) : p.texto.replace(/\\\$/g, '$')))
      .join(''),
  )
}

/** Los textos de una lista de opciones: dos distintas nunca se leen igual. */
export function textosLegibles(lista: readonly string[]): string[] {
  const legibles = lista.map(textoLegible)
  const distintas = new Map<string, string[]>()
  lista.forEach((original, i) => {
    const vistas = distintas.get(legibles[i]) ?? []
    if (!vistas.includes(original)) distintas.set(legibles[i], [...vistas, original])
  })
  return legibles.map((legible, i) => {
    const iguales = distintas.get(legible)!
    return iguales.length > 1 ? `${legible} — opción ${iguales.indexOf(lista[i]) + 1}` : legible
  })
}
