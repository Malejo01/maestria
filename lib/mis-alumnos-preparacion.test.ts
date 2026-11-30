import { beforeEach, describe, expect, it, vi } from 'vitest'

type Fila = Record<string, unknown>

const { sqlMock, tieneLa051, db } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  tieneLa051: vi.fn(),
  db: {
    miembros: [] as Fila[],
    invitaciones: [] as Fila[],
    prepMiembros: [] as Fila[],
    prepInvitaciones: [] as Fila[],
    fichas: [] as Fila[],
    materiaDeFichas: [] as Fila[],
    faltaLaColumna: false,
  },
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/preparacion-server', async (importar) => ({
  ...(await importar<typeof import('@/lib/preparacion-server')>()),
  tieneLa051,
}))

import { leerMisAlumnos } from './alumnos-docente-server'
import { olvidarLa051 } from './preparacion-server'

// 29/11/2026 mediodía en Argentina: hoy = 2026-11-29.
const AHORA = new Date('2026-11-29T15:00:00Z')

const miembro = (userId: string, nombre: string, grupoId: number, materiaId: number, materia: string): Fila => ({
  user_id: userId,
  display_name: nombre,
  contexto: null,
  joined_at: '2026-11-01T00:00:00Z',
  grupo_id: grupoId,
  grupo_nombre: materia,
  materia_id: materiaId,
  subject_name: materia,
  is_guest: true,
  ejemplo: false,
})
const prep = (userId: string, materiaId: number, materia: string, p: Fila): Fila => ({
  user_id: userId,
  preparacion: null,
  preparacion_otro: null,
  fecha_examen: null,
  materia_id: materiaId,
  subject_name: materia,
  ...p,
})

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa051()
  Object.assign(db, {
    miembros: [],
    invitaciones: [],
    prepMiembros: [],
    prepInvitaciones: [],
    fichas: [],
    materiaDeFichas: [],
    faltaLaColumna: false,
  })
  tieneLa051.mockResolvedValue(true)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM fichas_alumno') && q.includes('observaciones')) return db.fichas
    if (q.includes('FROM fichas_alumno') && q.includes('materia_id IS NOT NULL')) return db.materiaDeFichas
    if (q.includes('m.preparacion IS NOT NULL') || q.includes('i.preparacion IS NOT NULL')) {
      if (db.faltaLaColumna) throw Object.assign(new Error('column "preparacion" does not exist'), { code: '42703' })
      return q.includes('m.preparacion IS NOT NULL') ? db.prepMiembros : db.prepInvitaciones
    }
    if (q.includes('JOIN users u')) return db.miembros
    if (q.includes('FROM classroom_invitations i') && q.includes('c.join_code')) return db.invitaciones
    return []
  })
})

const alumnoDe = async (clave: string) => (await leerMisAlumnos('docente', AHORA)).alumnos.find((a) => a.clave === clave)!

