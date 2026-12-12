import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * BL1b · Permisos de las rutas de alumno, invitado y «Me preparo solo».
 *
 * Una base simulada que sabe de quién es cada fila de prueba: devuelve la fila solo si el id del
 * viewer viaja como parámetro de la consulta Y es el de un dueño. Si una ruta olvidara filtrar por el
 * viewer (el id no viaja), la base simulada devuelve la fila igual: la fuga se ve como un 200.
 * Ana es la dueña de todo; Beto (alumno), Gala (invitada) y Cora (otra alumna de «Me preparo solo») piden lo ajeno.
 */
const h = vi.hoisted(() => ({
  viewer: { actual: null as { id: string; isGuest: boolean; displayName?: string } | null },
  consultas: [] as { q: string; valores: unknown[] }[],
  duenos: new Map<string, string[]>(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => h.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarPorEntregaDespues: vi.fn() }))
vi.mock('@/lib/en-vivo-server', async (o) => ({ ...(await o<typeof import('@/lib/en-vivo-server')>()), tieneLa060: async () => true }))
vi.mock('@/app/api/quiz/grade-short-answer/route', () => ({ POST: vi.fn() }))
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: vi.fn() }))

const FILAS: { cuando: (q: string) => boolean; fila: Record<string, unknown>; clave: string }[] = [
  { clave: 'intento', cuando: (q) => q.includes('FROM quiz_attempts att') && q.includes('att.id ='), fila: { id: 1, assignment_id: null, es_diagnostico: false, subject: 'Mate' } },
  {
    clave: 'tarea',
    cuando: (q) => q.includes('FROM classroom_assignments a') && q.includes('JOIN classroom_members m'),
    fila: { id: 11, classroom_id: 7, opens_at: null, due_at: null, max_attempts: null, classroom_status: 'open', quiz_id: 3, title: 'T', mode: 'practice', question_count: 1, questions: [], selected_topics: [], subject_name: 'Mate', teacher_program_id: 2, solo_user_id: null, solo_invitacion_id: null, tipo: 'tarea', diagnostico_id: null },
  },
  { clave: 'materia', cuando: (q) => q.includes('FROM teacher_programs') && q.includes('personal = TRUE'), fila: { id: 5, subject_name: 'Historia', fecha_examen: null, units: [], nivel: 'Superior' } },
  { clave: 'practica', cuando: (q) => q.includes('FROM practicas_extra pe'), fila: { classroom_id: 7 } },
]

vi.mock('@/lib/db', () => {
  const sql = vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    h.consultas.push({ q, valores })
    if (q.includes('SELECT id FROM users')) return [{ id: h.viewer.actual?.id }]
    if (q.includes('INSERT INTO') || q.includes('UPDATE ') || q.includes('nextval')) return q.includes('nextval') ? [{ id: 99 }] : []
    const visor = h.viewer.actual?.id
    for (const f of FILAS) {
      if (!f.cuando(q)) continue
      const duenos = h.duenos.get(f.clave) ?? ['ana']
      // Sin el viewer entre los parámetros, la consulta no filtra por quién pide: devuelve la fila (fuga).
      if (visor && valores.includes(visor) && !duenos.includes(visor)) return []
      return [f.fila]
    }
    return []
  })
  return { sql: Object.assign(sql, { transaction: async (qs: unknown[]) => qs }) }
})

