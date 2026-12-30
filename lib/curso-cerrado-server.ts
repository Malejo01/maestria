import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { CONSENTIMIENTO_CURSO_VERSION_TOTALES } from '@/lib/cursos-institucion'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { hashDelToken, tokenConForma } from '@/lib/instituciones'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * L54 (C662) · Quién era de un curso que se cerró. Lo anota la 092 (`teacher_programs.curso_cerrado_id`): al cerrar, `curso_id` queda en
 * NULL y sin esto no se sabe. LA VÁLVULA: sin la 092, o si la lectura falla, se responde que no y todo se ve como antes.
 */
async function sinRomper<T>(operation: string, leer: () => Promise<T>, siFalla: T): Promise<T> {
  try {
    return await leer()
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'curso-cerrado', operation })
    return siFalla
  }
}

/** El id del curso CERRADO al que apuntaba `/i/<slug>/c/<token>`, o null. El token no se loguea. */
export async function cursoCerradoDelLink(slug: string, token: unknown): Promise<number | null> {
  if (!slug || slug.length > 120 || !tokenConForma(token)) return null
  return sinRomper('del-link', async () => {
    const [f] = (await sql`
      SELECT c.id FROM cursos_institucion c JOIN instituciones i ON i.id = c.institucion_id
      WHERE i.slug = ${slug} AND c.token_hash = ${hashDelToken(token)} AND c.cerrado_el IS NOT NULL
      LIMIT 1
    `) as { id: number }[]
    return f ? Number(f.id) : null
  }, null)
}

/** La materia con la que `userId` era de ese curso cerrado (y que no pasó a otro), o null. */
export async function materiaDelCursoCerrado(userId: string, cursoId: number): Promise<number | null> {
  return sinRomper('su-materia', async () => {
    const [f] = (await sql`
      SELECT id FROM teacher_programs
      WHERE user_id = ${userId} AND personal = TRUE AND status = 'active' AND curso_id IS NULL AND curso_cerrado_id = ${cursoId}
      LIMIT 1
    `) as { id: number }[]
    return f ? Number(f.id) : null
  }, null)
}

/** Si el curso de esta materia (sin curso hoy) se cerró. */
export async function seCerroSuCurso(userId: string, materiaId: number): Promise<boolean> {
  return sinRomper('su-curso', async () => {
    const filas = (await sql`
      SELECT 1 AS si FROM teacher_programs
      WHERE id = ${materiaId} AND user_id = ${userId} AND curso_id IS NULL AND curso_cerrado_id IS NOT NULL
    `) as unknown[]
    return filas.length > 0
  }, false)
}

/**
 * L59 (O2) · Si esta materia de un curso cerrado suma en los totales que conserva la coordinación (true), la sacó después del
 * cierre (false), o no hay nada que decidir (null: no compartía al cierre, otro texto, o la variable apagada). Al cerrar,
 * `retirado_en` queda igual a `cerrado_el`; los totales conservados solo cuentan esas (lib/instituciones-totales-link-server.ts).
 */
export async function sumaEnLosTotales(userId: string, materiaId: number): Promise<boolean | null> {
  if (!totalesDeLinkActivos()) return null
  return sinRomper('suma-en-totales', async () => {
    const [f] = (await sql`
      SELECT (t.retirado_en = c.cerrado_el) AS suma
      FROM teacher_programs t
      JOIN cursos_institucion c ON c.id = t.curso_cerrado_id AND c.cerrado_el IS NOT NULL
      JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'
      WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND t.curso_id IS NULL
        AND t.consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION_TOTALES}
        AND t.compartido_en <= c.cerrado_el AND t.retirado_en >= c.cerrado_el
    `) as { suma: boolean }[]
    return f ? f.suma === true : null
  }, null)
}

/** L59 (O2) · Dejar de sumar (`retirado_en` = ahora) o volver (la hora del cierre). null si no hay nada que decidir; si falla la base, lanza. */
export async function cambiarSumaEnTotales(userId: string, materiaId: number, sumar: boolean): Promise<boolean | null> {
  if (!totalesDeLinkActivos()) return null
  const [f] = (await sql`
    UPDATE teacher_programs t SET retirado_en = CASE WHEN ${sumar}::boolean THEN c.cerrado_el ELSE NOW() END
    FROM cursos_institucion c
    JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'
    WHERE c.id = t.curso_cerrado_id AND c.cerrado_el IS NOT NULL
      AND t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'active' AND t.curso_id IS NULL
      AND t.consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION_TOTALES}
      AND t.compartido_en <= c.cerrado_el AND t.retirado_en >= c.cerrado_el
    RETURNING (t.retirado_en = c.cerrado_el) AS suma
  `) as { suma: boolean }[]
  return f ? f.suma === true : null
}
