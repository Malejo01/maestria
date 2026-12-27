// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAulas } from './mis-aulas'

/** EQC13.2 · A quien sacaron del grupo no se le habla como si nunca hubiera entrado. Datos ficticios. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

const TITULO = 'Ya no estás en el grupo de tu profe'
const DETALLE = 'Lo que hiciste sigue en Mi progreso.'

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const abrir = (isGuest: boolean, salio: boolean) => {
  vi.stubGlobal('fetch', vi.fn(async () =>
    new Response(JSON.stringify({ classrooms: [], viewer: { id: 'u-ana', isGuest, displayName: 'Ana' }, ...(salio ? { salio: true } : {}) }))))
  render(<MisAulas />)
}

describe('MisAulas · EQC13.2', () => {
  it.each([['con cuenta', false], ['de invitado', true]])('%s: dice que salió, con el código a mano y la puerta a Mi progreso', async (_caso, invitado) => {
    abrir(invitado, true)
    expect(await screen.findByRole('heading', { name: TITULO })).toBeTruthy()
    expect(screen.getByText(DETALLE)).toBeTruthy()
    expect(screen.queryByText('Todavía no estás en ningún grupo')).toBeNull()
    expect(document.getElementById('join-code')).not.toBeNull()
    expect(screen.getByRole('link', { name: /progreso/i }).getAttribute('href')).toBe('/history')
  })

  it('quien nunca entró sigue leyendo lo de siempre', async () => {
    abrir(false, false)
    expect(await screen.findByRole('heading', { name: 'Todavía no estás en ningún grupo' })).toBeTruthy()
    expect(screen.queryByText(DETALLE)).toBeNull()
  })
})
