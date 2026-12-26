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
  // LS173: lo que dejaron los e2e del 10-11/12 (BR, LS156, LS171 y las corridas AZ).
  'stg-br',
  // LS224: cualquier `stg-ls…` (sin guion a propósito: los specs LS suman uno por ítem, `stg-ls40-`, `stg-ls187-`…; es solo staging). No choca con el seed (`stg-user-`, `stg-demo-`, `stg-v…`).
  'stg-ls',
  'stg-az-',
  // LS224: los recorridos de BP (`stg-bp-<persona>-…`), AR2 y BF2.
  'stg-bp-',
  'stg-ar2-',
  'stg-bf2-',
  // LS173: ids viejos con sufijo por corrida (ningún spec los usa como persona fija).
  'stg-j1-',
  'stg-ar1-',
  'o13-docente-',
  'stg-docente-onboarding-',
  'stg-e2e-bk5-',
  // LS222: e2e y scripts que crean su docente o alumno y lo borran al final; si se cortan a la mitad, queda el resto.
  'stg-as2-',
  'stg-as4-',
  'stg-au1-',
  'stg-aw4-',
  'stg-bb4-',
  'stg-bi6-',
  'stg-bm3-',
  'stg-bn1-',
  'stg-bo5-',
  // COM4b: la tanda COM (`stg-com3-`, `stg-com4b-`, `stg-com6-`…): `stg-com` seguido de un dígito, para no tomar `stg-comunidad-…`. Sus pases (`pases_del_instituto`) caen con la cuenta (ON DELETE CASCADE).
  ...['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => `stg-com${d}`),
] as const

/** Ids del seed base: JAMÁS se borran, aunque algo los matchee. */
/** `stg-admin-qa` es el admin ficticio de los recorridos (BP/BR5): se reusa, no se borra (LS173). */
/** `eqb-%` y `eqc-%`: los datos del equipo B (docs/tandas/equipo-b-2026-12-22.md y equipo-b-2026-12-26.md) comparten staging y solo los borra B. */
export const IDS_PROTEGIDOS = ['stg-user-%', 'stg-demo-%', 'stg-v%', 'stg-admin-qa', 'eqb-%', 'eqc-%'] as const

/**
 * Antigüedad mínima para borrar usuarios, grupos, materias e invitaciones de prueba: lo creado hace menos es de una corrida
 * que puede seguir en curso (de este equipo o del B, con los mismos specs) y no se toca. Lo que queda cae en la próxima limpieza.
 */
export const HORAS_MINIMAS_DE_PRUEBA = 1
const YA_VIEJO = `created_at < now() - interval '${HORAS_MINIMAS_DE_PRUEBA} hours'`

/** Prefijos de nombre de lo que crean los e2e y las recorridas de ux-ui (materias, grupos, invitados, alumnos agregados). */
export const PREFIJOS_DE_NOMBRE = [
  'E2E ·',
  'E2E AN0',
  'E2E salud',
  'E2E AZ',
  'UX AO',
  'UX AP',
  'AK4 ·',
  'Docente Nueva AA4',
  'Docente Prueba AN',
] as const

/**
 * LS224b · Programas compartidos de prueba (`programas_compartidos`, la plantilla de `/admin/programas`). `creado_por` es TEXT sin
 * FK a `users`: al borrar un usuario de prueba sus programas NO caen por cascada, y los que arma el admin ficticio (protegido)
 * nunca entran por el paso de usuarios. Un programa de prueba es:
 *
 *  1. sembrado por un recorrido: `creado_por` con un prefijo de PREFIJOS_DE_ID (`stg-br7-…`, `stg-br3-…`), no protegido, de más de 1 h; o
 *  2. armado en la pantalla por el admin ficticio (`stg-admin-qa`: BP/BR5, LS211/LS216), de más de 24 h (un recorrido en curso no se toca).
 *
 * Lo conservador: un programa que alguna materia de un usuario PROTEGIDO (seed) usa como origen NO cae (la FK
 * `teacher_programs.programa_compartido_id` es `ON DELETE SET NULL`: se podría soltar, pero se prefiere no tocar al seed).
 * Las materias de usuarios de prueba que lo usan quedan con la referencia en NULL al borrarse esos programas (o caen con su usuario).
 */
export const ADMIN_FICTICIO = ['stg-admin-qa'] as const
export const HORAS_MINIMAS_PROGRAMA_DEL_RECORRIDO = 1
export const HORAS_MINIMAS_PROGRAMA_DEL_ADMIN = 24

/** Espejo en JS del criterio de SQL (para probarlo sin base). */
export function esProgramaDePrueba(
  p: { creadoPor: string; creadoEl: Date | string; usadoPorProtegido?: boolean },
  ahora: Date,
): boolean {
  if (p.usadoPorProtegido) return false
  const horas = (ahora.getTime() - new Date(p.creadoEl).getTime()) / 3_600_000
  if (!Number.isFinite(horas)) return false
  const protegido = IDS_PROTEGIDOS.some((patron) => new RegExp('^' + patron.replace(/%/g, '.*') + '$').test(p.creadoPor))
  if ((ADMIN_FICTICIO as readonly string[]).includes(p.creadoPor)) return horas > HORAS_MINIMAS_PROGRAMA_DEL_ADMIN
  if (protegido) return false
  return PREFIJOS_DE_ID.some((pref) => p.creadoPor.startsWith(pref)) && horas > HORAS_MINIMAS_PROGRAMA_DEL_RECORRIDO
}

