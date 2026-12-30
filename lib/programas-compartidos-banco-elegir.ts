/**
 * COM2b · Elegir del banco de un programa compartido. Puro: no lee la base, no llama a la IA
 * y no lleva textos de interfaz. COM2a agrega acá `claveDeTema` y `temasDelPrograma`.
 *
 * Todo o nada (C264): si un solo tema no alcanza para su parte, no se arma nada y se
 * devuelven los temas agotados; la práctica se genera entera por el camino de siempre.
 */
import { aptaParaElBanco } from '@/lib/programas-compartidos-banco'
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

function mezclar<T>(lista: T[], azar: () => number): T[] {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
  }
  return lista
}

type Tema = { id: string; name: string }
type Elegida = { c: PreguntaDelBanco; tema: Tema }

/** Una previa que, además del enunciado, puede traer con qué comparar su plantilla. */
export interface PreviaConContenido {
  question?: string
  options?: unknown
  explanation?: string
}

interface PedidoDeCandidatas {
  stock: readonly PreguntaDelBanco[]
  servidas: ReadonlySet<number>
  previas: readonly PreviaConContenido[]
  /** Comparar la plantilla de las previas con sus opciones y explicación (solo para armar una tarea). */
  plantillaConContenido?: boolean
  temas: readonly Tema[]
  preferidos: ReadonlySet<string>
  mezcla: ReadonlySet<string>
  azar: () => number
  /** L63 · Ya servidas que sí se pueden repetir, después de las que no vio. */
  repasables?: ReadonlySet<number>
}

/** Lo común de las dos elecciones: las candidatas de cada tema y la dedup contra las previas y lo ya elegido. */
function candidatasDelBanco(pedido: PedidoDeCandidatas) {
  const { servidas, preferidos, mezcla, azar } = pedido
  const lexicasPrevias = new Set(
    pedido.previas.map((p) => normalizeQuestionText(contenidoParaComparar({ question: p?.question }))).filter(Boolean),
  )

  const clavesDeLosTemas = pedido.temas.map((t) => normalizeQuestionText(t.name))
  const lexicasElegidas = new Set<string>()
  const firmasElegidas = new Set<string>()
  const plantillasElegidas: PlantillaDePregunta[] = []
  const ids = new Set<number>()

  /** Las firmas y plantillas de las previas vistas desde un tema: se calculan una sola vez por tema. */
  const previasPorTema = new Map<string, { firmas: Set<string>; plantillas: PlantillaDePregunta[] }>()
  const previasDelTema = (temaNombre: string) => {
    let calculadas = previasPorTema.get(temaNombre)
    if (!calculadas) {
      calculadas = { firmas: new Set(), plantillas: [] }
      for (const p of pedido.previas) {
        const conTema = { question: String(p?.question ?? ''), topic: temaNombre }
        const firma = numericSignature(conTema)
        if (firma) calculadas.firmas.add(firma)
        const plantilla = plantillaDePregunta(pedido.plantillaConContenido ? { ...conTema, options: p?.options, explanation: p?.explanation } : conTema)
        if (plantilla) calculadas.plantillas.push(plantilla)
      }
      previasPorTema.set(temaNombre, calculadas)
    }
    return calculadas
  }

  /** ¿Se repite con las previas o con lo ya elegido en esta práctica? */
  const repetida = (c: PreguntaDelBanco, temaNombre: string): boolean => {
    const q = c.pregunta
    const lexica = normalizeQuestionText(contenidoParaComparar(q))
    if (!lexica || lexicasPrevias.has(lexica) || lexicasElegidas.has(lexica)) return true
    const conTema = { question: String(q.question ?? ''), topic: temaNombre }
    const firma = numericSignature(conTema)
    if (firma && (firmasElegidas.has(firma) || previasDelTema(temaNombre).firmas.has(firma))) return true
    const plantilla = plantillaDePregunta({ ...(q as object), topic: temaNombre } as Parameters<typeof plantillaDePregunta>[0])
    if (plantilla) {
      if (plantillasElegidas.some((o) => plantillasParecidas(o, plantilla))) return true
      if (previasDelTema(temaNombre).plantillas.some((o) => plantillasParecidas(o, plantilla))) return true
    }
    return false
  }

  // Candidatas por tema: activas del tema, de la mezcla, no servidas y aptas hoy. Las de los tipos
  // preferidos van primero; dentro de cada grupo, en orden azaroso.
  const ordenar = (lista: PreguntaDelBanco[]) => [
    ...mezclar(lista.filter((c) => preferidos.has(c.tipo)), azar),
    ...mezclar(lista.filter((c) => !preferidos.has(c.tipo)), azar),
  ]
  const candidatas = pedido.temas.map((_, i) => {
    const propias = pedido.stock.filter((c) => c.temaClave === clavesDeLosTemas[i] && mezcla.has(c.tipo) && aptaParaElBanco(c.pregunta))
    const repaso = propias.filter((c) => servidas.has(c.id) && pedido.repasables?.has(c.id))
    return [...ordenar(propias.filter((c) => !servidas.has(c.id))), ...ordenar(repaso)]
  })

  /** La siguiente del tema `t` que no se repite, ya anotada como elegida; `undefined` si el tema se agotó. */
  const sacar = (t: number): Elegida | undefined => {
    const tema = pedido.temas[t]
    const lista = candidatas[t]
    while (lista.length > 0) {
      const c = lista.shift() as PreguntaDelBanco
      if (ids.has(c.id) || repetida(c, tema.name)) continue
      ids.add(c.id)
      lexicasElegidas.add(normalizeQuestionText(contenidoParaComparar(c.pregunta)))
      const firma = numericSignature({ question: String(c.pregunta.question ?? ''), topic: tema.name })
      if (firma) firmasElegidas.add(firma)
      const plantilla = plantillaDePregunta({ ...(c.pregunta as object), topic: tema.name } as Parameters<typeof plantillaDePregunta>[0])
      if (plantilla) plantillasElegidas.push(plantilla)
      return { c, tema }
    }
    return undefined
  }

  return { clavesDeLosTemas, sacar }
}

