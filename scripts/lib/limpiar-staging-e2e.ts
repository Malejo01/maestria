/**
 * LS11 · Piezas puras de `scripts/limpiar-staging-e2e.ts`: qué se borra de staging y qué jamás, sin conexión.
 *
 * Staging acumuló datos de las corridas e2e: materias «E2E · <materia> <fecha hora>» (también en la alumna del seed, que
 * las ve en «Mi progreso» porque los intentos guardan la materia como texto, sin FK) y docentes `aa4-docente-*`.
 * Se borra SÓLO lo identificable sin ambigüedad:
 *
 *  1. intentos (y sus respuestas, por cascada) de materias «E2E · » con más de 24 h;
 *  2. errores frecuentes (`student_misconceptions`) de esas materias;
 *  3. materias «E2E · » con más de 24 h (por cascada: sus temas, cuestionarios, grupos y resultados);
 *  4. docentes `aa4-docente-%` con más de 1 h (y el script aplica sólo si ninguno es de los últimos 10 minutos: un e2e en curso);
 *  5. CS1 · tareas mandadas (`classroom_assignments`) a grupos de un docente del seed cuyo cuestionario se llama «E2E · …» y tienen
 *     más de 24 h: son las que llenan la campanita de la alumna del seed. Nunca «Prueba M1 · sin conexión» ni nada sin el prefijo.
 *
 * Los alumnos ficticios `ejemplo_*` NO se tocan: `users.ejemplo = TRUE` puede ser el alumno de ejemplo que la app le arma
 * a un docente nuevo (la demo), no basura de e2e.
 *
 * NUNCA un usuario del seed (`IDS_PROTEGIDOS`: stg-user-, stg-demo-, stg-v…): de ellos sólo se van las materias y los
 * intentos «E2E · ». Los «intentos huérfanos» (de grupo, sin tarea) NO se borran por ser huérfanos: en staging hay
 * intentos así del seed (la alumna y los alumnos demo en Lengua) y sin nombre no se distinguen; los de materias
 * «E2E · » ya entran por el paso 1.
 */
import { IDS_PROTEGIDOS } from '../qa/lib/limpiar-staging'
import { normalizeNeonHost } from './db-target'

export const PREFIJO_MATERIA_E2E = 'E2E · '
export const PREFIJO_DOCENTE_AA4 = 'aa4-docente-'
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

/** Un docente `aa4-docente-*` de los últimos 10 minutos es de un e2e que puede estar corriendo: no se aplica. */
export const MINUTOS_SIN_E2E_EN_CURSO = 10
const DOCENTES_RECIENTES = `id LIKE 'aa4-docente-%' AND created_at > now() - make_interval(mins => ${MINUTOS_SIN_E2E_EN_CURSO})`
export const SQL_E2E_EN_CURSO = `SELECT count(*)::int AS n FROM users WHERE ${DOCENTES_RECIENTES}`
/** Primera sentencia de la transacción: si apareció un e2e entre el chequeo y el borrado, todo se deshace. */
export const SQL_GUARDIA_E2E_EN_CURSO = `DO $$ BEGIN IF EXISTS (SELECT 1 FROM users WHERE ${DOCENTES_RECIENTES}) THEN RAISE EXCEPTION 'e2e en curso: hay un aa4-docente-* de los últimos ${MINUTOS_SIN_E2E_EN_CURSO} minutos'; END IF; END $$`

// ─── Los pasos de SQL ───────────────────────────────────────────────────────

