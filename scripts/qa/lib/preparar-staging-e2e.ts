/**
 * CS1 · Piezas puras de `scripts/qa/preparar-staging-e2e.ts`: dejar staging listo para los e2e, sin conexión.
 *
 * Dos cosas, y nada más (C144, C145):
 *  1. renovar la prueba de la docente de los e2e (`DOCENTES_DE_E2E`) cuando le quedan menos de 7 días o ya venció;
 *  2. podar el repaso que `e2e/repasar-hoy.spec.ts` dejó en la alumna de prueba (intentos con una respuesta «E2E»).
 * Además cuenta (solo lectura) lo que acumula la alumna, para el informe de la corrida.
 *
 * No toca `lib/planes*`, ni cómo se calcula la prueba: es un dato de prueba de staging. Un paso sin nada que hacer
 * no se aplica, así que el script es idempotente (la segunda corrida da 0 pendientes).
 */
import { exigirMarcadorStaging, exigirStaging, opcionesDe } from '../../lib/limpiar-staging-e2e'

export { exigirStaging, opcionesDe }

/** Las únicas docentes cuya prueba se renueva. Ningún otro id. */
export const DOCENTES_DE_E2E = ['stg-user-0008'] as const
/** La alumna de prueba del seed: de ella solo se poda el repaso «E2E». */
export const ALUMNA_DE_PRUEBA = 'stg-demo-sofia'
export const DIAS_DE_MARGEN = 7
export const DIAS_DE_PRUEBA = 30
export const QUESTION_ID_DEL_REPASO = 'e2e-repaso'
export const TEXTO_DE_PREGUNTA_E2E = 'E2E · %'

export interface PasoDePreparacion {
  clave: 'renovar_prueba' | 'podar_repaso'
  etiqueta: string
  /** `SELECT count(*)::int AS n …` con los mismos parámetros que el cambio. Es lo que está pendiente. */
  contar: string
  /** El `UPDATE` o `DELETE`. */
  aplicar: string
  parametros: unknown[]
}

export interface ConteoInformativo {
  clave: 'materias_propias' | 'avisos_de_tareas' | 'repaso_e2e' | 'preguntas_erradas'
  etiqueta: string
  contar: string
  parametros: unknown[]
}

/** Mismo criterio que `lib/planes-server.ts` para «prueba»: plan_nivel 0 con vencimiento. Un NULL no se renueva. */
export function pasosDePreparacion(): PasoDePreparacion[] {
  const renovar = `id = ANY($1) AND plan_nivel = 0 AND plan_vence_el < NOW() + make_interval(days => ${DIAS_DE_MARGEN})`
  const repaso = `user_id = $1 AND completed_at < now() - interval '1 hour' AND id IN (SELECT quiz_attempt_id FROM quiz_answers WHERE question_id = $2 OR question_text LIKE $3)`
  return [
    {
      clave: 'renovar_prueba',
      etiqueta: `pruebas de la docente de los e2e con menos de ${DIAS_DE_MARGEN} días (o vencidas)`,
      contar: `SELECT count(*)::int AS n FROM users WHERE ${renovar}`,
      aplicar: `UPDATE users SET prueba_iniciada_el = NOW(), plan_vence_el = NOW() + make_interval(days => ${DIAS_DE_PRUEBA}) WHERE ${renovar}`,
      parametros: [[...DOCENTES_DE_E2E]],
    },
    {
      clave: 'podar_repaso',
      etiqueta: 'intentos del repaso «E2E» de la alumna de prueba',
      contar: `SELECT count(*)::int AS n FROM quiz_attempts WHERE ${repaso}`,
      aplicar: `DELETE FROM quiz_attempts WHERE ${repaso}`,
      parametros: [ALUMNA_DE_PRUEBA, QUESTION_ID_DEL_REPASO, TEXTO_DE_PREGUNTA_E2E],
    },
  ]
}

