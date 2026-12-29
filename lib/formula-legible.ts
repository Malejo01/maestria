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
  lt: '<', gt: '>', colon: ':',
  times: '×', div: '÷', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', to: '→', rightarrow: '→',
  Rightarrow: '⇒', in: '∈', cup: '∪', cap: '∩', subset: '⊂',
}
const FUNCIONES = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'lim', 'max', 'min', 'exp', 'arcsin', 'arccos', 'arctan'])
const SIN_DIBUJO = new Set(['left', 'right', 'displaystyle', 'limits'])
const DE_TEXTO = new Set(['text', 'textbf', 'textit', 'mathrm', 'mathbf', 'mathbb', 'operatorname'])
const MARCAS: Record<string, string> = { overline: '̅', vec: '⃗', hat: '̂' }
const ARRIBA: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ' }
const ABAJO: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' }

/**
 * Qué es cada pieza, para saber si pegada a otra cambiaría la cuenta. `numero` es el escrito tal cual (puede ser mixto);
 * `signo` es un menos delante de una sola pieza; `caret` es un exponente que no se pudo subir (`a^m`); `aplicada` es una
 * función con su argumento (`sin x`), y `mixto`, un entero con una fracción de enteros.
 */
type Nivel = 'numero' | 'atomo' | 'unidad' | 'potencia' | 'caret' | 'raiz' | 'funcion' | 'aplicada' | 'mixto' | 'fraccion' | 'producto' | 'signo' | 'suma'
interface Armado {
  t: string
  n: Nivel
  /** Qué es lo último, para lo que venga pegado después. */
  fin?: Nivel
}
type Pieza = Armado | { op: string }

class NoSe extends Error {}

const esOp = (p: Pieza | undefined): p is { op: string } => Boolean(p && 'op' in p)
const esFactor = (p: Pieza | undefined): p is Armado => Boolean(p && !('op' in p))
const DIVIDE = /^\s*[:/÷]\s*$/
const entre = (t: string) => `(${t})`
/** «⁵√x»: pegado a algo, el índice se leería como su exponente («2⁵√x»). */
const CON_INDICE = /^[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ⁺⁻]+√/
/** Lo que se puede poner arriba o abajo de una barra sin paréntesis. */
const SIMPLE: Nivel[] = ['numero', 'atomo', 'potencia', 'raiz']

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

/** El paréntesis, corchete, llave escrita o barra que empieza o termina en `i`, y cuánto ocupa. */
function borde(s: string, i: number): { c: string; largo: number; abre: boolean } | null {
  if ('([)]'.includes(s[i])) return { c: s[i], largo: 1, abre: s[i] === '(' || s[i] === '[' }
  if (s[i] === '\\' && (s[i + 1] === '{' || s[i + 1] === '}')) return { c: s[i + 1], largo: 2, abre: s[i + 1] === '{' }
  return null
}

/** Lo de adentro de un paréntesis abierto antes de `i`: hasta su cierre (vale cualquiera: `(0; 1]`). */
function hastaElCierre(s: string, i: number): [string, string, number] {
  let nivel = 1
  for (let j = i; j < s.length; j += 1) {
    if (s[j] === '{') j = argumento(s, j)[1] - 1
    else {
      const b = borde(s, j)
      if (b) {
        nivel += b.abre ? 1 : -1
        if (nivel === 0) return [s.slice(i, j), b.c, j + b.largo]
        j += b.largo - 1
      } else if (s[j] === '\\') j += 1
    }
  }
  throw new NoSe()
}

/** El otro `|` de un valor absoluto, al mismo nivel; -1 si es una barra suelta (`P(A|B)`). */
function otraBarra(s: string, i: number): number {
  let nivel = 0
  for (let j = i; j < s.length; j += 1) {
    if (s[j] === '{') j = argumento(s, j)[1] - 1
    else {
      const b = borde(s, j)
      if (b) {
        nivel += b.abre ? 1 : -1
        if (nivel < 0) return -1
        j += b.largo - 1
      } else if (s[j] === '\\') j += 1
      else if (s[j] === '|' && nivel === 0) return j
    }
  }
  return -1
}

/** Cuántos valores absolutos hay alrededor de lo que se está leyendo. */
let dentroDeBarras = 0

