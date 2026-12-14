import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * BL1 · Permisos: un id que NO es de quien lo pide.
 *
 * Cada caso llama al handler real de una ruta con el id de algo ajeno (un grupo, una tarea, una materia,
 * un alumno, un intento de otra persona) y con una base simulada que SABE de quién es el recurso: devuelve la
 * fila solo si la consulta trae a la vez el id del recurso y el id de su dueño; si no, vacío. Se exige:
 *   1. la ruta niega (403/404; o 401 si no hay sesión de cuenta) y no devuelve datos;
 *   2. la consulta se hizo CON el id de la persona de la sesión (la pertenencia se pregunta en la base);
 *   3. ninguna escritura salió sin ese id (nada se modifica por tener el id de otro);
 *   4. control positivo: con la sesión del DUEÑO la misma ruta NO niega. Si alguien saca el filtro por dueño,
 *      la consulta ya no lleva el id del dueño, la base simulada responde vacío y este control falla.
 * No toca ninguna base real. La tabla completa de rutas está en docs/seguridad/permisos-2026-12-10.md.
 */

// Cada caso importa la ruta real (módulos pesados): con la máquina cargada la primera vez tarda.
vi.setConfig({ testTimeout: 60_000 })

const { sesion, consultas, RECURSOS, DUEÑOS, base } = vi.hoisted(() => ({
  base: { autorizado: false },
  RECURSOS: ['987654', 'otra-persona-id', '8'],
  DUEÑOS: ['docente-dueña', 'alumno-dueño'],
  sesion: { actual: null as null | { id: string; email: string; isGuest: boolean; role: string } },
  consultas: [] as { texto: string; valores: unknown[] }[],
}))

vi.mock('@/lib/db', () => {
  /** Una fila con valores «de recurso sano» para las columnas que las rutas comparan; el resto, 1. */
  const sano: Record<string, unknown> = { role: 'DOCENTE', status: 'active', classroom_status: 'active', user_id: 'otra-persona-id', teacher_id: 'docente-dueña', solo_user_id: null, solo_invitacion_id: null, opens_at: null, due_at: null, max_attempts: null, attempts_used: 0 }
  const fila = new Proxy({}, {
    get: (_o, clave) => (typeof clave === 'symbol' || clave === 'then' ? undefined : clave in sano ? sano[clave] : 1),
  })
  /**
   * La base simulada sabe de quién es el recurso ajeno: una consulta que lleva el id de su DUEÑO ve la fila
   * (si no es sobre `users`); una que solo lleva el id del recurso no ve nada hasta que una consulta del
   * dueño haya mostrado el recurso (después, sus hijos —tareas, miembros— sí se ven por el id del padre).
   */
  const filasSegunDueño = (valores: unknown[], texto: string): unknown[] => {
    const textos = valores.map(String)
    if (texto.includes('FROM users')) return textos.some((t) => t.startsWith('alumno-')) ? [{ role: 'ALUMNO' }] : [fila]
    if (DUEÑOS.some((d) => textos.includes(d))) {
      base.autorizado = true
      return [fila]
    }
    return base.autorizado && RECURSOS.some((r) => textos.includes(r)) ? [fila] : []
  }
  const registrar = async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    consultas.push({ texto, valores })
    // Sondas de migración: «la columna existe».
    if (texto.includes('information_schema')) return [{ existe: 1 }]
    if (texto.includes('to_regclass')) return [{ tabla: 'existe' }]
    return filasSegunDueño(valores, texto)
  }
  const sql = Object.assign(registrar, {
    query: async (texto: string, valores: unknown[] = []) => {
      consultas.push({ texto: texto.replace(/\s+/g, ' ').trim(), valores })
      return filasSegunDueño(valores, texto)
    },
    transaction: async (lista: unknown[]) => lista.map(() => [{ score: 6, passed: true }]),
  })
  return { sql }
})
vi.mock('@/lib/auth-session', () => {
  const docente = async () => (sesion.actual && !sesion.actual.isGuest && sesion.actual.role === 'DOCENTE' ? sesion.actual : null)
  const viewer = async () => sesion.actual
  return { getViewer: viewer, getTeacherViewer: docente, getAdminViewer: async () => null, getSession: async () => null, requireTeacher: docente }
})
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureAiSchemaFailure: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: async () => ({ ok: false, response: new Response('{}', { status: 429 }) }) }))

