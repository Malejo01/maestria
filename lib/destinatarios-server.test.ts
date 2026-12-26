import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  sql: vi.fn(),
  pendientesDelGrupo: vi.fn(),
  consultas: [] as string[],
  /** Qué contesta cada consulta, según una marca de su texto. */
  respuestas: {} as Record<string, unknown[] | Error>,
}))

vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/invitaciones-pendientes-server', () => ({ pendientesDelGrupo: m.pendientesDelGrupo }))

import { destinatarioDeFila, esDelGrupo, visibleParaAlumno } from './destinatario'
import type { AlumnoDestinatario } from './destinatarios-server'
import { conDestinatarios, crearTareaParaAlumnos, olvidarLa052, tareasConLista, tieneLa052 } from './destinatarios-server'

const MARCAS: [string, string][] = [
  ['to_regclass', 'regclass'],
  ['FROM classrooms c JOIN teacher_programs', 'grupo'],
  ['FROM teacher_quizzes WHERE id', 'cuestionario'],
  ['FROM classroom_members', 'miembros'],
  ['SELECT a.id, a.para_varios', 'previa'],
  ['INSERT INTO classroom_assignments', 'insertar'],
  ['UPDATE teacher_quizzes', 'actualizar'],
  ['FROM classroom_assignment_alumnos', 'destinos'],
  ['SELECT DISTINCT d.assignment_id', 'conLista'],
]

function marcaDe(texto: string): string {
  // «FROM classroom_assignment_alumnos» aparece también en el INSERT final: gana lo más específico.
  if (texto.includes('INSERT INTO classroom_assignment_alumnos') || texto.includes('INSERT INTO classroom_assignments')) return 'insertar'
  if (texto.includes('LEFT JOIN classroom_assignment_alumnos')) return 'destinos'
  if (texto.includes('SELECT a.id, a.para_varios')) return 'previa'
  if (texto.includes('SELECT a.id') && texto.includes('FROM classroom_assignments a')) return 'conLista'
  return MARCAS.find(([fragmento]) => texto.replace(/\s+/g, ' ').includes(fragmento))?.[1] ?? 'otra'
}

const BIEN = {
  regclass: [{ tabla: 'classroom_assignment_alumnos', marca: true }],
  grupo: [{ teacher_program_id: 31, units: [{ id: 'u1' }] }],
  cuestionario: [{ id: 5, teacher_program_id: 31 }],
  miembros: [{ user_id: 'ana' }, { user_id: 'beto' }],
  previa: [],
  insertar: [{ assignment_id: 77 }],
  actualizar: [],
  destinos: [],
  conLista: [],
}

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa052()
  m.consultas = []
  m.respuestas = { ...BIEN }
  m.pendientesDelGrupo.mockResolvedValue([{ id: 9 }])
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const texto = partes.join('?')
    const marca = marcaDe(texto)
    m.consultas.push(marca)
    const r = m.respuestas[marca]
    if (r instanceof Error) throw r
    return r ?? []
  })
})

const datos = { teacherQuizId: 5 }
const crear = (alumnos: AlumnoDestinatario[] = [{ userId: 'ana' }, { userId: 'beto' }], extra: Partial<typeof datos> & Record<string, unknown> = {}) =>
  crearTareaParaAlumnos('docente-a', 3, { ...datos, ...extra }, alumnos)

