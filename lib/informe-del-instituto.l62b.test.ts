import { beforeEach, describe, expect, it, vi } from 'vitest'

const { queryMock, sqlMock } = vi.hoisted(() => {
  const query = vi.fn()
  const transaction = vi.fn(async (armar: (txn: { query: (t: string, p?: unknown[]) => Promise<unknown> }) => Promise<unknown>[]) => Promise.all(armar({ query: (t, p) => query(t, p) })))
  return { queryMock: query, sqlMock: Object.assign(vi.fn(), { query, transaction }) }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { consultasDelInforme } from './informe-del-instituto'
import { leerInformeDelInstituto } from './informe-del-instituto-server'

/** L62-5 · El informe suma docentes, cursos abiertos y cerrados y tareas mandadas, solo con conteos. */
const ventana = { desde: '2027-02-08', hasta: '2027-03-12', turno: null, indice: null, origen: 'piloto' as const }
const base = { tp: true, encuesta: true, hay082: true, institucionId: 9, ventana }
const actividad = (hay076: boolean) => consultasDelInforme({ ...base, hay076 }).find((c) => c.nombre === 'actividad')!

describe('L62-5 · la consulta de actividad', () => {
  it.each([true, false])('con076=%s: solo cuenta, del instituto y de la ventana, con todos sus parámetros', (hay076) => {
    const q = actividad(hay076)
    expect(q.parametros).toEqual(['2027-02-08', 9, '2027-03-12'])
    for (const i of [1, 2, 3]) expect(q.texto).toContain(`$${i}`)
    expect(q.texto).not.toMatch(/\b(name|email|nombre|insert|update|delete)\b/i)
    expect(q.texto).toContain('classroom_assignments')
    expect(q.texto.includes('cursos_institucion')).toBe(hay076)
    expect(q.texto).toContain('America/Argentina/Buenos_Aires')
  })
})

describe('L62-5 · leerInformeDelInstituto', () => {
  // Con llaves: si devolviera el mock, vitest lo llamaría como limpieza.
  beforeEach(() => {
    queryMock.mockReset()
  })
  const mundo = (hay076: boolean, fila: Record<string, number>) =>
    queryMock.mockImplementation(async (texto: string) => {
      if (texto.includes("to_regclass('public.cursos_institucion')")) return [{ hay: hay076 }]
      if (texto.includes('to_regclass') || texto.includes('information_schema')) return [{ hay: true }]
      if (texto.includes('classroom_assignments')) return [fila]
      return []
    })

  it('los conteos, con la supresión de 1 a 4', async () => {
    mundo(true, { docentes: 3, tareas: 12, cursos_abiertos: 6, cursos_cerrados: 0 })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.actividad).toEqual({ docentes: '<5', tareas: 12, cursos: { abiertos: 6, cerrados: 0 } })
  })

  it('sin la 076 los cursos salen «sin dato», nunca 0', async () => {
    mundo(false, { docentes: 7, tareas: 0 })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.actividad).toEqual({ docentes: 7, tareas: 0, cursos: 'sin dato (falta la 076)' })
  })
})
