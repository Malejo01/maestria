import { sql } from '@/lib/db'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * CC5 · Módulo hoja con las válvulas de las migraciones 066 (instituciones), 074 (portal) y 076 (cursos). Antes vivían en
 * `instituciones-server`, `portal-institucion-server` y `cursos-institucion-server`, que se importaban entre sí solo por ellas.
 * Esos tres módulos las vuelven a exportar, así que quien las importaba de ahí no cambia. Ojo con los `vi.mock`: para cambiar una
 * válvula en un test, mockeá este módulo; el mock de un módulo de origen solo afecta a quien la importa de ese módulo, y
 * `cursos-institucion-server`, `instituciones-server` y `portal-institucion-server` ya la toman de acá.
 */

let confirmada066 = false
let sinTablaDesde066 = 0
let fallo066 = 0
const RECORDAR_EL_NO_MS066 = 5 * 60 * 1000
/** Si la consulta de la válvula falla (la base caída), no se insiste en cada pedido. */
const RECORDAR_EL_FALLO_MS066 = 10 * 1000

/** Si la 066 corrió. Recuerda el sí para siempre y el no unos 5 minutos; si la consulta falla, es «no». */
export async function tieneLa066(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada066) return true
  if (sinTablaDesde066 && ahora - sinTablaDesde066 < RECORDAR_EL_NO_MS066) return false
  if (fallo066 && ahora - fallo066 < RECORDAR_EL_FALLO_MS066) return false
  try {
    const filas = (await sql`SELECT to_regclass('instituciones') AS tabla`) as { tabla: string | null }[]
    confirmada066 = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined
    sinTablaDesde066 = confirmada066 ? 0 : ahora
    fallo066 = 0
    return confirmada066
  } catch (error) {
    avisarFalloDeValvula('tieneLa066', error)
    fallo066 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa066(): void {
  confirmada066 = false
  sinTablaDesde066 = 0
  fallo066 = 0
}


let confirmada074 = false
let sinColumnaDesde074 = 0
let fallo074 = 0
const RECORDAR_EL_NO_MS074 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS074 = 10 * 1000

/** Si la 074 corrió (la columna `instituciones.portal_activo`). Recuerda el sí para siempre y el no unos 5 minutos. */
export async function tieneLa074(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada074) return true
  if (sinColumnaDesde074 && ahora - sinColumnaDesde074 < RECORDAR_EL_NO_MS074) return false
  if (fallo074 && ahora - fallo074 < RECORDAR_EL_FALLO_MS074) return false
  try {
    const filas = (await sql`
      SELECT 1 AS hay FROM information_schema.columns
      WHERE table_name = 'programas_compartidos' AND column_name = 'institucion_id'
      LIMIT 1
    `) as { hay: number }[]
    confirmada074 = filas.length > 0
    sinColumnaDesde074 = confirmada074 ? 0 : ahora
    fallo074 = 0
    return confirmada074
  } catch (error) {
    avisarFalloDeValvula('tieneLa074', error)
    fallo074 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa074(): void {
  confirmada074 = false
  sinColumnaDesde074 = 0
  fallo074 = 0
}


let confirmada076 = false
let sinMigracionDesde076 = 0
let fallo076 = 0
const RECORDAR_EL_NO_MS076 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS076 = 10 * 1000

/**
 * Lo que la válvula sabe de la 076. TRES resultados, no dos:
 *  - 'si': la tabla y la columna existen;
 *  - 'no': se comprobó y no existen (la app funciona como antes de la 076);
 *  - 'error': no se pudo preguntar (red, timeout). NO es un «no»: con la 076 aplicada, caer a la rama sin guarda dejaría al admin
 *    ver nombres de alumnos de curso y dejaría escribir el consentimiento sin `curso_id IS NULL`. Falla cerrado.
 */
export type EstadoDeLa076 = 'si' | 'no' | 'error'

export async function estadoDeLa076(ahora: number = Date.now()): Promise<EstadoDeLa076> {
  if (confirmada076) return 'si'
  if (sinMigracionDesde076 && ahora - sinMigracionDesde076 < RECORDAR_EL_NO_MS076) return 'no'
  // Recién falló: no se insiste en cada pedido contra una base caída.
  if (fallo076 && ahora - fallo076 < RECORDAR_EL_FALLO_MS076) return 'error'
  try {
    const filas = (await sql`
      SELECT to_regclass('cursos_institucion') AS tabla,
             (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'teacher_programs' AND column_name = 'curso_id' LIMIT 1) AS columna
    `) as { tabla: string | null; columna: number | null }[]
    confirmada076 = Boolean(filas[0]?.tabla && filas[0]?.columna)
    sinMigracionDesde076 = confirmada076 ? 0 : ahora
    fallo076 = 0
    return confirmada076 ? 'si' : 'no'
  } catch (error) {
    avisarFalloDeValvula('tieneLa076', error)
    fallo076 = ahora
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
  confirmada076 = false
  sinMigracionDesde076 = 0
  fallo076 = 0
}



let confirmada077 = false
let sinColumnaDesde077 = 0
let fallo077 = 0
const RECORDAR_EL_NO_MS077 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS077 = 10 * 1000

/**
 * CI3 · Si la 077 corrió (la columna `cursos_institucion.sugerencia`). Sin ella la sugerencia del curso no existe: la ruta de la
 * docente da 404 y la alumna no ve el bloque. Solo agrega un bloque, así que ante un error al preguntar es «no» (no escribe ni
 * muestra nada). Recuerda el sí para siempre y el no unos 5 minutos.
 */
export async function tieneLa077(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada077) return true
  if (sinColumnaDesde077 && ahora - sinColumnaDesde077 < RECORDAR_EL_NO_MS077) return false
  if (fallo077 && ahora - fallo077 < RECORDAR_EL_FALLO_MS077) return false
  try {
    const filas = (await sql`
      SELECT 1 AS hay FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'cursos_institucion' AND column_name = 'sugerencia'
      LIMIT 1
    `) as { hay: number }[]
    confirmada077 = filas.length > 0
    sinColumnaDesde077 = confirmada077 ? 0 : ahora
    fallo077 = 0
    return confirmada077
  } catch (error) {
    avisarFalloDeValvula('tieneLa077', error)
    fallo077 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa077(): void {
  confirmada077 = false
  sinColumnaDesde077 = 0
  fallo077 = 0
}


let confirmada079 = false
let sinColumnaDesde079 = 0
let fallo079 = 0
const RECORDAR_EL_NO_MS079 = 5 * 60 * 1000
const RECORDAR_EL_FALLO_MS079 = 10 * 1000

/**
 * CZ2 · Si la 079 corrió (la columna `autodidacta_resultados.movido_de`). Sin ella el traspaso de una invitada no junta resultados:
 * archiva la materia duplicada como siempre (juntar sin la marca no se podría deshacer). Ante un error al preguntar es «no» (no
 * junta nada). Recuerda el sí para siempre y el no unos 5 minutos.
 */
export async function tieneLa079(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada079) return true
  if (sinColumnaDesde079 && ahora - sinColumnaDesde079 < RECORDAR_EL_NO_MS079) return false
  if (fallo079 && ahora - fallo079 < RECORDAR_EL_FALLO_MS079) return false
  try {
    const filas = (await sql`
      SELECT 1 AS hay FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'autodidacta_resultados' AND column_name = 'movido_de'
      LIMIT 1
    `) as { hay: number }[]
    confirmada079 = filas.length > 0
    sinColumnaDesde079 = confirmada079 ? 0 : ahora
    fallo079 = 0
    return confirmada079
  } catch (error) {
    avisarFalloDeValvula('tieneLa079', error)
    fallo079 = ahora
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa079(): void {
  confirmada079 = false
  sinColumnaDesde079 = 0
  fallo079 = 0
}