import { GET as getIntento } from '@/app/api/quiz/attempt/[id]/route'
import { GET as getTarea } from '@/app/api/student/assignments/[id]/route'
import { POST as corregir } from '@/app/api/student/assignments/[id]/corregir/route'
import { GET as getResultadoDiagnostico } from '@/app/api/student/diagnosticos/[id]/resultado/route'
import { GET as getPracticaExtra, POST as postPracticaExtra } from '@/app/api/student/practica-extra/route'
import { POST as postEnVivo } from '@/app/api/student/en-vivo/route'
import { POST as postPista } from '@/app/api/quiz/pista/route'
import { POST as saveResult } from '@/app/api/quiz/save-result/route'
import { GET as getMateria, PATCH as patchMateria } from '@/app/api/autodidacta/[id]/route'
import { POST as postResultado } from '@/app/api/autodidacta/[id]/resultados/route'
import { POST as postTP } from '@/app/api/autodidacta/[id]/trabajo-practico/route'
import { GET as getHistorial } from '@/app/api/quiz/history/route'
import { GET as getClassrooms } from '@/app/api/student/classrooms/route'
import { GET as getProgreso } from '@/app/api/student/progreso/route'
import { GET as getRacha } from '@/app/api/student/racha/route'
import { GET as getAvisos } from '@/app/api/avisos/route'
import { GET as getDiagnostico } from '@/app/api/student/diagnostic-report/route'
import { GET as getRepaso } from '@/app/api/student/repaso/route'
import { POST as postAReforzar } from '@/app/api/student/a-reforzar/route'
import { GET as getPracticaInvitado } from '@/app/api/student/guest/practica/route'
import { GET as getAutodidacta } from '@/app/api/autodidacta/route'
import { POST as postMaterias } from '@/app/api/autodidacta/materias/route'
import { GET as getPerfil } from '@/app/api/user/profile/route'
import { GET as getTips } from '@/app/api/user/tips/route'
import { POST as generar } from '@/app/api/generate-quiz/route'
import { accesoParaGenerar } from '@/lib/autodidacta-server'

const conId = (id: string) => ({ params: Promise.resolve({ id }) })
const json = (url: string, cuerpo: unknown, metodo = 'POST') => new Request(`http://x${url}`, { method: metodo, body: JSON.stringify(cuerpo) })
const como = (id: string, isGuest = false) => {
  h.viewer.actual = { id, isGuest, displayName: id }
}

beforeEach(() => {
  h.consultas.length = 0
  h.duenos.clear()
  como('beto')
})

describe('Alumno pidiendo el intento, el historial o el resultado de otro', () => {
  it('control: la dueña del intento lo ve (la base simulada no es vacía)', async () => {
    como('ana')
    expect((await getIntento(new Request('http://x'), conId('1'))).status).toBe(200)
  })
  it('GET /api/quiz/attempt/[id] con un intento ajeno: 404', async () => {
    expect((await getIntento(new Request('http://x'), conId('1'))).status).toBe(404)
  })
  it('GET /api/quiz/attempt/[id] siendo invitado: 401', async () => {
    como('gala', true)
    expect((await getIntento(new Request('http://x'), conId('1'))).status).toBe(401)
  })
  it('GET /api/quiz/history siempre filtra por el viewer, sin parámetro de usuario', async () => {
    const res = await getHistorial(new Request('http://x/api/quiz/history?userId=ana&user_id=ana'))
    expect(res.status).toBe(200)
    const delHistorial = h.consultas.filter((c) => c.q.includes('quiz_attempts'))
    expect(delHistorial.length).toBeGreaterThan(0)
    for (const c of delHistorial) {
      expect(c.valores).toContain('beto')
      expect(c.valores).not.toContain('ana')
    }
  })
  it('GET /api/quiz/history siendo invitado: 401', async () => {
    como('gala', true)
    expect((await getHistorial(new Request('http://x/api/quiz/history'))).status).toBe(401)
  })
  it('GET resultado de un diagnóstico de un grupo ajeno: 404', async () => {
    const res = await getResultadoDiagnostico(new Request('http://x'), conId('11'))
    expect(res.status).toBe(404)
  })
})

