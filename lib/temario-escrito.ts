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
  // «Ejercicios» o «Bloques» no son «Eje» ni «Bloque»: la palabra tiene que ser entera.
  return isLikelyUnitLine(linea) && /^(unidad|unit|m[oó]dulo|modulo|eje|bloque)(?![\p{L}])/iu.test(linea)
}

export function temarioEscrito(texto: string): { unidades: UnidadEscrita[]; recortado: boolean } {
  const T = TOPES_DEL_TEMARIO_ESCRITO
  let recortado = false
  const unidades: UnidadEscrita[] = []
  const vistos: Set<string>[] = []
  let actual = -1
  let total = 0

  const cortar = (t: string) => {
    if (t.length <= T.caracteres) return t
    recortado = true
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
      recortado = true
      return false
    }
    unidades.push({ name: cortar(nombre), topics: [] })
    vistos.push(new Set())
    actual = unidades.length - 1
    return true
  }

  // Las unidades declaradas se cuentan antes: si hay alguna, lo que va antes de la primera cae en «Unidad 1».
  const renglones = String(texto ?? '')
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .map((r) => normalizeLine(r).replace(VINETA, '').trim())
    .filter(Boolean)
  const hayUnidades = renglones.some(abreUnidad)
  let saltando = false

  for (const renglon of renglones) {
    if (abreUnidad(renglon)) {
      const nombre = renglon.replace(/:\s*$/, '').trim()
      saltando = !nombre ? saltando : !abrir(nombre)
      continue
    }
    if (saltando) {
      recortado = true
      continue
    }
    if (actual < 0) {
      if (!abrir(hayUnidades ? 'Unidad 1' : 'Temas')) continue
    }
    for (const parte of renglon.split(';')) {
      const tema = cortar(normalizeLine(parte.replace(VINETA, '')))
      if (!tema) continue
      const k = clave(tema)
      if (vistos[actual].has(k)) continue
      if (total >= T.temas) {
        recortado = true
        continue
      }
      vistos[actual].add(k)
      unidades[actual].topics.push({ name: tema })
      total++
    }
  }
  return { unidades: unidades.filter((u) => u.topics.length > 0), recortado }
}
