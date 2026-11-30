import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AD3a · Una tarea para varios alumnos solo la ven, la abren, la guardan, la
 * practican y reciben su aviso los de la lista. Cada uso de seguridad se prueba
 * con la tarea del grupo (control), la de varios con el alumno en la lista y la
 * de varios con el alumno FUERA de la lista. Con la marca y la lista vacía,
 * nadie.
 *
 * La base está simulada: las consultas devuelven lo que arma cada test, y
 * `conDestinatarios` agrega la lista que el test dice (su SQL se prueba en
 * lib/destinatarios-server.test.ts).
 */
const m = vi.hoisted(() => ({
  viewer: { id: 'beto' } as { id: string } | null,
  /** La fila de la tarea que devuelve el SELECT de cada ruta. */
  tarea: null as Record<string, unknown> | null,
  /** Las filas que devuelve el SELECT de los avisos del alumno. */
  filasDeAviso: [] as Record<string, unknown>[],
  /** user_id de los que están en la lista, o null si no es para varios. */
  lista: null as string[] | null,
  consultas: [] as string[],
  transacciones: 0,
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    async (partes: TemplateStringsArray) => {
      const texto = partes.join('?').replace(/\s+/g, ' ')
      m.consultas.push(texto)
      if (texto.includes('FROM classroom_assignments a') && (texto.includes('JOIN classroom_members m') || texto.includes('JOIN classrooms c'))) {
        return m.tarea ? [m.tarea] : []
      }
      if (texto.includes('make_interval') && texto.includes('FROM classroom_members m')) return m.filasDeAviso
      return []
    },
    {
      transaction: vi.fn(async () => {
        m.transacciones += 1
        return []
      }),
    },
  )
  return { sql }
})
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => m.viewer) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({
  conDestinatarios: vi.fn(async (filas: Record<string, unknown>[]) =>
    m.lista === null ? filas : filas.map((f) => ({ ...f, para_varios: true, destinatarios: m.lista!.map((u) => ({ user_id: u, invitation_id: null })) })),
  ),
}))

import { GET as abrirTarea } from '@/app/api/student/assignments/[id]/route'
import { POST as guardarResultado } from '@/app/api/quiz/save-result/route'
import { leerEstadoDePracticaExtra } from '@/lib/practica-extra-server'
import { avisosDelAlumno } from '@/lib/avisos-alumno-server'

const FILA = {
  id: 12,
  classroom_id: 4,
  opens_at: null,
  due_at: null,
  max_attempts: null,
  classroom_status: 'open',
  teacher_program_id: 31,
  quiz_id: 5,
  title: 'Práctica de repaso',
  mode: 'practico',
  question_count: 3,
  questions: [],
  selected_topics: [],
  subject_name: 'Física',
  solo_user_id: null,
  solo_invitacion_id: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer = { id: 'beto' }
  m.tarea = { ...FILA }
  m.lista = null
  m.filasDeAviso = []
  m.consultas = []
  m.transacciones = 0
})

const abrir = () => abrirTarea(new Request('http://x'), { params: Promise.resolve({ id: '12' }) })
const guardar = () =>
  guardarResultado(
    new Request('http://x/api/quiz/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'Física',
        mode: 'practico',
        topics: [{ id: 't1', name: 'Fuerza' }],
        totalQuestions: 1,
        correctAnswers: 1,
        ungradedAnswers: 0,
        score: 10,
        assignmentId: 12,
        answers: [],
      }),
    }),
  )

