import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { sql } from '@/lib/db'
import { diasHastaElExamen, examenYaPaso } from '@/lib/autodidacta'
import { debeMostrarseLaEncuesta, type FilaDeOpinion, type Momento, type OpinionNueva, type Recomendaria } from '@/lib/opiniones'
import { faltaLaTabla } from '@/lib/valvula-de-migracion'

/**
 * BR4 · La base de la encuesta (migración 072).
 *
 * La válvula: sin la 072 (42P01), `hayEncuestaPendiente` dice false (la tarjeta no aparece),
 * `guardarOpinion` devuelve 'sin_migracion' y `leerOpiniones` también. Nada da 500 por eso.
 */

/** ¿Es una materia personal activa de este alumno? Ajena o inexistente: false. */
async function esSuya(userId: string, materiaId: number): Promise<boolean> {
  const f = (await sql`SELECT 1 FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`) as unknown[]
  return f.length > 0
}

/** ¿Corresponde el momento hoy? Segunda práctica: 2 o más prácticas o TP (el TP se guarda como 'practica'). Post examen: la fecha ya pasó (calculado acá). */
async function correspondeElMomento(userId: string, materiaId: number, momento: Momento, ahora: Date): Promise<boolean> {
  if (momento === 'post_examen') {
    const [m] = (await sql`SELECT fecha_examen FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId}`) as { fecha_examen: string | null }[]
    const dias = fechaDeColumna(m?.fecha_examen) ? diasHastaElExamen(ahora, fechaDeColumna(m?.fecha_examen) as string) : null
    return examenYaPaso(dias)
  }
  const [r] = (await sql`SELECT COUNT(*)::int AS n FROM autodidacta_resultados WHERE user_id = ${userId} AND program_id = ${materiaId} AND tipo = 'practica'`) as { n: number }[]
  return debeMostrarseLaEncuesta(momento, r?.n ?? 0, false)
}

/** null si la materia no es suya. */
export async function hayEncuestaPendiente(userId: string, materiaId: number, momento: Momento, ahora = new Date()): Promise<boolean | null> {
  if (!(await esSuya(userId, materiaId))) return null
  try {
    const ya = (await sql`SELECT 1 FROM opiniones_materia WHERE user_id = ${userId} AND materia_id = ${materiaId} AND momento = ${momento}`) as unknown[]
    if (ya.length > 0) return false
    return await correspondeElMomento(userId, materiaId, momento, ahora)
  } catch (error) {
    if (faltaLaTabla(error)) return false
    throw error
  }
}

/** Guarda (o registra el cierre de) la opinión. Una sola vez: si ya había una, no la pisa ('repetida'). */
export async function guardarOpinion(userId: string, materiaId: number, o: OpinionNueva, ahora = new Date()): Promise<'ok' | 'repetida' | 'ajena' | 'no_corresponde' | 'sin_migracion'> {
  if (!(await esSuya(userId, materiaId))) return 'ajena'
  try {
    // El momento se comprueba en el servidor: ni una respuesta ni un «cerrar» de un momento que todavía no llegó.
    if (!(await correspondeElMomento(userId, materiaId, o.momento, ahora))) return 'no_corresponde'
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
/** Tope de filas: la pantalla y el CSV leen lo más nuevo. */
const TOPE_DE_OPINIONES = 5000

export async function leerOpiniones(): Promise<FilaDeOpinion[] | 'sin_migracion'> {
  try {
    const filas = (await sql`
      SELECT o.momento, o.puntaje, o.recomendaria, o.comentario, o.cerrada, o.creada_el, o.user_id, o.materia_id,
             p.subject_name AS materia, u.name AS alumno
      FROM opiniones_materia o
      JOIN teacher_programs p ON p.id = o.materia_id
      LEFT JOIN users u ON u.id = o.user_id
      ORDER BY o.creada_el DESC
      LIMIT ${TOPE_DE_OPINIONES}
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
