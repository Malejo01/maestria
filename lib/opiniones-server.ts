import { sql } from '@/lib/db'
import { debeMostrarseLaEncuesta, type FilaDeOpinion, type Momento, type OpinionNueva, type Recomendaria } from '@/lib/opiniones'

/**
 * BR4 · La base de la encuesta (migración 072).
 *
 * La válvula: sin la 072 (42P01), `hayEncuestaPendiente` dice false (la tarjeta no aparece),
 * `guardarOpinion` devuelve 'sin_migracion' y `leerOpiniones` también. Nada da 500 por eso.
 */
const faltaLaTabla = (e: unknown) => (e as { code?: string })?.code === '42P01'

/** ¿Es una materia personal activa de este alumno? Ajena o inexistente: false. */
async function esSuya(userId: string, materiaId: number): Promise<boolean> {
  const f = (await sql`SELECT 1 FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`) as unknown[]
  return f.length > 0
}

/** null si la materia no es suya. */
export async function hayEncuestaPendiente(userId: string, materiaId: number, momento: Momento): Promise<boolean | null> {
  if (!(await esSuya(userId, materiaId))) return null
  try {
    const ya = (await sql`SELECT 1 FROM opiniones_materia WHERE user_id = ${userId} AND materia_id = ${materiaId} AND momento = ${momento}`) as unknown[]
    if (ya.length > 0) return false
    const [r] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${userId} AND program_id = ${materiaId} AND tipo = 'practica'`) as { n: number }[]
    return debeMostrarseLaEncuesta(momento, r?.n ?? 0, false)
  } catch (error) {
    if (faltaLaTabla(error)) return false
    throw error
  }
}

/** Guarda (o registra el cierre de) la opinión. Una sola vez: si ya había una, no la pisa ('repetida'). */
export async function guardarOpinion(userId: string, materiaId: number, o: OpinionNueva): Promise<'ok' | 'repetida' | 'ajena' | 'sin_migracion'> {
  if (!(await esSuya(userId, materiaId))) return 'ajena'
  try {
    const filas = (await sql`
      INSERT INTO opiniones_materia (user_id, materia_id, momento, puntaje, recomendaria, comentario, cerrada)
      VALUES (${userId}, ${materiaId}, ${o.momento}, ${o.puntaje}, ${o.recomendaria}, ${o.comentario}, ${o.cerrada})
      ON CONFLICT (user_id, materia_id, momento) DO NOTHING
      RETURNING id
    `) as unknown[]
    return filas.length > 0 ? 'ok' : 'repetida'
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}

/** Todas las opiniones, las más nuevas primero, para /admin/opiniones. */
export async function leerOpiniones(): Promise<FilaDeOpinion[] | 'sin_migracion'> {
  try {
    const filas = (await sql`
      SELECT o.momento, o.puntaje, o.recomendaria, o.comentario, o.cerrada, o.creada_el, o.user_id, o.materia_id,
             p.subject_name AS materia, u.name AS alumno
      FROM opiniones_materia o
      JOIN teacher_programs p ON p.id = o.materia_id
      LEFT JOIN users u ON u.id = o.user_id
      ORDER BY o.creada_el DESC
    `) as Record<string, unknown>[]
    return filas.map((f) => ({
      materia: String(f.materia),
      momento: f.momento as Momento,
      puntaje: f.puntaje == null ? null : Number(f.puntaje),
      recomendaria: (f.recomendaria as Recomendaria | null) ?? null,
      comentario: (f.comentario as string | null) ?? null,
      cerrada: f.cerrada === true,
      fecha: new Date(String(f.creada_el)).toISOString(),
      alumno: typeof f.alumno === 'string' && f.alumno ? f.alumno : null,
      alumnoId: String(f.user_id),
      materiaId: Number(f.materia_id),
    }))
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}
