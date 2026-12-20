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

/**
 * Lo que la válvula sabe de la 076. TRES resultados, no dos:
 *  - 'si': la tabla y la columna existen;
 *  - 'no': se comprobó y no existen (la app funciona como antes de la 076);
 *  - 'error': no se pudo preguntar (red, timeout). NO es un «no»: con la 076 aplicada, caer a la rama sin guarda dejaría al admin
 *    ver nombres de alumnos de curso y dejaría escribir el consentimiento sin `curso_id IS NULL`. Falla cerrado.
 */
export type EstadoDeLa076 = 'si' | 'no' | 'error'

export async function estadoDeLa076(ahora: number = Date.now()): Promise<EstadoDeLa076> {
  if (confirmada) return 'si'
  if (sinMigracionDesde && ahora - sinMigracionDesde < RECORDAR_EL_NO_MS) return 'no'
  // Recién falló: no se insiste en cada pedido contra una base caída.
  if (fallo && ahora - fallo < RECORDAR_EL_FALLO_MS) return 'error'
  try {
    const filas = (await sql`
      SELECT to_regclass('cursos_institucion') AS tabla,
             (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'teacher_programs' AND column_name = 'curso_id' LIMIT 1) AS columna
    `) as { tabla: string | null; columna: number | null }[]
    confirmada = Boolean(filas[0]?.tabla && filas[0]?.columna)
    sinMigracionDesde = confirmada ? 0 : ahora
    fallo = 0
    return confirmada ? 'si' : 'no'
  } catch (error) {
    avisarFalloDeValvula('tieneLa076', error)
    fallo = ahora
    return 'error'
  }
}

/** El error de una válvula que no pudo preguntar: las escrituras lo propagan (el pedido falla y se puede reintentar). */
export class NoSePudoComprobarLa076 extends Error {
  constructor() {
    super('No se pudo comprobar la migración 076')
    this.name = 'NoSePudoComprobarLa076'
  }
}

/**
 * Para ESCRIBIR (y para leer lo que decide quién ve qué en una escritura): true si la 076 está, false si se comprobó que no.
 * Si no se pudo preguntar, LANZA: nunca cae a la rama sin guarda.
 */
export async function tieneLa076(ahora: number = Date.now()): Promise<boolean> {
  const estado = await estadoDeLa076(ahora)
  if (estado === 'error') throw new NoSePudoComprobarLa076()
  return estado === 'si'
}

/**
 * Para las LECTURAS del admin: ante un error, filtra como si la 076 existiera (no muestra el nombre de nadie en un curso).
 * Si la columna `curso_id` en verdad no existe, esa consulta falla con 42703 y la lectura responde «sin migración».
 */
export async function tieneLa076ParaLeer(ahora: number = Date.now()): Promise<boolean> {
  return (await estadoDeLa076(ahora)) !== 'no'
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
  // Con la función, un error al preguntar es «no disponible» (404): no se escribe nada.
  return (await estadoDeLa076()) === 'si'
}