describe('leerMisAlumnos · preparación (AE4)', () => {
  it('con la 051: la etiqueta reemplaza al contexto, y trae preparacion, examenes y fechaExamen', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-12' })]
    const a = await alumnoDe('alumno-ana')
    expect(a.contexto).toBe('Mesa · 12/12')
    expect(a.preparacion).toEqual({ tipo: 'mesa', otro: '', fecha: '2026-12-12' })
    expect(a.examenes).toEqual([{ preparacion: a.preparacion, materiaId: 10, materia: 'Física' }])
    expect(a.fechaExamen).toBe('2026-12-12')
  })

  it('una invitación (alumno que todavía no entró) también trae su preparación', async () => {
    db.invitaciones = [
      { id: 7, nombre: 'Juan', contexto: null, created_at: '2026-11-01T00:00:00Z', grupo_id: 1, grupo_nombre: 'F', join_code: 'ABC', materia_id: 10, subject_name: 'Física' },
    ]
    db.prepInvitaciones = [{ id: 7, preparacion: 'ingreso', preparacion_otro: null, fecha_examen: null, materia_id: 10, subject_name: 'Física' }]
    const a = await alumnoDe('invitacion-7')
    expect(a.contexto).toBe('Ingreso')
    expect(a.examenes).toHaveLength(1)
  })

  it('sin la 051 no lee la preparación: el listado queda como antes', async () => {
    tieneLa051.mockResolvedValue(false)
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-12' })]
    const a = await alumnoDe('alumno-ana')
    expect(a.examenes).toEqual([])
    expect(a.preparacion).toBeNull()
    expect(a.contexto).toBe('Física')
    const textos = sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
    expect(textos.some((q) => q.includes('preparacion IS NOT NULL'))).toBe(false)
  })

  it('si la columna falta (42703), olvida la 051 y sigue sin exámenes', async () => {
    db.faltaLaColumna = true
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    const lista = await leerMisAlumnos('docente', AHORA)
    expect(lista.alumnos[0].examenes).toEqual([])
    expect(lista.alumnos[0].preparacion).toBeNull()
  })

  it('con otro error en esa consulta, el error sube', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('preparacion IS NOT NULL')) throw Object.assign(new Error('caída'), { code: '08006' })
      return []
    })
    await expect(leerMisAlumnos('docente', AHORA)).rejects.toThrow('caída')
  })

  it('«Otro» usa su texto en la etiqueta', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'otro', preparacion_otro: 'Recuperatorio', fecha_examen: '2026-12-03' })]
    expect((await alumnoDe('alumno-ana')).contexto).toBe('Recuperatorio · 3/12')
  })
})

describe('leerMisAlumnos · la fecha y la ficha de la 027 (AE4)', () => {
  it('la fecha de la preparación manda sobre la de la ficha', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-12' })]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    const a = await alumnoDe('alumno-ana')
    expect(a.fechaExamen).toBe('2026-12-12')
    expect(a.examenes[0].preparacion.fecha).toBe('2026-12-12')
  })

  it('preparación sin fecha: se usa la de la ficha', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'mesa' })]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    const a = await alumnoDe('alumno-ana')
    expect(a.fechaExamen).toBe('2026-12-20')
    expect(a.contexto).toBe('Mesa · 20/12')
  })

  it('sin preparación pero con fecha de ficha: el examen va sin tipo, con la materia de la ficha', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física'), miembro('ana', 'Ana', 2, 11, 'Química')]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    db.materiaDeFichas = [{ user_id: 'ana', invitation_id: null, materia_id: 11 }]
    const a = await alumnoDe('alumno-ana')
    expect(a.examenes).toEqual([{ preparacion: { tipo: null, otro: '', fecha: '2026-12-20' }, materiaId: 11, materia: 'Química' }])
    expect(a.fechaExamen).toBe('2026-12-20')
  })

  it('sin materia en la ficha y un solo grupo: el respaldo va a ese grupo', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    expect((await alumnoDe('alumno-ana')).examenes).toEqual([
      { preparacion: { tipo: null, otro: '', fecha: '2026-12-20' }, materiaId: 10, materia: 'Física' },
    ])
  })

  it('sin materia en la ficha y varios grupos: UN solo examen sin materia (no se adivina)', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física'), miembro('ana', 'Ana', 2, 11, 'Química')]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    const a = await alumnoDe('alumno-ana')
    expect(a.examenes).toEqual([{ preparacion: { tipo: null, otro: '', fecha: '2026-12-20' }, materiaId: 0, materia: '' }])
  })

  it('con la materia de la ficha, la fecha de respaldo completa SOLO el examen de ese grupo', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física'), miembro('ana', 'Ana', 2, 11, 'Química')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'mesa' }), prep('ana', 11, 'Química', { preparacion: 'ingreso' })]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    db.materiaDeFichas = [{ user_id: 'ana', invitation_id: null, materia_id: 11 }]
    const { examenes } = await alumnoDe('alumno-ana')
    expect(examenes.map((e) => [e.materia, e.preparacion.fecha])).toEqual([
      ['Física', null],
      ['Química', '2026-12-20'],
    ])
  })

  it('si otro examen ya tiene fecha, el respaldo no agrega uno más', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física'), miembro('ana', 'Ana', 2, 11, 'Química')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-05' })]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    db.materiaDeFichas = [{ user_id: 'ana', invitation_id: null, materia_id: 11 }]
    const { examenes } = await alumnoDe('alumno-ana')
    expect(examenes).toHaveLength(1)
    expect(examenes[0]).toMatchObject({ materia: 'Física' })
    expect(examenes[0].preparacion.fecha).toBe('2026-12-05')
  })

  it('con varios grupos y sin dato, el examen sin materia tampoco se agrega si algún examen ya tiene fecha', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física'), miembro('ana', 'Ana', 2, 11, 'Química')]
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-05' })]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    expect((await alumnoDe('alumno-ana')).examenes).toHaveLength(1)
  })

  it('sin preparación ni fecha: sin exámenes y con el contexto de siempre', async () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    const a = await alumnoDe('alumno-ana')
    expect(a.examenes).toEqual([])
    expect(a.preparacion).toBeNull()
    expect(a.fechaExamen).toBeNull()
    expect(a.contexto).toBe('Física')
  })

  it('sin la 051 pero con fecha de ficha, el examen sin tipo igual aparece (la ficha de la 027 sigue valiendo)', async () => {
    tieneLa051.mockResolvedValue(false)
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física')]
    db.fichas = [{ user_id: 'ana', invitation_id: null, fecha_examen: '2026-12-20', observaciones: '' }]
    const a = await alumnoDe('alumno-ana')
    expect(a.fechaExamen).toBe('2026-12-20')
    expect(a.examenes[0].preparacion.tipo).toBeNull()
  })
})

