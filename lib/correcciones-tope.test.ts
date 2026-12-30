import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * EQB37.2 · El tope de 200 se aplica DESPUÉS de filtrar por alumno y tarea. La base simulada tiene 250 pendientes y la
 * buscada es la última en el orden de cada lista; filtra solo si la consulta trae la condición, y después corta en el tope.
 */
const consultas: { texto: string; valores: unknown[] }[] = []

function filas(texto: string, condiciones: { alumno: unknown; tarea: unknown }) {
  const nuevasPrimero = texto.includes('created_at DESC')
  const todas = Array.from({ length: 250 }, (_, i) => {
    // La buscada es la n.º 250 en el orden de la consulta (la más vieja si van las nuevas primero, y al revés).
    const suya = i === 249
    return {
      respuesta_id: i + 1, intento_id: i + 1, user_id: suya ? 'nadia' : `otro-${i}`, asignacion_id: suya ? 77 : 5, tarea_id: suya ? 77 : 5,
      alumno: 'A', grupo: 'G', grupo_id: 1, title: 'T', question_text: 'q', question_index: 0, pregunta: null, answer_payload: { selectedText: 'x' },
      is_correct: null, created_at: new Date(Date.UTC(2026, 11, 1) + (nuevasPrimero ? -i : i) * 60_000),
    }
  })
  return todas
    .filter((f) => condiciones.alumno == null || f.user_id === condiciones.alumno)
    .filter((f) => condiciones.tarea == null || f.asignacion_id === condiciones.tarea)
    .slice(0, Number(texto.match(/LIMIT (\d+)/)?.[1] ?? Infinity))
}

vi.mock('@/lib/db', () => {
  const sql = (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    consultas.push({ texto, valores })
    const valorDe = (condicion: string) => {
      const i = partes.findIndex((p) => p.trimEnd().endsWith(condicion))
      return i === -1 ? null : valores[i]
    }
    return Promise.resolve(filas(texto, { alumno: valorDe('att.user_id ='), tarea: valorDe('asg.id =') }))
  }
  sql.query = (texto: string, valores: unknown[]) => {
    consultas.push({ texto, valores })
    if (texto.includes('AND NOT ((a.is_correct IS NOT TRUE')) return Promise.resolve([])
    const valorDe = (columna: string) => {
      const n = texto.match(new RegExp(`${columna.replace('.', '\\.')} = \\$(\\d+)`))?.[1]
      return n ? valores[Number(n) - 1] : null
    }
    return Promise.resolve(filas(texto, { alumno: valorDe('att.user_id'), tarea: valorDe('asg.id') }))
  }
  return { sql }
})

import { ensayosParaCorregir } from './correcciones-server'
import { cortasParaRevisar } from './cortas-revisadas-server'

const filtro = { alumnoId: 'nadia', asignacionId: 77 }

beforeEach(() => {
  consultas.length = 0
})

describe('EQB37.2 · cortas', () => {
  it('con alumno y tarea, la entrega que está fuera de las primeras 200 aparece', async () => {
    const cortas = await cortasParaRevisar('doc', filtro)
    expect(cortas.map((c) => c.respuestaId)).toEqual([250])
    expect(consultas).toHaveLength(2)
    for (const c of consultas) expect(c.texto).toContain('c.teacher_id = $1')
  })

  it('sin filtro, como antes: hasta 200 y solo el id de la docente', async () => {
    const cortas = await cortasParaRevisar('doc')
    expect(cortas).toHaveLength(200)
    for (const c of consultas) expect(c.valores).toEqual(['doc', null, null])
  })
})

describe('EQB37.2 · ensayos', () => {
  it('con alumno y tarea, el ensayo que está fuera de los primeros 200 aparece', async () => {
    const { ensayos } = await ensayosParaCorregir('doc', filtro)
    expect(ensayos.map((e) => e.respuestaId)).toEqual([250])
    // L17-a · La segunda lectura cuenta las cortas en espera de lo que se listó.
    expect(consultas).toHaveLength(2)
    expect(consultas[0].texto).toContain('c.teacher_id = ?')
  })

  it('sin filtro, como antes: hasta 200', async () => {
    expect((await ensayosParaCorregir('doc')).ensayos).toHaveLength(200)
  })
})
