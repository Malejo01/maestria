/**
 * AQ6 · Piezas puras del script `scripts/qa/limpiar-staging.ts`: qué se borra,
 * con qué consultas y cuándo el script se niega. Sin conexión: recibe un
 * `ejecutar(texto, parametros)` para poder probarlo con una base simulada.
 */

/** Ids de usuarios de prueba (los crean los e2e y los scripts de alta de docentes). */
export const PREFIJOS_DE_ID = [
  'aa4-docente-',
  'stg-an0-',
  'stg-an2-',
  'stg-an3-',
  'stg-al4-',
  'stg-am11-',
  'stg-g1-',
] as const

/** Ids del seed base: JAMÁS se borran, aunque algo los matchee. */
export const IDS_PROTEGIDOS = ['stg-user-%', 'stg-demo-%', 'stg-v%'] as const

/** Prefijos de nombre de lo que crean los e2e y las recorridas de ux-ui (materias, grupos, invitados, alumnos agregados). */
export const PREFIJOS_DE_NOMBRE = [
  'E2E ·',
  'E2E AN0',
  'E2E salud',
  'UX AO',
  'UX AP',
  'AK4 ·',
  'Docente Nueva AA4',
  'Docente Prueba AN',
] as const

export type Ejecutar = (texto: string, parametros: unknown[]) => Promise<unknown[]>

export interface Paso {
  etiqueta: string
  /** Condición sin «WHERE», con $1 = patrones. */
  tabla: string
  condicion: string
  parametros: unknown[]
}

export function opcionesDe(argv: string[]): { env: string | null; borrar: boolean } {
  const env = argv.find((a) => a.startsWith('--env='))?.slice('--env='.length) ?? null
  return { env, borrar: argv.includes('--borrar') && !argv.includes('--seco') }
}

/** El script sólo corre con `--env=staging` explícito (nunca por el archivo por defecto, que es producción). */
export function exigirStaging(argv: string[]): void {
  if (opcionesDe(argv).env !== 'staging') {
    throw new Error('limpiar-staging sólo corre contra staging: agregá --env=staging.')
  }
}

const comoPatrones = (prefijos: readonly string[]) => prefijos.map((p) => `${p}%`)

/**
 * El orden importa: primero lo que cuelga (invitaciones, grupos, materias) y al
 * final los usuarios, que arrastran el resto por cascada.
 */
export function pasosDeLimpieza(): Paso[] {
  const nombres = comoPatrones(PREFIJOS_DE_NOMBRE)
  return [
    { etiqueta: 'alumnos agregados por nombre', tabla: 'classroom_invitations', condicion: 'nombre LIKE ANY($1)', parametros: [nombres] },
    { etiqueta: 'grupos de prueba', tabla: 'classrooms', condicion: 'name LIKE ANY($1)', parametros: [nombres] },
    { etiqueta: 'materias de prueba', tabla: 'teacher_programs', condicion: 'subject_name LIKE ANY($1)', parametros: [nombres] },
    {
      etiqueta: 'usuarios de prueba',
      tabla: 'users',
      condicion: '(id LIKE ANY($1) OR name LIKE ANY($2)) AND NOT (id LIKE ANY($3))',
      parametros: [comoPatrones(PREFIJOS_DE_ID), nombres, [...IDS_PROTEGIDOS]],
    },
  ]
}

export const sqlDeConteo = (p: Paso) => `SELECT count(*)::int AS n FROM ${p.tabla} WHERE ${p.condicion}`
export const sqlDeBorrado = (p: Paso) => `DELETE FROM ${p.tabla} WHERE ${p.condicion}`

export interface Resultado {
  etiqueta: string
  cantidad: number
  error?: string
}

/** `--seco` (por defecto) sólo cuenta; `borrar` ejecuta los DELETE. Un paso que falla no frena a los demás. */
export async function limpiar(ejecutar: Ejecutar, borrar: boolean): Promise<Resultado[]> {
  const salida: Resultado[] = []
  for (const paso of pasosDeLimpieza()) {
    try {
      const filas = (await ejecutar(sqlDeConteo(paso), paso.parametros)) as { n: number }[]
      const cantidad = filas[0]?.n ?? 0
      if (borrar && cantidad > 0) await ejecutar(sqlDeBorrado(paso), paso.parametros)
      salida.push({ etiqueta: paso.etiqueta, cantidad })
    } catch (e) {
      salida.push({ etiqueta: paso.etiqueta, cantidad: 0, error: e instanceof Error ? e.message : String(e) })
    }
  }
  return salida
}
