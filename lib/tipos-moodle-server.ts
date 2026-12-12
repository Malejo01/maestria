import { sql } from '@/lib/db'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * Ronda T · F2 — La válvula de la migración 042: ¿la base acepta guardar este
 * tipo en `quiz_answers.question_type`? La 013 dejó un CHECK con los cuatro
 * tipos de siempre; la 042 lo amplía. Sin la 042, la respuesta se guarda como
 * `short_answer` con el tipo real en `answer_payload.tipo` (y lo elegido y lo
 * correcto en texto), así no se pierde nada.
 *
 * LS420 · `save-result` la llama por cada tipo Moodle distinto de la tarea y en cada guardado, y cada llamada leía
 * `pg_constraint`. Ahora una sola lectura (las definiciones del CHECK) responde por todos los tipos: un «sí» se recuerda
 * para siempre (las migraciones solo amplían el CHECK) y un «no», unos segundos, por si se aplica la 042. Un error de la
 * base no se recuerda (el pedido siguiente vuelve a preguntar), como antes.
 */
const RECORDAR_EL_NO_MS = 10 * 1000

const aceptados = new Set<string>()
let definiciones: { defs: string[]; hasta: number } | null = null
let enCurso: Promise<string[]> | null = null

async function leerDefiniciones(ahora: number): Promise<string[]> {
  if (definiciones && ahora < definiciones.hasta) return definiciones.defs
  enCurso ??= (async () => {
    const filas = (await sql`
      SELECT pg_get_constraintdef(c.oid) AS def
      FROM pg_constraint c
      WHERE c.conrelid = 'quiz_answers'::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ILIKE '%question_type%'
    `) as { def: string }[]
    const defs = filas.map((f) => f.def)
    definiciones = { defs, hasta: ahora + RECORDAR_EL_NO_MS }
    return defs
  })().finally(() => {
    enCurso = null
  })
  return enCurso
}

export async function laBaseAceptaElTipo(tipo: string, ahora: number = Date.now()): Promise<boolean> {
  if (aceptados.has(tipo)) return true
  try {
    const defs = await leerDefiniciones(ahora)
    const acepta = defs.every((d) => d.includes(`'${tipo}'`))
    if (acepta) aceptados.add(tipo)
    return acepta
  } catch (error) {
    avisarFalloDeValvula('laBaseAceptaElTipo', error)
    return false
  }
}

/** Para los tests. */
export function olvidarLaBaseAceptaElTipo(): void {
  aceptados.clear()
  definiciones = null
  enCurso = null
}
