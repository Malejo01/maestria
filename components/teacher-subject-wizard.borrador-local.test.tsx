// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

// L53: el plan ya llegó; la espera se prueba en teacher-subject-wizard.l53r.
vi.mock('@/components/docente/use-plan-vencido', () => ({ usePlanParaCrear: () => ({ llegado: true, vencido: null }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('@/components/program-file-import', () => ({ ProgramFileImport: () => null }))

import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { BORRADOR_AL_ABRIR as A, BORRADOR_LOCAL as B, CAMINOS_TEMARIO, WIZARD_TEMARIO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { DEFAULT_JURISDICTION } from '@/lib/curriculum-config'
import { guardar, leer } from '@/lib/borrador-local'
import type { TeacherProgram } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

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
const esperarUnPoco = () => act(async () => void (await dejarPasar(20)))

describe('EQB7.5 · Asistente de materia con borrador local', () => {
  it('pregunta y «Seguir donde quedé» repone el nombre y lleva el foco a un campo', async () => {
    await dejarUnBorrador('Física recuperada')
    render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: A.seguir }))
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    paso2()
    expect(await screen.findByDisplayValue('Física recuperada')).toBeTruthy()
  })

  it('EQB9.8 · «Seguir donde quedé» abre en el paso donde había quedado; un borrador sin paso abre en el 1', async () => {
    await dejarUnBorrador('Física recuperada')
    expect(leer<{ paso?: number }>(localStorage, 'docente-1', 'materia-1')?.valor.paso).toBe(2)
    const { unmount } = render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: A.seguir }))
    await waitFor(() => expect(document.querySelector('[data-paso-corto]')?.textContent).toContain(WIZARD_TEMARIO.pasoDe(2, 4, WIZARD_TEMARIO.pasos[2])))
    unmount()

    const guardado = JSON.parse(localStorage.getItem(CLAVE)!)
    delete guardado.valor.paso
    localStorage.setItem(CLAVE, JSON.stringify(guardado))
    render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: A.seguir }))
    await waitFor(() => expect(document.querySelector('[data-paso-corto]')?.textContent).toContain(WIZARD_TEMARIO.pasoDe(1, 4, WIZARD_TEMARIO.pasos[1])))
  })

  it('la materia cambió en el servidor: el borrador no se ofrece y se descarta', async () => {
    guardar(localStorage, 'docente-1', 'materia-1', { subjectName: 'X', units: [], pedagogy: {}, nivel: null, grado: null }, new Date(), 'otra-firma')
    render(<TeacherSubjectWizard {...base} />)
    await esperarUnPoco()
    expect(screen.queryByRole('button', { name: A.seguir })).toBeNull()
    expect(leer(localStorage, 'docente-1', 'materia-1')).toBeNull()
  })

  it('un borrador viejo o roto no se ofrece ni rompe el asistente', async () => {
    await dejarUnBorrador('Otra')
    const guardado = JSON.parse(localStorage.getItem(CLAVE)!)
    guardado.valor.units = [{ id: 'u', name: 'U', topics: 'no' }]
    localStorage.setItem(CLAVE, JSON.stringify(guardado))
    render(<TeacherSubjectWizard {...base} />)
    await esperarUnPoco()
    expect(screen.queryByRole('button', { name: A.seguir })).toBeNull()
    expect(screen.getByRole('status', { name: B.etiqueta })).toBeTruthy()
    expect(localStorage.getItem(CLAVE)).toBeNull()
  })

  it('tras «Empezar de nuevo» el foco no queda en el body', async () => {
    await dejarUnBorrador('Otra')
    render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: A.empezar }))
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })

  it('sin borrador no hay aviso, y escribir guarda uno que otra cuenta no ve', async () => {
    render(<TeacherSubjectWizard {...base} />)
    paso2()
    fireEvent.change(await screen.findByDisplayValue('Física de Prueba'), { target: { value: 'Otra' } })
    expect(screen.queryByRole('button', { name: A.seguir })).toBeNull()
    await waitFor(() => expect(leer<{ subjectName: string }>(localStorage, 'docente-1', 'materia-1')?.valor.subjectName).toBe('Otra'), { timeout: 2000 })
    expect(leer(localStorage, 'otra', 'materia-1')).toBeNull()
  })
})

