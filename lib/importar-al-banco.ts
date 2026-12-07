/**
 * BB2 · Importar de Moodle AL BANCO: la parte pura.
 *
 * Hasta ahora lo importado se guardaba como un cuestionario nuevo (que el banco
 * lee, W1). Ahora también se puede mandar directo a «Mi banco» (AP3, tabla
 * `banco_guardadas`), sin armar una tarea. Cada pregunta se revisa por separado
 * y se informa qué pasó con cada una: número y nombre en el archivo, tipo y motivo.
 *
 * La huella (dedupe) es la del banco (lib/banco-huella.ts, sólo servidor): acá se recibe
 * como función para que esto siga siendo puro y testeable.
 */
import type { ResultadoDeImportar } from '@/lib/importar-moodle'

/** Lo más que se manda en un pedido: un banco de Moodle grande se importa en tandas. */
export const MAXIMO_POR_PEDIDO = 300

export interface PreguntaParaElBanco {
  numero: number
  nombre: string
  tipo: string
  pregunta: Record<string, unknown>
}

export type EstadoEnElBanco = 'nueva' | 'repetida' | 'invalida'

export interface ItemDeVistaPrevia {
  numero: number
  nombre: string
  tipo: string
  estado: EstadoEnElBanco
  motivo?: string
}

export const MOTIVOS_DEL_BANCO = {
  invalida: 'La pregunta quedó mal armada para MaestrIA (falta algo del enunciado o de las respuestas).',
  repetidaEnElArchivo: 'Está dos veces en el archivo.',
  yaEstaba: 'Ya está en tu banco.',
} as const

/** Las preguntas leídas del archivo, con su lugar en él y su tipo en palabras de la profe. */
export function paraElBanco(r: ResultadoDeImportar, etiquetaDeTipo: Record<string, string>): PreguntaParaElBanco[] {
  return r.preguntas.map((p, i) => ({
    numero: r.ubicaciones[i]?.numero ?? i + 1,
    nombre: r.ubicaciones[i]?.nombre ?? `Q${i + 1}`,
    tipo: etiquetaDeTipo[p.type] ?? String(p.type),
    pregunta: p as unknown as Record<string, unknown>,
  }))
}

/**
 * Qué pasaría con cada pregunta: nueva, repetida (ya en el banco o ya vista antes en el mismo archivo)
 * o inválida (no pasa el esquema de la app). `nuevas` trae las que se guardarían, ya validadas.
 */
export function clasificar(
  items: readonly PreguntaParaElBanco[],
  validar: (cruda: unknown) => Record<string, unknown> | null,
  huellaDe: (pregunta: Record<string, unknown>) => string,
  yaEstan: ReadonlySet<string>,
): { items: ItemDeVistaPrevia[]; nuevas: { numero: number; pregunta: Record<string, unknown> }[] } {
  const vistas = new Set<string>()
  const salida: ItemDeVistaPrevia[] = []
  const nuevas: { numero: number; pregunta: Record<string, unknown> }[] = []
  for (const it of items) {
    const base = { numero: it.numero, nombre: it.nombre, tipo: it.tipo }
    const valida = validar(it.pregunta)
    if (!valida) {
      salida.push({ ...base, estado: 'invalida', motivo: MOTIVOS_DEL_BANCO.invalida })
      continue
    }
    const huella = huellaDe(valida)
    if (yaEstan.has(huella)) {
      salida.push({ ...base, estado: 'repetida', motivo: MOTIVOS_DEL_BANCO.yaEstaba })
    } else if (vistas.has(huella)) {
      salida.push({ ...base, estado: 'repetida', motivo: MOTIVOS_DEL_BANCO.repetidaEnElArchivo })
    } else {
      vistas.add(huella)
      salida.push({ ...base, estado: 'nueva' })
      nuevas.push({ numero: it.numero, pregunta: valida })
    }
  }
  return { items: salida, nuevas }
}
