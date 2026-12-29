// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** L52 (C624) · Con el plan vencido, «Crear materia» muestra el límite sin los 4 pasos. Datos ficticios. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('@/components/program-file-import', () => ({ ProgramFileImport: () => null }))

import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { dejarPasar } from '@/tests/lib/turnos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { PLAN, WIZARD_TEMARIO } from '@/lib/textos'
import type { TeacherProgram } from '@/lib/types'

class RO { observe() {} unobserve() {} disconnect() {} }
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}

const conPlan = (estado: string) => {
  vi.stubGlobal('ResizeObserver', RO)
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(String(url) === '/api/teacher/plan' ? { plan: { estado, nivel: 1, cupo: 5, alumnos: 6, cupoGratis: 2 }, renovar: null } : {}))))
}
const materia = { id: 1, subjectName: 'Física eqa', iconName: 'book-open', colorName: 'teal', pedagogyProfile: {}, units: [{ id: 'u-1', name: 'Unidad uno', topics: [] }] } as unknown as TeacherProgram
const base = { open: true, onOpenChange: vi.fn(), onProgramCreated: () => {} }
const titulo = () => screen.queryByText(PLAN.vencimiento.tituloPlan)
const pasos = () => screen.queryByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[2]) })

afterEach(async () => {
  olvidarLecturas()
  cleanup()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

describe('TeacherSubjectWizard con el plan vencido', () => {
  it('al crear, muestra el límite y no el asistente; «Volver» lo cierra', async () => {
    conPlan('vencido')
    const onOpenChange = vi.fn()
    render(<TeacherSubjectWizard {...base} onOpenChange={onOpenChange} />)
    expect(await screen.findByText(PLAN.vencimiento.tituloPlan)).toBeTruthy()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: PLAN.limite.volver }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
  it('al editar una que ya tiene, el asistente', async () => {
    conPlan('vencido')
    render(<TeacherSubjectWizard {...base} programToEdit={materia} />)
    await dejarPasar(30)
    expect(titulo()).toBeNull()
    expect(pasos()).not.toBeNull()
  })
  it('con el plan al día, el asistente', async () => {
    conPlan('gratis')
    render(<TeacherSubjectWizard {...base} />)
    await dejarPasar(30)
    expect(titulo()).toBeNull()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