const DOCENTE = { id: 'docente-A', email: 'a@ejemplo.test', isGuest: false, role: 'DOCENTE' }
const DUEÑO_DOCENTE = { id: 'docente-dueña', email: 'd@ejemplo.test', isGuest: false, role: 'DOCENTE' }
const DUEÑO_ALUMNO = { id: 'alumno-dueño', email: 'ad@ejemplo.test', isGuest: false, role: 'ALUMNO' }
const ALUMNO = { id: 'alumno-A', email: 'al@ejemplo.test', isGuest: false, role: 'ALUMNO' }

interface Caso {
  ruta: string
  metodo: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  params?: Record<string, string>
  body?: unknown
  query?: string
  quien: 'docente' | 'alumno'
  /** La ruta devuelve una lista acotada a lo propio: con un id ajeno responde 200 SIN datos (vacío). */
  vacia?: true
}

const AJENO = '987654'
const AJENO_TEXTO = 'otra-persona-id'

const CASOS: Caso[] = [
  // ── Docente pidiendo cosas de OTRA docente ──
  { ruta: 'teacher/classrooms/[id]', metodo: 'PATCH', params: { id: AJENO }, body: { name: 'Nuevo nombre' }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]', metodo: 'DELETE', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/members', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/members', metodo: 'POST', params: { id: AJENO }, body: { sourceClassroomId: 1 }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/members/[memberId]', metodo: 'DELETE', params: { id: AJENO, memberId: '5' }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/assignments', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/assignments', metodo: 'POST', params: { id: AJENO }, body: { teacherQuizId: 3 }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/assignments/[assignmentId]', metodo: 'GET', params: { id: AJENO, assignmentId: '4' }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/assignments/[assignmentId]', metodo: 'PATCH', params: { id: AJENO, assignmentId: '4' }, body: { maxAttempts: 3 }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/assignments/[assignmentId]', metodo: 'DELETE', params: { id: AJENO, assignmentId: '4' }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/assignments/[assignmentId]/en-vivo', metodo: 'GET', params: { id: AJENO, assignmentId: '4' }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/report', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/destinatarios', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/practica-invitados', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/practica-invitados', metodo: 'PATCH', params: { id: AJENO }, body: { activa: false }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/practica-temas', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/practica-temas', metodo: 'PATCH', params: { id: AJENO }, body: { temas: [] }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/students/[userId]', metodo: 'GET', params: { id: AJENO, userId: AJENO_TEXTO }, quien: 'docente' },
  { ruta: 'teacher/classrooms/[id]/students/[userId]', metodo: 'PATCH', params: { id: AJENO, userId: AJENO_TEXTO }, body: { misconceptionId: 2, superado: true }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]', metodo: 'PATCH', params: { id: AJENO }, body: { title: 'x' }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]', metodo: 'DELETE', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]', metodo: 'POST', params: { id: AJENO }, body: { action: 'duplicate' }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]/duplicar', metodo: 'POST', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]/impact', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]/valoraciones', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]/valoraciones', metodo: 'PUT', params: { id: AJENO }, body: { indice: 0, valor: 1 }, quien: 'docente' },
  { ruta: 'teacher/quizzes/[id]/valoraciones', metodo: 'DELETE', params: { id: AJENO }, query: 'indice=0', quien: 'docente' },
  { ruta: 'teacher/programs/[id]', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/programs/[id]', metodo: 'DELETE', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/programs/[id]/area', metodo: 'PATCH', params: { id: AJENO }, body: { area: 'matematica' }, quien: 'docente' },
  { ruta: 'teacher/alumnos/[userId]', metodo: 'GET', params: { userId: AJENO_TEXTO }, quien: 'docente' },
  { ruta: 'teacher/alumnos/[userId]', metodo: 'DELETE', params: { userId: AJENO_TEXTO }, quien: 'docente' },
  { ruta: 'teacher/alumnos/[userId]/volver', metodo: 'POST', params: { userId: AJENO_TEXTO }, quien: 'docente' },
  { ruta: 'teacher/alumnos/[userId]/informes', metodo: 'GET', params: { userId: AJENO_TEXTO }, quien: 'docente', vacia: true },
  { ruta: 'teacher/alumnos/[userId]/informes', metodo: 'POST', params: { userId: AJENO_TEXTO }, body: { proximosPasos: 'Repasar' }, quien: 'docente' },
  { ruta: 'teacher/alumnos/invitaciones/[id]', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/alumnos/invitaciones/[id]', metodo: 'DELETE', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/banco/guardadas/[id]', metodo: 'DELETE', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/informes/[id]', metodo: 'DELETE', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/correcciones/[answerId]/confirmar', metodo: 'POST', params: { answerId: AJENO }, body: { nota: 5, comentario: 'x' }, quien: 'docente' },
  { ruta: 'teacher/correcciones/cortas', metodo: 'POST', body: { respuestaId: Number(AJENO), valoracion: 'bien', nota: 'x' }, quien: 'docente' },
  { ruta: 'teacher/diagnosticos/[id]/aprobar', metodo: 'POST', params: { id: AJENO }, body: { quizId: 3 }, quien: 'docente' },
  { ruta: 'teacher/diagnosticos/[id]/cerrar', metodo: 'POST', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/diagnosticos/impreso/[quizId]', metodo: 'GET', params: { quizId: AJENO }, query: 'alumno=' + AJENO_TEXTO, quien: 'docente' },
  { ruta: 'teacher/grupos/[id]/diagnosticos', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/grupos/[id]/importar', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/grupos/[id]/reportes', metodo: 'GET', params: { id: AJENO }, quien: 'docente' },
  { ruta: 'teacher/grupos/[id]/reparto/[repartoId]', metodo: 'GET', params: { id: AJENO, repartoId: '8' }, quien: 'docente' },
  { ruta: 'teacher/grupos/[id]/reparto/[repartoId]/deshacer', metodo: 'POST', params: { id: AJENO, repartoId: '8' }, quien: 'docente' },
  // ── Alumno de «Me preparo solo» pidiendo la materia de otro ──
  { ruta: 'autodidacta/[id]', metodo: 'GET', params: { id: AJENO }, quien: 'alumno' },
  { ruta: 'autodidacta/[id]', metodo: 'PATCH', params: { id: AJENO }, body: { nombre: 'Otro nombre' }, quien: 'alumno' },
  // «archivar» (BK3) tiene su propio test en app/api/autodidacta/[id]/route.test.ts.
  // ── Alumno pidiendo lo de otro alumno ──
  { ruta: 'quiz/attempt/[id]', metodo: 'GET', params: { id: AJENO }, quien: 'alumno' },
  { ruta: 'student/assignments/[id]', metodo: 'GET', params: { id: AJENO }, quien: 'alumno' },
  { ruta: 'student/diagnosticos/[id]/resultado', metodo: 'GET', params: { id: AJENO }, quien: 'alumno' },
]