describe('abrir la tarea (GET /api/student/assignments/[id])', () => {
  it('un alumno que no está en la lista: 403 «para otro alumno», sin sacar las preguntas', async () => {
    m.lista = ['ana', 'carla']
    const res = await abrir()
    expect(res.status).toBe(403)
    expect((await res.json()).error).toMatch(/otro alumno/)
  })

  it('con la marca y la lista vacía: nadie la abre', async () => {
    m.lista = []
    expect((await abrir()).status).toBe(403)
  })

  it('un alumno de la lista pasa la visibilidad', async () => {
    m.lista = ['ana', 'beto']
    const res = await abrir()
    expect(res.status).not.toBe(403)
  })

  it('la del grupo (sin lista) la abre cualquiera del grupo', async () => {
    expect((await abrir()).status).not.toBe(403)
  })

  it('quien no es miembro del grupo: 404 (el JOIN no devuelve fila)', async () => {
    m.lista = ['beto']
    m.tarea = null
    expect((await abrir()).status).toBe(404)
  })

  it('sin sesión: 401', async () => {
    m.viewer = null
    expect((await abrir()).status).toBe(401)
  })
})

describe('guardar el resultado (POST /api/quiz/save-result)', () => {
  it('un no destinatario no puede guardar: 403, sin insertar ni abrir transacción', async () => {
    m.lista = ['ana']
    const res = await guardar()
    expect(res.status).toBe(403)
    expect(m.transacciones).toBe(0)
    expect(m.consultas.some((q) => /INSERT/i.test(q))).toBe(false)
  })

  it('con la marca y la lista vacía: nadie guarda', async () => {
    m.lista = []
    expect((await guardar()).status).toBe(403)
    expect(m.transacciones).toBe(0)
  })

  it('un destinatario pasa la visibilidad (no es 403)', async () => {
    m.lista = ['beto']
    expect((await guardar()).status).not.toBe(403)
  })
})

describe('práctica extra de la tarea', () => {
  const estado = async () => {
    m.tarea = { ...FILA, tipo: null, teacher_id: 'docente', teacher_email: null }
    return leerEstadoDePracticaExtra('beto', 12)
  }

  it('un no destinatario no es «del alumno»: noEsTuya, el botón no se ofrece', async () => {
    m.lista = ['ana']
    expect(await estado()).toMatchObject({ disponible: false, motivo: 'noEsTuya' })
  })

  it('con la marca y la lista vacía: nadie (noEsTuya)', async () => {
    m.lista = []
    expect(await estado()).toMatchObject({ disponible: false, motivo: 'noEsTuya' })
  })

  it('un destinatario sí es «del alumno» (el motivo ya no es noEsTuya)', async () => {
    m.lista = ['beto']
    expect(await estado()).not.toMatchObject({ motivo: 'noEsTuya' })
  })

  it('la del grupo (sin lista) tampoco es noEsTuya', async () => {
    m.lista = null
    expect(await estado()).not.toMatchObject({ motivo: 'noEsTuya' })
  })
})

describe('el aviso «Tarea nueva»', () => {
  const ahora = new Date('2026-11-29T15:00:00Z')
  const filaDeAviso = {
    id: 12,
    grupo: 'Física 3.º',
    tarea: 'Práctica de repaso',
    teacher_quiz_id: 5,
    creada: new Date('2026-11-29T10:00:00Z'),
    opens_at: null,
    due_at: null,
    tipo: 'tarea',
    diagnostico_id: null,
    solo_user_id: null,
    solo_invitacion_id: null,
    intentos: 0,
  }

  async function avisos(lista: string[] | null) {
    m.lista = lista
    m.filasDeAviso = [filaDeAviso]
    return (await avisosDelAlumno('beto', { esInvitado: true }, ahora)).avisos.filter((a) => a.tipo === 'tareaNueva')
  }

  it('un no destinatario no recibe el aviso', async () => {
    expect(await avisos(['ana'])).toHaveLength(0)
  })

  it('con la marca y la lista vacía: nadie lo recibe', async () => {
    expect(await avisos([])).toHaveLength(0)
  })

  it('un destinatario sí lo recibe', async () => {
    expect(await avisos(['beto'])).toHaveLength(1)
  })

  it('la del grupo (sin lista) la recibe cualquiera del grupo', async () => {
    expect(await avisos(null)).toHaveLength(1)
  })
})