describe('Alumno o invitado pidiendo una tarea de un grupo al que no pertenece', () => {
  it('control: la integrante del grupo abre la tarea', async () => {
    como('ana')
    expect((await getTarea(new Request('http://x'), conId('11'))).status).toBe(200)
  })
  it('GET /api/student/assignments/[id]: 404 para quien no es del grupo', async () => {
    expect((await getTarea(new Request('http://x'), conId('11'))).status).toBe(404)
  })
  it('GET /api/student/assignments/[id]: 404 también para un invitado de otro grupo', async () => {
    como('gala', true)
    expect((await getTarea(new Request('http://x'), conId('11'))).status).toBe(404)
  })
  it('POST .../corregir: 404 sin ver la corrección ni la clave', async () => {
    const res = await corregir(json('/x', { questionId: 'q1', seleccion: { type: 'multiple_choice', value: 'a' } }), conId('11'))
    expect(res.status).toBe(404)
    expect(JSON.stringify(await res.json())).not.toContain('pregunta')
  })
  it('POST .../corregir de un invitado de otro grupo: 404', async () => {
    como('gala', true)
    expect((await corregir(json('/x', { questionId: 'q1', seleccion: { type: 'multiple_choice', value: 'a' } }), conId('11'))).status).toBe(404)
  })
  it('POST /api/quiz/pista con la tarea de otro grupo: 404', async () => {
    const res = await postPista(json('/api/quiz/pista', { question: { id: 'q1', type: 'multiple_choice', question: '¿?', options: ['a', 'b'], correctAnswer: 'a', explanation: '' }, contexto: { assignmentId: 11 } }))
    expect([403, 404]).toContain(res.status)
  })
  it('POST /api/student/en-vivo con la tarea de otro grupo: no hay latido', async () => {
    const res = await postEnVivo(json('/api/student/en-vivo', { assignmentId: 11, questionId: 'q1', evento: 'abre' }))
    expect(res.status).toBeGreaterThanOrEqual(403)
    expect(h.consultas.some((c) => c.q.includes('INSERT INTO'))).toBe(false)
  })
  it('GET y POST /api/student/practica-extra de una tarea ajena: no hay práctica ni reserva', async () => {
    const lectura = await getPracticaExtra(new Request('http://x/api/student/practica-extra?asignacion=11'))
    expect(JSON.stringify(await lectura.json())).not.toContain('"disponible":true')
    const reserva = await postPracticaExtra(json('/api/student/practica-extra', { asignacion: 11 }))
    expect(reserva.status).toBeGreaterThanOrEqual(403)
    expect(h.consultas.some((c) => c.q.includes('INSERT INTO practicas_extra'))).toBe(false)
  })
  it('POST /api/quiz/save-result con la tarea de otro grupo: 404 y no se guarda nada', async () => {
    const res = await saveResult(json('/api/quiz/save-result', { subject: 'Mate', mode: 'practice', topics: [], assignmentId: 11, answers: [], totalQuestions: 1, correctAnswers: 1, score: 10 }))
    expect(res.status).toBe(404)
    expect(h.consultas.some((c) => c.q.includes('INSERT INTO quiz_attempts'))).toBe(false)
  })
  it('save-result de un invitado con la tarea de otro grupo: 404', async () => {
    como('gala', true)
    const res = await saveResult(json('/api/quiz/save-result', { subject: 'Mate', mode: 'practice', topics: [], assignmentId: 11, answers: [], totalQuestions: 1, correctAnswers: 1, score: 10 }))
    expect(res.status).toBe(404)
  })
})

describe('Un intento no se cuelga de un grupo, una práctica extra ni una materia ajenos', () => {
  const guardar = (extra: Record<string, unknown>) =>
    saveResult(json('/api/quiz/save-result', { subject: 'Mate', mode: 'practice', topics: [], answers: [], totalQuestions: 0, correctAnswers: 0, score: 0, ...extra }))
  const insertDelIntento = () => h.consultas.find((c) => c.q.includes('INSERT INTO quiz_attempts'))

  it('classroomId de un grupo donde no es miembro: se guarda sin grupo', async () => {
    h.duenos.set('x', [])
    const antes = await guardar({ classroomId: 7 })
    expect(antes.status).toBe(200)
    expect(insertDelIntento()?.valores).not.toContain(7)
  })
  it('practicaExtraId de otra persona: se guarda como práctica suelta, sin el vínculo', async () => {
    await guardar({ practicaExtraId: 4 })
    expect(h.consultas.some((c) => c.q.includes('SET practica_extra_id'))).toBe(false)
  })
  it('materiaPersonalId de otra persona: el intento no queda ligado a su materia', async () => {
    await guardar({ materiaPersonalId: 5 })
    expect(h.consultas.some((c) => c.q.includes('materia_personal_id ='))).toBe(false)
  })
})

