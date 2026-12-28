import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS315 (P7) · La ficha de un alumno lee sus membresías filtrando por alumno en SQL (antes traía todos los miembros
 * del docente y se quedaba con uno). La comprobación de que es alumno de ESE docente sigue siendo la misma:
 * grupo abierto del docente, membresía activa. Uno ajeno es igual a uno que no existe: null.
 */
const { consultas, miembros } = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  miembros: [] as Record<string, unknown>[],
}))
vi.mock('@/lib/db', () => ({
  sql: async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?')
    consultas.push({ texto, valores })
    // La base simulada hace lo que el SQL: sólo devuelve los miembros del docente (y del alumno, si la consulta lo filtra).
    if (texto.includes('FROM classroom_members m') && texto.includes('JOIN teacher_programs p') && texto.includes('u.is_guest')) {
      return miembros.filter((f) => valores.includes(f.teacher_id) && (!texto.includes('m.user_id = ') || valores.includes(f.user_id)))
    }
    return []
  },
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerFichaAlumno } from './alumnos-docente-server'
import { erradaALaVista } from './errada-a-la-vista-sql'

const fila = (userId: string, teacherId = 'docente') => ({
  teacher_id: teacherId,
  user_id: userId,
  display_name: userId,
  contexto: null,
  joined_at: '2026-11-01T10:00:00Z',
  grupo_id: 3,
  grupo_nombre: 'Grupo',
  materia_id: 9,
  subject_name: 'Matemática',
  is_guest: false,
  ejemplo: false,
})

beforeEach(() => {
  consultas.length = 0
  miembros.length = 0
})

describe('leerFichaAlumno (LS315 · P7)', () => {
  it('lee las membresías del alumno filtrando por él en SQL', async () => {
    miembros.push(fila('ana'), fila('beto'))
    await leerFichaAlumno('docente', 'ana')
    const lectura = consultas.find((c) => c.texto.includes('u.is_guest'))
    expect(lectura?.texto).toContain('m.user_id = ')
    expect(lectura?.valores).toEqual(expect.arrayContaining(['docente', 'ana']))
  })

  it('un alumno de otro docente es igual a uno que no existe: null, sin leer nada más de él', async () => {
    miembros.push(fila('ana', 'otro-docente'))
    expect(await leerFichaAlumno('docente', 'ana')).toBeNull()
    expect(await leerFichaAlumno('docente', 'no-existe')).toBeNull()
    expect(consultas.filter((c) => !c.texto.includes('u.is_guest'))).toEqual([])
  })

  it('la comprobación de dueño no se aflojó: grupo abierto del docente, membresía activa, sin el propio docente', async () => {
    await leerFichaAlumno('docente', 'ana')
    const t = consultas.find((c) => c.texto.includes('u.is_guest'))!.texto
    expect(t).toContain('c.teacher_id = ')
    expect(t).toContain("c.status = 'open'")
    expect(t).toContain("m.status = 'active'")
    expect(t).toContain('m.user_id <> ')
  })
})

describe('L27 · C444 · la ficha cuenta las mismas erradas que muestra «Lo que erró»', () => {
  it('la consulta de los intentos usa la condición compartida y la ficha trae la cuenta', async () => {
    miembros.push(fila('ana'))
    await leerFichaAlumno('docente', 'ana')
    const planilla = consultas.find((c) => c.texto.includes('AS tarea_id'))!
    expect(planilla.texto).toContain('AS erradas_a_la_vista')
    expect(planilla.valores.map((v) => (v as { sql?: string } | null)?.sql)).toContain(erradaALaVista('ans').sql)
  })
})
