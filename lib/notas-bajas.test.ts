import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), leerMisAlumnos: vi.fn(), leerMiembros: vi.fn(), captura: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/alumnos-docente-server', () => ({ leerMisAlumnos: m.leerMisAlumnos, leerMiembros: m.leerMiembros, invitadosSinEntrarPorGrupo: async () => new Map() }))
vi.mock('@/lib/correcciones-server', () => ({ contarParaCorregir: async () => 0 }))
vi.mock('@/lib/cortas-revisadas-server', () => ({ contarCortasParaRevisar: async () => 0 }))
vi.mock('@/lib/rindiendo-ahora-server', () => ({ leerRindiendoAhora: async () => null }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: async () => null }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))

import { armarNotasBajas, type UltimaEntregaDeAlumno } from './notas-bajas'
import { armarInicio, type EntradaDelInicio } from './inicio-docente'
import { leerEstaSemana } from './esta-semana-server'
import { urlDeVerQuien } from './revision-del-alumno'

const AHORA = new Date('2026-12-27T15:00:00Z')
const hace = (dias: number) => new Date(AHORA.getTime() - dias * 24 * 60 * 60 * 1000).toISOString()
const entrega = (cambios: Partial<UltimaEntregaDeAlumno> = {}): UltimaEntregaDeAlumno => ({
  asignacionId: 7,
  grupoId: 4,
  tarea: 'Fracciones',
  alumnoId: 'ana',
  alumno: 'Ana Pérez',
  nota: 2.5,
  sinCorregir: 0,
  entregada: hace(2),
  ...cambios,
})

const base: EntradaDelInicio = { examenes: [], tareasSinAprobar: 0, alumnosTotal: 0, sinPracticar: [], avisosSinLeer: 0, arranque: null }

describe('L14-d · armarNotasBajas', () => {
  it('un 2,5 de hace 2 días aparece', () => {
    expect(armarNotasBajas([entrega()], AHORA)).toEqual([{ asignacionId: 7, grupoId: 4, tarea: 'Fracciones', alumnos: [{ id: 'ana', nombre: 'Ana', nota: 2.5 }] }])
  })

  it('un 7 y un 6 justo no aparecen', () => {
    expect(armarNotasBajas([entrega({ nota: 7 }), entrega({ alumnoId: 'beto', nota: 6 })], AHORA)).toEqual([])
  })

  it('una de hace 10 días no aparece', () => {
    expect(armarNotasBajas([entrega({ entregada: hace(10) })], AHORA)).toEqual([])
  })

  it('con respuestas sin corregir, o sin nota, no aparece: la nota todavía puede cambiar', () => {
    expect(armarNotasBajas([entrega({ sinCorregir: 1 }), entrega({ alumnoId: 'beto', nota: null })], AHORA)).toEqual([])
  })

  it('con 4 tareas aparecen las 3 más recientes, la más nueva primero', () => {
    const filas = [4, 1, 3, 2].map((d) => entrega({ asignacionId: d, entregada: hace(d) }))
    expect(armarNotasBajas(filas, AHORA).map((t) => t.asignacionId)).toEqual([1, 2, 3])
  })

  it('dos con el mismo nombre de pila se distinguen', () => {
    const r = armarNotasBajas([entrega(), entrega({ asignacionId: 8, alumnoId: 'ana2', alumno: 'Ana Gómez' })], AHORA)
    expect(r.map((t) => t.alumnos[0].nombre).sort()).toEqual(['Ana G.', 'Ana P.'])
  })
})

describe('L14-d · «Para hoy»', () => {
  it('un alumno: nombre, nota con coma y lo que erró de ese alumno en esa tarea', () => {
    const [u] = armarInicio({ ...base, notasBajas: armarNotasBajas([entrega()], AHORA) }).urgentes
    expect(u).toMatchObject({
      clave: 'nota-baja-7',
      tipo: 'notaBaja',
      texto: 'Ana sacó 2,5 de 10 en «Fracciones».',
      boton: 'Ver lo que erró',
      etiqueta: 'Ver lo que erró Ana en «Fracciones»',
      href: '/teacher/correcciones?alumno=ana&tarea=7',
    })
  })

  it('varios: cuántos, y lleva a la tarea', () => {
    const filas = ['ana', 'beto', 'caro'].map((id) => entrega({ alumnoId: id, alumno: id }))
    const [u] = armarInicio({ ...base, notasBajas: armarNotasBajas(filas, AHORA) }).urgentes
    expect(u.texto).toBe('3 alumnos sacaron menos de 6 en «Fracciones».')
    expect(u.boton).toBe('Ver las notas')
    expect(u.etiqueta.startsWith(u.boton)).toBe(true)
    expect(u.href).toBe(urlDeVerQuien(4, 7))
  })
})

describe('L14-d · leerEstaSemana', () => {
  const fila = { assignment_id: 7, classroom_id: 4, title: 'Fracciones', user_id: 'ana', display_name: 'Ana', score: '2.50', ungraded_answers: 0, completed_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) }
  const consultas: { texto: string; valores: unknown[] }[] = []

  beforeEach(() => {
    consultas.length = 0
    m.sql.mockImplementation((async (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = strings.join('?').replace(/\s+/g, ' ')
      consultas.push({ texto, valores })
      return texto.includes('att.score') && texto.includes('c.teacher_id = ?') && valores[0] === 'docente' ? [fila] : []
    }) as never)
    m.leerMisAlumnos.mockResolvedValue({ alumnos: [], materias: [] })
    m.leerMiembros.mockResolvedValue([])
  })

  it('devuelve la nota baja de la última entrega', async () => {
    const r = await leerEstaSemana('docente')
    expect(r.notasBajas).toEqual([{ asignacionId: 7, grupoId: 4, tarea: 'Fracciones', alumnos: [{ id: 'ana', nombre: 'Ana', nota: 2.5 }] }])
  })

  it('las tareas de otro docente no aparecen', async () => {
    expect((await leerEstaSemana('otra')).notasBajas).toEqual([])
  })

  it('es una sola consulta, por docente y por la última entrega, sin filtrar la nota antes de elegirla', async () => {
    await leerEstaSemana('docente')
    const deNotas = consultas.filter((c) => c.texto.includes('att.score'))
    expect(deNotas).toHaveLength(1)
    expect(deNotas[0].texto).toContain('DISTINCT ON (att.assignment_id, att.user_id)')
    expect(deNotas[0].texto).toContain('ORDER BY att.assignment_id, att.user_id, att.completed_at DESC, att.id DESC')
    expect(deNotas[0].texto).not.toMatch(/att\.score\s*</)
    expect(deNotas[0].valores).toContain('docente')
  })

  it('si la lectura falla, «Hoy» sigue y se avisa', async () => {
    m.sql.mockImplementation((async (strings: TemplateStringsArray) => {
      if (strings.join('?').includes('att.score')) throw new Error('base caída')
      return []
    }) as never)
    expect((await leerEstaSemana('docente')).notasBajas).toEqual([])
    expect(m.captura).toHaveBeenCalled()
  })
})
