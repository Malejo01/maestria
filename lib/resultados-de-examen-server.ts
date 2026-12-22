import { sql } from '@/lib/db'
import { diaArgentino } from '@/lib/autodidacta'
import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { avisarFalloDeValvula, faltaLaTabla } from '@/lib/valvula-de-migracion'
import { turnoDeUnaCuenta, type ResultadoDeExamen } from '@/lib/resultados-de-examen'

/**
 * COM6a · La base de «¿Cómo te fue en la mesa?» (migración 082, tabla `resultados_de_examen`).
 *
 * LA VÁLVULA: sin la 082 (`tieneLa082`) no se escribe nada y no se lee nada: la pantalla hace lo de siempre y los aprobados
 * siguen saliendo de `archivada`. Nada lanza por eso ni por una lectura que falla.
 */
let confirmada082 = false
let sinLa082Desde = 0
let fallo082 = 0
const RECORDAR_EL_NO_MS082 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS082 = 10 * 1000

/** Si la 082 corrió. Recuerda el sí para siempre y el no unos 5 minutos. Ante un error es «no». */
export async function tieneLa082(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada082) return true
  if (sinLa082Desde && ahora - sinLa082Desde < RECORDAR_EL_NO_MS082) return false
  if (fallo082 && ahora - fallo082 < RECORDAR_EL_FALLO_MS082) return false
  try {
    const filas = (await sql`SELECT to_regclass('resultados_de_examen') AS tabla`) as { tabla: string | null }[]
    confirmada082 = Boolean(filas[0]?.tabla)
    sinLa082Desde = confirmada082 ? 0 : ahora
    fallo082 = 0
    return confirmada082
  } catch (error) {
    avisarFalloDeValvula('tieneLa082', error)
    fallo082 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa082(): void {
  confirmada082 = false
  sinLa082Desde = 0
  fallo082 = 0
}

export type ResultadoDeGuardar = 'ok' | 'ajena' | 'sin_migracion'

/**
 * Guarda la respuesta de la dueña de la materia. Una fila por (persona, materia, turno): contestar de nuevo el mismo turno
 * cambia la respuesta. Una materia que no es suya: 'ajena' (la ruta responde 404). Sin la 082: 'sin_migracion', sin escribir.
 */
export async function guardarResultadoDeExamen(userId: string, materiaId: number, resultado: ResultadoDeExamen, ahora: Date = new Date()): Promise<ResultadoDeGuardar> {
  const [materia] = (await sql`SELECT fecha_examen FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`) as { fecha_examen: unknown }[]
  if (!materia) return 'ajena'
  if (!(await tieneLa082())) return 'sin_migracion'
  const turno = turnoDeUnaCuenta(fechaDeColumna(materia.fecha_examen), diaArgentino(ahora))
  try {
    await sql`
      INSERT INTO resultados_de_examen (user_id, materia_id, turno, resultado)
      VALUES (${userId}, ${materiaId}, ${turno}, ${resultado})
      ON CONFLICT (user_id, materia_id, turno) DO UPDATE SET resultado = EXCLUDED.resultado, creado_el = NOW()
    `
    return 'ok'
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}

export interface RespuestaDeExamen {
  turno: string
  resultado: ResultadoDeExamen
}

/**
 * Las respuestas de cada materia con su turno, de la más vieja a la más nueva (para la vista del admin, que solo usa la del turno
 * actual: una respuesta de un examen anterior no cuenta). Sin la 082, o ante un error de lectura, vacío.
 */
export async function leerRespuestasDeExamen(materiaIds: readonly number[]): Promise<Map<number, RespuestaDeExamen[]>> {
  const salida = new Map<number, RespuestaDeExamen[]>()
  if (materiaIds.length === 0 || !(await tieneLa082())) return salida
  try {
    const filas = (await sql`
      SELECT materia_id, turno, resultado FROM resultados_de_examen WHERE materia_id = ANY(${[...materiaIds]}) ORDER BY creado_el, id
    `) as { materia_id: number; turno: string; resultado: ResultadoDeExamen }[]
    for (const f of filas) salida.set(Number(f.materia_id), [...(salida.get(Number(f.materia_id)) ?? []), { turno: String(f.turno), resultado: f.resultado }])
  } catch (error) {
    if (!faltaLaTabla(error)) avisarFalloDeValvula('leerRespuestasDeExamen', error)
  }
  return salida
}
