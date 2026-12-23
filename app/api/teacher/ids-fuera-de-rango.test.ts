import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS298 · Un id que no entra en un int4 de Postgres (más de 2.147.483.647) no puede existir: la ruta tiene que
 * cortarlo con 400 o 404 antes de ir a la base. Antes llegaba a la consulta y volvía como 500
 * («value … is out of range for type integer»). La base simulada falla igual que Postgres y anota los parámetros.
 */
const { getTeacherViewer, parametros } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  parametros: [] as unknown[],
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...params: unknown[]) => {
    parametros.push(...params.flat())
    const texto = strings.join('?')
    // Las válvulas de las migraciones, abiertas: el test mira lo que pasa DESPUÉS de ellas.
    if (texto.includes('to_regclass')) return Promise.resolve([{ tabla: 'existe' }])
    if (texto.includes('information_schema')) return Promise.resolve([{ columna: true, existe: true, tabla: true }])
    if (params.flat().some((p) => typeof p === 'number' && p > 2_147_483_647)) {
      return Promise.reject(Object.assign(new Error('value is out of range for type integer'), { code: '22003' }))
    }
    return Promise.resolve([])
  },
}))

const GRANDE = 99_999_999_999
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) })
const json = (metodo: string, cuerpo: unknown, url = 'http://x/') => new Request(url, { method: metodo, ...(metodo === 'GET' || cuerpo === null ? {} : { body: JSON.stringify(cuerpo) }) })
const buena = { type: 'multiple_choice', question: '¿Cuál es par?', options: ['3', '8'], correctAnswer: 1, explanation: 'x' }

interface Caso {
  nombre: string
  ruta: string
  metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  pedido: () => Request
  params?: Record<string, string>
  /** Estados admitidos: la ruta corta con uno de éstos (nunca 500). */
  estados: number[]
}

