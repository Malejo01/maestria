// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L53: el paso 1 no se dibuja hasta saber el plan, y al volver a abrir no queda el límite viejo. Datos ficticios. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('@/components/program-file-import', () => ({ ProgramFileImport: () => null }))

import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { dejarPasar } from '@/tests/lib/turnos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { PLAN } from '@/lib/textos'

class RO { observe() {} unobserve() {} disconnect() {} }
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}

const conPlan = (estado: string) => {
  vi.stubGlobal('ResizeObserver', RO)
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(String(url) === '/api/teacher/plan' ? { plan: { estado, nivel: 1, cupo: 5, alumnos: 6, cupoGratis: 2 }, renovar: null } : {}))))
}
const base = { open: true, onOpenChange: vi.fn(), onProgramCreated: () => {} }
const titulo = () => screen.queryByText(PLAN.vencimiento.tituloPlan)

afterEach(async () => {
  olvidarLecturas()
  cleanup()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

describe('TeacherSubjectWizard mientras llega el plan', () => {
  it('no dibuja el paso 1 antes de saber el plan', async () => {
    let soltar = (_r: Response) => {}
    vi.stubGlobal('ResizeObserver', RO)
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((ok) => (soltar = ok))))
    render(<TeacherSubjectWizard {...base} />)
    await dejarPasar(30)
    expect(screen.queryByRole('dialog')).toBeNull()
    soltar(new Response(JSON.stringify({ plan: { estado: 'gratis', nivel: 0, cupo: 2, alumnos: 0, cupoGratis: 2 }, renovar: null })))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(titulo()).toBeNull()
  })

  it('después de pagar, al volver a abrir no aparece el límite viejo', async () => {
    conPlan('vencido')
    const vista = render(<TeacherSubjectWizard {...base} />)
    expect(await screen.findByText(PLAN.vencimiento.tituloPlan)).toBeTruthy()
    vista.rerender(<TeacherSubjectWizard {...base} open={false} />)
    conPlan('activo')
    vista.rerender(<TeacherSubjectWizard {...base} />)
    expect(titulo()).toBeNull()
    await dejarPasar(30)
    expect(titulo()).toBeNull()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
