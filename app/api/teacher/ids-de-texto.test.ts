import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS298b · Los ids de usuario son texto: con un NUL (\u0000) Postgres falla («invalid byte sequence», 22021) y uno de
 * miles de caracteres es basura. La ruta tiene que cortarlos con 400 o 404 antes de ir a la base. La base simulada
 * falla igual que Postgres ante el NUL y anota los parámetros de texto que recibe.
 */
const { getTeacherViewer, textos } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  textos: [] as string[],
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...params: unknown[]) => {
    const planos = params.flat().filter((p): p is string => typeof p === 'string')
    textos.push(...planos)
    const texto = strings.join('?')
    if (texto.includes('to_regclass')) return Promise.resolve([{ tabla: 'existe' }])
    if (texto.includes('information_schema')) return Promise.resolve([{ columna: true, existe: true, tabla: true }])
    if (planos.some((p) => p.includes('\u0000'))) {
      return Promise.reject(Object.assign(new Error('invalid byte sequence for encoding "UTF8": 0x00'), { code: '22021' }))
    }
    return Promise.resolve([])
  },
}))

const CON_NUL = 'alumno-\u0000-1'
const LARGO = 'a'.repeat(5000)
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) })
const json = (metodo: string, cuerpo: unknown) => new Request('http://x/', { method: metodo, ...(metodo === 'GET' || cuerpo === null ? {} : { body: JSON.stringify(cuerpo) }) })
const consulta = (clave: string, valor: string) => new Request(`http://x/?${clave}=${encodeURIComponent(valor)}`)

interface Caso {
  nombre: string
  ruta: string
  metodo: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  pedido: (malo: string) => Request
  params?: (malo: string) => Record<string, string>
  estados: number[]
}

const casos: Caso[] = [
  { nombre: 'ficha GET', ruta: './alumnos/[userId]/route', metodo: 'GET', pedido: () => json('GET', null), params: (m) => ({ userId: m }), estados: [400, 404] },
  { nombre: 'ficha PATCH', ruta: './alumnos/[userId]/route', metodo: 'PATCH', pedido: () => json('PATCH', { contexto: 'hola' }), params: (m) => ({ userId: m }), estados: [400, 404] },
  { nombre: 'ficha DELETE', ruta: './alumnos/[userId]/route', metodo: 'DELETE', pedido: () => json('DELETE', null), params: (m) => ({ userId: m }), estados: [400, 404] },
  { nombre: 'volver a sumar', ruta: './alumnos/[userId]/volver/route', metodo: 'POST', pedido: () => json('POST', null), params: (m) => ({ userId: m }), estados: [400, 404] },
  { nombre: 'informes GET', ruta: './alumnos/[userId]/informes/route', metodo: 'GET', pedido: () => json('GET', null), params: (m) => ({ userId: encodeURIComponent(m) }), estados: [200, 400, 404] },
  { nombre: 'informes POST', ruta: './alumnos/[userId]/informes/route', metodo: 'POST', pedido: () => json('POST', {}), params: (m) => ({ userId: encodeURIComponent(m) }), estados: [400, 404] },
  { nombre: 'fichas GET ?alumno', ruta: './fichas/route', metodo: 'GET', pedido: (m) => consulta('alumno', m), estados: [400, 404] },
  { nombre: 'diagnósticos GET ?alumno', ruta: './diagnosticos/route', metodo: 'GET', pedido: (m) => consulta('alumno', m), estados: [400, 404] },
  { nombre: 'diagnósticos POST alumno', ruta: './diagnosticos/route', metodo: 'POST', pedido: (m) => json('POST', { alumno: m, modo: 'integral' }), estados: [400, 404] },
  { nombre: 'marcar temas alumno', ruta: './diagnosticos/marcar-temas/route', metodo: 'POST', pedido: (m) => json('POST', { alumno: m, temas: ['a'] }), estados: [400, 404] },
  { nombre: 'impreso GET ?alumno', ruta: './diagnosticos/impreso/[quizId]/route', metodo: 'GET', pedido: (m) => consulta('alumno', m), params: () => ({ quizId: '1' }), estados: [400, 404] },
  { nombre: 'impreso POST alumno', ruta: './diagnosticos/impreso/[quizId]/route', metodo: 'POST', pedido: (m) => json('POST', { alumno: m, respuestas: [] }), params: () => ({ quizId: '1' }), estados: [400, 404] },
  { nombre: 'mandar a alumno ?userId', ruta: './mandar-a-alumno/route', metodo: 'GET', pedido: (m) => consulta('userId', m), estados: [400, 404] },
  { nombre: 'quitar sin respuestas', ruta: './alumnos/quitar-sin-respuestas/route', metodo: 'POST', pedido: (m) => json('POST', { userIds: [m] }), estados: [400] },
  { nombre: 'cuestionarios del diagnóstico: id de tema', ruta: './diagnosticos/[id]/cuestionarios/route', metodo: 'POST', pedido: (m) => json('POST', { temas: [{ id: m, preguntas: 3 }] }), params: () => ({ id: '1' }), estados: [400] },
  { nombre: 'institución: quitar docente', ruta: './institucion/docentes/[id]/route', metodo: 'DELETE', pedido: () => json('DELETE', null), params: (m) => ({ id: m }), estados: [400, 404] },
]

beforeEach(() => {
  textos.length = 0
  getTeacherViewer.mockResolvedValue({ id: 'doc-1', email: 'doc@example.com', role: 'DOCENTE' })
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
})

/** Cada caso importa una ruta entera: bajo carga (la suite junto a otros vitest) la primera importación pasó los 15 s. */
const IMPORTAR_UNA_RUTA_MS = 60_000

describe('LS298b · ids de texto con NUL o de largo absurdo', () => {
  for (const [etiqueta, malo] of [['con NUL', CON_NUL], ['de 5000 caracteres', LARGO]] as const) {
    for (const caso of casos) {
      it(`${caso.nombre} ${etiqueta}: se corta antes de la base`, async () => {
        const modulo = (await import(/* @vite-ignore */ caso.ruta)) as Record<string, (req: Request, c?: unknown) => Promise<Response>>
        const respuesta = await modulo[caso.metodo](caso.pedido(malo), ctx(caso.params?.(malo) ?? {}))
        expect(caso.estados, `estado ${respuesta.status}`).toContain(respuesta.status)
        expect(textos.filter((t) => t.includes('\u0000') || t.length > 200 || t.includes(encodeURIComponent(malo)))).toEqual([])
      }, IMPORTAR_UNA_RUTA_MS)
    }
  }
})
