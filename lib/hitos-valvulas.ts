import { sql } from '@/lib/db'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * CC5 · Módulo hoja de los hitos: las válvulas de la 064 y la 067 y la lectura del consentimiento de Meta.
 * Vive aparte para que `meta-capi-hitos` y `hitos-server` no se importen entre sí. `hitos-server` los vuelve a exportar.
 */

let confirmada = false
let sinTablaDesde = 0
let falloDesde = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS = 10 * 1000

/** Si la 064 corrió. Recuerda el sí para siempre y el no unos 5 minutos; si la consulta falla, es «no». */
export async function tieneLa064(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  if (falloDesde && ahora - falloDesde < RECORDAR_EL_FALLO_MS) return false
  try {
    // La tabla y la columna del consentimiento: con la 064 vieja (sin columna) tampoco se marca nada.
    const filas = (await sql`
      SELECT to_regclass('hitos_docente') AS tabla,
        EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'hitos_docente' AND column_name = 'consentimiento_meta') AS columna
    `) as { tabla: string | null; columna: boolean }[]
    confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined && filas[0]?.columna === true
    sinTablaDesde = confirmada ? 0 : ahora
    falloDesde = 0
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa064', error)
    falloDesde = ahora // si la base falla, no se la insiste en cada pedido
    return false
  }
}

/**
 * BF3 · La válvula de la 067: si `hitos_docente` ya tiene `utm_content`. Sin ella
 * el hito se guarda igual, sin el anuncio. Recuerda el sí para siempre y el no
 * unos 5 minutos; si la consulta falla, es «no».
 */
let confirmada067 = false
let sinColumnaDesde = 0
export async function tieneLa067(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada067) return true
  if (sinColumnaDesde && ahora - sinColumnaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`
      SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'hitos_docente' AND column_name = 'utm_content') AS columna
    `) as { columna: boolean }[]
    confirmada067 = filas[0]?.columna === true
    sinColumnaDesde = confirmada067 ? 0 : ahora
    return confirmada067
  } catch (error) {
    // LS318b: un error de la base no es «falta la columna»: no se recuerda (antes se tomaba por un «no» de 5 minutos).
    avisarFalloDeValvula('tieneLa067', error)
    return false
  }
}

/** La 067 resultó no estar de verdad (columna inexistente): se olvida el sí y se vuelve a recordar el no. */
export function olvidarElSiDeLa067(): void {
  confirmada067 = false
  sinColumnaDesde = Date.now()
}

/** Para los tests: olvidar lo confirmado de las dos válvulas. */
export function olvidarLasValvulasDeHitos(): void {
  confirmada067 = false
  sinColumnaDesde = 0
  confirmada = false
  sinTablaDesde = 0
  falloDesde = 0
}

/** Si la persona aceptó las cookies de Meta al registrarse. `false` sin la 064, sin fila `registro` o si algo falla. */
export async function consintioMeta(userId: string): Promise<boolean> {
  try {
    if (!userId || !(await tieneLa064())) return false
    const filas = (await sql`SELECT consentimiento_meta FROM hitos_docente WHERE user_id = ${userId} AND hito = 'registro'`) as { consentimiento_meta: boolean }[]
    return filas[0]?.consentimiento_meta === true
  } catch {
    return false
  }
}
