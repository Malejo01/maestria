import { beforeEach, describe, expect, it, vi } from 'vitest'

const registro = vi.hoisted(() => ({ consultas: [] as { texto: string; valores: unknown[] }[], lotes: [] as string[][] }))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = partes.join('?').replace(/\s+/g, ' ').trim()
      // Un arreglo con el texto pegado: sirve para esperarlo (lecturas previas) y para el lote de la transacción.
      const q = Object.assign(texto.startsWith('SELECT a.answer_payload') ? [{ answer_payload: {} }] : [], { texto, valores })
      registro.consultas.push(q)
      return q
    },
    {
      transaction: vi.fn(async (qs: { texto: string }[]) => {
        registro.lotes.push(qs.map((q) => q.texto))
        return qs.map((q) => (q.texto.includes('UPDATE quiz_attempts') ? [{ score: 3, passed: false }] : []))
      }),
    },
  )
  return { sql }
})

import * as compartido from './recalcular-intento-server'
import { recalcularIntentoEnTransaccion } from './recalcular-intento-server'
import { confirmarCorreccion } from './correcciones-server'
import { revisarCorta } from './cortas-revisadas-server'

beforeEach(() => {
  registro.consultas = []
  registro.lotes = []
})

describe('recalcularIntentoEnTransaccion', () => {
  it('bloquea el intento, corre lo del medio y recalcula al final, con la docente en el UPDATE', async () => {
    const r = await recalcularIntentoEnTransaccion('doc-1', 7, () => [{ texto: 'MEDIO', valores: [] } as never])
    const [lote] = registro.lotes
    expect(lote).toHaveLength(3)
    expect(lote[0]).toContain('FOR UPDATE')
    expect(lote[1]).toBe('MEDIO')
    expect(lote[2]).toContain('GREATEST(COALESCE(att.total_questions, 0), COUNT(x.id))')
    // EQB1.1 (revisor): lo sin responder no tiene fila; cuenta porque el total sale de total_questions y las filas se suman con LEFT JOIN.
    expect(lote[2]).toContain('LEFT JOIN quiz_answers x ON x.quiz_attempt_id = att.id')
    expect(lote[2]).toMatch(/GREATEST\(total - bien - sin, 0\) AS mal/)
    // EQE2.1: la nota sale de la suma de puntajes, con el mismo tope que los aciertos; un `puntaje` que no es número no cuenta.
    expect(lote[2]).toMatch(/ROUND\(puntos \/ \(total - sin\) \* 10, 2\)/)
    expect(lote[2]).toContain('LEAST(puntos, total - sin) AS puntos')
    expect(lote[2]).toContain("jsonb_typeof(x.answer_payload->'puntaje') = 'number' THEN LEAST(GREATEST((x.answer_payload->>'puntaje')::numeric, 0), 1)")
    expect(lote[2]).toContain('ELSE x.is_correct::int END')
    expect(lote[2]).toContain('c.teacher_id =')
    expect(registro.consultas.at(-1)!.valores).toContain('doc-1')
    expect(r).toEqual({ score: 3, passed: false })
  })

  it('lo del medio se arma después del bloqueo', async () => {
    let vistas = -1
    await recalcularIntentoEnTransaccion('doc-1', 7, () => {
      vistas = registro.consultas.length
      return []
    })
    expect(vistas).toBe(1)
  })

  it('sin intento recalculado, falla', async () => {
    const { sql } = await import('@/lib/db')
    ;(sql.transaction as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce([[], [], []])
    await expect(recalcularIntentoEnTransaccion('doc-1', 7, () => [])).rejects.toThrow()
  })
})

describe('confirmarCorreccion y revisarCorta comparten el recálculo', () => {
  it('los dos pasan por la misma función y el último paso de los dos lotes es el mismo SQL', async () => {
    const espia = vi.spyOn(compartido, 'recalcularIntentoEnTransaccion')
    await confirmarCorreccion('doc-1', { respuestaId: 5, intentoId: 7 } as never, { nota: 8 } as never)
    await revisarCorta('doc-1', { respuestaId: 5, intentoId: 7 } as never, 'bien', null)
    expect(espia).toHaveBeenCalledTimes(2)
    const [deEnsayo, deCorta] = registro.lotes
    expect(deEnsayo).toHaveLength(4)
    expect(deEnsayo[0]).toContain('FOR UPDATE')
    expect(deEnsayo[1]).toContain('correcciones_ensayo')
    expect(deEnsayo[2]).toMatch(/^UPDATE quiz_answers/)
    // EQB1.1 (revisor): la respuesta del ensayo solo se toca si es de ese intento y de un grupo de la docente.
    expect(deEnsayo[2]).toContain('quiz_attempt_id = ?')
    expect(deEnsayo[2]).toContain('c.teacher_id = ?')
    // EQE2.1: el ensayo con 8 suma 0,8 de la pregunta.
    expect(registro.consultas.find((c) => c.texto.startsWith('UPDATE quiz_answers SET is_correct = ?, answer_payload = COALESCE'))!.valores[1]).toContain('"puntaje":0.8')
    expect(deCorta).toHaveLength(3)
    expect(deEnsayo.at(-1)).toBe(deCorta.at(-1))
    expect(deEnsayo[0]).toBe(deCorta[0])
  })
})
