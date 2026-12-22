// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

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

const CLAVE = 'maestria:borrador-local:docente-1:materia-1'

/** Escribe de verdad en el asistente, deja que se guarde y lo cierra: queda un borrador con la firma real. */
async function dejarUnBorrador(nombre: string) {
  const { unmount } = render(<TeacherSubjectWizard {...base} />)
  paso2()
  fireEvent.change(await screen.findByDisplayValue('Física de Prueba'), { target: { value: nombre } })
  await waitFor(() => expect(leer(localStorage, 'docente-1', 'materia-1')).not.toBeNull(), { timeout: 2000 })
  unmount()
}
const esperarUnPoco = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))))

describe('EQB7.5 · Asistente de materia con borrador local', () => {
  it('aparece el aviso y «Recuperarlos» repone el nombre y lleva el foco a un campo', async () => {
    await dejarUnBorrador('Física recuperada')
    render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: B.recuperar }))
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    paso2()
    expect(await screen.findByDisplayValue('Física recuperada')).toBeTruthy()
  })

  it('EQB9.8 · «Recuperarlos» abre en el paso donde había quedado; un borrador sin paso abre en el 1', async () => {
    await dejarUnBorrador('Física recuperada')
    expect(leer<{ paso?: number }>(localStorage, 'docente-1', 'materia-1')?.valor.paso).toBe(2)
    const { unmount } = render(<TeacherSubjectWizard {...base} />)
    expect(document.querySelector('[data-paso-corto]')?.textContent).toContain(WIZARD_TEMARIO.pasoDe(3, 4, WIZARD_TEMARIO.pasos[3]))
    fireEvent.click(await screen.findByRole('button', { name: B.recuperar }))
    await waitFor(() => expect(document.querySelector('[data-paso-corto]')?.textContent).toContain(WIZARD_TEMARIO.pasoDe(2, 4, WIZARD_TEMARIO.pasos[2])))
    unmount()

    const guardado = JSON.parse(localStorage.getItem(CLAVE)!)
    delete guardado.valor.paso
    localStorage.setItem(CLAVE, JSON.stringify(guardado))
    render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: B.recuperar }))
    await waitFor(() => expect(document.querySelector('[data-paso-corto]')?.textContent).toContain(WIZARD_TEMARIO.pasoDe(1, 4, WIZARD_TEMARIO.pasos[1])))
  })

  it('la materia cambió en el servidor: el borrador no se ofrece y se descarta', async () => {
    guardar(localStorage, 'docente-1', 'materia-1', { subjectName: 'X', units: [], pedagogy: {}, nivel: null, grado: null }, new Date(), 'otra-firma')
    render(<TeacherSubjectWizard {...base} />)
    await esperarUnPoco()
    expect(screen.queryByRole('button', { name: B.recuperar })).toBeNull()
    expect(leer(localStorage, 'docente-1', 'materia-1')).toBeNull()
  })

  it('un borrador viejo o roto no se ofrece ni rompe el asistente', async () => {
    await dejarUnBorrador('Otra')
    const guardado = JSON.parse(localStorage.getItem(CLAVE)!)
    guardado.valor.units = [{ id: 'u', name: 'U', topics: 'no' }]
    localStorage.setItem(CLAVE, JSON.stringify(guardado))
    render(<TeacherSubjectWizard {...base} />)
    await esperarUnPoco()
    expect(screen.queryByRole('button', { name: B.recuperar })).toBeNull()
    expect(screen.getByRole('status', { name: B.etiqueta })).toBeTruthy()
    expect(localStorage.getItem(CLAVE)).toBeNull()
  })

  it('tras «Descartar» el foco no queda en el body', async () => {
    await dejarUnBorrador('Otra')
    render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: B.descartar }))
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })

  it('sin borrador no hay aviso, y escribir guarda uno que otra cuenta no ve', async () => {
    render(<TeacherSubjectWizard {...base} />)
    paso2()
    fireEvent.change(await screen.findByDisplayValue('Física de Prueba'), { target: { value: 'Otra' } })
    expect(screen.queryByRole('button', { name: B.recuperar })).toBeNull()
    await waitFor(() => expect(leer<{ subjectName: string }>(localStorage, 'docente-1', 'materia-1')?.valor.subjectName).toBe('Otra'), { timeout: 2000 })
    expect(leer(localStorage, 'otra', 'materia-1')).toBeNull()
  })
})