/** Solo lectura. Los avisos son los de tareas de la campanita: las de los últimos 14 días (`VENTANA_DIAS`). */
export function conteosInformativos(): ConteoInformativo[] {
  return [
    {
      clave: 'materias_propias',
      etiqueta: 'materias propias de la alumna de prueba',
      contar: `SELECT count(*)::int AS n FROM teacher_programs WHERE user_id = $1 AND personal = TRUE`,
      parametros: [ALUMNA_DE_PRUEBA],
    },
    {
      clave: 'avisos_de_tareas',
      etiqueta: 'tareas de los últimos 14 días que arman avisos en su campanita',
      contar: `SELECT count(*)::int AS n FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id AND c.status = 'open' JOIN classroom_assignments a ON a.classroom_id = c.id WHERE m.user_id = $1 AND m.status = 'active' AND a.created_at > NOW() - make_interval(days => 14)`,
      parametros: [ALUMNA_DE_PRUEBA],
    },
    {
      clave: 'repaso_e2e',
      etiqueta: 'respuestas «E2E» en su historial',
      contar: `SELECT count(*)::int AS n FROM quiz_answers a JOIN quiz_attempts t ON t.id = a.quiz_attempt_id WHERE t.user_id = $1 AND (a.question_id = $2 OR a.question_text LIKE $3)`,
      parametros: [ALUMNA_DE_PRUEBA, QUESTION_ID_DEL_REPASO, TEXTO_DE_PREGUNTA_E2E],
    },
    {
      clave: 'preguntas_erradas',
      etiqueta: 'respuestas erradas en su historial (la base de su repaso)',
      contar: `SELECT count(*)::int AS n FROM quiz_answers a JOIN quiz_attempts t ON t.id = a.quiz_attempt_id WHERE t.user_id = $1 AND a.is_correct = FALSE`,
      parametros: [ALUMNA_DE_PRUEBA],
    },
  ]
}

export interface DestinoDePreparacion {
  sql: {
    query: (texto: string, parametros?: unknown[]) => Promise<unknown[]>
    transaction: (consultas: unknown[]) => Promise<unknown>
  }
  environment: string
  host: string
  isRealProduction: boolean
}

export interface ResultadoDePreparacion {
  /** Pasos con algo pendiente antes de aplicar (en seco, lo que haría). */
  pendientes: { clave: string; n: number }[]
  aplicado: boolean
}

/**
 * El cuerpo del script con el destino inyectado. Las compuertas van ANTES de cualquier consulta de datos. Sin `aplicar`
 * solo hay SELECT. Aplicado, un solo `transaction` con los pasos que tenían algo pendiente (ninguno → ninguna escritura).
 */
export async function correrPreparacion(
  destino: DestinoDePreparacion,
  aplicar: boolean,
  log: (texto: string) => void = console.log,
): Promise<ResultadoDePreparacion> {
  if (destino.environment !== 'staging') exigirMarcadorStaging({ environment: destino.environment, host: destino.host, originHost: null })
  if (destino.isRealProduction) throw new Error('La base figura como producción real. Abortado.')
  const marcador = (await destino.sql.query('SELECT origin_host FROM deployment_env WHERE id = true LIMIT 1')) as { origin_host: string | null }[]
  exigirMarcadorStaging({ environment: destino.environment, host: destino.host, originHost: marcador[0]?.origin_host ?? null })

  const n = async (texto: string, parametros: unknown[]) => ((await destino.sql.query(texto, parametros)) as { n: number }[])[0]?.n ?? 0

  log(aplicar ? '\nAPLICANDO la preparación de staging…\n' : '\nModo seco (no escribe nada). Agregá --aplicar para aplicar.\n')
  const pasos = pasosDePreparacion()
  const pendientes: { clave: string; n: number }[] = []
  for (const p of pasos) {
    const cantidad = await n(p.contar, p.parametros)
    pendientes.push({ clave: p.clave, n: cantidad })
    log(`  · ${p.etiqueta}: ${cantidad}`)
  }
  log('\n  Para el informe (solo lectura):')
  for (const c of conteosInformativos()) log(`    ${c.etiqueta}: ${await n(c.contar, c.parametros)}`)

  const total = pendientes.reduce((s, p) => s + p.n, 0)
  log(`\n  Pasos pendientes: ${pendientes.filter((p) => p.n > 0).length}`)
  if (!aplicar) return { pendientes, aplicado: false }
  if (total === 0) {
    log('  Nada que aplicar.')
    return { pendientes, aplicado: false }
  }

  const aAplicar = pasos.filter((p) => pendientes.find((x) => x.clave === p.clave)!.n > 0)
  await destino.sql.transaction(aAplicar.map((p) => destino.sql.query(p.aplicar, p.parametros)))
  log('\nListo. Pendientes después (deberían ser 0):')
  for (const p of pasos) log(`  · ${p.etiqueta}: ${await n(p.contar, p.parametros)}`)
  return { pendientes, aplicado: true }
}
