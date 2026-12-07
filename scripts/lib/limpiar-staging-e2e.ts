/**
 * LS11 · Piezas puras de `scripts/limpiar-staging-e2e.ts`: qué se borra de staging y qué jamás, sin conexión.
 *
 * Staging acumuló datos de las corridas e2e: materias «E2E · <materia> <fecha hora>» (también en la alumna del seed, que
 * las ve en «Mi progreso» porque los intentos guardan la materia como texto, sin FK), docentes `aa4-docente-*` y los
 * alumnos ficticios `ejemplo_*`. Se borra SÓLO lo identificable sin ambigüedad:
 *
 *  1. intentos (y sus respuestas, por cascada) de materias «E2E · » con más de 24 h;
 *  2. errores frecuentes (`student_misconceptions`) de esas materias;
 *  3. materias «E2E · » con más de 24 h (por cascada: sus temas, cuestionarios, grupos y resultados);
 *  4. docentes `aa4-docente-%` con más de 1 h (para no pisar un e2e que está corriendo);
 *  5. alumnos ficticios `ejemplo_%` marcados con `users.ejemplo = TRUE`.
 *
 * NUNCA un usuario del seed (`IDS_PROTEGIDOS`: stg-user-, stg-demo-, stg-v…): de ellos sólo se van las materias y los
 * intentos «E2E · ». Los «intentos huérfanos» (de grupo, sin tarea) NO se borran por ser huérfanos: en staging hay
 * intentos así del seed (la alumna y los alumnos demo en Lengua) y sin nombre no se distinguen; los de materias
 * «E2E · » ya entran por el paso 1.
 */
import { IDS_PROTEGIDOS } from '../qa/lib/limpiar-staging'

export const PREFIJO_MATERIA_E2E = 'E2E · '
export const PREFIJO_DOCENTE_AA4 = 'aa4-docente-'
export const PREFIJO_ALUMNO_EJEMPLO = 'ejemplo_'
/** Una materia o un intento «E2E · » se borra sólo si tiene más que esto (una corrida en curso no se toca). */
export const HORAS_MINIMAS_DE_MATERIA = 24
/** Un docente `aa4-docente-*` se borra sólo si tiene más que esto. */
export const HORAS_MINIMAS_DE_DOCENTE = 1

// ─── Filtros puros (los tests dicen qué entra y qué no) ─────────────────────

/** Los patrones LIKE `abc%` de IDS_PROTEGIDOS, como prefijos. */
export const PREFIJOS_PROTEGIDOS: string[] = IDS_PROTEGIDOS.map((p) => p.replace(/%$/, ''))

export const esIdProtegido = (id: string) => PREFIJOS_PROTEGIDOS.some((p) => id.startsWith(p))

export const esMateriaE2E = (nombre: string) => nombre.startsWith(PREFIJO_MATERIA_E2E)

const horasDesde = (fecha: Date | string, ahora: Date) => (ahora.getTime() - new Date(fecha).getTime()) / 3_600_000

/** ¿Tiene más de `horas` horas? Una fecha ilegible no es vieja: no se borra. */
export function esMasViejoQue(fecha: Date | string | null | undefined, ahora: Date, horas: number): boolean {
  if (!fecha) return false
  const h = horasDesde(fecha, ahora)
  return Number.isFinite(h) && h > horas
}

export const esMateriaE2EParaBorrar = (m: { nombre: string; creada: Date | string }, ahora: Date) =>
  esMateriaE2E(m.nombre) && esMasViejoQue(m.creada, ahora, HORAS_MINIMAS_DE_MATERIA)

export const esIntentoE2EParaBorrar = (i: { materia: string; completado: Date | string }, ahora: Date) =>
  esMateriaE2E(i.materia) && esMasViejoQue(i.completado, ahora, HORAS_MINIMAS_DE_MATERIA)

export const esDocenteAa4ParaBorrar = (u: { id: string; creado: Date | string }, ahora: Date) =>
  u.id.startsWith(PREFIJO_DOCENTE_AA4) && !esIdProtegido(u.id) && esMasViejoQue(u.creado, ahora, HORAS_MINIMAS_DE_DOCENTE)

export const esAlumnoEjemploParaBorrar = (u: { id: string; ejemplo: boolean }) =>
  u.id.startsWith(PREFIJO_ALUMNO_EJEMPLO) && u.ejemplo === true && !esIdProtegido(u.id)

// ─── Los pasos de SQL ───────────────────────────────────────────────────────

export interface PasoDeLimpieza {
  clave: 'intentos' | 'errores_frecuentes' | 'materias' | 'docentes_aa4' | 'alumnos_ejemplo'
  etiqueta: string
  /** `SELECT count(*)::int AS n …` con los mismos parámetros que el borrado. */
  contar: string
  /** `DELETE FROM … WHERE …`. */
  borrar: string
  parametros: unknown[]
  /** Consultas informativas de lo que arrastra el borrado por cascada (sólo cantidades). */
  arrastra: { etiqueta: string; contar: string }[]
}

const COMO_MATERIA_E2E = `${PREFIJO_MATERIA_E2E}%`
// `_` es comodín en LIKE: se escapa para que `ejemplo_` sea literal.
const COMO_AA4 = `${PREFIJO_DOCENTE_AA4}%`
const COMO_EJEMPLO = `${PREFIJO_ALUMNO_EJEMPLO.replace('_', '\\_')}%`