export interface PasoDeLimpieza {
  clave: 'intentos' | 'errores_frecuentes' | 'tareas_e2e' | 'materias' | 'docentes_aa4' | 'invitados_portal'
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
const COMO_AA4 = `${PREFIJO_DOCENTE_AA4}%`
/** BV5 · Un invitado del portal de un instituto que nadie reclamó (no creó cuenta) y tiene más de esto: se va con sus materias. */
export const DIAS_MINIMOS_DE_INVITADO_DEL_PORTAL = 7

/**
 * El orden importa para leerlo (lo que cuelga primero, los usuarios al final), pero todo va en UNA transacción y las FK
 * son en cascada.
 */
export function pasosDeLimpieza(): PasoDeLimpieza[] {
  const protegidos = [...IDS_PROTEGIDOS]
  const viejaMateria = `make_interval(hours => ${HORAS_MINIMAS_DE_MATERIA})`
  const viejoDocente = `make_interval(hours => ${HORAS_MINIMAS_DE_DOCENTE})`
  const intentos = `subject LIKE $1 AND completed_at < now() - ${viejaMateria}`
  const errores = `subject LIKE $1 AND created_at < now() - ${viejaMateria}`
  const materias = `subject_name LIKE $1 AND created_at < now() - ${viejaMateria}`
  // CS1: la tarea (no el cuestionario) mandada a un grupo cuyo docente es del seed; el título «E2E · » y más de 24 h.
  const tareas = `teacher_quiz_id IN (SELECT id FROM teacher_quizzes WHERE title LIKE $1) AND classroom_id IN (SELECT id FROM classrooms WHERE teacher_id LIKE ANY($2)) AND created_at < now() - ${viejaMateria}`
  const docentes = `id LIKE $1 AND NOT (id LIKE ANY($2)) AND created_at < now() - ${viejoDocente}`
  // Solo invitados (is_guest) sin reclamar, con alguna materia personal que salió de un programa compartido (los del portal), nunca protegidos.
  const invitadosDelPortal = `is_guest = TRUE AND claimed_by_user_id IS NULL AND NOT (id LIKE ANY($1)) AND created_at < now() - make_interval(days => ${DIAS_MINIMOS_DE_INVITADO_DEL_PORTAL}) AND EXISTS (SELECT 1 FROM teacher_programs t WHERE t.user_id = users.id AND t.personal = TRUE AND t.programa_compartido_id IS NOT NULL)`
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
      clave: 'tareas_e2e',
      etiqueta: 'tareas «E2E · » mandadas a grupos del seed con más de 24 h',
      contar: `SELECT count(*)::int AS n FROM classroom_assignments WHERE ${tareas}`,
      borrar: `DELETE FROM classroom_assignments WHERE ${tareas}`,
      parametros: [COMO_MATERIA_E2E, protegidos],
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
      clave: 'invitados_portal',
      etiqueta: 'invitados del portal con más de 7 días sin reclamar',
      contar: `SELECT count(*)::int AS n FROM users WHERE ${invitadosDelPortal}`,
      borrar: `DELETE FROM users WHERE ${invitadosDelPortal}`,
      parametros: [protegidos],
      arrastra: [
        { etiqueta: 'materias de esos invitados', contar: `SELECT count(*)::int AS n FROM teacher_programs WHERE user_id IN (SELECT id FROM users WHERE ${invitadosDelPortal})` },
        { etiqueta: 'intentos de esos invitados', contar: `SELECT count(*)::int AS n FROM quiz_attempts WHERE user_id IN (SELECT id FROM users WHERE ${invitadosDelPortal})` },
      ],
    },
  ]
}

export function opcionesDe(argv: string[]): { env: string | null; aplicar: boolean } {
  const env = argv.find((a) => a.startsWith('--env='))?.slice('--env='.length) ?? null
  // El defecto es el modo seco: `--dry-run` gana siempre sobre `--aplicar`.
  return { env, aplicar: argv.includes('--aplicar') && !argv.includes('--dry-run') }
}

/** Sólo corre con `--env=staging` explícito: el archivo por defecto es producción. */
export function exigirStaging(argv: string[]): void {
  if (opcionesDe(argv).env !== 'staging') throw new Error('limpiar-staging-e2e sólo corre contra staging: agregá --env=staging.')
}

