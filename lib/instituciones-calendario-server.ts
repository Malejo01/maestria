import { sql } from '@/lib/db'
import { calendarioDeLaBase, type TurnoDelCalendario } from '@/lib/instituciones-calendario'
import { avisarFalloDeValvula, esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * COM4b · El calendario del instituto: la parte con base (migración 081, C277).
 *
 * LA VÁLVULA: sin la 081 (`tieneLa081`) el calendario es `[]` y no hay pases del instituto. Nada lanza por eso ni por una lectura que
 * falla: la app sigue como antes. Lo escribe solo el admin (la ruta ya lo verificó).
 */

let confirmada081 = false
let sinLa081Desde = 0
let fallo081 = 0
const RECORDAR_EL_NO_MS081 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS081 = 10 * 1000

/** Si la 081 corrió (la columna `instituciones.calendario` y la tabla `pases_del_instituto`). Recuerda el sí para siempre y el no unos 5 minutos. */
export async function tieneLa081(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada081) return true
  if (sinLa081Desde && ahora - sinLa081Desde < RECORDAR_EL_NO_MS081) return false
  if (fallo081 && ahora - fallo081 < RECORDAR_EL_FALLO_MS081) return false
  try {
    const filas = (await sql`
      SELECT (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'instituciones' AND column_name = 'calendario' LIMIT 1) AS columna,
             to_regclass('pases_del_instituto') AS pases
    `) as { columna: number | null; pases: string | null }[]
    confirmada081 = Boolean(filas[0]?.columna && filas[0]?.pases)
    sinLa081Desde = confirmada081 ? 0 : ahora
    fallo081 = 0
    return confirmada081
  } catch (error) {
    avisarFalloDeValvula('tieneLa081', error)
    fallo081 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa081(): void {
  confirmada081 = false
  sinLa081Desde = 0
  fallo081 = 0
}

export interface CalendarioLeido {
  /** false si falta la 081: el calendario es [] y no se puede guardar. */
  conCalendario: boolean
  calendario: TurnoDelCalendario[]
}

/** El calendario de un instituto. Sin la 081, o con un id que no sirve, `[]`. Un calendario roto en la base se lee como vacío. */
export async function leerCalendario(institucionId: number): Promise<CalendarioLeido> {
  const sin: CalendarioLeido = { conCalendario: false, calendario: [] }
  if (!Number.isSafeInteger(institucionId) || institucionId <= 0) return sin
  if (!(await tieneLa081())) return sin
  try {
    const [f] = (await sql`SELECT calendario FROM instituciones WHERE id = ${institucionId}`) as { calendario: unknown }[]
    return { conCalendario: true, calendario: calendarioDeLaBase(f?.calendario) }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return sin
    throw error
  }
}

export type ResultadoDeGuardarCalendario = { ok: true } | { ok: false; motivo: 'sin_migracion' | 'no_existe' }

/** Guarda el calendario (ya validado con `calendarioValido`). Sin la 081 no escribe. */
export async function guardarCalendario(institucionId: number, calendario: readonly TurnoDelCalendario[]): Promise<ResultadoDeGuardarCalendario> {
  if (!(await tieneLa081())) return { ok: false, motivo: 'sin_migracion' }
  try {
    const filas = (await sql`
      UPDATE instituciones SET calendario = ${JSON.stringify(calendario)}::jsonb WHERE id = ${institucionId} RETURNING id
    `) as { id: number }[]
    return filas[0] ? { ok: true } : { ok: false, motivo: 'no_existe' }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return { ok: false, motivo: 'sin_migracion' }
    throw error
  }
}

export interface CalendarioDeLaMateria extends CalendarioLeido {
  institucionId: number
}

/**
 * COM4c · El calendario del instituto del que salió esta materia personal (programa compartido de un instituto con el portal activo).
 * null si la materia no es de un instituto, o sin la 074. Sin la 081 el instituto se sabe, y el calendario es `[]`. No mira de quién es
 * la materia: quien la pide ya lo verificó.
 */
export async function leerCalendarioDeLaMateria(programId: number): Promise<CalendarioDeLaMateria | null> {
  if (!Number.isSafeInteger(programId) || programId <= 0) return null
  let institucionId: number
  try {
    const [f] = (await sql`
      SELECT i.id
      FROM teacher_programs t
      JOIN programas_compartidos p ON p.id = t.programa_compartido_id
      JOIN instituciones i ON i.id = p.institucion_id
      WHERE t.id = ${programId} AND t.personal = TRUE AND i.portal_activo = TRUE
      LIMIT 1
    `) as { id: number }[]
    if (!f) return null
    institucionId = Number(f.id)
  } catch (error) {
    if (esFaltaDeMigracion(error)) return null
    throw error
  }
  return { institucionId, ...(await leerCalendario(institucionId)) }
}
