import { contenidoDePregunta } from '@/hooks/use-borrador-local'
import type { Question } from '@/lib/types'

/**
 * EQD5.1 · Lo que la docente cambió en «Revisá y aprobá» y todavía no guardó, para el borrador local. Va pregunta por
 * pregunta, con cómo estaba cuando la escribió: al recuperarlo, lo que cambió mientras tanto no se pisa sin preguntar.
 */
export interface CambioDePregunta {
  antes: string
  pregunta: Question
}

export function cambiosDe(guardadas: readonly Question[], actuales: readonly Question[]): CambioDePregunta[] {
  const porId = new Map(guardadas.map((q) => [q.id, contenidoDePregunta(q)]))
  return actuales.flatMap((pregunta) => {
    const antes = porId.get(pregunta.id)
    return antes === undefined || antes === contenidoDePregunta(pregunta) ? [] : [{ antes, pregunta }]
  })
}

export function aplicarCambios(cambios: readonly CambioDePregunta[], actuales: readonly Question[]): { preguntas: Question[]; chocan: CambioDePregunta[] } {
  const preguntas = [...actuales]
  const chocan: CambioDePregunta[] = []
  for (const cambio of cambios) {
    const i = preguntas.findIndex((q) => q.id === cambio.pregunta.id)
    const ahora = i < 0 ? null : contenidoDePregunta(preguntas[i])
    if (ahora === contenidoDePregunta(cambio.pregunta)) continue
    if (ahora === cambio.antes) preguntas[i] = cambio.pregunta
    else chocan.push(cambio)
  }
  return { preguntas, chocan }
}

export const sonCambios = (valor: unknown): boolean =>
  Array.isArray(valor) &&
  valor.every((c) => typeof c?.antes === 'string' && typeof c?.pregunta?.id === 'string' && typeof c?.pregunta?.question === 'string')