/** `|…|`. Uno adentro de otro va entre paréntesis: «|x|y||» no dice cuál barra cierra cuál. */
function valorAbsoluto(dentro: string): string {
  dentroDeBarras += 1
  try {
    const t = `|${convertir(dentro).t}|`
    return dentroDeBarras > 1 ? entre(t) : t
  } finally {
    dentroDeBarras -= 1
  }
}

function leer(s: string): Pieza[] {
  const piezas: Pieza[] = []
  const poner = (t: string, n: Nivel = 'atomo') => piezas.push({ t, n })
  const op = (texto: string) => piezas.push({ op: texto })
  /** Un entero junto a una fracción de dos enteros es un número mixto, lo que sea que venga después. */
  const juntarMixto = () => {
    const fraccion = piezas[piezas.length - 1]
    if (!esFactor(fraccion) || !/^\d+\/\d+$/.test(fraccion.t)) return
    let k = piezas.length - 2
    while (esOp(piezas[k]) && !(piezas[k] as { op: string }).op.trim()) k -= 1
    const entero = piezas[k]
    if (esFactor(entero) && /^\d+$/.test(entero.t)) piezas.splice(k, piezas.length - k, { t: `${entero.t} ${fraccion.t}`, n: 'mixto' })
  }
  /** Lo que va detrás de una pieza (`%`, `°`, `!`): se le pega, con paréntesis si no es simple. */
  const despues = (signo: string) => {
    const base = piezas[piezas.length - 1]
    if (!esFactor(base)) return op(signo)
    if (base.n === 'mixto') {
      piezas[piezas.length - 1] = { t: base.t + (signo === '%' ? ' %' : signo), n: 'mixto' }
      return
    }
    const simple = base.n === 'numero' || base.n === 'atomo' || base.n === 'potencia'
    piezas[piezas.length - 1] = { t: (simple ? base.t : entre(base.t)) + signo, n: 'potencia' }
  }
  let i = 0
  while (i < s.length) {
    const c = s[i]
    const numero = /^\d+((\{,\}|[.,])\d+)*/.exec(s.slice(i))
    const b = borde(s, i)
    if (numero) {
      poner(numero[0].replace(/\{,\}/g, ','), 'numero')
      i += numero[0].length
    } else if (b) {
      if (!b.abre) throw new NoSe()
      const [dentro, cierre, sigue] = hastaElCierre(s, i + b.largo)
      poner(b.c + convertir(dentro).t + cierre)
      i = sigue
    } else if (c === '|') {
      const fin = otraBarra(s, i + 1)
      if (fin < 0) {
        op('|')
        i += 1
      } else {
        poner(valorAbsoluto(s.slice(i + 1, fin)))
        i = fin + 1
      }
    } else if (s.startsWith('{,}', i)) {
      op(',')
      i += 3
    } else if (c === '{') {
      const [dentro, sigue] = argumento(s, i)
      const g = convertir(dentro)
      // Un grupo es una sola pieza; un número agrupado no arma un número mixto.
      if (g.t) piezas.push(esSoloOp(dentro) ? { op: g.t } : { t: g.t, n: g.n === 'numero' ? 'atomo' : g.n, fin: g.fin })
      juntarMixto()
      i = sigue
    } else if (c === '}' || c === '&') {
      throw new NoSe()
    } else if (c === ' ' || c === '~') {
      // Los espacios de la fuente no se dibujan: solo se conservan alrededor de un operador.
      if (esOp(piezas[piezas.length - 1])) (piezas[piezas.length - 1] as { op: string }).op += ' '
      else if (/^\s*([-+=<>:/×÷·±≤≥≠≈→⇒]|$)/.test(s.slice(i + 1)) && piezas.length) piezas.push({ op: ' ' })
      i += 1
    } else if (c === '^' || c === '_') {
      const [crudo, sigue] = argumento(s, i + 1)
      i = sigue
      while (piezas.length && esOp(piezas[piezas.length - 1]) && !(piezas[piezas.length - 1] as { op: string }).op.trim()) piezas.pop()
      const base = piezas[piezas.length - 1]
      if (!esFactor(base)) throw new NoSe()
      // Sobre otra potencia, una fracción, una raíz o un grupo, el exponente va sobre el paréntesis.
      const sirve = base.n === 'numero' || base.n === 'atomo' || base.n === 'funcion' || base.n === 'unidad' || (base.n === 'mixto' && crudo.trim() === '\\circ') || (c === '^' && base.n === 'potencia' && /[₀-₉]$/.test(base.t))
      const texto = sirve ? base.t : entre(base.t)
      if (c === '^' && crudo.trim() === '\\circ') {
        piezas[piezas.length - 1] = { t: `${texto}°`, n: base.n === 'mixto' ? 'mixto' : 'potencia' }
        continue
      }
      const valor = convertir(crudo)
      const mapa = c === '^' ? ARRIBA : ABAJO
      const sube = [...valor.t].every((x) => mapa[x])
      const marca = sube ? [...valor.t].map((x) => mapa[x]).join('') : c + (valor.n === 'numero' || valor.n === 'atomo' ? valor.t : entre(valor.t))
      const n: Nivel = base.n === 'funcion' ? 'funcion' : base.n === 'unidad' ? 'unidad' : !sube ? 'caret' : c === '^' ? 'potencia' : 'atomo'
      piezas[piezas.length - 1] = { t: texto + marca, n }
    } else if (c !== '\\') {
      i += 1
      if (/\p{L}/u.test(c)) poner(c)
      else if ('%°!\'′'.includes(c)) despues(c)
      else if (/[√∞π∅…]/u.test(c)) poner(c)
      else op(c)
    } else {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i))
      if (!m) throw new NoSe()
      const nombre = m[1]
      i += m[0].length
      // El espacio que separa un comando de lo que sigue no se dibuja.
      if (/^[a-zA-Z]+$/.test(nombre)) while (s[i] === ' ' && !(nombre in SIMBOLOS)) i += 1
      if (nombre === 'frac' || nombre === 'dfrac' || nombre === 'tfrac') {
        const [a, j] = argumento(s, i)
        const [d, k] = argumento(s, j)
        i = k
        const arriba = convertir(a)
        const abajo = convertir(d)
        const t = `${SIMPLE.includes(arriba.n) || arriba.n === 'signo' ? arriba.t : entre(arriba.t)}/${SIMPLE.includes(abajo.n) ? abajo.t : entre(abajo.t)}`
        poner(t, 'fraccion')
        juntarMixto()
      } else if (nombre === 'sqrt') {
        let indice = '2'
        while (s[i] === ' ') i += 1
        if (s[i] === '[') {
          const fin = s.indexOf(']', i)
          if (fin < 0) throw new NoSe()
          indice = convertir(s.slice(i + 1, fin)).t
          i = fin + 1
        }
        const [a, j] = argumento(s, i)
        i = j
        const dentro = convertir(a)
        const signo = indice === '2' ? '√' : indice === '3' ? '∛' : indice === '4' ? '∜' : [...indice].every((x) => ARRIBA[x]) ? `${[...indice].map((x) => ARRIBA[x]).join('')}√` : null
        if (!signo) throw new NoSe()
        poner(signo + (dentro.n === 'numero' || dentro.n === 'atomo' && [...dentro.t].length === 1 ? dentro.t : entre(dentro.t)), 'raiz')
      } else if (nombre === 'cdot') op('·')
      else if (nombre in SIMBOLOS) poner(SIMBOLOS[nombre])
      else if (nombre in OPERADORES) op(`${esOp(piezas[piezas.length - 1]) && / $/.test((piezas[piezas.length - 1] as { op: string }).op) ? '' : ' '}${OPERADORES[nombre]} `)
      else if (FUNCIONES.has(nombre)) poner(nombre, 'funcion')
      else if (nombre === 'left' && s[i] === '|') {
        // Con `\left|` y `\right|` se sabe cuál abre y cuál cierra, aunque haya barras adentro.
        const marcas = /\\(left|right)\|/g
        marcas.lastIndex = i + 1
        let nivel = 1
        let m2: RegExpExecArray | null = null
        while (nivel && (m2 = marcas.exec(s))) nivel += m2[1] === 'left' ? 1 : -1
        if (!m2) throw new NoSe()
        poner(valorAbsoluto(s.slice(i + 1, m2.index)))
        i = marcas.lastIndex
      } else if (SIN_DIBUJO.has(nombre)) {
        if (s[i] === '.') throw new NoSe()
      } else if (DE_TEXTO.has(nombre)) {
        const [a, j] = argumento(s, i)
        i = j
        poner(a, nombre === 'text' || nombre === 'mathrm' ? 'unidad' : 'atomo')
      } else if (nombre in MARCAS) {
        const [a, j] = argumento(s, i)
        i = j
        poner([...convertir(a).t].map((x) => x + MARCAS[nombre]).join(''))
      } else if ([',', ';', ':', ' ', 'quad', 'qquad'].includes(nombre)) {
        if (s[i] !== ' ') piezas.push({ op: ' ' })
      } else if (nombre === '!') continue
      else if (nombre === '%') despues('%')
      else if (nombre === '$' || nombre === '#' || nombre === '_') poner(nombre)
      else throw new NoSe()
    }
  }
  return piezas
}