describe('EQB30.1 (H7) · al editar también se pregunta antes, sin perder nada', () => {
  const clavePaso = () => document.querySelector('[data-paso-corto]')
  const borradorGuardado = () => leer<{ subjectName: string }>(localStorage, 'docente-1', 'materia-1')?.valor.subjectName

  it('pregunta antes de mostrar ningún paso, con el texto de una materia que ya existe', async () => {
    await dejarUnBorrador('Lo de antes')
    render(<TeacherSubjectWizard {...base} />)
    expect(await screen.findByRole('button', { name: A.seguir })).toBeTruthy()
    expect(screen.getByRole('button', { name: A.empezar })).toBeTruthy()
    expect(screen.getByText(A.editar.detalle)).toBeTruthy()
    expect(screen.queryByRole('button', { name: B.recuperar })).toBeNull()
    expect(clavePaso()).toBeNull()
    expect(screen.queryByRole('button', { name: WIZARD_TEMARIO.continuar })).toBeNull()
  })

  it('«Empezar de nuevo» vuelve a lo guardado en la materia (no a vacío) y lo nuevo se guarda', async () => {
    await dejarUnBorrador('Lo de antes')
    render(<TeacherSubjectWizard {...base} />)
    fireEvent.click(await screen.findByRole('button', { name: A.empezar }))
    expect(borradorGuardado()).toBeUndefined()
    await waitFor(() => expect(document.activeElement).toBe(clavePaso()))
    expect(screen.getByDisplayValue('Unidad uno')).toBeTruthy()
    paso2()
    fireEvent.change(await screen.findByDisplayValue('Física de Prueba'), { target: { value: 'Lo nuevo' } })
    await waitFor(() => expect(borradorGuardado()).toBe('Lo nuevo'), { timeout: 2000 })
  })

  it('cerrar sin decidir conserva el borrador y no toca la materia', async () => {
    await dejarUnBorrador('Lo de antes')
    const onProgramUpdated = vi.fn()
    const { unmount } = render(<TeacherSubjectWizard {...base} onProgramUpdated={onProgramUpdated} />)
    await screen.findByRole('button', { name: A.seguir })
    unmount()
    expect(borradorGuardado()).toBe('Lo de antes')
    expect(onProgramUpdated).not.toHaveBeenCalled()
    expect(vi.mocked(fetch).mock.calls.some((c) => (c[1] as RequestInit | undefined)?.method === 'PATCH')).toBe(false)
  })
})

describe('EQB29.3 · materia nueva con un borrador por decidir', () => {
  const nueva = { ...base, programToEdit: null, initialPath: 'manual' as const }
  const viejo = { subjectName: 'Lo de antes', units: [], pedagogy: {}, nivel: 'Secundario', grado: '3er Año', paso: 2 }
  const CLAVE_NUEVA = 'materia-nueva'
  const pasoCorto = () => document.querySelector('[data-paso-corto]')

  /** La firma real de una materia nueva: se escribe en el asistente y se le cambia el valor guardado. */
  async function dejarElViejo() {
    const { unmount } = render(<TeacherSubjectWizard {...nueva} />)
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'x' } })
    await waitFor(() => expect(leer(localStorage, 'docente-1', CLAVE_NUEVA)).not.toBeNull(), { timeout: 2000 })
    unmount()
    const clave = `maestria:borrador-local:docente-1:${CLAVE_NUEVA}`
    const guardado = JSON.parse(localStorage.getItem(clave)!)
    guardado.valor = viejo
    localStorage.setItem(clave, JSON.stringify(guardado))
  }

  it('pregunta antes de mostrar ningún paso: no se puede escribir algo que no se vaya a guardar', async () => {
    await dejarElViejo()
    render(<TeacherSubjectWizard {...nueva} />)
    expect(await screen.findByRole('button', { name: A.seguir })).toBeTruthy()
    expect(screen.getByRole('button', { name: A.empezar })).toBeTruthy()
    expect(pasoCorto()).toBeNull()
    expect(screen.queryByLabelText('Nombre de la materia')).toBeNull()
    expect(screen.queryByRole('button', { name: WIZARD_TEMARIO.continuar })).toBeNull()
  })

  it('«Seguir donde quedé» restaura lo que había y el foco va al paso', async () => {
    await dejarElViejo()
    render(<TeacherSubjectWizard {...nueva} />)
    fireEvent.click(await screen.findByRole('button', { name: A.seguir }))
    await waitFor(() => expect(document.activeElement).toBe(pasoCorto()))
    expect(screen.queryByRole('button', { name: A.seguir })).toBeNull()
    expect(await screen.findByDisplayValue('Lo de antes')).toBeTruthy()
  })

  it('«Empezar de nuevo» borra el viejo y lo nuevo se guarda', async () => {
    await dejarElViejo()
    render(<TeacherSubjectWizard {...nueva} />)
    fireEvent.click(await screen.findByRole('button', { name: A.empezar }))
    expect(leer(localStorage, 'docente-1', CLAVE_NUEVA)).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(pasoCorto()))
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Lo nuevo' } })
    await waitFor(() => expect(leer<{ subjectName: string }>(localStorage, 'docente-1', CLAVE_NUEVA)?.valor.subjectName).toBe('Lo nuevo'), { timeout: 2000 })
  })

  it('cerrar sin decidir no pierde el borrador', async () => {
    await dejarElViejo()
    const { unmount } = render(<TeacherSubjectWizard {...nueva} />)
    await screen.findByRole('button', { name: A.seguir })
    unmount()
    expect(leer<{ subjectName: string }>(localStorage, 'docente-1', CLAVE_NUEVA)?.valor.subjectName).toBe('Lo de antes')
  })
})

describe('EQB29.3 (H10) · el plan oficial se nombra por la provincia cargada', () => {
  it('dice la provincia de los datos', () => {
    expect(CAMINOS_TEMARIO.curriculum.titulo).toBe(`Usar el plan oficial de ${DEFAULT_JURISDICTION}`)
  })
})
