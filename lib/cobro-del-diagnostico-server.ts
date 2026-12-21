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
  return verificar(contenidoDelCobro(userId, programId, cobro.emitidoEn), cobro.firma)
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
