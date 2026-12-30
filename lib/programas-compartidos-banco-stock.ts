import { sql } from '@/lib/db'
import type { PreguntaDelBanco } from '@/lib/programas-compartidos-banco-elegir'

/**
 * L69-7 · Las activas del banco de un programa, sin traer cada vez el JSON de todas.
 *
 * Qué preguntas están activas sale SIEMPRE de la base (una retirada deja de salir en el pedido siguiente). Lo que se guarda en
 * memoria, por instancia del servidor, es solo el JSON de cada pregunta: es contenido del programa, igual para todos, y la columna
 * `pregunta` no se reescribe nunca (lo cuida tests/banco-del-programa-pregunta-inmutable.test.ts). Se guarda como texto, así lo
 * que un pedido le cambie a su copia no llega a otro. Nada de quién pidió ni de lo que respondió entra acá.
 */
export const TOPE_DEL_CACHE_DEL_BANCO = 3000

/** Por id (único en la tabla). El `Map` recuerda el orden de llegada: al pasar el tope sale lo más viejo. */
const guardadas = new Map<number, string>()

/** Para los tests. */
export function vaciarCacheDelBanco(): void {
  guardadas.clear()
}

/** Las activas de esos temas, por id. Lanza si la lectura falla. */
export async function stockActivo(programaId: number, temaClaves: string[]): Promise<PreguntaDelBanco[]> {
  if (temaClaves.length === 0) return []
  const activas = (await sql`
    SELECT id, tema_clave, tipo, firma_numerica
    FROM banco_programa_preguntas
    WHERE programa_id = ${programaId} AND tema_clave = ANY(${temaClaves}::text[]) AND estado = 'activa'
    ORDER BY id
  `) as { id: number; tema_clave: string; tipo: string; firma_numerica: string | null }[]

  const jsones = new Map<number, string>()
  const faltan: number[] = []
  for (const f of activas) {
    const id = Number(f.id)
    const json = guardadas.get(id)
    if (json === undefined) faltan.push(id)
    else jsones.set(id, json)
  }
  if (faltan.length > 0) {
    const leidas = (await sql`
      SELECT id, pregunta FROM banco_programa_preguntas WHERE programa_id = ${programaId} AND id = ANY(${faltan}::int[])
    `) as { id: number; pregunta: Record<string, unknown> }[]
    for (const f of leidas) {
      const json = JSON.stringify(f.pregunta)
      jsones.set(Number(f.id), json)
      guardadas.set(Number(f.id), json)
      if (guardadas.size > TOPE_DEL_CACHE_DEL_BANCO) guardadas.delete(guardadas.keys().next().value as number)
    }
  }

  return activas.flatMap((f) => {
    const json = jsones.get(Number(f.id))
    if (json === undefined) return []
    return [{ id: Number(f.id), temaClave: f.tema_clave, tipo: f.tipo, pregunta: JSON.parse(json) as Record<string, unknown>, firmaNumerica: f.firma_numerica }]
  })
}