const casos: Caso[] = [
  { nombre: 'banco guardadas [id] PATCH', ruta: './banco/guardadas/[id]/route', metodo: 'PATCH', pedido: () => json('PATCH', { enunciado: 'x' }), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'banco guardadas [id] DELETE', ruta: './banco/guardadas/[id]/route', metodo: 'DELETE', pedido: () => json('DELETE', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'banco guardadas POST quizId', ruta: './banco/guardadas/route', metodo: 'POST', pedido: () => json('POST', { pregunta: buena, quizId: GRANDE }), estados: [400] },
  { nombre: 'banco guardadas POST materiaId', ruta: './banco/guardadas/route', metodo: 'POST', pedido: () => json('POST', { pregunta: buena, materiaId: GRANDE }), estados: [400] },
  { nombre: 'banco GET materia', ruta: './banco/route', metodo: 'GET', pedido: () => new Request(`http://x/?materia=${GRANDE}`), estados: [200, 400] },
  { nombre: 'examen viejo aceptar materiaId', ruta: './banco/examen-viejo/aceptar/route', metodo: 'POST', pedido: () => json('POST', { materiaId: GRANDE, preguntas: [{ type: 'multiple_choice', question: 'q' }] }), estados: [400] },
  {
    nombre: 'examen viejo leer materiaId',
    ruta: './banco/examen-viejo/leer/route',
    metodo: 'POST',
    pedido: () => {
      const f = new FormData()
      f.set('archivo', new File(['%PDF-1.4'], 'examen.pdf', { type: 'application/pdf' }))
      f.set('materiaId', String(GRANDE))
      return new Request('http://x/', { method: 'POST', body: f })
    },
    estados: [400],
  },
  { nombre: 'reparto GET diagnosticoId', ruta: './grupos/[id]/reparto/route', metodo: 'GET', pedido: () => new Request(`http://x/?diagnosticoId=${GRANDE}`), params: { id: '1' }, estados: [400] },
  { nombre: 'reparto GET grupo', ruta: './grupos/[id]/reparto/route', metodo: 'GET', pedido: () => new Request('http://x/?diagnosticoId=1'), params: { id: String(GRANDE) }, estados: [400] },
  { nombre: 'reparto POST diagnosticoId', ruta: './grupos/[id]/reparto/route', metodo: 'POST', pedido: () => json('POST', { diagnosticoId: GRANDE }), params: { id: '1' }, estados: [400] },
  { nombre: 'reparto [repartoId] GET', ruta: './grupos/[id]/reparto/[repartoId]/route', metodo: 'GET', pedido: () => json('GET', null), params: { id: '1', repartoId: String(GRANDE) }, estados: [400] },
  { nombre: 'reparto aprobar repartoId', ruta: './grupos/[id]/reparto/[repartoId]/aprobar/route', metodo: 'POST', pedido: () => json('POST', { practicaId: 1 }), params: { id: '1', repartoId: String(GRANDE) }, estados: [400] },
  { nombre: 'reparto aprobar practicaId', ruta: './grupos/[id]/reparto/[repartoId]/aprobar/route', metodo: 'POST', pedido: () => json('POST', { practicaId: GRANDE }), params: { id: '1', repartoId: '1' }, estados: [400] },
  { nombre: 'reparto generar practicaId', ruta: './grupos/[id]/reparto/[repartoId]/generar/route', metodo: 'POST', pedido: () => json('POST', { practicaId: GRANDE }), params: { id: '1', repartoId: '1' }, estados: [400] },
  { nombre: 'reparto deshacer repartoId', ruta: './grupos/[id]/reparto/[repartoId]/deshacer/route', metodo: 'POST', pedido: () => json('POST', null), params: { id: '1', repartoId: String(GRANDE) }, estados: [400] },
  { nombre: 'invitación GET', ruta: './alumnos/invitaciones/[id]/route', metodo: 'GET', pedido: () => json('GET', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'invitación PATCH', ruta: './alumnos/invitaciones/[id]/route', metodo: 'PATCH', pedido: () => json('PATCH', { preparacion: {} }), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'invitación DELETE', ruta: './alumnos/invitaciones/[id]/route', metodo: 'DELETE', pedido: () => json('DELETE', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'ficha PATCH classroomId', ruta: './alumnos/[userId]/route', metodo: 'PATCH', pedido: () => json('PATCH', { classroomId: GRANDE, preparacion: {} }), params: { userId: 'u1' }, estados: [400] },
  { nombre: 'alta de alumno: materia existente', ruta: './alumnos/route', metodo: 'POST', pedido: () => json('POST', { nombre: 'Ana', materia: { tipo: 'existente', id: GRANDE } }), estados: [400, 404] },
  { nombre: 'mandar a alumno: invitacion', ruta: './mandar-a-alumno/route', metodo: 'GET', pedido: () => new Request(`http://x/?invitacionId=${GRANDE}`), estados: [400, 404] },
  { nombre: 'informe borrar', ruta: './informes/[id]/route', metodo: 'DELETE', pedido: () => json('DELETE', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'reportes del grupo', ruta: './grupos/[id]/reportes/route', metodo: 'GET', pedido: () => json('GET', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'correcciones confirmar', ruta: './correcciones/[answerId]/confirmar/route', metodo: 'POST', pedido: () => json('POST', {}), params: { answerId: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'correcciones sugerir', ruta: './correcciones/[answerId]/sugerir/route', metodo: 'POST', pedido: () => json('POST', {}), params: { answerId: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'correcciones cortas', ruta: './correcciones/cortas/route', metodo: 'POST', pedido: () => json('POST', { respuestaId: GRANDE }), estados: [400, 404] },
  { nombre: 'diagnóstico cerrar', ruta: './diagnosticos/[id]/cerrar/route', metodo: 'POST', pedido: () => json('POST', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'diagnóstico aprobar', ruta: './diagnosticos/[id]/aprobar/route', metodo: 'POST', pedido: () => json('POST', { quizId: 1 }), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'diagnóstico cuestionarios', ruta: './diagnosticos/[id]/cuestionarios/route', metodo: 'POST', pedido: () => json('POST', {}), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'diagnósticos del grupo', ruta: './grupos/[id]/diagnosticos/route', metodo: 'GET', pedido: () => json('GET', null), params: { id: String(GRANDE) }, estados: [400, 404] },
]

beforeEach(() => {
  parametros.length = 0
  getTeacherViewer.mockResolvedValue({ id: 'doc-1', email: 'doc@example.com', role: 'DOCENTE' })
})

/** Cada caso importa una ruta entera: bajo carga (la suite junto a otros vitest) la primera importación pasó los 15 s. */
const IMPORTAR_UNA_RUTA_MS = 60_000

describe('LS298 · ids que no entran en un int4', () => {
  for (const caso of casos) {
    it(`${caso.nombre}: se corta antes de la base`, async () => {
      const modulo = (await import(/* @vite-ignore */ caso.ruta)) as Record<string, (req: Request, c?: unknown) => Promise<Response>>
      const respuesta = await modulo[caso.metodo](caso.pedido(), ctx(caso.params ?? {}))
      expect(caso.estados, `estado ${respuesta.status}`).toContain(respuesta.status)
      expect(parametros.filter((p) => typeof p === 'number' && p > 2_147_483_647)).toEqual([])
    }, IMPORTAR_UNA_RUTA_MS)
  }
})