/**
 * Se niega si el marcador `deployment_env` no dice staging, o si el `origin_host` del marcador no es el host al que
 * estamos conectados (un marcador copiado de otra base no vale). Sin `origin_host` registrado, no hay nada que comparar.
 */
export function exigirMarcadorStaging(marcador: { environment: string; host: string; originHost: string | null }): void {
  if (marcador.environment !== 'staging') throw new Error(`El marcador de la base dice «${marcador.environment}», no «staging»: no se limpia nada.`)
  if (marcador.originHost && normalizeNeonHost(marcador.originHost) !== normalizeNeonHost(marcador.host)) {
    throw new Error('El origin_host del marcador no es el host actual: la base no es la que el marcador describe. No se limpia nada.')
  }
}

export interface DestinoDeLimpieza {
  sql: {
    query: (texto: string, parametros?: unknown[]) => Promise<unknown[]>
    transaction: (consultas: unknown[]) => Promise<unknown>
  }
  environment: string
  host: string
  isRealProduction: boolean
}

/**
 * El cuerpo del script, con el destino inyectado para probarlo sin base. Las compuertas van ANTES de la primera consulta
 * de datos: con el marcador en production no se llama a `query`.
 */
export async function correrLimpieza(destino: DestinoDeLimpieza, aplicar: boolean, log: (texto: string) => void = console.log): Promise<void> {
  if (destino.environment !== 'staging') exigirMarcadorStaging({ environment: destino.environment, host: destino.host, originHost: null })
  if (destino.isRealProduction) throw new Error('La base figura como producción real. Abortado.')
  const marcador = (await destino.sql.query('SELECT origin_host FROM deployment_env WHERE id = true LIMIT 1')) as { origin_host: string | null }[]
  exigirMarcadorStaging({ environment: destino.environment, host: destino.host, originHost: marcador[0]?.origin_host ?? null })

  const pasos = pasosDeLimpieza()
  const n = async (texto: string, parametros: unknown[]) => ((await destino.sql.query(texto, parametros)) as { n: number }[])[0]?.n ?? 0

  log(aplicar ? '\nAPLICANDO la limpieza (una transacción)…\n' : '\nModo seco (no borra nada). Agregá --aplicar para borrar.\n')
  for (const p of pasos) {
    log(`  · ${p.etiqueta}: ${await n(p.contar, p.parametros)}`)
    for (const a of p.arrastra) log(`      arrastra ${a.etiqueta}: ${await n(a.contar, p.parametros)}`)
  }
  const sinTarea = await n('SELECT count(*)::int AS n FROM quiz_attempts WHERE classroom_id IS NOT NULL AND assignment_id IS NULL', [])
  log(`\n  (no se borra) intentos de grupo sin tarea: ${sinTarea} — incluye los de la alumna y los alumnos del seed.`)

  if (!aplicar) {
    // Comprueba que el mecanismo de transacción del driver anda, sin tocar nada.
    await destino.sql.transaction([destino.sql.query('SELECT 1 AS ok')])
    log('\n  La transacción de prueba (SELECT 1) funciona.')
    return
  }

  // Un e2e en curso crea docentes aa4-docente-*: si hay uno de los últimos 10 minutos, no se aplica. El mismo chequeo va
  // además como primera sentencia de la transacción, por si aparece entre este chequeo y el borrado.
  const enCurso = await n(SQL_E2E_EN_CURSO, [])
  if (enCurso > 0) throw new Error(`Hay ${enCurso} docente(s) aa4-docente-* creados en los últimos 10 minutos: un e2e puede estar corriendo. No se borra nada.`)

  await destino.sql.transaction([destino.sql.query(SQL_GUARDIA_E2E_EN_CURSO), ...pasos.map((p) => destino.sql.query(p.borrar, p.parametros))])
  log('\nListo. Cantidades que quedan (deberían ser 0):')
  for (const p of pasos) log(`  · ${p.etiqueta}: ${await n(p.contar, p.parametros)}`)
}