export type Ejecutar = (texto: string, parametros: unknown[]) => Promise<unknown[]>

export interface Paso {
  etiqueta: string
  /** Condición sin «WHERE», con $1 = patrones. */
  tabla: string
  condicion: string
  parametros: unknown[]
  /** Columna que se muestra como muestra en el modo seco. */
  muestra: string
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
    // Las invitaciones cuelgan de un grupo: se protegen por el dueño del grupo.
    {
      etiqueta: 'alumnos agregados por nombre',
      tabla: 'classroom_invitations',
      condicion: `nombre LIKE ANY($1) AND NOT EXISTS (SELECT 1 FROM classrooms c WHERE c.id = classroom_id AND c.teacher_id LIKE ANY($2)) AND ${YA_VIEJO}`,
      parametros: [nombres, [...IDS_PROTEGIDOS]],
      muestra: 'nombre',
    },
    { etiqueta: 'grupos de prueba', tabla: 'classrooms', condicion: `name LIKE ANY($1) AND NOT (teacher_id LIKE ANY($2)) AND ${YA_VIEJO}`, parametros: [nombres, [...IDS_PROTEGIDOS]], muestra: 'name' },
    { etiqueta: 'materias de prueba', tabla: 'teacher_programs', condicion: `subject_name LIKE ANY($1) AND NOT (user_id LIKE ANY($2)) AND ${YA_VIEJO}`, parametros: [nombres, [...IDS_PROTEGIDOS]], muestra: 'subject_name' },
    {
      etiqueta: 'programas compartidos de prueba (del recorrido o del admin ficticio)',
      tabla: 'programas_compartidos',
      condicion:
        `((creado_por LIKE ANY($1) AND NOT (creado_por LIKE ANY($2)) AND creado_el < now() - interval '${HORAS_MINIMAS_PROGRAMA_DEL_RECORRIDO} hours') OR (creado_por = ANY($3) AND creado_el < now() - interval '${HORAS_MINIMAS_PROGRAMA_DEL_ADMIN} hours')) AND NOT EXISTS (SELECT 1 FROM teacher_programs tp WHERE tp.programa_compartido_id = programas_compartidos.id AND tp.user_id LIKE ANY($2))`,
      parametros: [comoPatrones(PREFIJOS_DE_ID), [...IDS_PROTEGIDOS], [...ADMIN_FICTICIO]],
      muestra: 'id',
    },
    {
      etiqueta: 'usuarios de prueba',
      tabla: 'users',
      condicion: `(id LIKE ANY($1) OR name LIKE ANY($2)) AND NOT (id LIKE ANY($3)) AND ${YA_VIEJO}`,
      parametros: [comoPatrones(PREFIJOS_DE_ID), nombres, [...IDS_PROTEGIDOS]],
      muestra: 'id',
    },
  ]
}

export const sqlDeConteo = (p: Paso) => `SELECT count(*)::int AS n FROM ${p.tabla} WHERE ${p.condicion}`
export const sqlDeBorrado = (p: Paso) => `DELETE FROM ${p.tabla} WHERE ${p.condicion}`

export const sqlDeMuestra = (p: Paso) => `SELECT ${p.muestra}::text AS m FROM ${p.tabla} WHERE ${p.condicion} LIMIT 5`

export interface Resultado {
  etiqueta: string
  cantidad: number
  error?: string
  /** Hasta 5 nombres o ids (sólo en seco). */
  muestra?: string[]
}

/**
 * `--seco` (por defecto) cuenta y muestra hasta 5 ejemplos por paso; `borrar`
 * ejecuta los DELETE y CORTA en el primer error (no sigue a `users` si falló
 * un paso anterior).
 */
export async function limpiar(ejecutar: Ejecutar, borrar: boolean): Promise<Resultado[]> {
  const salida: Resultado[] = []
  for (const paso of pasosDeLimpieza()) {
    try {
      const filas = (await ejecutar(sqlDeConteo(paso), paso.parametros)) as { n: number }[]
      const cantidad = filas[0]?.n ?? 0
      let muestra: string[] | undefined
      if (borrar) {
        if (cantidad > 0) await ejecutar(sqlDeBorrado(paso), paso.parametros)
      } else if (cantidad > 0) {
        muestra = ((await ejecutar(sqlDeMuestra(paso), paso.parametros)) as { m: string }[]).map((f) => f.m)
      }
      salida.push({ etiqueta: paso.etiqueta, cantidad, muestra })
    } catch (e) {
      salida.push({ etiqueta: paso.etiqueta, cantidad: 0, error: e instanceof Error ? e.message : String(e) })
      if (borrar) break
    }
  }
  return salida
}
