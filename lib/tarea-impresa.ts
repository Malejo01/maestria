/**
 * AP2 · Una tarea guardada, impresa en UNA sola versión.
 *
 * Misma forma en papel que el examen A/B (`PreguntaDelExamen`), pero sin temas
 * y sin barajar el orden de las preguntas ni el de las opciones: la numeración
 * es la de la app (1, 2, 3… en el orden guardado) y la clave usa esa misma
 * numeración. Lo único que se desordena es lo que, en el orden guardado,
 * regalaría la respuesta (la columna derecha de «unir», los pasos de
 * «ordenar» y el banco de palabras), siempre con la misma semilla.
 *
 * Todo esto es puro.
 */
import { aleatorioConSemilla, instanciarCalculada } from '@/lib/calculada'
import type { PreguntaDelExamen } from '@/lib/examen-ab'
import { limpiarGrafico } from '@/lib/grafico'
import { armarEnPapel } from '@/lib/pregunta-en-papel'

/** Una pregunta guardada, lista para el papel, con el número que tiene en la app. */
export function preguntaDeLaTarea(cruda: Record<string, unknown>, numero: number, semilla: string): PreguntaDelExamen {
  const grafico = cruda.grafico ? limpiarGrafico(cruda.grafico) : null
  const p = sinGrafico(cruda, numero, semilla)
  return grafico ? { ...p, grafico } : p
}

function sinGrafico(cruda: Record<string, unknown>, numero: number, semilla: string): PreguntaDelExamen {
  let q = { ...cruda }
  const tipo = String(q.type)

  if (tipo === 'calculated' && typeof q.formula === 'string' && Array.isArray(q.variables)) {
    const nueva = instanciarCalculada(
      { ...q, question: String(q.plantilla ?? q.question), plantilla: String(q.plantilla ?? q.question) } as never,
      aleatorioConSemilla(`${semilla}:valores`),
    ) as Record<string, unknown> | null
    if (nueva) q = { ...q, ...nueva }
  }

  return { numero, ...armarEnPapel(q, numero, semilla, { barajarIzquierda: false }) }
}

/** La hoja del alumno y la clave: mismas preguntas, mismo número, mismo orden que en la app. */
export function armarTareaImpresa(preguntas: readonly Record<string, unknown>[], semilla: string): PreguntaDelExamen[] {
  return preguntas.map((p, i) => preguntaDeLaTarea(p, i + 1, `${semilla}:${i}`))
}