describe('tieneLa052 (la válvula)', () => {
  it('sin la tabla: false, y se vuelve a preguntar cada vez (no cachea el no)', async () => {
    m.respuestas.regclass = [{ tabla: null }]
    expect(await tieneLa052()).toBe(false)
    expect(await tieneLa052()).toBe(false)
    expect(m.consultas.filter((c) => c === 'regclass')).toHaveLength(2)
  })

  it('la tabla sin la marca para_varios (una 052 a medias): false', async () => {
    m.respuestas.regclass = [{ tabla: 'classroom_assignment_alumnos', marca: false }]
    expect(await tieneLa052()).toBe(false)
  })

  it('con la tabla: true, y cachea el sí (una sola consulta)', async () => {
    expect(await tieneLa052()).toBe(true)
    expect(await tieneLa052()).toBe(true)
    expect(m.consultas.filter((c) => c === 'regclass')).toHaveLength(1)
  })

  it('al correr la 052 sin reiniciar, el próximo intento lo nota', async () => {
    m.respuestas.regclass = [{ tabla: null }]
    expect(await tieneLa052()).toBe(false)
    m.respuestas.regclass = [{ tabla: 'x', marca: true }]
    expect(await tieneLa052()).toBe(true)
  })

  it('si la consulta falla, el error sube y no se cachea «no hay 052»', async () => {
    m.respuestas.regclass = new Error('sin conexión')
    await expect(tieneLa052()).rejects.toThrow('sin conexión')
    m.respuestas.regclass = [{ tabla: 'x', marca: true }]
    expect(await tieneLa052()).toBe(true)
  })
})

describe('conDestinatarios', () => {
  it('sin filas: no consulta nada', async () => {
    expect(await conDestinatarios([])).toEqual([])
    expect(m.sql).not.toHaveBeenCalled()
  })

  it('sin la 052: devuelve las filas tal cual y no lee la tabla', async () => {
    m.respuestas.regclass = [{ tabla: null }]
    const filas = [{ id: 1 }, { id: 2 }]
    expect(await conDestinatarios(filas)).toBe(filas)
    expect(m.consultas).toEqual(['regclass'])
  })

  it('con la 052: UNA consulta para todas las filas; suma lista y marca solo a las de varios', async () => {
    m.respuestas.destinos = [
      { assignment_id: 2, user_id: 'ana', invitation_id: null },
      { assignment_id: 2, user_id: null, invitation_id: 9 },
    ]
    const salida = await conDestinatarios([{ id: 1 }, { id: 2 }, { id: 3 }])
    expect(m.consultas.filter((c) => c === 'destinos')).toHaveLength(1)
    expect(salida[0]).toEqual({ id: 1 })
    expect(salida[1]).toEqual({
      id: 2,
      para_varios: true,
      destinatarios: [{ user_id: 'ana', invitation_id: null }, { user_id: null, invitation_id: 9 }],
    })
    expect(salida[2]).toEqual({ id: 3 })
  })

  it('CASO CLAVE: tarea marcada para_varios con la lista vacía sale con lista vacía y la marca (no se vuelve del grupo)', async () => {
    m.respuestas.destinos = [{ assignment_id: 2, user_id: null, invitation_id: null }]
    const [fila] = await conDestinatarios([{ id: 2 }])
    expect(fila).toEqual({ id: 2, para_varios: true, destinatarios: [] })
    expect(esDelGrupo(destinatarioDeFila(fila as Record<string, unknown>))).toBe(false)
    expect(visibleParaAlumno(destinatarioDeFila(fila as Record<string, unknown>), 'ana')).toBe(false)
  })

  it('no muta las filas que recibe', async () => {
    m.respuestas.destinos = [{ assignment_id: 1, user_id: 'ana', invitation_id: null }]
    const entrada = [{ id: 1 }]
    await conDestinatarios(entrada)
    expect(entrada[0]).toEqual({ id: 1 })
  })
})

describe('tareasConLista', () => {
  it('sin la 052: vacío', async () => {
    m.respuestas.regclass = [{ tabla: null }]
    expect(await tareasConLista(3)).toEqual([])
  })
  it('con la 052: los ids como número', async () => {
    m.respuestas.conLista = [{ id: '4' }, { id: 8 }]
    expect(await tareasConLista(3)).toEqual([4, 8])
  })
})

