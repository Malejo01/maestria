import { describe, expect, it } from 'vitest'
import { lineaMandada, mandadasDesdeFilas, tareaDesdeFila, yaMandadaAlGrupo, type MandadaA } from './tarea-docente'

const grupo = (id: number, nombre: string, alumnos: number | null = null, hasta: string | null = null, desde: string | null = null): MandadaA => ({ classroomId: id, grupo: nombre, hasta, alumnos, desde })

describe('CG6 · lineaMandada', () => {
  it('a todo un grupo, a varios grupos, a 3 alumnos y nunca: las líneas exactas', () => {
    expect(lineaMandada([grupo(1, '3.º B')])).toBe('Mandada a 3.º B')
    expect(lineaMandada([grupo(1, '3.º B'), grupo(2, '2.º A')])).toBe('Mandada a 2 grupos: 3.º B, 2.º A')
    expect(lineaMandada([grupo(1, '3.º B', 3)])).toBe('Mandada a 3 alumnos')
    expect(lineaMandada([grupo(1, '3.º B', 1)])).toBe('Mandada a 1 alumno')
    expect(lineaMandada([])).toBeNull()
    expect(lineaMandada(undefined)).toBeNull()
  })
  it('grupo y alumnos de otro grupo se dicen juntos; un «para varios» sin nadie no cuenta', () => {
    expect(lineaMandada([grupo(1, '3.º B'), grupo(2, '2.º A', 2)])).toBe('Mandada a 3.º B y a 2 alumnos')
    expect(lineaMandada([grupo(1, '3.º B', 0)])).toBeNull()
  })
})

describe('CG7c · lineaMandada nombra y programa', () => {
  it('3 grupos: nombra los dos primeros y «+1»', () => {
    expect(lineaMandada([grupo(1, '3.º B'), grupo(2, '2.º A'), grupo(3, '1.º C')])).toBe('Mandada a 3 grupos: 3.º B, 2.º A y +1')
    expect(lineaMandada([grupo(1, 'A'), grupo(2, 'B'), grupo(3, 'C'), grupo(4, 'D'), grupo(5, 'E')])).toBe('Mandada a 5 grupos: A, B y +3')
  })
  const ahora = new Date('2026-12-20T12:00:00Z')
  it('si todavía no abre, «Programada para…» con la fecha real en hora argentina', () => {
    // 21/12 11:00Z = 08:00 en Argentina
    expect(lineaMandada([grupo(1, '3.º B', null, null, '2026-12-21T11:00:00.000Z')], ahora)).toBe('Programada para el 21/12/26, 08:00, en 3.º B')
  })
  it('si ya abrió, o abre una sí y otra no, sigue «Mandada a…»', () => {
    expect(lineaMandada([grupo(1, '3.º B', null, null, '2026-12-19T11:00:00.000Z')], ahora)).toBe('Mandada a 3.º B')
    expect(lineaMandada([grupo(1, '3.º B', null, null, '2026-12-21T11:00:00.000Z'), grupo(2, '2.º A')], ahora)).toBe('Mandada a 2 grupos: 3.º B, 2.º A')
  })
})

describe('CG6 · mandadasDesdeFilas y tareaDesdeFila', () => {
  it('agrupa por tarea y marca alumnos solo si fue individual o para varios', () => {
    const m = mandadasDesdeFilas([
      { teacher_quiz_id: 1, classroom_id: 10, name: 'A', due_at: '2026-12-26T02:59:00Z', opens_at: '2026-12-21T11:00:00Z', individual: false, para_varios: false, destinatarios: 0 },
      { teacher_quiz_id: 1, classroom_id: 11, name: 'B', due_at: null, individual: true, para_varios: false, destinatarios: 0 },
      { teacher_quiz_id: 2, classroom_id: 10, name: 'A', due_at: null, individual: false, para_varios: true, destinatarios: 4 },
      { teacher_quiz_id: 'x', classroom_id: 10, name: 'A' },
    ])
    expect(m.get(1)).toEqual([grupo(10, 'A', null, '2026-12-26T02:59:00.000Z', '2026-12-21T11:00:00.000Z'), grupo(11, 'B', 1)])
    expect(m.get(2)).toEqual([grupo(10, 'A', 4)])
    expect(m.size).toBe(2)
  })
  it('la tarea trae mandadas solo si la fila las trae', () => {
    const base = { id: 1, user_id: 'u', teacher_program_id: 1, title: 't', mode: 'teorico' }
    expect(tareaDesdeFila(base)).not.toHaveProperty('mandadas')
    expect(tareaDesdeFila({ ...base, mandadas: [] }).mandadas).toEqual([])
    expect(tareaDesdeFila({ ...base, mandadas: [grupo(5, 'A')] }).mandadas).toEqual([grupo(5, 'A')])
  })
  it('yaMandadaAlGrupo: solo con un grupo que la tiene', () => {
    const l = [grupo(5, 'A')]
    expect(yaMandadaAlGrupo(l, 5)?.grupo).toBe('A')
    expect(yaMandadaAlGrupo(l, 6)).toBeNull()
    expect(yaMandadaAlGrupo(undefined, 5)).toBeNull()
    expect(yaMandadaAlGrupo(l, null)).toBeNull()
  })
})
