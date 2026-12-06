/**
 * AQ5 · La pregunta en papel, común al examen A/B (`lib/examen-ab.ts`) y a la
 * tarea impresa (`lib/tarea-impresa.ts`): el `switch` por tipo que arma la forma
 * (opciones, unir, ordenar, huecos…) y la clave. Lo que cada uno hace distinto
 * entra por parámetro: `barajarIzquierda` (el examen desordena también la
 * columna izquierda de «unir»; la tarea la deja en el orden de la app).
 *
 * Las letras de la clave se calculan sobre ÍNDICES, no sobre textos: dos pasos o
 * dos opciones de la columna derecha con el mismo texto no se confunden entre sí.
 *
 * Todo esto es puro.
 */
import { aleatorioConSemilla } from '@/lib/calculada'
import { preguntaImpresa } from '@/lib/diagnostico-impreso'
import { partesDelTexto } from '@/lib/tipos-moodle'
import type { FormaEnPapel } from '@/lib/examen-ab'

/** Baraja con semilla (Fisher–Yates). */
export function barajarConSemilla<T>(items: readonly T[], semilla: string): T[] {
  const azar = aleatorioConSemilla(semilla)
  const salida = [...items]
  for (let i = salida.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[salida[i], salida[j]] = [salida[j], salida[i]]
  }
  return salida
}

const LETRAS = 'ABCDEFGHIJ'
export const letra = (i: number) => LETRAS[i] ?? String(i + 1)

export interface PreguntaEnPapel {
  enunciado: string
  papel: FormaEnPapel
  correcta: string
}

/** El orden barajado de `n` posiciones (índices), con la misma semilla que el baraje de textos. */
function ordenBarajado(n: number, semilla: string): number[] {
  return barajarConSemilla(Array.from({ length: n }, (_, i) => i), semilla)
}

/**
 * `q` ya viene con la calculada instanciada y, si hace falta, las opciones en
 * su orden final. Devuelve lo que se dibuja y la clave.
 */
export function armarEnPapel(
  q: Record<string, unknown>,
  numero: number,
  semilla: string,
  opts: { barajarIzquierda: boolean },
): PreguntaEnPapel {
  const tipo = String(q.type)
  const enunciado = String(q.question ?? '')
  const correcta = preguntaImpresa(q, numero - 1).correcta
  const opciones = Array.isArray(q.options) ? (q.options as unknown[]).map(String) : []

  switch (tipo) {
    case 'multiple_choice':
      return { enunciado, papel: { forma: 'opciones', opciones, varias: false }, correcta }
    case 'multiple_response':
      return { enunciado, papel: { forma: 'opciones', opciones, varias: true }, correcta }
    case 'true_false':
      return { enunciado, papel: { forma: 'verdadero_falso' }, correcta }
    case 'missing_word':
      return {
        enunciado: `${enunciado}\n${String(q.text ?? '').replace('[[1]]', '__________')}`,
        papel: { forma: 'opciones', opciones, varias: false },
        correcta: `${letra(Number(q.correctAnswer))}. ${opciones[Number(q.correctAnswer)] ?? ''}`,
      }
    case 'matching': {
      const pares = (q.pairs as { left: string; right: string }[]) ?? []
      const distractores = ((q.distractors as string[]) ?? []).map(String)
      // Índices: la izquierda son los pares; la derecha son los pares y después los distractores.
      const ordenIzq = opts.barajarIzquierda ? ordenBarajado(pares.length, `${semilla}:izq`) : pares.map((_, i) => i)
      const derechas = [...pares.map((p) => p.right), ...distractores]
      const ordenDer = ordenBarajado(derechas.length, `${semilla}:der`)
      const clave = ordenIzq.map((par, i) => `${i + 1} → ${letra(ordenDer.indexOf(par))}`).join(' · ')
      return {
        enunciado,
        papel: { forma: 'unir', izquierda: ordenIzq.map((i) => pares[i].left), derecha: ordenDer.map((i) => derechas[i]) },
        correcta: clave,
      }
    }
    case 'ordering': {
      const items = (q.items as string[]) ?? []
      let orden = ordenBarajado(items.length, `${semilla}:pasos`)
      // Que no quede igual que la respuesta (se compara por posición, no por texto).
      if (orden.length > 1 && orden.every((o, i) => o === i)) orden = [...orden.slice(1), orden[0]]
      return {
        enunciado,
        papel: { forma: 'ordenar', pasos: orden.map((i) => items[i]) },
        correcta: items.map((_, k) => letra(orden.indexOf(k))).join(' → '),
      }
    }
    case 'gapselect':
    case 'ddwtos': {
      const choices = (q.choices as string[]) ?? []
      const huecos = partesDelTexto(String(q.text ?? '')).flatMap((p) => (p.tipo === 'hueco' ? [p.hueco] : []))
      const texto = String(q.text ?? '').replace(/\[\[(\d+)\]\]/g, (_m, n) => `(${n}) __________`)
      return {
        enunciado,
        papel: { forma: 'huecos', texto, banco: barajarConSemilla(choices, `${semilla}:banco`) },
        correcta: huecos.map((n) => `(${n}) ${choices[n - 1] ?? ''}`).join(' · '),
      }
    }
    case 'essay':
      return { enunciado, papel: { forma: 'ensayo', criterios: ((q.rubrica as { criterio: string }[]) ?? []).map((c) => c.criterio) }, correcta }
    default:
      // numeric, short_answer, calculated: una línea para la respuesta.
      return { enunciado, papel: { forma: 'desarrollo' }, correcta }
  }
}
