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

import { armarNotasBajas, type IntentoDeTarea } from './notas-bajas'
import { armarInicio, type EntradaDelInicio } from './inicio-docente'
import { leerEstaSemana } from './esta-semana-server'
import { urlDeVerQuien } from './revision-del-alumno'

const AHORA = new Date('2026-12-27T15:00:00Z')
const hace = (dias: number) => new Date(AHORA.getTime() - dias * 24 * 60 * 60 * 1000).toISOString()
const entrega = (cambios: Partial<IntentoDeTarea> = {}): IntentoDeTarea => ({
  asignacionId: 7,
  grupoId: 4,
  tarea: 'Fracciones',
  alumnoId: 'ana',
  alumno: 'Ana Pérez',
  nota: 2.5,
  correctas: 1,
  total: 4,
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

  it('con 8 y después 3 no aparece: cuenta el mejor intento, como en la planilla', () => {
    expect(armarNotasBajas([entrega({ nota: 8, entregada: hace(3) }), entrega({ nota: 3, entregada: hace(1) })], AHORA)).toEqual([])
    // Aunque el 8 sea de hace más de una semana.
    expect(armarNotasBajas([entrega({ nota: 8, entregada: hace(20) }), entrega({ nota: 3, entregada: hace(1) })], AHORA)).toEqual([])
  })

  it('con 3 y después 4 aparece una sola vez, con el 4', () => {
    const r = armarNotasBajas([entrega({ nota: 3, entregada: hace(3) }), entrega({ nota: 4, entregada: hace(1) })], AHORA)
    expect(r[0].alumnos).toEqual([{ id: 'ana', nombre: 'Ana', nota: 4 }])
    expect(armarInicio({ ...base, notasBajas: r }).urgentes[0].texto).toBe('Ana sacó 4,0 de 10 en «Fracciones».')
  })

  it('si lo que falta corregir puede cambiar la nota, no aparece', () => {
    expect(armarNotasBajas([entrega({ sinCorregir: 1 })], AHORA)).toEqual([])
    // Sin nada calificado no hay nota.
    expect(armarNotasBajas([entrega({ nota: 0, correctas: 0, sinCorregir: 4 })], AHORA)).toEqual([])
  })

  it('si lo que falta corregir ya no puede mover el mejor intento, aparece (la regla de la planilla)', () => {
    const filas = [entrega({ nota: 5, correctas: 2 }), entrega({ nota: 0, correctas: 0, total: 4, sinCorregir: 1 })]
    expect(armarNotasBajas(filas, AHORA)[0].alumnos[0].nota).toBe(5)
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
  const fila = { assignment_id: 7, classroom_id: 4, title: 'Fracciones', user_id: 'ana', display_name: 'Ana', score: '2.50', correct_answers: 1, total_questions: 4, ungraded_answers: 0, completed_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) }
  const consultas: { texto: string; valores: unknown[] }[] = []

  beforeEach(() => {
    consultas.length = 0
    m.sql.mockImplementation((async (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = strings.join('?').replace(/\s+/g, ' ')
      consultas.push({ texto, valores })
      return texto.includes('att.score, att.correct_answers') && texto.includes('c.teacher_id = ?') && valores[0] === 'docente' ? [fila] : []
    }) as never)
    m.leerMisAlumnos.mockResolvedValue({ alumnos: [], materias: [] })
    m.leerMiembros.mockResolvedValue([])
  })

  it('devuelve la nota baja', async () => {
    const r = await leerEstaSemana('docente')
    expect(r.notasBajas).toEqual([{ asignacionId: 7, grupoId: 4, tarea: 'Fracciones', alumnos: [{ id: 'ana', nombre: 'Ana', nota: 2.5 }] }])
  })

  it('las tareas de otro docente no aparecen', async () => {
    expect((await leerEstaSemana('otra')).notasBajas).toEqual([])
  })

  it('es una sola consulta, por docente, con todos los intentos de quien entregó en la semana y sin filtrar la nota antes', async () => {
    await leerEstaSemana('docente')
    const deNotas = consultas.filter((c) => c.texto.includes('att.score, att.correct_answers'))
    expect(deNotas).toHaveLength(1)
    expect(deNotas[0].texto).toContain('AND EXISTS ( SELECT 1 FROM quiz_attempts r WHERE r.assignment_id = att.assignment_id AND r.user_id = att.user_id AND r.completed_at >=')
    expect(deNotas[0].texto).not.toMatch(/att\.completed_at\s*>=|DISTINCT ON|LIMIT/)
    expect(deNotas[0].texto).not.toMatch(/att\.score\s*</)
    expect(deNotas[0].valores).toContain('docente')
  })

  it('si la lectura falla, «Hoy» sigue y se avisa', async () => {
    m.sql.mockImplementation((async (strings: TemplateStringsArray) => {
      if (strings.join('?').includes('att.score, att.correct_answers')) throw new Error('base caída')
      return []
    }) as never)
    expect((await leerEstaSemana('docente')).notasBajas).toEqual([])
    expect(m.captura).toHaveBeenCalled()
  })
})