/**
 * El orden importa para leerlo (lo que cuelga primero, los usuarios al final), pero todo va en UNA transacción y las FK
 * son en cascada.
 */
export function pasosDeLimpieza(): PasoDeLimpieza[] {
  const protegidos = IDS_PROTEGIDOS.map((p) => p)
  const viejaMateria = `make_interval(hours => ${HORAS_MINIMAS_DE_MATERIA})`
  const viejoDocente = `make_interval(hours => ${HORAS_MINIMAS_DE_DOCENTE})`
  const intentos = `subject LIKE $1 AND completed_at < now() - ${viejaMateria}`
  const errores = `subject LIKE $1 AND created_at < now() - ${viejaMateria}`
  const materias = `subject_name LIKE $1 AND created_at < now() - ${viejaMateria}`
  const docentes = `id LIKE $1 AND NOT (id LIKE ANY($2)) AND created_at < now() - ${viejoDocente}`
  const ejemplo = `id LIKE $1 AND ejemplo = TRUE AND NOT (id LIKE ANY($2))`
  return [
    {
      clave: 'intentos',
      etiqueta: 'intentos de materias «E2E · » con más de 24 h',
      contar: `SELECT count(*)::int AS n FROM quiz_attempts WHERE ${intentos}`,
      borrar: `DELETE FROM quiz_attempts WHERE ${intentos}`,
      parametros: [COMO_MATERIA_E2E],
      arrastra: [{ etiqueta: 'respuestas de esos intentos', contar: `SELECT count(*)::int AS n FROM quiz_answers WHERE quiz_attempt_id IN (SELECT id FROM quiz_attempts WHERE ${intentos})` }],
    },
    {
      clave: 'errores_frecuentes',
      etiqueta: 'errores frecuentes de materias «E2E · » con más de 24 h',
      contar: `SELECT count(*)::int AS n FROM student_misconceptions WHERE ${errores}`,
      borrar: `DELETE FROM student_misconceptions WHERE ${errores}`,
      parametros: [COMO_MATERIA_E2E],
      arrastra: [],
    },
    {
      clave: 'materias',
      etiqueta: 'materias «E2E · » con más de 24 h',
      contar: `SELECT count(*)::int AS n FROM teacher_programs WHERE ${materias}`,
      borrar: `DELETE FROM teacher_programs WHERE ${materias}`,
      parametros: [COMO_MATERIA_E2E],
      arrastra: [
        { etiqueta: 'grupos que cuelgan de esas materias', contar: `SELECT count(*)::int AS n FROM classrooms WHERE teacher_program_id IN (SELECT id FROM teacher_programs WHERE ${materias})` },
        { etiqueta: 'cuestionarios que cuelgan de esas materias', contar: `SELECT count(*)::int AS n FROM teacher_quizzes WHERE teacher_program_id IN (SELECT id FROM teacher_programs WHERE ${materias})` },
        { etiqueta: 'registros de materia (subjects)', contar: `SELECT count(*)::int AS n FROM subjects WHERE teacher_program_id IN (SELECT id FROM teacher_programs WHERE ${materias})` },
      ],
    },
    {
      clave: 'docentes_aa4',
      etiqueta: 'docentes aa4-docente-* con más de 1 h',
      contar: `SELECT count(*)::int AS n FROM users WHERE ${docentes}`,
      borrar: `DELETE FROM users WHERE ${docentes}`,
      parametros: [COMO_AA4, protegidos],
      arrastra: [
        { etiqueta: 'materias de esos docentes', contar: `SELECT count(*)::int AS n FROM teacher_programs WHERE user_id IN (SELECT id FROM users WHERE ${docentes})` },
        { etiqueta: 'grupos de esos docentes', contar: `SELECT count(*)::int AS n FROM classrooms WHERE teacher_id IN (SELECT id FROM users WHERE ${docentes})` },
      ],
    },
    {
      clave: 'alumnos_ejemplo',
      etiqueta: 'alumnos ficticios ejemplo_* (marcados como ejemplo)',
      contar: `SELECT count(*)::int AS n FROM users WHERE ${ejemplo}`,
      borrar: `DELETE FROM users WHERE ${ejemplo}`,
      parametros: [COMO_EJEMPLO, protegidos],
      arrastra: [{ etiqueta: 'intentos de esos alumnos', contar: `SELECT count(*)::int AS n FROM quiz_attempts WHERE user_id IN (SELECT id FROM users WHERE ${ejemplo})` }],
    },
  ]
}

// Los parámetros de las consultas informativas son los del paso: se pasan junto con él.

export function opcionesDe(argv: string[]): { env: string | null; aplicar: boolean } {
  const env = argv.find((a) => a.startsWith('--env='))?.slice('--env='.length) ?? null
  // El defecto es el modo seco: `--dry-run` gana siempre sobre `--aplicar`.
  return { env, aplicar: argv.includes('--aplicar') && !argv.includes('--dry-run') }
}

/** Sólo corre con `--env=staging` explícito: el archivo por defecto es producción. */
export function exigirStaging(argv: string[]): void {
  if (opcionesDe(argv).env !== 'staging') throw new Error('limpiar-staging-e2e sólo corre contra staging: agregá --env=staging.')
}

/** Se niega si el marcador `deployment_env` de la base no dice staging (no alcanza con la bandera). */
export function exigirMarcadorStaging(entorno: string): void {
  if (entorno !== 'staging') throw new Error(`El marcador de la base dice «${entorno}», no «staging»: no se limpia nada.`)
}