const esSoloOp = (s: string) => /^\s*([-+=<>:/]|\\(times|div|cdot|pm))\s*$/.test(s)

/** `sin -x` es «sin(-x)»: el signo y lo que le sigue son el argumento de la función. */
function argumentosConSigno(piezas: Pieza[]): Pieza[] {
  const salida = [...piezas]
  const blanco = (p: Pieza | undefined) => esOp(p) && !p.op.trim()
  for (let i = 0; i < salida.length; i += 1) {
    const funcion = salida[i]
    if (!esFactor(funcion) || funcion.n !== 'funcion') continue
    let j = i + 1
    while (blanco(salida[j])) j += 1
    const signo = salida[j]
    if (!esOp(signo) || !/^\s*[-+]\s*$/.test(signo.op)) continue
    let k = j + 1
    while (blanco(salida[k])) k += 1
    const desde = k
    while (esFactor(salida[k])) k += 1
    if (k === desde) continue
    const argumento = unir([{ op: signo.op.trim() }, ...salida.slice(desde, k)])
    salida.splice(i + 1, k - i - 1, { t: entre(argumento.t), n: 'atomo' })
  }
  return salida
}

/** Junta las piezas. Todo lo que pegado a su vecino diría otra cuenta va entre paréntesis. */
function unir(sinArgumentos: Pieza[]): Armado {
  const piezas = argumentosConSigno(sinArgumentos)
  const vecino = (i: number, paso: 1 | -1): Pieza | undefined => {
    let j = i + paso
    while (esOp(piezas[j]) && !(piezas[j] as { op: string }).op.trim()) j += paso
    return piezas[j]
  }
  const divide = (p: Pieza | undefined) => esOp(p) && DIVIDE.test(p.op)
  const armadas: Pieza[] = []
  piezas.forEach((pieza, i) => {
    if (esOp(pieza)) {
      armadas.push(pieza)
      return
    }
    const antes = vecino(i, -1)
    const luego = vecino(i, 1)
    const pegada = esFactor(antes) || esFactor(luego)
    const dividida = divide(antes) || divide(luego)
    // Un signo delante no cuenta como vecino de una fracción ni de un producto.
    const sola = antes === undefined && luego === undefined
    const ultimo = pieza.fin ?? pieza.n
    // Tras un número mixto, una unidad se lee sola: «5 3/4 m». Otra cosa pegada pide paréntesis.
    const conOtra = (p: Pieza | undefined) => esFactor(p) && p.n !== 'unidad'
    let t = pieza.t
    if ((pieza.n === 'suma' || pieza.n === 'signo') && !sola) t = entre(t)
    else if (pieza.n === 'fraccion' && (pegada || dividida)) t = entre(t)
    else if (pieza.n === 'mixto' && (conOtra(antes) || conOtra(luego) || dividida)) t = entre(t)
    else if ((pieza.n === 'producto' || pieza.n === 'aplicada') && esFactor(antes) && antes.n === 'funcion') t = entre(t)
    else if (pieza.n === 'producto' && dividida) t = entre(t)
    else if ((ultimo === 'caret' || ultimo === 'aplicada') && esFactor(luego)) t = entre(t)
    if (esFactor(antes) && CON_INDICE.test(t)) t = entre(t)
    armadas.push(t === pieza.t ? pieza : { t, n: 'atomo' })
  })

  let t = ''
  armadas.forEach((pieza, i) => {
    if (esOp(pieza)) {
      t += pieza.op
      return
    }
    const antes = armadas[i - 1]
    if (esFactor(antes)) {
      if (antes.n === 'funcion') t += pieza.t.startsWith('(') ? '' : ' '
      else if (pieza.n === 'funcion') t += ' '
      // Dos números seguidos, o algo detrás de una raíz, se leerían como uno solo.
      else if (antes.n === 'mixto' && pieza.n === 'unidad') t += ' '
      else if (/^\d/.test(pieza.t) || ((antes.fin ?? antes.n) === 'raiz' && /^[\p{L}\d([{|√∛∜]/u.test(pieza.t))) t += '·'
    }
    t += pieza.t
  })
  t = t.replace(/ {2,}/g, ' ').trim()
  const ultima = armadas[armadas.length - 1]
  const fin = esFactor(ultima) ? (ultima.fin ?? ultima.n) : undefined

  const factores = armadas.filter(esFactor)
  const operadores = armadas.filter(esOp).map((p) => p.op.trim()).filter(Boolean)
  if (!operadores.length && factores.length > 1 && factores.some((f) => f.n === 'funcion')) return { t, n: 'aplicada', fin: 'aplicada' }
  // Una fracción entre otras piezas: pegado a esto, el todo va entre paréntesis.
  if (operadores.length && factores.some((f) => f.n === 'fraccion')) return { t, n: 'suma', fin }
  if (!operadores.length) return { t, n: factores.length === 1 ? factores[0].n : 'producto', fin }
  const [primera] = armadas
  if (esOp(primera) && /^\s*[-+±]\s*$/.test(primera.op) && operadores.length === 1 && factores.length === 1 && SIMPLE.includes(factores[0].n)) return { t, n: 'signo', fin }
  return { t, n: operadores.every((o) => o === '·' || o === '×') && !(esOp(primera)) ? 'producto' : 'suma', fin }
}

function convertir(s: string): Armado {
  return unir(leer(s.trim()))
}

/** El signo que no se separa de lo que tiene al lado: ahí la fórmula va entre paréntesis. */
const PEGA = /[\p{L}\p{N})\]√∛∜]$/u
const EMPIEZA_PEGADO = /^[\p{L}\p{N}([{|√∛∜]/u

/** `antes` y `despues` son el texto que toca la fórmula sin espacio: `2$\frac{1}{2}$` no es «21/2». */
function formulaLegible(pedazo: string, antes: string, despues: string): string {
  const signos = pedazo.startsWith('$$') ? 2 : 1
  let armada: Armado
  try {
    armada = convertir(pedazo.slice(signos, -signos))
  } catch (error) {
    if (!(error instanceof NoSe)) throw error
    return pedazo
  }
  const { n, fin } = armada
  let { t } = armada
  const izq = PEGA.test(antes)
  const der = EMPIEZA_PEGADO.test(despues)
  const barra = /[:/÷]$/.test(antes) || /^[:/÷^]/.test(despues)
  if (izq && CON_INDICE.test(t)) t = entre(t)
  if (n === 'fraccion' && /\d$/.test(antes) && !der && !barra && /^\d+\/\d+$/.test(t)) return ` ${t}`
  const suelta = n === 'suma' || n === 'signo'
  if ((suelta && (izq || der || barra)) || ((n === 'fraccion' || n === 'mixto') && (izq || der || barra)) || (n === 'producto' && barra) || (n === 'caret' && der)) return entre(t)
  if ((fin === 'caret' || fin === 'aplicada') && der) return entre(t)
  if (fin === 'raiz' && der) t = `${t}·`
  if (izq && /^\d/.test(t)) t = `·${t}`
  if (/^\d/.test(despues) && /[\p{L}\p{N}]$/u.test(t)) t = `${t}·`
  return t
}

/** `decimales`: cómo se dicen los números con punto (EQE5.5: en programación quedan como están). */
export function textoLegible(texto: string, decimales: (t: string) => string = comaDecimal): string {
  const pedazos = partirFormulas(texto)
  let salida = ''
  pedazos.forEach((p, i) => {
    if (!p.formula) salida += decimales(p.texto.replace(/\\\$/g, '$'))
    else {
      const sigue = pedazos[i + 1]
      // Otra fórmula pegada cuenta como algo pegado.
      const leida = formulaLegible(p.texto, salida.slice(-1), sigue ? (sigue.formula ? 'x' : sigue.texto) : '')
      // Lo que no se entendió queda como estaba escrito.
      salida += leida === p.texto ? leida : decimales(leida)
    }
  })
  return salida
}

/** Los textos de una lista de opciones: dos distintas nunca se leen igual. */
export function textosLegibles(lista: readonly string[], decimales: (t: string) => string = comaDecimal): string[] {
  const legibles = lista.map((t) => textoLegible(t, decimales))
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