describe('leerMisAlumnos · dos materias (AE4)', () => {
  const dosGrupos = () => {
    db.miembros = [miembro('ana', 'Ana', 1, 10, 'Física'), miembro('ana', 'Ana', 2, 11, 'Química')]
  }

  it('un examen por grupo, cada uno con SU materia', async () => {
    dosGrupos()
    db.prepMiembros = [
      prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-20' }),
      prep('ana', 11, 'Química', { preparacion: 'parcial_final', fecha_examen: '2026-12-05' }),
    ]
    const a = await alumnoDe('alumno-ana')
    expect(a.examenes.map((e) => [e.materia, e.preparacion.tipo])).toEqual([
      ['Física', 'mesa'],
      ['Química', 'parcial_final'],
    ])
  })

  it('preparacion y fechaExamen son los del examen más cercano de hoy en adelante', async () => {
    dosGrupos()
    db.prepMiembros = [
      prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-20' }),
      prep('ana', 11, 'Química', { preparacion: 'parcial_final', fecha_examen: '2026-12-05' }),
    ]
    const a = await alumnoDe('alumno-ana')
    expect(a.preparacion?.tipo).toBe('parcial_final')
    expect(a.fechaExamen).toBe('2026-12-05')
  })

  it('un examen que ya pasó no gana al próximo', async () => {
    dosGrupos()
    db.prepMiembros = [
      prep('ana', 10, 'Física', { preparacion: 'mesa', fecha_examen: '2026-11-10' }),
      prep('ana', 11, 'Química', { preparacion: 'ingreso', fecha_examen: '2026-12-30' }),
    ]
    expect((await alumnoDe('alumno-ana')).preparacion?.tipo).toBe('ingreso')
  })

  it('si ninguno tiene fecha, el primero', async () => {
    dosGrupos()
    db.prepMiembros = [prep('ana', 10, 'Física', { preparacion: 'apoyo' }), prep('ana', 11, 'Química', { preparacion: 'ingreso' })]
    expect((await alumnoDe('alumno-ana')).preparacion?.tipo).toBe('apoyo')
  })
})
