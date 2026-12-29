// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** L53: el paso 1 no se dibuja hasta saber el plan, y al volver a abrir no queda el límite viejo. Datos ficticios. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
vi.mock('@/components/program-file-import', () => ({ ProgramFileImport: () => null }))

const { desmontados } = vi.hoisted(() => ({ desmontados: vi.fn() }))
vi.mock('@/components/docente/pantalla-de-limite', async (original) => {
  const real = await original<typeof import('@/components/docente/pantalla-de-limite')>()
  const { useEffect } = await import('react')
  return {
    ...real,
    DialogoDeLimite: (props: React.ComponentProps<typeof real.DialogoDeLimite>) => {
      useEffect(() => () => void desmontados(), [])
      return <real.DialogoDeLimite {...props} />
    },
  }
})

import { TeacherSubjectWizard } from './teacher-subject-wizard'
import { dejarPasar } from '@/tests/lib/turnos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CARGANDO, PLAN } from '@/lib/textos'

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

  it('mientras tanto dice que está abriendo, y el aviso se va cuando llega', async () => {
    let soltar = (_r: Response) => {}
    vi.stubGlobal('ResizeObserver', RO)
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((ok) => (soltar = ok))))
    const vista = render(<TeacherSubjectWizard {...base} open={false} />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    vista.rerender(<TeacherSubjectWizard {...base} />)
    expect(region.textContent).toBe(CARGANDO.nuevaMateria)
    expect(document.querySelector('[data-abriendo-materia]')?.textContent).toBe(CARGANDO.nuevaMateria)
    soltar(new Response(JSON.stringify({ plan: { estado: 'gratis', nivel: 0, cupo: 2, alumnos: 0, cupoGratis: 2 }, renovar: null })))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(document.querySelector('[data-abriendo-materia]')).toBeNull()
  })

  it('con el plan vencido, al cerrar el límite se cierra (no se desmonta) y el foco vuelve al botón', async () => {
    conPlan('vencido')
    function Pantalla() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Crear eqa</button>
          <TeacherSubjectWizard {...base} open={open} onOpenChange={setOpen} />
        </>
      )
    }
    render(<Pantalla />)
    const boton = screen.getByRole('button', { name: 'Crear eqa' })
    boton.focus()
    fireEvent.click(boton)
    expect(await screen.findByText(PLAN.vencimiento.tituloPlan)).toBeTruthy()
    desmontados.mockClear()
    fireEvent.click(screen.getByRole('button', { name: PLAN.limite.volver }))
    await dejarPasar(30)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(desmontados).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(boton)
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
