import { beforeEach, describe, expect, it, vi } from 'vitest'

const { queryMock, sqlMock } = vi.hoisted(() => {
  const query = vi.fn()
  const transaction = vi.fn(async (armar: (txn: { query: (t: string, p?: unknown[]) => Promise<unknown> }) => Promise<unknown>[]) => Promise.all(armar({ query: (t, p) => query(t, p) })))
  return { queryMock: query, sqlMock: Object.assign(vi.fn(), { query, transaction }) }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
const cursos = vi.hoisted(() => ({ disponibles: vi.fn(async () => true), grupos: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: cursos.disponibles }))
vi.mock('@/lib/plan-del-curso-server', () => ({ gruposDeSusCursos: cursos.grupos }))

import { consultasDelInforme } from './informe-del-instituto'
import { leerInformeDelInstituto, SIN_DATO_CURSOS } from './informe-del-instituto-server'
import { INFORME_DEL_PILOTO } from './textos'
import { readFileSync } from 'node:fs'

/** L62-5 · El informe suma docentes, cursos abiertos y cerrados y tareas mandadas, solo con conteos. */
const ventana = { desde: '2027-02-08', hasta: '2027-03-12', turno: null, indice: null, origen: 'piloto' as const }
const base = { tp: true, encuesta: true, hay082: true, institucionId: 9, ventana }
const actividad = (hay076: boolean) => consultasDelInforme({ ...base, hay076 }).find((c) => c.nombre === 'actividad')!

describe('L62-5 · la consulta de actividad', () => {
  it.each([true, false])('con076=%s: solo cuenta, del instituto y de la ventana, con todos sus parámetros', (hay076) => {
    const q = actividad(hay076)
    expect(q.parametros).toEqual(['2027-02-08', 9, '2027-03-12', []])
    for (const i of [1, 2, 3, 4]) expect(q.texto).toContain(`$${i}`)
    expect(q.texto).not.toMatch(/\b(name|email|nombre|insert|update|delete)\b/i)
    expect(q.texto).toContain('classroom_assignments')
    // Solo los grupos que le pasan (los de cursos del instituto): acá no se lee ninguna materia.
    expect(q.texto).toContain('a.classroom_id = ANY($4::int[])')
    expect(q.texto).not.toMatch(/teacher_programs|programa_compartido_id/)
    expect(q.texto.includes('cursos_institucion')).toBe(hay076)
    expect(q.texto).toContain('America/Argentina/Buenos_Aires')
  })
})

describe('L62-5 · el texto de «sin dato» sale de lib/textos', () => {
  it('no está escrito en el server', () => {
    expect(readFileSync('lib/informe-del-instituto-server.ts', 'utf8')).not.toContain('falta la 076)')
    expect(SIN_DATO_CURSOS).toBe(INFORME_DEL_PILOTO.sinDatoCursos)
  })
})

describe('L62-5 · leerInformeDelInstituto', () => {
  // Con llaves: si devolviera el mock, vitest lo llamaría como limpieza.
  beforeEach(() => {
    queryMock.mockReset()
    cursos.disponibles.mockResolvedValue(true)
    // Ana tiene dos grupos de un curso del instituto (10 y 11) y uno particular (99), que `gruposDeSusCursos` no devuelve.
    cursos.grupos.mockReset()
    cursos.grupos.mockImplementation(async (docente: string) => ({ materias: [], grupos: docente === 'ana' ? [10, 11] : [11] }))
  })
  const mundo = (hay076: boolean, fila: Record<string, number>) =>
    queryMock.mockImplementation(async (texto: string) => {
      if (texto.includes("to_regclass('public.cursos_institucion')")) return [{ hay: hay076 }]
      if (texto.includes('to_regclass') || texto.includes('information_schema')) return [{ hay: true }]
      if (texto.includes('classroom_assignments')) return [fila]
      if (texto.startsWith('SELECT user_id FROM miembros_institucion')) return [{ user_id: 'ana' }, { user_id: 'coord' }]
      return []
    })

  it('los conteos, con la supresión de 1 a 4', async () => {
    mundo(true, { docentes: 3, tareas: 12, cursos_abiertos: 6, cursos_cerrados: 0 })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.actividad).toEqual({ docentes: '<5', tareas: 12, cursos: { abiertos: 6, cerrados: 0 } })
  })

  it('las tareas cuentan solo en los grupos de cursos del instituto de cada integrante: los particulares no', async () => {
    mundo(true, { docentes: 8, tareas: 12, cursos_abiertos: 0, cursos_cerrados: 0 })
    await leerInformeDelInstituto(9, ventana)
    const periodo = { incluirCerrados: true, desde: '2027-02-08', hasta: '2027-03-12' }
    expect(cursos.grupos.mock.calls).toEqual([['ana', undefined, periodo], ['coord', undefined, periodo]])
    const consulta = queryMock.mock.calls.find((c) => String(c[0]).includes('classroom_assignments'))!
    expect(consulta[1]).toEqual(['2027-02-08', 9, '2027-03-12', [10, 11]])
  })

  it('con los cursos apagados las tareas salen «sin dato», nunca 0', async () => {
    cursos.disponibles.mockResolvedValue(false)
    mundo(true, { docentes: 8, tareas: 0, cursos_abiertos: 6, cursos_cerrados: 0 })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.actividad?.tareas).toBe(INFORME_DEL_PILOTO.sinDatoTareas)
    expect(cursos.grupos).not.toHaveBeenCalled()
  })

  it('sin la 076 los cursos salen «sin dato», nunca 0', async () => {
    mundo(false, { docentes: 7, tareas: 0 })
    const r = await leerInformeDelInstituto(9, ventana)
    if (r === 'sin_migracion') throw new Error('no')
    expect(r.actividad).toEqual({ docentes: 7, tareas: 0, cursos: 'sin dato (falta la 076)' })
  })
})
