import { sql } from '@/lib/db'
import {
  CONSULTA_DE_CONSUMO, TOPES_PROVISORIOS, aFilasDeConsumo, diaDeHace, resumenDePasos, topesEnObservacion,
  type PasosPorGrupoYUso,
} from '@/lib/topes-por-plan'

export interface TopesObservados {
  dias7: PasosPorGrupoYUso[]
  dias28: PasosPorGrupoYUso[]
}

/**
 * BG1 · A demanda, sólo lectura: una consulta a `ai_usage_log` de las últimas 4 semanas y el cálculo en memoria.
 * Con `MAESTRIA_TOPES_POR_PLAN` sin prender devuelve null SIN consultar nada. No toca el camino de ninguna llamada de IA.
 */
export async function leerTopesObservados(ahora: Date = new Date(), env: Record<string, string | undefined> = process.env): Promise<TopesObservados | null> {
  if (!topesEnObservacion(env)) return null
  const crudas = (await sql.query(CONSULTA_DE_CONSUMO, [28])) as unknown as Parameters<typeof aFilasDeConsumo>[0]
  const filas = aFilasDeConsumo(crudas)
  return {
    dias7: resumenDePasos(filas, TOPES_PROVISORIOS, diaDeHace(7, ahora)),
    dias28: resumenDePasos(filas, TOPES_PROVISORIOS, diaDeHace(28, ahora)),
  }
}
