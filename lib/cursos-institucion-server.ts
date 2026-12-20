import { sql } from '@/lib/db'
import { cursosActivos } from '@/lib/cursos-institucion'
import { tieneLa066 } from '@/lib/instituciones-server'
import { tieneLa074 } from '@/lib/portal-institucion-server'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * BZ1 · Las válvulas de los cursos del instituto (migración 076). Decisión: docs/decisiones/bz0-institucional-2.md.
 *
 * DOS COSAS DISTINTAS:
 *  - `tieneLa076()` es solo la migración. Decide cómo se LEE el consentimiento de BR3: con la 076, quien está en un curso no
 *    lo ve el admin (aunque la variable esté apagada: apagarla no le devuelve nada al admin). Sin la 076, todo como hoy.
 *  - `cursosDisponibles()` es la función: las dos variables y las tres migraciones. Sin cualquiera, las rutas de cursos dan 404.
 */

let confirmada = false
let sinMigracionDesde = 0
let fallo = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS = 10 * 1000

/** Si la 076 corrió (la tabla y `teacher_programs.curso_id`). Recuerda el sí para siempre y el no unos 5 minutos. */
export async function tieneLa076(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinMigracionDesde && ahora - sinMigracionDesde < RECORDAR_EL_NO_MS) return false
  if (fallo && ahora - fallo < RECORDAR_EL_FALLO_MS) return false
  try {
    const filas = (await sql`
      SELECT to_regclass('cursos_institucion') AS tabla,
             (SELECT 1 FROM information_schema.columns WHERE table_name = 'teacher_programs' AND column_name = 'curso_id' LIMIT 1) AS columna
    `) as { tabla: string | null; columna: number | null }[]
    confirmada = Boolean(filas[0]?.tabla && filas[0]?.columna)
    sinMigracionDesde = confirmada ? 0 : ahora
    fallo = 0
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa076', error)
    fallo = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa076(): void {
  confirmada = false
  sinMigracionDesde = 0
  fallo = 0
}

/**
 * Las llaves y las migraciones, en orden: la variable (sin ella ni siquiera consulta), la 066 (instituciones), la 074
 * (`programas_compartidos.institucion_id`) y la 076.
 */
export async function cursosDisponibles(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!cursosActivos(env)) return false
  if (!(await tieneLa066())) return false
  if (!(await tieneLa074())) return false
  return tieneLa076()
}
