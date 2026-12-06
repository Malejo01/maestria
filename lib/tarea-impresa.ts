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
import { preguntaImpresa } from '@/lib/diagnostico-impreso'
import { barajarConSemilla, type PreguntaDelExamen } from '@/lib/examen-ab'
import { limpiarGrafico } from '@/lib/grafico'
import { partesDelTexto } from '@/lib/tipos-moodle'

const LETRAS = 'ABCDEFGHIJ'
const letra = (i: number) => LETRAS[i] ?? String(i + 1)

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

  const enunciado = String(q.question ?? '')
  const correcta = preguntaImpresa(q, numero - 1).correcta
  const opciones = Array.isArray(q.options) ? (q.options as unknown[]).map(String) : []

  switch (tipo) {
    case 'multiple_choice':
      return { numero, enunciado, papel: { forma: 'opciones', opciones, varias: false }, correcta }
    case 'multiple_response':
      return { numero, enunciado, papel: { forma: 'opciones', opciones, varias: true }, correcta }
    case 'true_false':
      return { numero, enunciado, papel: { forma: 'verdadero_falso' }, correcta }
    case 'missing_word':
      return {
        numero,
        enunciado: `${enunciado}\n${String(q.text ?? '').replace('[[1]]', '__________')}`,
        papel: { forma: 'opciones', opciones, varias: false },
        correcta: `${letra(Number(q.correctAnswer))}. ${opciones[Number(q.correctAnswer)] ?? ''}`,
      }
    case 'matching': {
      const pares = (q.pairs as { left: string; right: string }[]) ?? []
      const izquierda = pares.map((p) => p.left)
      const derecha = barajarConSemilla([...pares.map((p) => p.right), ...((q.distractors as string[]) ?? [])], `${semilla}:der`)
      const clave = pares.map((p, i) => `${i + 1} → ${letra(derecha.indexOf(p.right))}`).join(' · ')
      return { numero, enunciado, papel: { forma: 'unir', izquierda, derecha }, correcta: clave }
    }
    case 'ordering': {
      const items = (q.items as string[]) ?? []
      let pasos = barajarConSemilla(items, `${semilla}:pasos`)
      if (pasos.length > 1 && pasos.every((p, i) => p === items[i])) pasos = [...pasos.slice(1), pasos[0]]
      return { numero, enunciado, papel: { forma: 'ordenar', pasos }, correcta: items.map((item) => letra(pasos.indexOf(item))).join(' → ') }
    }
    case 'gapselect':
    case 'ddwtos': {
      const choices = (q.choices as string[]) ?? []
      const huecos = partesDelTexto(String(q.text ?? '')).flatMap((p) => (p.tipo === 'hueco' ? [p.hueco] : []))
      const texto = String(q.text ?? '').replace(/\[\[(\d+)\]\]/g, (_m, n) => `(${n}) __________`)
      return {
        numero,
        enunciado,
        papel: { forma: 'huecos', texto, banco: barajarConSemilla(choices, `${semilla}:banco`) },
        correcta: huecos.map((n) => `(${n}) ${choices[n - 1] ?? ''}`).join(' · '),
      }
    }
    case 'essay':
      return { numero, enunciado, papel: { forma: 'ensayo', criterios: ((q.rubrica as { criterio: string }[]) ?? []).map((c) => c.criterio) }, correcta }
    default:
      // numeric, short_answer, calculated: una línea para la respuesta.
      return { numero, enunciado, papel: { forma: 'desarrollo' }, correcta }
  }
}

/** La hoja del alumno y la clave: mismas preguntas, mismo número, mismo orden que en la app. */
export function armarTareaImpresa(preguntas: readonly Record<string, unknown>[], semilla: string): PreguntaDelExamen[] {
  return preguntas.map((p, i) => preguntaDeLaTarea(p, i + 1, `${semilla}:${i}`))
}
