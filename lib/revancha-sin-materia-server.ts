import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'

/**
 * ux63-a · La revancha de la pantalla de resultados pide sin materia. Las materias de «Me preparo solo» de la cuenta de donde
 * puede venir: mismo nombre y TODOS los temas pedidos (id y nombre) en su programa. Si la lectura falla, ninguna.
 */
export async function materiasPropiasDelPedido(userId: string, materia: string, temas: { id: string; name: string }[]): Promise<number[]> {
  if (temas.length === 0) return []
  try {
    const filas = (await sql`
      SELECT /* materia-de-la-revancha */ id, units FROM teacher_programs p
      WHERE user_id = ${userId} AND subject_name = ${materia} AND status = 'active'
        AND COALESCE((to_jsonb(p) ->> 'personal')::boolean, false)
      LIMIT 20
    `) as { id: number; units: unknown }[]
    return filas
      .filter((f) => {
        const propios = (Array.isArray(f.units) ? f.units : []).flatMap((u) => (u as { topics?: { id?: unknown; name?: unknown }[] })?.topics ?? [])
        return temas.every((t) => propios.some((p) => p?.id === t.id && p?.name === t.name))
      })
      .map((f) => Number(f.id))
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/revancha-sin-materia-server', operation: 'materiasPropiasDelPedido' })
    return []
  }
}