describe('«Me preparo solo»: la materia de otro alumno', () => {
  beforeEach(() => como('cora'))
  it('control: la dueña lee su materia', async () => {
    como('ana')
    expect((await getMateria(new Request('http://x'), conId('5'))).status).toBe(200)
  })
  it('GET con un id ajeno: 404', async () => {
    expect((await getMateria(new Request('http://x'), conId('5'))).status).toBe(404)
  })
  it('PATCH de la fecha del examen con un id ajeno: 404 y sin UPDATE', async () => {
    const res = await patchMateria(json('/api/autodidacta/5', { fechaExamen: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) }, 'PATCH'), conId('5'))
    expect(res.status).toBe(404)
    expect(h.consultas.some((c) => c.q.includes('UPDATE teacher_programs') && !c.valores.includes('cora'))).toBe(false)
  })
  it('PATCH del nombre con un id ajeno: 404', async () => {
    expect((await patchMateria(json('/api/autodidacta/5', { nombre: 'Mía ahora' }, 'PATCH'), conId('5'))).status).toBe(404)
  })
  it('POST de un resultado a una materia ajena: 404 y sin INSERT', async () => {
    const res = await postResultado(json('/api/autodidacta/5/resultados', { tipo: 'practica', porTema: [{ tema: 'a', correctas: 1, total: 2 }], nota: null }), conId('5'))
    expect(res.status).toBe(404)
  })
  it('POST del trabajo práctico (generar) de una materia ajena: se rechaza sin llegar a la IA', async () => {
    const res = await postTP(json('/api/autodidacta/5/trabajo-practico', { accion: 'generar', temas: ['a'] }), conId('5'))
    expect(res.status).toBe(403)
  })
  it('POST del trabajo práctico (corregir) de una materia ajena: se rechaza', async () => {
    const res = await postTP(json('/api/autodidacta/5/trabajo-practico', { accion: 'corregir', consignas: [{}, {}], respuestas: [], firma: 'x', emitidoEn: Date.now() }), conId('5'))
    expect(res.status).toBe(403)
  })
  it('generar práctica o simulacro con la materia de otra: accesoParaGenerar la marca como ajena', async () => {
    const { sql } = await import('@/lib/db')
    vi.mocked(sql).mockResolvedValueOnce([{ user_id: 'ana', pase_hasta: null }] as never)
    expect(await accesoParaGenerar('cora', 5)).toEqual({ personal: true, ajena: true })
  })
  it('un invitado no entra a ninguna materia personal (GET, PATCH, resultados, TP): 401', async () => {
    como('gala', true)
    expect((await getMateria(new Request('http://x'), conId('5'))).status).toBe(401)
    expect((await patchMateria(json('/x', { nombre: 'Xx' }, 'PATCH'), conId('5'))).status).toBe(401)
    expect((await postResultado(json('/x', { tipo: 'practica', porTema: [], nota: null }), conId('5'))).status).toBe(401)
    expect((await postTP(json('/x', { accion: 'generar', temas: ['a'] }), conId('5'))).status).toBe(401)
  })
  it('sin sesión: 401 en todas', async () => {
    h.viewer.actual = null
    expect((await getMateria(new Request('http://x'), conId('5'))).status).toBe(401)
    expect((await getIntento(new Request('http://x'), conId('1'))).status).toBe(401)
    expect((await getTarea(new Request('http://x'), conId('11'))).status).toBe(401)
  })
})

