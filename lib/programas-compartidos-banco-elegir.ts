/**
 * COM2b · Elegir del banco de un programa compartido. Puro: no lee la base, no llama a la IA
 * y no lleva textos de interfaz. COM2a agrega acá `claveDeTema` y `temasDelPrograma`.
 *
 * Todo o nada (C264): si un solo tema no alcanza para su parte, no se arma nada y se
 * devuelven los temas agotados; la práctica se genera entera por el camino de siempre.
 */
import { avisosDeClave } from '@/lib/avisos-de-clave'
import { problemaDeFormato } from '@/lib/consigna-sin-formato'
import {
  contenidoParaComparar,
  normalizeQuestionText,
  numericSignature,
  plantillaDePregunta,
  plantillasParecidas,
  type PlantillaDePregunta,
} from '@/lib/question-dedup'
import { shuffleAndRenumber, type GeneratedQuestion } from '@/lib/quiz-generation'
import type { QuestionType } from '@/lib/types'

/** Una pregunta activa del banco, como la devuelve `preguntasDelTema` (COM2a). */
export interface PreguntaDelBanco {
  id: number
  /** `normalizeQuestionText(nombre del tema)`. */
  temaClave: string
  tipo: string
  /** La pregunta como la generó el modelo (se baraja y se ancla al servirla). */
  pregunta: Record<string, unknown>
  firmaNumerica?: string | null
}

export type EleccionDelBanco =
  | { ok: true; preguntas: GeneratedQuestion[]; ids: number[] }
  | { ok: false; agotados: string[] }

export interface PedidoDelBanco {
  stock: readonly PreguntaDelBanco[]
  /** Los `id` de lo que ya le salió a la alumna. */
  servidas: Iterable<number>
  /** Las `previousQuestions` del navegador. */
  previas: readonly { question?: string }[]
  /** Los temas de la materia de la alumna (su copia), con sus ids. */
  temas: readonly { id: string; name: string }[]
  cantidad: number
  /** Los tipos que prefiere (los que tildó o la mezcla de la materia). */
  tipos: readonly QuestionType[]
  /** La mezcla de la materia: de ahí se completa y de ahí nunca se sale. Sin ella, la de `tipos`. */
  mezcla?: readonly string[]
  /** Azar inyectable (tests). */
  azar?: () => number
}

/**
 * Versión mínima de COM2b para poder elegir sin la capa de datos. COM2d tiene que usar el
 * `aptaParaElBanco` de la capa de datos (COM2a), que es el que vale; este se reemplaza por aquel.
 *
 * Lo que hoy tiene que cumplir una pregunta para entrar o salir del banco: BW0 (la misma
 * función que la generación) y sin aviso de clave. Se vuelve a pasar al servir.
 */
export function aptaParaElBancoMinima(pregunta: Record<string, unknown>): boolean {
  if (problemaDeFormato(pregunta.question) !== null) return false
  if (avisosDeClave(pregunta).length > 0) return false
  return true
}

function mezclar<T>(lista: T[], azar: () => number): T[] {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
  }
  return lista
}