/** Las preguntas como se sirven: barajadas, numeradas y ancladas al tema de quien pide. */
function paraServir(elegidas: readonly Elegida[], azar: () => number): GeneratedQuestion[] {
  return elegidas.map(({ c, tema }, i) =>
    shuffleAndRenumber({ ...c.pregunta, type: c.pregunta.type ?? c.tipo, topic: tema.id, topicName: tema.name } as unknown as GeneratedQuestion, `q${i + 1}`, azar))
}

export function elegirDelBanco(pedido: PedidoDelBanco): EleccionDelBanco {
  const azar = pedido.azar ?? Math.random
  const cantidad = Math.max(0, Math.floor(pedido.cantidad))
  if (cantidad === 0) return { ok: true, preguntas: [], ids: [] }
  if (pedido.temas.length === 0) return { ok: false, agotados: [] }

  const { clavesDeLosTemas, sacar } = candidatasDelBanco({
    stock: pedido.stock,
    servidas: new Set(pedido.servidas),
    previas: pedido.previas,
    temas: pedido.temas,
    preferidos: new Set(pedido.tipos),
    mezcla: new Set(pedido.mezcla ?? pedido.tipos),
    azar,
  })

  // Reparto en ronda: la vuelta i le toca al tema i % n.
  const elegidas: Elegida[] = []
  const agotados = new Set<number>()
  for (let i = 0; i < cantidad; i++) {
    const t = i % pedido.temas.length
    if (agotados.has(t)) continue
    const elegida = sacar(t)
    if (elegida) elegidas.push(elegida)
    else agotados.add(t)
  }

  if (agotados.size > 0) {
    return { ok: false, agotados: [...agotados].sort((a, b) => a - b).map((t) => clavesDeLosTemas[t]) }
  }

  return { ok: true, preguntas: paraServir(elegidas, azar), ids: elegidas.map((e) => e.c.id) }
}

/**
 * L63 (ux81-2) · Cuando no alcanza para todo, la práctica se arma igual: en ronda por tema, lo que no vio y después las
 * `repasables` (las que erró), sin repetir dentro de la práctica. Puede devolver menos que las pedidas.
 */
export function elegirConRepaso(pedido: PedidoDelBanco & { repasables: Iterable<number> }): { preguntas: GeneratedQuestion[]; ids: number[] } {
  const azar = pedido.azar ?? Math.random
  const cantidad = Math.max(0, Math.floor(pedido.cantidad))
  const n = pedido.temas.length
  const { sacar } = candidatasDelBanco({
    stock: pedido.stock,
    servidas: new Set(pedido.servidas),
    repasables: new Set(pedido.repasables),
    previas: pedido.previas,
    temas: pedido.temas,
    preferidos: new Set(pedido.tipos),
    mezcla: new Set(pedido.mezcla ?? pedido.tipos),
    azar,
  })

  const elegidas: Elegida[] = []
  const agotados = new Set<number>()
  for (let t = 0; elegidas.length < cantidad && agotados.size < n; t = (t + 1) % n) {
    if (agotados.has(t)) continue
    const elegida = sacar(t)
    if (elegida) elegidas.push(elegida)
    else agotados.add(t)
  }

  return { preguntas: paraServir(elegidas, azar), ids: elegidas.map((e) => e.c.id) }
}

export interface EleccionParaLaTarea {
  preguntas: GeneratedQuestion[]
  ids: number[]
  /** Cuántas no se pudieron sacar del banco. */
  faltan: number
}

export type PedidoParaLaTarea = Pick<PedidoDelBanco, 'stock' | 'temas' | 'cantidad' | 'tipos' | 'azar'> & { previas: readonly PreviaConContenido[] }

/**
 * L11-1 · Para armar una tarea: PARCIAL. Ronda por los temas que no se agotaron hasta llegar a `cantidad`; si el banco no
 * alcanza, devuelve las que hay y cuántas faltan. No mira lo servido y solo usa los tipos elegidos.
 */
export function elegirDelBancoParaLaTarea(pedido: PedidoParaLaTarea): EleccionParaLaTarea {
  const azar = pedido.azar ?? Math.random
  const cantidad = Math.max(0, Math.floor(pedido.cantidad))
  const n = pedido.temas.length
  if (cantidad === 0 || n === 0) return { preguntas: [], ids: [], faltan: cantidad }

  const tipos = new Set<string>(pedido.tipos)
  const { sacar } = candidatasDelBanco({
    stock: pedido.stock, servidas: new Set(), previas: pedido.previas, plantillaConContenido: true, temas: pedido.temas, preferidos: tipos, mezcla: tipos, azar,
  })

  const elegidas: Elegida[] = []
  const agotados = new Set<number>()
  for (let t = 0; elegidas.length < cantidad && agotados.size < n; t = (t + 1) % n) {
    if (agotados.has(t)) continue
    const elegida = sacar(t)
    if (elegida) elegidas.push(elegida)
    else agotados.add(t)
  }

  return { preguntas: paraServir(elegidas, azar), ids: elegidas.map((e) => e.c.id), faltan: cantidad - elegidas.length }
}
