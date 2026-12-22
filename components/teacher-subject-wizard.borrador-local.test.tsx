// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('@/components/program-file-import', () => ({ ProgramFileImport: () => null }))

import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { BORRADOR_LOCAL as B, WIZARD_TEMARIO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { guardar, leer } from '@/lib/borrador-local'
import type { TeacherProgram } from '@/lib/types'

class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {}
if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(async () => {
  olvidarLecturas()
  cleanup()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
  vi.stubGlobal('ResizeObserver', RO)
})

const materia = {
  id: 1, userId: 'docente-1', subjectName: 'Física de Prueba', iconName: 'book-open', colorName: 'teal',
  pedagogyProfile: {}, units: [{ id: 'u-1', name: 'Unidad uno', topics: [{ id: 't-1', name: 'Tema uno' }] }],
  sourceFileName: null, createdAt: '2026-11-01T00:00:00Z', nivel: 'Secundario', grado: '3er Año', jurisdiccion: null, createdFrom: 'manual',
} as unknown as TeacherProgram
const base = { open: true, onOpenChange: () => {}, onProgramCreated: () => {}, onProgramUpdated: () => {}, programToEdit: materia }
const paso2 = () => fireEvent.click(screen.getByRole('button', { name: new RegExp(WIZARD_TEMARIO.pasos[2]) }))

describe('EQB7.5 · Asistente de materia con borrador local', () => {
  it('aparece el aviso y «Recuperarlos» repone el nombre', async () => {
    guardar(localStorage, 'docente-1', 'materia-1', {
      subjectName: 'Física recuperada', units: materia.units, pedagogy: materia.pedagogyProfile, nivel: 'Secundario', grado: '3er Año',
    })
    render(<TeacherSubjectWizard {...base} />)
    expect(await screen.findByRole('status', { name: B.etiqueta })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: B.recuperar }))
    paso2()
    expect(await screen.findByDisplayValue('Física recuperada')).toBeTruthy()
  })

  it('sin borrador no hay aviso, y escribir guarda uno que otra cuenta no ve', async () => {
    render(<TeacherSubjectWizard {...base} />)
    paso2()
    fireEvent.change(await screen.findByDisplayValue('Física de Prueba'), { target: { value: 'Otra' } })
    expect(screen.queryByRole('status', { name: B.etiqueta })).toBeNull()
    await waitFor(() => expect(leer<{ subjectName: string }>(localStorage, 'docente-1', 'materia-1')?.valor.subjectName).toBe('Otra'), { timeout: 2000 })
    expect(leer(localStorage, 'otra', 'materia-1')).toBeNull()
  })
})
