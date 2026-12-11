// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MisAulas } from './mis-aulas'

/** BK7 · `?codigo=1` lleva el foco al campo del código cuando la pantalla terminó de cargar. */
const consulta = vi.hoisted(() => ({ actual: '' }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(consulta.actual), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms: [], viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }) })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('MisAulas · ?codigo=1 (BK7)', () => {
  it('con ?codigo el campo del código recibe el foco y se muestra', async () => {
    consulta.actual = 'codigo=1'
    render(<MisAulas />)
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('join-code')))
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
  it('sin ?codigo no roba el foco', async () => {
    consulta.actual = ''
    render(<MisAulas />)
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
    expect(document.activeElement).not.toBe(document.getElementById('join-code'))
  })
  it('LS157 · el cuadro «Sumarme a otro grupo» no está mientras carga: aparece al final, sin empujarse', async () => {
    consulta.actual = ''
    render(<MisAulas />)
    expect(document.getElementById('join-code')).toBeNull()
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
  })
})
