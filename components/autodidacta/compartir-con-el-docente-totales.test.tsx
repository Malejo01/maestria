// @vitest-environment jsdom
/**
 * L40-d (H5) · El texto que la alumna LEE y la versión que se GUARDA tienen que ser el mismo consentimiento. De punta a punta:
 * la tarjeta, la ruta, `leerCursoDeLaMateria` y las dos lecturas y escrituras reales; solo la base y la sesión son de mentira.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'alu-1', isGuest: false }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({
  pedirJson: async (_u: string, init?: RequestInit) => {
    const { GET, PUT } = await import('@/app/api/autodidacta/[id]/curso/route')
    const params = { params: Promise.resolve({ id: '70' }) }
    const res = init?.method === 'PUT' ? await PUT(new Request('http://x', init), params) : await GET(new Request('http://x'), params)
    const body = await res.json().catch(() => ({}))
    return res.ok ? { data: body } : { error: 'x', codigo: body.codigo }
  },
}))

import { CONSENTIMIENTO_CURSO_VERSION, CONSENTIMIENTO_CURSO_VERSION_TOTALES } from '@/lib/cursos-institucion'
import { CURSOS_INSTITUTO } from '@/lib/textos'
import { CompartirConElDocente, olvidarCambiosDelCurso } from './compartir-con-el-docente'

const T = CURSOS_INSTITUTO.consentimiento

beforeEach(() => {
  olvidarCambiosDelCurso()
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  sqlMock.mockReset()
  sqlMock.mockImplementation(async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const q = strings.join('?')
    if (q.includes('to_regclass') || q.includes('information_schema')) return [{ tabla: 'x', columna: 1, hay: 1 }]
    if (q.includes('SELECT programa_compartido_id, compartir_con_profe')) return [{ programa_compartido_id: 9, compartir_con_profe: false, compartido_en: null, retirado_en: null }]
    if (q.includes('m.rol AS rol_docente')) return [{ institucion_id: 3, curso_id: 4, consentimiento_version: null, curso: 'Análisis I', docente: 'Ana Docente', activo: true, rol_docente: 'docente' }]
    if (q.includes('curso-destinatario')) {
      // La condición del WHERE: (no hay que exigirla) O (la versión mostrada es la vigente).
      const i = strings.findIndex((s) => s.startsWith('::boolean OR '))
      const vigente = process.env.MAESTRIA_COORDINACION_TOTALES_LINK === '1' ? CONSENTIMIENTO_CURSO_VERSION_TOTALES : CONSENTIMIENTO_CURSO_VERSION
      if (i > 0 && !(valores[i - 1] === true || valores[i] === vigente)) return []
      return [{ compartir_con_profe: true, compartido_en: '2026-12-28T10:00:00Z', retirado_en: null, curso_id: 4 }]
    }
    if (q.includes('AS en_curso')) return [{ en_curso: 1 }]
    if (q.startsWith('SELECT 1 FROM teacher_programs')) return [{ '?column?': 1 }]
    return []
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

const escritura = () => sqlMock.mock.calls.find((c) => (c[0] as TemplateStringsArray).join('?').includes('curso-destinatario'))!

async function leerYAceptar(variable: string) {
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', variable)
  render(<CompartirConElDocente materiaId={70} />)
  await screen.findByRole('heading', { name: T.titulo('Análisis I') })
  const leido = [...document.querySelectorAll('#curso-70-texto p')].map((p) => p.textContent).join(' ')
  await userEvent.click(screen.getByRole('checkbox', { name: T.casilla }))
  await waitFor(() => expect(escritura()).toBeTruthy())
  return leido
}

describe('L40-d · lo que lee la alumna es lo que se guarda', () => {
  it('variable prendida: lee textoConTotales y se guarda la v2', async () => {
    expect(await leerYAceptar('1')).toBe(T.textoConTotales('Ana Docente', 'Análisis I'))
    expect(escritura()).toContain(CONSENTIMIENTO_CURSO_VERSION_TOTALES)
    expect(escritura()).not.toContain(CONSENTIMIENTO_CURSO_VERSION)
  })

  it('variable apagada: lee el texto de hoy y se guarda la versión de hoy', async () => {
    expect(await leerYAceptar('')).toBe(T.texto('Ana Docente', 'Análisis I'))
    expect(escritura()).toContain(CONSENTIMIENTO_CURSO_VERSION)
    expect(escritura()).not.toContain(CONSENTIMIENTO_CURSO_VERSION_TOTALES)
  })
})

describe('L40-d · el texto cambió entre que lo leyó y que aceptó', () => {
  async function abrir(variable: string) {
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', variable)
    render(<CompartirConElDocente materiaId={70} />)
    await screen.findByRole('heading', { name: T.titulo('Análisis I') })
  }
  const casilla = () => screen.getByRole('checkbox', { name: T.casilla }) as HTMLInputElement
  const leido = () => [...document.querySelectorAll('#curso-70-texto p')].map((p) => p.textContent).join(' ')

  for (const [antes, despues, nuevo] of [['', '1', 'textoConTotales'], ['1', '', 'texto']] as const) {
    it(`variable de «${antes}» a «${despues}»: avisa, muestra el texto nuevo y no marca nada; al aceptar de nuevo, guarda lo que leyó`, async () => {
      await abrir(antes)
      vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', despues)
      await userEvent.click(casilla())
      expect(await screen.findByText(T.textoCambio)).toBeTruthy()
      await waitFor(() => expect(leido()).toBe(T[nuevo]('Ana Docente', 'Análisis I')))
      expect(casilla().checked).toBe(false)
      await userEvent.click(casilla())
      await waitFor(() => expect(casilla().checked).toBe(true))
      expect(screen.queryByText(T.textoCambio)).toBeNull()
    })
  }

  const put = async (cuerpo: unknown) => {
    const { PUT } = await import('@/app/api/autodidacta/[id]/curso/route')
    return PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '70' }) })
  }

  it('sin versión (cliente viejo): apagada guarda la de hoy; prendida, 409', async () => {
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '')
    expect((await put({ compartir: true })).status).toBe(200)
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
    expect((await put({ compartir: true })).status).toBe(409)
  })

  it('la v2 no se acepta con la variable apagada, ni una versión inventada', async () => {
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '')
    expect((await put({ compartir: true, version: CONSENTIMIENTO_CURSO_VERSION_TOTALES })).status).toBe(409)
    expect((await put({ compartir: true, version: 'inventada' })).status).toBe(409)
  })

  it('dejar de compartir nunca se bloquea por la versión', async () => {
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
    expect((await put({ compartir: false })).status).toBe(200)
    expect((await put({ compartir: false, version: 'vieja' })).status).toBe(200)
  })
})