describe('crearTareaParaAlumnos · motivos', () => {
  it('ok: crea y devuelve el id y la tarea como para_varios (LS229c: ya no toca el estado del cuestionario)', async () => {
    expect(await crear()).toEqual({ ok: true, assignmentId: 77 })
    const insertar = m.sql.mock.calls.find((c) => String(c[0].join('?')).includes('INSERT INTO classroom_assignments'))!
    expect(String(insertar[0].join('?'))).toContain('para_varios')
    expect(m.consultas).toContain('insertar')
    expect(m.consultas).not.toContain('actualizar')
  })

  it('LS229c · un cuestionario sin aprobar (pending_share) no se asigna: sinAprobar, sin INSERT ni UPDATE', async () => {
    m.respuestas.cuestionario = [{ id: 5, teacher_program_id: 31, status: 'pending_share' }]
    expect(await crear()).toEqual({ ok: false, motivo: 'sinAprobar' })
    expect(m.consultas).not.toContain('insertar')
    expect(m.consultas).not.toContain('actualizar')
  })

  it('LS229c · uno aprobado (saved) se asigna', async () => {
    m.respuestas.cuestionario = [{ id: 5, teacher_program_id: 31, status: 'saved' }]
    expect(await crear()).toEqual({ ok: true, assignmentId: 77 })
  })

  it('ok con una invitación pendiente del grupo', async () => {
    m.respuestas.miembros = [{ user_id: 'ana' }]
    expect(await crear([{ userId: 'ana' }, { invitacionId: 9 }])).toEqual({ ok: true, assignmentId: 77 })
  })

  it('sin052: no toca nada más', async () => {
    m.respuestas.regclass = [{ tabla: null }]
    expect(await crear()).toEqual({ ok: false, motivo: 'sin052' })
    expect(m.consultas).toEqual(['regclass'])
  })

  it('sinAlumnos: lista vacía', async () => {
    expect(await crear([])).toEqual({ ok: false, motivo: 'sinAlumnos' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('un alumno con cuenta e invitación a la vez, o con ninguna: alumnoAjeno', async () => {
    expect(await crear([{ userId: 'ana', invitacionId: 9 }])).toEqual({ ok: false, motivo: 'alumnoAjeno' })
    expect(await crear([{}])).toEqual({ ok: false, motivo: 'alumnoAjeno' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('grupoAjeno: el grupo no es del docente', async () => {
    m.respuestas.grupo = []
    expect(await crear()).toEqual({ ok: false, motivo: 'grupoAjeno' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('sinPrograma: la materia del grupo no tiene unidades', async () => {
    m.respuestas.grupo = [{ teacher_program_id: 31, units: [] }]
    expect(await crear()).toEqual({ ok: false, motivo: 'sinPrograma' })
  })

  it('cuestionarioAjeno: el cuestionario no es del docente', async () => {
    m.respuestas.cuestionario = []
    expect(await crear()).toEqual({ ok: false, motivo: 'cuestionarioAjeno' })
  })

  it('otraMateria: el cuestionario es de otra materia que el grupo', async () => {
    m.respuestas.cuestionario = [{ id: 5, teacher_program_id: 99 }]
    expect(await crear()).toEqual({ ok: false, motivo: 'otraMateria' })
  })

  it('fechas: abre después o a la vez que vence', async () => {
    const abre = new Date('2026-12-02T00:00:00Z')
    expect(await crear(undefined, { opensAt: abre, dueAt: new Date('2026-12-01T00:00:00Z') })).toEqual({ ok: false, motivo: 'fechas' })
    expect(await crear(undefined, { opensAt: abre, dueAt: abre })).toEqual({ ok: false, motivo: 'fechas' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('fechas válidas o solo una de las dos: ok', async () => {
    expect(await crear(undefined, { opensAt: new Date('2026-12-01'), dueAt: new Date('2026-12-05') })).toMatchObject({ ok: true })
    expect(await crear(undefined, { dueAt: new Date('2026-12-05') })).toMatchObject({ ok: true })
  })

  it('alumnoAjeno: un alumno que no es miembro activo del grupo', async () => {
    m.respuestas.miembros = [{ user_id: 'ana' }]
    expect(await crear()).toEqual({ ok: false, motivo: 'alumnoAjeno' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('alumnoAjeno: una invitación que no es de este grupo', async () => {
    expect(await crear([{ invitacionId: 123 }])).toEqual({ ok: false, motivo: 'alumnoAjeno' })
    expect(m.pendientesDelGrupo).toHaveBeenCalledWith(3)
  })

  it('yaAsignada: ese cuestionario ya está en el grupo, no se pisa', async () => {
    m.respuestas.previa = [{ id: 50, para_varios: true }]
    expect(await crear()).toEqual({ ok: false, motivo: 'yaAsignada' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('con sumarSiYaEsta y la tarea para algunos: inserta en la lista que ya está', async () => {
    m.respuestas.previa = [{ id: 50, para_varios: true }]
    expect(await crear(undefined, { sumarSiYaEsta: true })).toEqual({ ok: true, assignmentId: 50 })
    expect(m.consultas.filter((c) => c === 'insertar')).toHaveLength(1)
  })

  it('con sumarSiYaEsta y la tarea del grupo (o de uno solo): yaAsignada', async () => {
    m.respuestas.previa = [{ id: 50, para_varios: false }]
    expect(await crear(undefined, { sumarSiYaEsta: true })).toEqual({ ok: false, motivo: 'yaAsignada' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('un alumno repetido en la lista se rechaza (alumnoAjeno): la lista no se arregla en silencio', async () => {
    expect(await crear([{ userId: 'ana' }, { userId: 'ana' }, { userId: 'beto' }])).toEqual({ ok: false, motivo: 'alumnoAjeno' })
    expect(m.consultas).not.toContain('insertar')
  })

  it('un alumno con id inválido (vacío, invitación 0 o negativa o con decimales): alumnoAjeno sin tocar la base (solo la pregunta de la 052)', async () => {
    for (const alumnos of [[{ userId: '' }], [{ invitacionId: 0 }], [{ invitacionId: -4 }], [{ invitacionId: 1.5 }], [{ userId: 'ana' }, { userId: '' }]] as AlumnoDestinatario[][]) {
      m.consultas = []
      expect(await crear(alumnos)).toEqual({ ok: false, motivo: 'alumnoAjeno' })
      expect(m.consultas.filter((c) => c !== 'regclass')).toEqual([])
    }
  })

  it('un alumno repetido tampoco toca la base', async () => {
    m.consultas = []
    expect(await crear([{ userId: 'ana' }, { userId: 'ana' }])).toEqual({ ok: false, motivo: 'alumnoAjeno' })
    expect(m.consultas.filter((c) => c !== 'regclass')).toEqual([])
  })

  it('si el INSERT no devuelve filas, falla en voz alta en vez de decir ok', async () => {
    m.respuestas.insertar = []
    await expect(crear()).rejects.toThrow()
  })

  it('el grupo se busca con el id del docente (no por el id del grupo solo)', async () => {
    await crear()
    const llamada = m.sql.mock.calls.find((c) => String(c[0].join('?')).includes('FROM classrooms c JOIN'))!
    expect(llamada.slice(1)).toEqual([3, 'docente-a'])
  })
})

describe('EQB17.4 · sumar a una tarea individual vieja', () => {
  const individual = { id: 50, para_varios: false, due_at: null, solo_user_id: null, solo_invitacion_id: '9' }
  beforeEach(() => {
    m.respuestas.miembros = [{ user_id: 'ana' }]
  })

  it('también la de una invitación sin usar se convierte, en una sola sentencia', async () => {
    m.respuestas.previa = [individual]
    expect(await crear([{ userId: 'ana' }], { sumarSiYaEsta: true })).toEqual({ ok: true, assignmentId: 50 })
    expect(m.consultas.filter((c) => c === 'insertar')).toHaveLength(1)
  })

  it('a la misma invitación: no escribe nada', async () => {
    m.respuestas.previa = [individual]
    expect(await crear([{ invitacionId: 9 }], { sumarSiYaEsta: true })).toEqual({ ok: true, assignmentId: 50 })
    expect(m.consultas).not.toContain('insertar')
  })

  it('un diagnóstico individual no se convierte', async () => {
    m.respuestas.previa = [individual]
    m.respuestas.cuestionario = [{ id: 5, teacher_program_id: 31, tipo: 'diagnostico' }]
    expect(await crear([{ userId: 'ana' }], { sumarSiYaEsta: true })).toEqual({ ok: false, motivo: 'yaAsignada' })
    expect(m.consultas).not.toContain('insertar')
  })
})