function pedido(c: Caso): Request {
  const url = `http://localhost:3000/api/${c.ruta}${c.query ? `?${c.query}` : ''}`
  return new Request(url, {
    method: c.metodo,
    ...(c.body !== undefined ? { body: JSON.stringify(c.body), headers: { 'Content-Type': 'application/json' } } : {}),
  })
}

async function llamar(c: Caso): Promise<Response> {
  const modulo = await import(/* @vite-ignore */ `@/app/api/${c.ruta}/route`)
  const manejador = modulo[c.metodo] as (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>
  expect(typeof manejador, `${c.metodo} ${c.ruta} existe`).toBe('function')
  return manejador(pedido(c), { params: Promise.resolve(c.params ?? {}) })
}

const ESCRIBE = /^(INSERT|UPDATE|DELETE)\b/i

beforeEach(() => {
  consultas.length = 0
  base.autorizado = false
})

describe('BL1 · un id ajeno no da acceso ni modifica nada', () => {
  for (const c of CASOS) {
    const yo = c.quien === 'docente' ? DOCENTE : ALUMNO
    it(`${c.metodo} /api/${c.ruta}: ${JSON.stringify(c.params ?? {})} de otra persona`, async () => {
      sesion.actual = yo
      const res = await llamar(c)
      if (c.vacia) {
        expect(res.status).toBe(200)
        const cuerpo = (await res.json()) as { links?: unknown[]; examen?: unknown }
        expect(cuerpo.links ?? []).toEqual([])
        expect(cuerpo.examen ?? null).toBeNull()
      } else {
        expect([403, 404], `estado ${res.status}`).toContain(res.status)
      }
      // La pertenencia se preguntó en la base, con el id de la sesión.
      expect(consultas.some((q) => q.valores.includes(yo.id)), 'alguna consulta lleva el id de la sesión').toBe(true)
      // Ninguna escritura sin el id de la sesión.
      for (const q of consultas.filter((x) => ESCRIBE.test(x.texto))) {
        expect(q.valores.includes(yo.id), `escritura sin dueño: ${q.texto.slice(0, 80)}`).toBe(true)
      }
    })
  }
})

describe('BL1 · control positivo: con la sesión del dueño la ruta no niega', () => {
  for (const c of CASOS) {
    const dueño = c.quien === 'docente' ? DUEÑO_DOCENTE : DUEÑO_ALUMNO
    it(`${c.metodo} /api/${c.ruta}: el dueño sí entra`, async () => {
      sesion.actual = dueño
      const res = await llamar(c)
      expect([401, 403, 404], `estado ${res.status}: la ruta niega al dueño`).not.toContain(res.status)
      expect(consultas.some((q) => q.valores.includes(dueño.id)), 'la consulta lleva el id del dueño').toBe(true)
    })
  }
})

describe('BL1 · sin cuenta o con otro rol, las rutas con id ni miran la base', () => {
  const CON_ID = CASOS.filter((c) => c.quien === 'docente')

  for (const c of CON_ID) {
    it(`${c.metodo} /api/${c.ruta}: un alumno no entra`, async () => {
      sesion.actual = ALUMNO
      const res = await llamar(c)
      expect([401, 403]).toContain(res.status)
      expect(consultas.filter((x) => ESCRIBE.test(x.texto))).toEqual([])
    })
  }

  for (const c of CASOS.filter((x) => x.quien === 'alumno')) {
    it(`${c.metodo} /api/${c.ruta}: un invitado no entra a una materia ni a un intento ajenos`, async () => {
      sesion.actual = { id: 'invitado-1', email: '', isGuest: true, role: 'ALUMNO' }
      const res = await llamar(c)
      expect([401, 403, 404]).toContain(res.status)
      expect(consultas.filter((x) => ESCRIBE.test(x.texto))).toEqual([])
    })
  }

  it('sin sesión, una ruta con id responde 401/403 y no escribe', async () => {
    sesion.actual = null
    for (const c of CASOS) {
      const res = await llamar(c)
      expect([401, 403], `${c.metodo} ${c.ruta}`).toContain(res.status)
    }
    expect(consultas.filter((x) => ESCRIBE.test(x.texto))).toEqual([])
  })
})
