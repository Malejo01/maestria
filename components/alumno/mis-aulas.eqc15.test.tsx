// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAulas } from './mis-aulas'

/** EQC1.5 · La línea del invitado y el «Sumarme» sin grupos. Datos ficticios. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const aula = { id: 3, status: 'open', subjectName: 'Matemática', teacherName: 'Irina de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [] }

function dibujar(isGuest: boolean, displayName: string, classrooms: unknown[] = [aula]) {
  const viewer = { isGuest, displayName }
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms, viewer }) })))
  return render(<MisAulas inicial={{ classrooms: classrooms as never, viewer }} />)
}

describe('EQC1.5 · el invitado sabe quién es y cómo volver', () => {
  it('con nombre', async () => {
    dibujar(true, 'Sofi de Prueba')
    expect(await screen.findByText('Entraste como Sofi de Prueba. Para volver, abrí el link de tu profe en este mismo dispositivo.')).toBeTruthy()
  })
  it.each(['', '   ', 'Invitado'])('sin nombre («%s»), la frase no queda rota', async (nombre) => {
    dibujar(true, nombre)
    expect(await screen.findByText('Para volver, abrí el link de tu profe en este mismo dispositivo.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Entraste como')
  })
  it('con cuenta no aparece', async () => {
    dibujar(false, 'Sofi de Prueba')
    await screen.findByLabelText('Sumarme a otro grupo con un código')
    expect(document.body.textContent).not.toContain('Para volver')
  })
})

describe('EQC1.5 · «Sumarme» según haya grupos', () => {
  it('sin ninguno, «a un grupo»', async () => {
    dibujar(false, 'Sofi de Prueba', [])
    expect(await screen.findByLabelText('Sumarme a un grupo con un código')).toBeTruthy()
    expect(screen.queryByText('Sumarme a otro grupo con un código')).toBeNull()
  })
  it('con uno, «a otro grupo»', async () => {
    dibujar(false, 'Sofi de Prueba')
    expect(await screen.findByLabelText('Sumarme a otro grupo con un código')).toBeTruthy()
  })
})
