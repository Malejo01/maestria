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

describe('MisAulas · EQC15.3 · el aviso de salida queda visto', () => {
  const cuenta = { id: 'u-ana', isGuest: false, displayName: 'Ana' }
  const borrar = () => (document.cookie = 'maestria_salio_visto=; path=/; max-age=0')
  beforeEach(borrar)

  it('con materias para el examen: se ve el aviso, el enlace a «Mis materias» y queda anotado', async () => {
    render(<MisAulas inicial={{ classrooms: [], viewer: cuenta, salio: true, tieneMaterias: true }} />)
    expect(await screen.findByRole('heading', { name: TITULO })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ir a Mis materias' }).getAttribute('href')).toBe('/autodidacta')
    expect(document.cookie).toContain('maestria_salio_visto=u-ana')
  })

  it('al volver a tener un grupo se olvida: la próxima salida se avisa de nuevo', () => {
    document.cookie = 'maestria_salio_visto=u-ana; path=/'
    render(<MisAulas inicial={{ classrooms: [{ id: 3, status: 'open', subjectName: 'Matemática de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [] } as never], viewer: cuenta }} />)
    expect(document.cookie).not.toContain('maestria_salio_visto')
  })
})
