import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS298b · Lo mismo que app/api/teacher/ids-fuera-de-rango.test.ts, para las rutas del alumno, el autodidacta y el
 * cuestionario: un id que no entra en un int4 se corta con 400 o 404 antes de la base (antes volvía como 500).
 */
const { getViewer, parametros } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  parametros: [] as unknown[],
}))

vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: (_strings: TemplateStringsArray, ...params: unknown[]) => {
    parametros.push(...params.flat())
    if (params.flat().some((p) => typeof p === 'number' && p > 2_147_483_647)) {
      return Promise.reject(Object.assign(new Error('value is out of range for type integer'), { code: '22003' }))
    }
    return Promise.resolve([])
  },
}))

const GRANDE = 99_999_999_999
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) })
const json = (metodo: string, cuerpo: unknown) => new Request('http://x/', { method: metodo, ...(metodo === 'GET' || cuerpo === null ? {} : { body: JSON.stringify(cuerpo) }) })

interface Caso {
  nombre: string
  ruta: string
  metodo: 'GET' | 'POST' | 'PATCH'
  pedido: () => Request
  params?: Record<string, string>
  estados: number[]
}

const casos: Caso[] = [
  { nombre: 'autodidacta [id] GET', ruta: './autodidacta/[id]/route', metodo: 'GET', pedido: () => json('GET', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'autodidacta [id] PATCH', ruta: './autodidacta/[id]/route', metodo: 'PATCH', pedido: () => json('PATCH', { nombre: 'x' }), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'autodidacta resultados', ruta: './autodidacta/[id]/resultados/route', metodo: 'POST', pedido: () => json('POST', {}), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'autodidacta trabajo práctico', ruta: './autodidacta/[id]/trabajo-practico/route', metodo: 'POST', pedido: () => json('POST', {}), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'alumno: tarea', ruta: './student/assignments/[id]/route', metodo: 'GET', pedido: () => json('GET', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'alumno: corregir', ruta: './student/assignments/[id]/corregir/route', metodo: 'POST', pedido: () => json('POST', {}), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'alumno: resultado del diagnóstico', ruta: './student/diagnosticos/[id]/resultado/route', metodo: 'GET', pedido: () => json('GET', null), params: { id: String(GRANDE) }, estados: [400, 404] },
  { nombre: 'alumno: en vivo', ruta: './student/en-vivo/route', metodo: 'POST', pedido: () => json('POST', { assignmentId: GRANDE, questionId: 'q1', evento: 'abre' }), estados: [400, 404] },
  { nombre: 'alumno: práctica extra', ruta: './student/practica-extra/route', metodo: 'POST', pedido: () => json('POST', { asignacion: GRANDE }), estados: [400, 404] },
  { nombre: 'cuestionario: pista', ruta: './quiz/pista/route', metodo: 'POST', pedido: () => json('POST', { assignmentId: GRANDE, question: { question: 'q' } }), estados: [400, 404] },
  { nombre: 'cuestionario: guardar resultado con tarea', ruta: './quiz/save-result/route', metodo: 'POST', pedido: () => json('POST', { assignmentId: GRANDE, answers: [], subject: 'x', score: 0, total: 0 }), estados: [400, 404] },
]

beforeEach(() => {
  parametros.length = 0
  getViewer.mockResolvedValue({ id: 'al-1', email: null, role: 'ALUMNO', isGuest: false })
})

describe('LS298b · ids numéricos fuera del int4 (alumno, autodidacta, cuestionario)', () => {
  for (const caso of casos) {
    it(`${caso.nombre}: se corta antes de la base`, async () => {
      const modulo = (await import(/* @vite-ignore */ caso.ruta)) as Record<string, (req: Request, c?: unknown) => Promise<Response>>
      const respuesta = await modulo[caso.metodo](caso.pedido(), ctx(caso.params ?? {}))
      expect(caso.estados, `estado ${respuesta.status}`).toContain(respuesta.status)
      expect(parametros.filter((p) => typeof p === 'number' && p > 2_147_483_647)).toEqual([])
    })
  }
})
