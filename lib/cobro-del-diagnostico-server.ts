/**
 * CQ1 · Cobra el diagnóstico de «Me preparo solo» UNA vez (D2).
 *
 * Una sola transacción: un candado por usuario y materia (`pg_advisory_xact_lock`, como `crearInvitadoEnGrupo`) y un
 * `INSERT … WHERE NOT EXISTS`. La clave de idempotencia es la hora de emisión firmada, guardada en `creado_el`: esa
 * columna solo se lee para contar (`accesoConUsos`), así que guardar la hora de la generación en vez de la del cobro no
 * cambia nada. Dos pestañas, `/uso` y `resultados` en cualquier orden: una sola fila.
 *
 * LA VÁLVULA: sin la 041 (no hay `autodidacta_usos`) no hace nada, como `registrarUso`.
 */
import { sql } from '@/lib/db'
import { firmar, verificar } from '@/lib/firma'
import { cobroVigente, contenidoDelCobro, esCobroConForma, type CobroDelDiagnostico } from '@/lib/cobro-del-diagnostico'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/** Devuelve si cobró (false: ya estaba cobrado, o no existe la tabla). */
export async function cobrarDiagnosticoUnaVez(userId: string, programId: number, emitidoEn: number): Promise<boolean> {
  try {
    const resultados = (await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`uso-diagnostico:${userId}:${programId}`}::text, 0))`,
      sql`
        INSERT INTO autodidacta_usos (user_id, program_id, tipo, creado_el)
        SELECT ${userId}::text, ${programId}::int, 'diagnostico', to_timestamp(${emitidoEn}::double precision / 1000.0)
        WHERE NOT EXISTS (
          SELECT 1 FROM autodidacta_usos
          WHERE user_id = ${userId}::text
            AND program_id = ${programId}::int
            AND tipo = 'diagnostico'
            AND creado_el = to_timestamp(${emitidoEn}::double precision / 1000.0)
        )
        RETURNING id
      `,
    ])) as unknown[][]
    return Array.isArray(resultados[1]) && resultados[1].length > 0
  } catch (error) {
    if (esFaltaDeMigracion(error)) return false
    throw error
  }
}

/** Firma el cobro de un diagnóstico recién generado. La hora la pone el servidor. */
export async function firmarCobro(userId: string, programId: number, ahora = Date.now()): Promise<CobroDelDiagnostico> {
  return { emitidoEn: ahora, firma: await firmar(contenidoDelCobro(userId, programId, ahora)) }
}

/**
 * ¿Este cobro vale para ESTE usuario y ESTA materia? Primero la forma y la vigencia, después la firma (tiempo
 * constante, `lib/firma.ts`). Lo que sale de acá es lo único que se cobra: ningún monto viene del navegador.
 */
export async function cobroEsValido(userId: string, programId: number, cobro: unknown, ahora = Date.now()): Promise<boolean> {
  if (!esCobroConForma(cobro) || !cobroVigente(cobro.emitidoEn, ahora)) return false
  if (await verificar(contenidoDelCobro(userId, programId, cobro.emitidoEn), cobro.firma)) return true
  for (const { invitado, materia } of await paresDelInvitado(userId, programId)) {
    if (await verificar(contenidoDelCobro(invitado, Number(materia), cobro.emitidoEn), cobro.firma)) return true
  }
  return false
}

/**
 * L53-r2 · Un diagnóstico empezado como invitado y terminado ya con la cuenta: el cobro está firmado con el id del invitado (y, si la
 * cuenta ya tenía esa materia, con la del invitado, que quedó archivada). Vale para los invitados que ESTA cuenta reclamó y los que se
 * habían unido a ellos (la docente juntó A con B y entró B: hasta 5 saltos, solo invitados) y, además de esta materia, para las suyas
 * del mismo programa compartido.
 */
async function paresDelInvitado(userId: string, programId: number): Promise<{ invitado: string; materia: number }[]> {
  try {
    const filas = (await sql`
      WITH RECURSIVE reclamados AS (
        SELECT id, 1 AS nivel FROM users WHERE claimed_by_user_id = ${userId} AND is_guest = TRUE
        UNION
        SELECT u.id, r.nivel + 1 FROM users u JOIN reclamados r ON u.claimed_by_user_id = r.id WHERE u.is_guest = TRUE AND r.nivel < 5
      )
      SELECT g.id AS invitado, m.id AS materia
      FROM reclamados g
      JOIN teacher_programs o ON o.id = ${programId} AND o.user_id = ${userId} AND o.personal = TRUE
      JOIN teacher_programs m ON m.user_id = ${userId} AND m.personal = TRUE AND (m.id = o.id OR m.programa_compartido_id = o.programa_compartido_id)
    `) as { invitado: string; materia: number }[]
    return Array.isArray(filas) ? filas : []
  } catch (error) {
    if (esFaltaDeMigracion(error)) return []
    throw error
  }
}

/** ¿Es una materia personal de este usuario? Lo ajeno es 404 y no se escribe nada. Sin la 040, nada es suyo. */
export async function esMateriaPersonalDe(userId: string, programId: number): Promise<boolean> {
  try {
    const filas = (await sql`
      SELECT id FROM teacher_programs WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE LIMIT 1
    `) as unknown[]
    return filas.length > 0
  } catch (error) {
    if (esFaltaDeMigracion(error)) return false
    throw error
  }
}
