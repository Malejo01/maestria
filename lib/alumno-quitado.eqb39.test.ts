import { DEJA_AFUERA_LOS_DIAGNOSTICOS, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * EQB39.1 · Lo de quien ya no está en el grupo no se cuenta ni se pide corregir (y no se borra: si vuelve, reaparece).
 * La base simulada filtra por miembro activo sólo si la consulta lo pide: el SQL en sí se mira en staging.
 */
const base = vi.hoisted(() => ({ consultas: [] as string[] }))

/** Ana sigue; a Quito lo quitaron. Ana: 1 intento. Quito: 3, dos de la misma tarea. */
const activos = ['ana']
const cortas = ['ana', 'quito', 'quito']
const intentos = [
  { user_id: 'ana', assignment_id: 1 },
  { user_id: 'quito', assignment_id: 1 },
  { user_id: 'quito', assignment_id: 1 },
  { user_id: 'quito', assignment_id: 2 },
]

/** ¿La consulta deja sólo las respuestas de miembros activos? */
const soloActivas = (t: string) => /JOIN classroom_members m ON m\.classroom_id = c\.id AND m\.user_id = att\.user_id AND m\.status = 'active'/.test(t) && !/LEFT JOIN classroom_members/.test(t)

vi.mock('@/lib/db', () => {
  const responder = (texto: string): unknown[] => {
    const t = texto.replace(/\s+/g, ' ').trim()
    base.consultas.push(t)
    const quienes = cortas.filter((u) => !soloActivas(t) || activos.includes(u))
    if (t.includes('FROM quiz_answers')) {
      if (t.startsWith('SELECT COUNT(*)')) return [{ n: quienes.length }]
      // La segunda lectura de cortas (revisadas y buenas): ninguna.
      if (t.includes('AND NOT ((a.is_correct IS NOT TRUE')) return []
      return quienes.map((u, i) => ({ respuesta_id: i + 1, intento_id: i + 1, question_index: 0, question_text: 'Consigna', answer_payload: {}, is_correct: null, created_at: '2026-12-22T12:00:00Z', user_id: u, alumno: u, grupo: '3° A', grupo_id: 4, asignacion_id: 1, tarea_id: 1, title: 'Tarea 1', questions: [] }))
    }
    if (/INTERVAL '7 days'/.test(t)) {
      const filtra = /EXISTS \( ?SELECT 1 FROM classroom_members m WHERE m\.classroom_id = c\.id AND m\.user_id = att\.user_id AND m\.status = 'active'\)/.test(t)
      const suyos = intentos.filter((i) => !filtra || activos.includes(i.user_id))
      const distintos = /COUNT\(DISTINCT \(att\.user_id, att\.assignment_id\)\)/.test(t)
      return [{ total: distintos ? new Set(suyos.map((i) => `${i.user_id}|${i.assignment_id}`)).size : suyos.length }]
    }
    return []
  }
  return {
    sql: Object.assign((partes: TemplateStringsArray, ...valores: unknown[]) => Promise.resolve(responder(textoDeConsulta(partes, valores))), {
      query: (texto: string) => Promise.resolve(responder(texto)),
    }),
  }
})

import { contarCortasParaRevisar, cortasParaRevisar } from './cortas-revisadas-server'
import { contarParaCorregir, ensayosParaCorregir } from './correcciones-server'
import { leerMisAlumnos } from './alumnos-docente-server'

beforeEach(() => {
  base.consultas.length = 0
})

describe('EQB39.1 · lo del alumno quitado', () => {
  it('«Hoy» no cuenta sus cortas ni sus largas', async () => {
    expect(await contarCortasParaRevisar('monica')).toBe(1)
    expect(await contarParaCorregir('monica')).toBe(1)
  })

  it('«Corregir respuestas» no las muestra, ni las cortas ni las largas', async () => {
    expect((await cortasParaRevisar('monica')).map((c) => c.alumno)).toEqual(['ana'])
    expect((await ensayosParaCorregir('monica')).ensayos.map((e) => e.alumno)).toEqual(['ana'])
  })

  it('«Mis alumnos»: las tareas de la semana son de miembros activos y cuentan tareas, no intentos', async () => {
    const { resumen } = await leerMisAlumnos('monica')
    expect(resumen.tareasEstaSemana).toBe(1)
    const semana = base.consultas.find((c) => c.includes("INTERVAL '7 days'"))!
    expect(semana).toContain('c.teacher_id = ?')
    expect(semana).toMatch(DEJA_AFUERA_LOS_DIAGNOSTICOS)
  })

  it('«Mis alumnos»: la columna de cada alumno cuenta tareas distintas, como la planilla', async () => {
    await leerMisAlumnos('monica')
    expect(base.consultas.find((c) => c.includes('AS tareas_entregadas'))).toMatch(/COUNT\(DISTINCT att\.assignment_id\) FILTER \(WHERE att\.assignment_id IS NOT NULL/)
  })
})
