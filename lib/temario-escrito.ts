import { normalizeLine, isLikelyUnitLine } from '@/lib/texto-de-programa'
import { TOPES_DOCENTE } from '@/lib/topes-docente'

/**
 * CN1 · Leer los temas que escribió la alumna cuando no tiene el archivo del programa. Puro: sin IA, sin red, corre en el navegador.
 * Un renglón es un tema; «Unidad…», «Módulo…», «Eje…», «Bloque…» o un renglón que termina en «:» abre una unidad.
 * `;` separa temas en un renglón; la coma no (un tema puede llevarla).
 */
export interface UnidadEscrita {
  name: string
  topics: { name: string }[]
}

/** Los de la ruta de materias (30 unidades) y los de la docente (200 temas, 120 caracteres). */
export const TOPES_DEL_TEMARIO_ESCRITO = { unidades: 30, temas: TOPES_DOCENTE.temas, caracteres: TOPES_DOCENTE.titulo } as const

/** Lo que cabe en el campo: sobre esto el navegador no deja escribir (200 temas de 120 caracteres entran de sobra). */
export const LARGO_MAXIMO_DE_TEMAS_ESCRITOS = 30_000

const VINETA = /^(?:[-•*–—·]+\s*|\d+[.)]\s+|[a-z]\)\s+)/i

const clave = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

function abreUnidad(linea: string): boolean {
  if (linea.endsWith(':')) return true
  // «Ejercicios» o «Bloques» no son «Eje» ni «Bloque», y «unidad2 Integrales» no es una unidad: la palabra tiene que ir entera y separada.
  return isLikelyUnitLine(linea) && /^(unidad|unit|m[oó]dulo|modulo|eje|bloque)(?=$|[\s:.\-–—])/iu.test(linea)
}

const SOLO_LA_PALABRA = /^(unidad|unit|m[oó]dulo|modulo|eje|bloque)$/i
const TIENE_LETRA = /\p{L}/u
const TIENE_LETRA_O_DIGITO = /[\p{L}\p{N}]/u

export type TopeSuperado = 'unidades' | 'temas' | 'caracteres'

/** Un solo tema que viene de un renglón con comas, `;` o muy largo: es todo el temario pegado en una línea. */
const LARGO_DE_UN_TEMA = 60

export interface TemarioEscrito {
  unidades: UnidadEscrita[]
  recortado: boolean
  /** Qué topes se pasaron (solo esos se avisan). */
  recortadoPor: TopeSuperado[]
  /** Renglones con algo escrito que no entraron (sin letras, solo viñetas o números). Los vacíos de verdad no cuentan. */
  descartados: number
  /** Quedó un único tema y su renglón es una lista (comas, `;`) o muy largo: no se usa, se pide separar. */
  todoEnUnRenglon: boolean
}

export function temarioEscrito(texto: string): TemarioEscrito {
  const T = TOPES_DEL_TEMARIO_ESCRITO
  const pasados = new Set<TopeSuperado>()
  let descartados = 0
  const unidades: UnidadEscrita[] = []
  const vistos: Set<string>[] = []
  let actual = -1
  let total = 0
  let renglonDelPrimero = ''

  const cortar = (t: string) => {
    if (t.length <= T.caracteres) return t
    pasados.add('caracteres')
    return t.slice(0, T.caracteres).trim()
  }
  const abrir = (nombre: string) => {
    // Una unidad sin temas no cuenta para el tope: la que quedó vacía se reemplaza.
    if (actual >= 0 && unidades[actual].topics.length === 0) {
      unidades.pop()
      vistos.pop()
      actual = unidades.length - 1
    }
    if (unidades.length >= T.unidades) {
      pasados.add('unidades')
      return false
    }
    // «Unidad:» o «Módulo» solos no dicen cuál es: se numeran por posición.
    const final = SOLO_LA_PALABRA.test(nombre) ? `Unidad ${unidades.length + 1}` : nombre
    unidades.push({ name: cortar(final), topics: [] })
    vistos.push(new Set())
    actual = unidades.length - 1
    return true
  }

  // Las unidades declaradas se cuentan antes: si hay alguna, lo que va antes de la primera cae en «Unidad 1».
  const renglones: string[] = []
  for (const crudo of String(texto ?? '').split(/\r\n|[\r\n\u2028\u2029]/)) {
    const visto = normalizeLine(crudo)
    if (!visto) continue
    const limpio = visto.replace(VINETA, '').trim()
    if (!TIENE_LETRA_O_DIGITO.test(limpio)) {
      descartados++
      continue
    }
    renglones.push(limpio)
  }
  const hayUnidades = renglones.some(abreUnidad)
  let saltando = false

  for (const renglon of renglones) {
    if (abreUnidad(renglon)) {
      const nombre = renglon.replace(/:\s*$/, '').trim()
      if (!TIENE_LETRA.test(nombre)) {
        descartados++
        continue
      }
      saltando = !abrir(nombre)
      continue
    }
    if (saltando) {
      pasados.add('unidades')
      continue
    }
    if (actual < 0) {
      if (!abrir(hayUnidades ? 'Unidad 1' : 'Temas')) continue
    }
    for (const parte of renglon.split(';')) {
      if (!parte.trim()) continue
      const tema = cortar(normalizeLine(parte.replace(VINETA, '')))
      // Un tema tiene letras: «1.» o «2024» solos no lo son.
      if (!TIENE_LETRA.test(tema)) {
        descartados++
        continue
      }
      const k = clave(tema)
      if (vistos[actual].has(k)) continue
      if (total >= T.temas) {
        pasados.add('temas')
        continue
      }
      vistos[actual].add(k)
      unidades[actual].topics.push({ name: tema })
      if (total === 0) renglonDelPrimero = renglon
      total++
    }
  }
  const conTemas = unidades.filter((u) => u.topics.length > 0)
  const todoEnUnRenglon = total === 1 && (/[,;]/.test(renglonDelPrimero) || renglonDelPrimero.length > LARGO_DE_UN_TEMA)
  const recortadoPor = (['unidades', 'temas', 'caracteres'] as const).filter((t) => pasados.has(t))
  return { unidades: todoEnUnRenglon ? [] : conTemas, recortado: recortadoPor.length > 0, recortadoPor: [...recortadoPor], descartados, todoEnUnRenglon }
}
