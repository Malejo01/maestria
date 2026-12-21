// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { useSession } from 'next-auth/react'

/** AG2 · La tarjeta «Me preparo solo para un examen» de /practicar: sólo para un alumno con cuenta y con la migración 040. */
vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), startQuizPreview: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/components/curriculum-selector', () => ({ CurriculumSelector: () => <div data-selector /> }))
vi.mock('@/components/loading-screen', () => ({ LoadingScreen: () => null }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))

import { PracticarCliente, PracticarCliente as PracticarPage } from './practicar-cliente'

const useSessionMock = vi.mocked(useSession)
const fetchMock = vi.fn()

function conSesion(user: { role?: string } | null) {
  useSessionMock.mockReturnValue({ data: user ? { user } : null, status: user ? 'authenticated' : 'unauthenticated', update: vi.fn() } as never)
}
function conLaMigracion(disponible: boolean) {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ disponible }), { status: 200 }))
}
const tarjeta = () => document.querySelector('[data-entrada-autodidacta]')

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('/practicar · tarjeta de autodidacta', () => {
  it('un alumno con cuenta y la 040: la ve, hacia /autodidacta', async () => {
    conSesion({ role: 'ALUMNO' })
    conLaMigracion(true)
    render(<PracticarPage />)
    await waitFor(() => expect(tarjeta()).not.toBeNull())
    expect(tarjeta()?.getAttribute('href')).toBe('/autodidacta')
  })

  it('CD2 · «Preparar un examen» va ANTES del selector, es un enlace táctil (≥ 44 px) con ícono y chevron', async () => {
    conSesion({ role: 'ALUMNO' })
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: true }} />)
    const el = tarjeta() as HTMLElement
    expect(el.tagName).toBe('A')
    expect(el.textContent).toContain('Preparar un examen')
    expect(el.textContent).toContain('Subí tu programa y armamos tu plan')
    expect(el.className).toContain('min-h-11')
    expect(el.querySelectorAll('svg').length).toBe(2)
    const selector = document.querySelector('[data-selector]') as HTMLElement
    expect(el.compareDocumentPosition(selector) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin la 040 (la válvula): no se muestra', async () => {
    conSesion({ role: 'ALUMNO' })
    conLaMigracion(false)
    render(<PracticarPage />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(tarjeta()).toBeNull()
  })

  it('un invitado (sin cuenta de NextAuth): no la ve ni pregunta por el modo', async () => {
    conSesion(null)
    conLaMigracion(true)
    render(<PracticarPage />)
    expect(tarjeta()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('un docente (también en la vista previa de alumno, que no cambia su rol): no la ve ni pregunta', async () => {
    conSesion({ role: 'DOCENTE' })
    conLaMigracion(true)
    render(<PracticarPage />)
    expect(tarjeta()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('AQ1 · con lo que leyó el servidor: el selector y la tarjeta salen en el primer dibujo, sin pedir nada', () => {
    conSesion({ role: 'ALUMNO' })
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: true }} />)
    expect(document.querySelector('[data-selector]')).not.toBeNull()
    expect(tarjeta()).not.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('AQ1 · con lo que leyó el servidor y sin la 040: el selector sale y la tarjeta no', () => {
    conSesion({ role: 'ALUMNO' })
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: false }} />)
    expect(document.querySelector('[data-selector]')).not.toBeNull()
    expect(tarjeta()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('/practicar · LS3 · aviso de vista previa del docente', () => {
  const aviso = () => document.querySelector('[data-practicar-docente]')

  it('un docente lo ve arriba, con el texto de PRACTICAR_DOCENTE, antes del selector', () => {
    conSesion({ role: 'DOCENTE' })
    render(<PracticarPage />)
    expect(aviso()?.textContent).toBe('Lo que practiques acá no se guarda.')
    const selector = document.querySelector('[data-selector]')!
    expect(aviso()!.compareDocumentPosition(selector) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('LS19 · el aviso no repite la barra de vista previa ni trae otro «Volver a mi panel»', () => {
    conSesion({ role: 'DOCENTE' })
    render(<PracticarPage />)
    // La barra (caparazón) ya dice «Estás viendo la vista de alumno» y da «Volver a mi panel».
    expect(aviso()?.textContent).not.toMatch(/vista de alumno/i)
    expect(document.body.textContent).not.toContain('Volver a mi panel')
  })

  it('un alumno no lo ve', () => {
    conSesion({ role: 'ALUMNO' })
    render(<PracticarCliente inicial={{ classrooms: [], autodidactaDisponible: false }} />)
    expect(aviso()).toBeNull()
  })
})