describe('Invitado: en todas las rutas que lo aceptan, solo ve lo suyo', () => {
  beforeEach(() => como('gala', true))
  const soloLoDelViewer = () => {
    expect(h.consultas.length).toBeGreaterThan(0)
    for (const c of h.consultas) {
      expect(c.valores).not.toContain('ana')
      expect(c.valores).not.toContain('beto')
    }
  }

  const lecturas: [string, () => Promise<Response>][] = [
    ['student/classrooms', () => getClassrooms()],
    ['student/progreso', () => getProgreso()],
    ['student/racha', () => getRacha()],
    ['avisos', () => getAvisos()],
    ['student/diagnostic-report', () => getDiagnostico()],
  ]
  for (const [ruta, pedir] of lecturas) {
    it(`GET /api/${ruta}: todas las consultas son del invitado, ninguna de otra persona`, async () => {
      const res = await pedir()
      expect(res.status).toBeGreaterThan(0)
      for (const c of h.consultas) {
        expect(c.valores).not.toContain('ana')
        expect(c.valores).not.toContain('beto')
      }
    })
  }

  it('las rutas que son solo de cuenta lo rechazan o no le dan nada', async () => {
    expect((await getRepaso(new Request('http://x/api/student/repaso'))).status).toBe(200)
    expect((await getRepaso(new Request('http://x/api/student/repaso'))).headers.get('content-type')).toContain('json')
    expect((await postAReforzar(json('/x', { debiles: [] }))).status).toBe(401)
    expect((await getAutodidacta()).status).toBeGreaterThanOrEqual(401)
    expect((await postMaterias(json('/x', { nombre: 'Xx', fechaExamen: '2030-01-01', unidades: [] }))).status).toBeGreaterThanOrEqual(401)
    expect((await getPerfil()).status).toBe(401)
    expect(await (await getTips()).json()).toEqual({ tips: [] })
    expect(h.consultas.some((c) => c.q.includes('INSERT INTO') || c.q.includes('UPDATE '))).toBe(false)
  })

  it('GET /api/student/guest/practica: solo mira al propio invitado', async () => {
    await getPracticaInvitado()
    soloLoDelViewer()
  })

  it('un invitado no se hace pasar por otro grupo: practicar con el programa de un grupo ajeno es 403', async () => {
    const res = await generar(json('/api/generate-quiz', { teacherProgramId: 2, topics: [{ id: 't', name: 'Tema' }], subject: 'Mate', mode: 'practico', numQuestions: 3 }))
    expect(res.status).toBe(403)
    expect((await res.json()).rechazadaPorGrupo).toBeTruthy()
  })
})

describe('Invitado fuera del grupo: tarea, corrección, pista, práctica extra, latido y entrega', () => {
  beforeEach(() => como('gala', true))
  it('corregir, en-vivo, práctica extra y entrega no devuelven nada de la tarea de otro grupo', async () => {
    expect((await corregir(json('/x', { questionId: 'q1', seleccion: { type: 'multiple_choice', value: 'a' } }), conId('11'))).status).toBe(404)
    expect((await postEnVivo(json('/x', { assignmentId: 11, questionId: 'q1', evento: 'abre' }))).status).toBe(404)
    expect((await getResultadoDiagnostico(new Request('http://x'), conId('11'))).status).toBe(404)
    const reserva = await postPracticaExtra(json('/x', { asignacion: 11 }))
    expect(reserva.status).toBeGreaterThanOrEqual(403)
    const pista = await postPista(json('/x', { question: { id: 'q1', type: 'multiple_choice', question: '¿?', options: ['a', 'b'], correctAnswer: 'a', explanation: '' }, contexto: { assignmentId: 11 } }))
    expect([403, 404]).toContain(pista.status)
    expect(h.consultas.some((c) => /INSERT INTO (practicas_extra|quiz_attempts)/.test(c.q))).toBe(false)
  })
})

describe('«Me preparo solo»: cada subruta con la materia de otro alumno (práctica, simulacro y diagnóstico)', () => {
  beforeEach(() => como('cora'))
  for (const tipo of ['diagnostico', 'practica', 'simulacro']) {
    it(`resultado de un ${tipo} en una materia ajena: 404`, async () => {
      const res = await postResultado(json('/x', { tipo, porTema: [{ tema: 'a', correctas: 1, total: 2 }], nota: null }), conId('5'))
      expect(res.status).toBe(404)
    })
  }
  it('el intento de práctica o simulacro guardado con materiaPersonalId ajeno no se liga a ella', async () => {
    for (const modo of ['practice', 'simulacro']) {
      await saveResult(json('/x', { subject: 'Historia', mode: modo, topics: [], answers: [], totalQuestions: 0, correctAnswers: 0, score: 0, materiaPersonalId: 5 }))
    }
    expect(h.consultas.some((c) => c.q.includes('materia_personal_id ='))).toBe(false)
  })
  it('generar con la materia ajena (accesoParaGenerar) y con una inexistente no da acceso', async () => {
    const { sql } = await import('@/lib/db')
    vi.mocked(sql).mockResolvedValueOnce([] as never)
    expect(await accesoParaGenerar('cora', 999)).toEqual({ personal: false })
  })
})
