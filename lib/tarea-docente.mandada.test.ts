import { describe, expect, it } from 'vitest'
import { lineaMandada, mandadasDesdeFilas, tareaDesdeFila, yaMandadaAlGrupo, yaSeMando, type MandadaA } from './tarea-docente'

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

describe('EQB1.3 · «Mandada a Lucía» en la materia de una docente particular', () => {
  const oculto = (total: number, nombres: string[]): MandadaA => ({ ...grupo(7, 'EQB Historia 3.º año'), oculto: true, total, nombres })
  it('1 y 2 destinatarios: los nombra', () => {
    expect(lineaMandada([oculto(1, ['Lucía'])])).toBe('Mandada a Lucía')
    expect(lineaMandada([oculto(2, ['Lucía', 'Tomás'])])).toBe('Mandada a Lucía y Tomás')
  })
  it('dos «Ana» son dos: no se juntan por nombre', () => {
    expect(lineaMandada([oculto(2, ['Ana', 'Ana'])])).toBe('Mandada a Ana y Ana')
  })
  it('3 o más: el total exacto de la base, no los nombres que llegaron', () => {
    expect(lineaMandada([oculto(3, ['Ana', 'Lucía'])])).toBe('Mandada a 3 alumnos')
    expect(lineaMandada([oculto(24, ['Ana', 'Lucía'])])).toBe('Mandada a 24 alumnos')
  })
  it('un «para varios» de 10 dice 10 alumnos', () => {
    expect(lineaMandada([{ ...oculto(10, ['Ana', 'Beto']), alumnos: 10 }])).toBe('Mandada a 10 alumnos')
  })
  it('si los nombres no alcanzan para el total, cuenta', () => {
    expect(lineaMandada([oculto(2, ['Ana'])])).toBe('Mandada a 2 alumnos')
  })
  it('sin la marca de oculto (curso, ambas, sin dato) queda el nombre del grupo, como antes', () => {
    expect(lineaMandada([grupo(7, 'Física')])).toBe('Mandada a Física')
    expect(lineaMandada([grupo(1, '3.º B', 1)])).toBe('Mandada a 1 alumno')
  })
  it('suma un curso y la materia particular, y programada sigue diciendo cuándo', () => {
    expect(lineaMandada([grupo(1, '3.º B'), oculto(1, ['Lucía'])])).toBe('Mandada a 3.º B y a Lucía')
    const ahora = new Date('2026-12-20T12:00:00Z')
    expect(lineaMandada([{ ...oculto(1, ['Lucía']), desde: '2026-12-21T11:00:00.000Z' }], ahora)).toBe('Programada para el 21/12/26, 08:00, en Lucía')
  })
  describe('mandadasDesdeFilas', () => {
    const fila = { teacher_quiz_id: 1, classroom_id: 7, name: 'eqb física', subject_name: 'EQB Física', individual: false, para_varios: false, total: 24, nombres: ['Ana', 'Ana'] }
    it('particular y grupo llamado como la materia (sin tildes ni mayúsculas): oculto, con total y nombres', () => {
      expect(mandadasDesdeFilas([fila], true).get(1)).toEqual([{ classroomId: 7, grupo: 'eqb física', hasta: null, desde: null, alumnos: null, oculto: true, total: 24, nombres: ['Ana', 'Ana'] }])
    })
    it('docente que no es particular, o grupo con otro nombre: no se marca', () => {
      expect(mandadasDesdeFilas([fila], false).get(1)![0]).not.toHaveProperty('oculto')
      expect(mandadasDesdeFilas([{ ...fila, name: '3.º B' }], true).get(1)![0]).not.toHaveProperty('oculto')
    })
  })
})

describe('EQB4.3 · yaSeMando', () => {
  it('con datos sí; vacío o indefinido no', () => {
    expect(yaSeMando([{ classroomId: 1, grupo: 'A', hasta: null, alumnos: null, desde: null }])).toBe(true)
    expect(yaSeMando([])).toBe(false)
    expect(yaSeMando(undefined)).toBe(false)
  })
})

describe('EQB38.1 · a alumnos que ya no están no se les cuenta como «1 alumno»', () => {
  const fila = (extra: Record<string, unknown>) => ({ teacher_quiz_id: 1, classroom_id: 10, name: 'A', due_at: null, individual: false, para_varios: true, destinatarios: 1, ...extra })
  const linea = (filas: Record<string, unknown>[], ahora?: Date) => lineaMandada(tareaDesdeFila({ id: 1, mandadas: mandadasDesdeFilas(filas).get(1) }).mandadas, ahora)

  it('uno y varios', () => {
    expect(linea([fila({ sin_nadie: true })])).toBe('Mandada a un alumno que ya no está')
    expect(linea([fila({ individual: true, para_varios: false, destinatarios: 0, sin_nadie: true })])).toBe('Mandada a un alumno que ya no está')
    expect(linea([fila({ destinatarios: 2, sin_nadie: true })])).toBe('Mandada a 2 alumnos que ya no están')
    expect(linea([fila({ sin_nadie: false })])).toBe('Mandada a 1 alumno')
  })
  it('programada', () => {
    const ahora = new Date('2026-12-20T12:00:00Z')
    expect(linea([fila({ sin_nadie: true, opens_at: '2026-12-21T11:00:00.000Z' })], ahora)).toBe('Programada para el 21/12/26, 08:00, para un alumno que ya no está')
  })
  it('junto con un grupo', () => {
    expect(linea([fila({ classroom_id: 11, name: 'B', para_varios: false, destinatarios: 0 }), fila({ sin_nadie: true })])).toBe('Mandada a B y a un alumno que ya no está')
  })
  it('a un grupo entero vacío no se le agrega', () => {
    expect(linea([fila({ para_varios: false, destinatarios: 0, sin_nadie: true })])).toBe('Mandada a A')
  })
})

describe('EQB38.2 · «Mandada a N alumnos» no cuenta a los que ya no están', () => {
  const fila = (extra: Record<string, unknown>) => ({ teacher_quiz_id: 1, classroom_id: 10, name: 'A', due_at: null, individual: false, para_varios: true, destinatarios: 3, ...extra })
  const linea = (f: Record<string, unknown>) => lineaMandada(mandadasDesdeFilas([f]).get(1))

  it('con algunos quitados, los activos y las invitaciones', () => {
    expect(linea(fila({ destinatarios_activos: 2, sin_nadie: false }))).toBe('Mandada a 2 alumnos')
    expect(linea(fila({ destinatarios_activos: 1, sin_nadie: false }))).toBe('Mandada a 1 alumno')
  })
  it('con todos quitados, cuántos eran', () => {
    expect(linea(fila({ destinatarios_activos: 0, sin_nadie: true }))).toBe('Mandada a 3 alumnos que ya no están')
  })
})
