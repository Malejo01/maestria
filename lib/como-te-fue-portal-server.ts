import { sql } from '@/lib/db'
import { diaArgentino } from '@/lib/autodidacta'
import { institutoDeLaMateria } from '@/lib/portal-institucion-server'
import { leerCalendario } from '@/lib/instituciones-calendario-server'
import { ultimoTurnoTerminado } from '@/lib/instituciones-calendario'
import { tieneLa082 } from '@/lib/resultados-de-examen-server'
import { turnoPendienteDelPortal, type ResultadoDeExamen } from '@/lib/resultados-de-examen'
import { avisarFalloDeValvula, faltaLaTabla } from '@/lib/valvula-de-migracion'

/**
 * COM6b · «¿Cómo te fue?» en la materia del portal (docs/tandas/tanda-com-2026-12-22-plan-com3-8.md, «COM6b»).
 *
 * El turno de la fila es el NOMBRE de la última mesa terminada del calendario del instituto (COM4b): lo decide el servidor, nunca el
 * navegador. LA VÁLVULA: sin la 081 (calendario vacío) o sin la 082 no hay tarjeta y no se escribe nada; nada lanza por eso.
 */

/** La última mesa terminada del instituto de la materia, o null (sin instituto, sin calendario o sin 081). */
async function mesaTerminadaDeLaMateria(materiaId: number, hoy: string) {
  const instituto = await institutoDeLaMateria(materiaId)
  if (!instituto) return null
  const { calendario } = await leerCalendario(instituto.id)
  return { calendario, mesa: ultimoTurnoTerminado(calendario, 'mesa', hoy) }
}

/**
 * Lo que hace falta preguntar en el portal: `{ turno }` o null. Nunca lanza: una lectura que falla es «no hay tarjeta», la materia sigue.
 */
export async function leerComoTeFuePendiente(userId: string, materiaId: number, ahora: Date = new Date()): Promise<{ turno: string } | null> {
  try {
    return await turnoPendiente(userId, materiaId, ahora)
  } catch (error) {
    if (!faltaLaTabla(error)) avisarFalloDeValvula('leerComoTeFuePendiente', error)
    return null
  }
}

/** La regla de la tarjeta, la misma que exige la escritura: mesa terminada, uso hasta esa mesa y turno sin contestar. Puede lanzar. */
async function turnoPendiente(userId: string, materiaId: number, ahora: Date): Promise<{ turno: string } | null> {
  const hoy = diaArgentino(ahora)
  const dato = await mesaTerminadaDeLaMateria(materiaId, hoy)
  if (!dato?.mesa) return null
  if (!(await tieneLa082())) return null
  // Las dos consultas no dependen una de la otra.
  const [usos, respuestas] = (await Promise.all([
    sql`SELECT MIN(creado_el) AS primero FROM autodidacta_resultados WHERE user_id = ${userId} AND program_id = ${materiaId}`,
    sql`SELECT turno FROM resultados_de_examen WHERE user_id = ${userId} AND materia_id = ${materiaId}`,
  ])) as [{ primero: Date | string | null }[], { turno: string }[]]
  return turnoPendienteDelPortal({
    calendario: dato.calendario,
    hoy,
    primerUso: usos[0]?.primero ? diaArgentino(new Date(usos[0].primero)) : null,
    contestados: respuestas.map((r) => r.turno),
  })
}

export type ResultadoDeGuardarDelPortal = 'ok' | 'ajena' | 'sin_migracion' | 'sin_turno'

/**
 * Guarda la respuesta de quien usa su materia del portal (la ruta ya verificó que es invitado dueño de una materia del portal; acá
 * se vuelve a exigir en el mismo INSERT). Una fila por (persona, materia, mesa): contestar de nuevo cambia la respuesta.
 * Exige lo mismo que la tarjeta (`turnoPendiente`): si no hay una mesa terminada con uso hasta ella y sin contestar, es 'sin_turno' (la
 * ruta responde 200 con `guardada: false`, sin escribir). Si entre la tarjeta y el clic terminó otra mesa, se guarda sobre la mesa de ahora.
 */
export async function guardarResultadoDelPortal(userId: string, materiaId: number, resultado: ResultadoDeExamen, ahora: Date = new Date()): Promise<ResultadoDeGuardarDelPortal> {
  if (!(await tieneLa082())) return 'sin_migracion'
  try {
    const pendiente = await turnoPendiente(userId, materiaId, ahora)
    if (!pendiente) return 'sin_turno'
    const filas = (await sql`
      INSERT INTO resultados_de_examen (user_id, materia_id, turno, resultado)
      SELECT ${userId}, id, ${pendiente.turno}, ${resultado} FROM teacher_programs
      WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE
      ON CONFLICT (user_id, materia_id, turno) DO UPDATE SET resultado = EXCLUDED.resultado, creado_el = NOW()
      RETURNING id
    `) as { id: number }[]
    return filas.length > 0 ? 'ok' : 'ajena'
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}
