import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { BORRADOR } from '@/lib/textos'
import { esBorrador } from '@/lib/borrador-docente'
import { captureRouteFailure } from '@/lib/observability'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * AM5 · El borrador en la base (scripts/058-borrador-de-cuestionario.sql).
 *
 * LA VÁLVULA: sin la 058 no hay columna: nada es borrador, guardar crea el
 * cuestionario normal y las rutas de asignar y compartir andan como antes.
 */
let confirmada = false
/** Cuándo se supo por última vez que NO había columna (para no preguntar en cada pedido). */
let sinColumnaDesde = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000

/**
 * Si la 058 corrió. Recuerda el sí para siempre y el no unos 5 minutos. Si la
 * consulta falla, se comporta como sin columna (no da 500 y no cachea nada).
 */
export async function tieneLa058(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinColumnaDesde && ahora - sinColumnaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`
      SELECT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_schema = current_schema() AND table_name = 'teacher_quizzes' AND column_name = 'borrador') AS marca
    `) as { marca: boolean }[]
    confirmada = filas[0]?.marca === true
    sinColumnaDesde = confirmada ? 0 : ahora
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa058', error)
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa058(): void {
  confirmada = false
  sinColumnaDesde = 0
}

/**
 * ¿Ese cuestionario del docente sigue siendo un borrador? Falla CERRADO: no usa la
 * válvula (to_jsonb(q) ->> 'borrador' es NULL sin la columna, así que es seguro sin la
 * 058) y, si la consulta falla, el error sube: «no pude saberlo» no es «no es borrador».
 */
export async function cuestionarioEsBorrador(quizId: number, userId: string): Promise<boolean> {
  const filas = (await sql`
    SELECT to_jsonb(q) ->> 'borrador' AS borrador FROM teacher_quizzes q WHERE id = ${quizId} AND user_id = ${userId} LIMIT 1
  `) as { borrador: string | null }[]
  return esBorrador(filas[0]?.borrador)
}

/**
 * Marca (o desmarca) el borrador. 'sin058': no hay columna y no se hizo nada;
 * 'ninguna': no había ningún cuestionario de ese docente; 'hecho': se escribió.
 */
export async function marcarBorrador(quizId: number, userId: string, valor: boolean): Promise<'sin058' | 'ninguna' | 'hecho'> {
  if (!(await tieneLa058())) return 'sin058'
  const filas = (await sql`
    UPDATE teacher_quizzes SET borrador = ${valor}, updated_at = NOW() WHERE id = ${quizId} AND user_id = ${userId} RETURNING id
  `) as { id: number }[]
  return filas.length > 0 ? 'hecho' : 'ninguna'
}

/** El 503 de cuando no se pudo saber si es un borrador. */
export function respuestaDeNoSePudoSaber(): NextResponse {
  return NextResponse.json({ error: BORRADOR.noSePudoSaber }, { status: 503 })
}

/** Para asignar, duplicar y compartir: la respuesta que frena (409 borrador, 503 sin saber) o null. */
export async function frenoPorBorrador(quizId: number, userId: string): Promise<NextResponse | null> {
  try {
    return (await cuestionarioEsBorrador(quizId, userId)) ? respuestaDeBorrador() : null
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/borrador-docente-server', status: 503, operation: 'frenoPorBorrador' }) // LS318
    return respuestaDeNoSePudoSaber()
  }
}

/** El 409 de asignar, compartir o duplicar un borrador. */
export function respuestaDeBorrador(): NextResponse {
  return NextResponse.json({ error: BORRADOR.noSePuede, borrador: true }, { status: 409 })
}