export function elegirDelBanco(pedido: PedidoDelBanco): EleccionDelBanco {
  const azar = pedido.azar ?? Math.random
  const cantidad = Math.max(0, Math.floor(pedido.cantidad))
  if (cantidad === 0) return { ok: true, preguntas: [], ids: [] }
  if (pedido.temas.length === 0) return { ok: false, agotados: [] }

  const servidas = new Set(pedido.servidas)
  const preferidos = new Set<string>(pedido.tipos)
  const mezcla = new Set<string>(pedido.mezcla ?? pedido.tipos)
  const lexicasPrevias = new Set(
    pedido.previas.map((p) => normalizeQuestionText(contenidoParaComparar({ question: p?.question }))).filter(Boolean),
  )

  const clavesDeLosTemas = pedido.temas.map((t) => normalizeQuestionText(t.name))
  const lexicasElegidas = new Set<string>()
  const firmasElegidas = new Set<string>()
  const plantillasElegidas: PlantillaDePregunta[] = []
  const ids = new Set<number>()

  /** ¿Se repite con las previas o con lo ya elegido en esta práctica? */
  const repetida = (c: PreguntaDelBanco, temaNombre: string): boolean => {
    const q = c.pregunta
    const lexica = normalizeQuestionText(contenidoParaComparar(q))
    if (!lexica || lexicasPrevias.has(lexica) || lexicasElegidas.has(lexica)) return true
    const conTema = { question: String(q.question ?? ''), topic: temaNombre }
    const firma = numericSignature(conTema)
    if (firma) {
      if (firmasElegidas.has(firma)) return true
      if (pedido.previas.some((p) => numericSignature({ question: String(p?.question ?? ''), topic: temaNombre }) === firma)) return true
    }
    const plantilla = plantillaDePregunta({ ...(q as object), topic: temaNombre } as Parameters<typeof plantillaDePregunta>[0])
    if (plantilla) {
      if (plantillasElegidas.some((o) => plantillasParecidas(o, plantilla))) return true
      for (const p of pedido.previas) {
        const previa = plantillaDePregunta({ question: String(p?.question ?? ''), topic: temaNombre })
        if (previa && plantillasParecidas(previa, plantilla)) return true
      }
    }
    return false
  }

  // Candidatas por tema: activas del tema, de la mezcla, no servidas y aptas hoy. Las de los tipos
  // preferidos van primero; dentro de cada grupo, en orden azaroso.
  const candidatas = pedido.temas.map((_, i) => {
    const propias = pedido.stock.filter((c) =>
      c.temaClave === clavesDeLosTemas[i] && !servidas.has(c.id) && mezcla.has(c.tipo) && aptaParaElBancoMinima(c.pregunta))
    const primeras = mezclar(propias.filter((c) => preferidos.has(c.tipo)), azar)
    const resto = mezclar(propias.filter((c) => !preferidos.has(c.tipo)), azar)
    return [...primeras, ...resto]
  })

  // Reparto en ronda: la vuelta i le toca al tema i % n.
  const elegidas: { c: PreguntaDelBanco; tema: { id: string; name: string } }[] = []
  const agotados = new Set<number>()
  for (let i = 0; i < cantidad; i++) {
    const t = i % pedido.temas.length
    if (agotados.has(t)) continue
    const tema = pedido.temas[t]
    const lista = candidatas[t]
    let elegida: PreguntaDelBanco | undefined
    while (lista.length > 0) {
      const c = lista.shift() as PreguntaDelBanco
      if (ids.has(c.id) || repetida(c, tema.name)) continue
      elegida = c
      break
    }
    if (!elegida) { agotados.add(t); continue }
    ids.add(elegida.id)
    lexicasElegidas.add(normalizeQuestionText(contenidoParaComparar(elegida.pregunta)))
    const firma = numericSignature({ question: String(elegida.pregunta.question ?? ''), topic: tema.name })
    if (firma) firmasElegidas.add(firma)
    const plantilla = plantillaDePregunta({ ...(elegida.pregunta as object), topic: tema.name } as Parameters<typeof plantillaDePregunta>[0])
    if (plantilla) plantillasElegidas.push(plantilla)
    elegidas.push({ c: elegida, tema })
  }

  if (agotados.size > 0) {
    return { ok: false, agotados: [...agotados].sort((a, b) => a - b).map((t) => clavesDeLosTemas[t]) }
  }

  const preguntas = elegidas.map(({ c, tema }, i) =>
    shuffleAndRenumber({ ...c.pregunta, type: c.pregunta.type ?? c.tipo, topic: tema.id, topicName: tema.name } as unknown as GeneratedQuestion, `q${i + 1}`, azar))
  return { ok: true, preguntas, ids: elegidas.map((e) => e.c.id) }
}
