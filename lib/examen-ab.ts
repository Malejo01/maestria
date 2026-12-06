/**
 * Ronda W · W4 — El examen impreso con temas A y B.
 *
 * Cualquier tarea se imprime en dos versiones: las preguntas y las opciones
 * barajadas con una semilla (siempre igual para la misma tarea y el mismo
 * tema), con la hoja de respuestas del docente aparte. La calculada trae sus
 * propios números en cada tema (F7). Sin PDF en el servidor: CSS de impresión.
 *
 * Cada tipo sale en papel con su forma: opciones con círculos (o cuadrados en
 * varias correctas), dos columnas para unir, pasos para numerar, el texto con
 * huecos y el banco de palabras, una línea para la palabra faltante.
 *
 * Todo esto es puro.
 */
import { aleatorioConSemilla, instanciarCalculada } from '@/lib/calculada'
import { armarEnPapel, barajarConSemilla } from '@/lib/pregunta-en-papel'
import { limpiarGrafico, type Grafico } from '@/lib/grafico'

export type Tema = 'A' | 'B'

export type FormaEnPapel =
  | { forma: 'opciones'; opciones: string[]; varias: boolean }
  | { forma: 'verdadero_falso' }
  | { forma: 'unir'; izquierda: string[]; derecha: string[] }
  | { forma: 'ordenar'; pasos: string[] }
  | { forma: 'huecos'; texto: string; banco: string[] }
  | { forma: 'desarrollo' }
  /** W5: el ensayo, con más lugar y lo que se va a mirar (como en la app). */
  | { forma: 'ensayo'; criterios: string[] }

export interface PreguntaDelExamen {
  numero: number
  enunciado: string
  papel: FormaEnPapel
  /** Lo correcto, escrito: SÓLO en la hoja del docente. */
  correcta: string
  /** X3: el gráfico de la función, igual en los dos temas. */
  grafico?: Grafico
}

// AQ5: el baraje y el `switch` por tipo viven en `lib/pregunta-en-papel.ts` (los comparte con la tarea impresa).
export { barajarConSemilla }

/**
 * Una pregunta en la versión de un tema: las opciones barajadas (y la
 * correcta movida con ellas), la calculada con sus números, y su forma en
 * papel. `semilla` distingue la tarea, el tema y la pregunta.
 */
export function preguntaEnTema(cruda: Record<string, unknown>, numero: number, semilla: string): PreguntaDelExamen {
  const grafico = cruda.grafico ? limpiarGrafico(cruda.grafico) : null
  const p = preguntaEnTemaSinGrafico(cruda, numero, semilla)
  return grafico ? { ...p, grafico } : p
}

function preguntaEnTemaSinGrafico(cruda: Record<string, unknown>, numero: number, semilla: string): PreguntaDelExamen {
  let q = { ...cruda }
  const tipo = String(q.type)

  if (tipo === 'calculated' && typeof q.formula === 'string' && Array.isArray(q.variables)) {
    const nueva = instanciarCalculada(
      { ...q, question: String(q.plantilla ?? q.question), plantilla: String(q.plantilla ?? q.question) } as never,
      aleatorioConSemilla(`${semilla}:valores`),
    ) as Record<string, unknown> | null
    if (nueva) q = { ...q, ...nueva }
  }

  if ((tipo === 'multiple_choice' || tipo === 'missing_word') && Array.isArray(q.options)) {
    const orden = barajarConSemilla(q.options.map((_, i) => i), `${semilla}:opciones`)
    q = { ...q, options: orden.map((i) => (q.options as string[])[i]), correctAnswer: orden.indexOf(Number(q.correctAnswer)) }
  }
  if (tipo === 'multiple_response' && Array.isArray(q.options)) {
    const orden = barajarConSemilla(q.options.map((_, i) => i), `${semilla}:opciones`)
    const correctas = new Set((q.correctAnswers as number[]) ?? [])
    q = { ...q, options: orden.map((i) => (q.options as string[])[i]), correctAnswers: orden.flatMap((i, nuevo) => (correctas.has(i) ? [nuevo] : [])) }
  }

  return { numero, ...armarEnPapel(q, numero, semilla, { barajarIzquierda: true }) }
}

/** La versión de un tema: el orden de las preguntas barajado y cada una en su forma. */
export function versionDelExamen(preguntas: readonly Record<string, unknown>[], tema: Tema, semilla: string): PreguntaDelExamen[] {
  const orden = tema === 'A' ? preguntas.map((_, i) => i) : barajarConSemilla(preguntas.map((_, i) => i), `${semilla}:B:orden`)
  return orden.map((i, n) => preguntaEnTema(preguntas[i], n + 1, `${semilla}:${tema}:${i}`))
}
