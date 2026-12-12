// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@/lib/store', () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ startQuiz: vi.fn(), setActiveView: vi.fn(), getUsedQuestionIds: () => [] }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { TemasDeTuProfe } from './temas-de-tu-profe'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const T = MIS_TAREAS_ALUMNO.secciones
const unidades = [{ id: 'u1', name: 'N', topics: [{ id: 't1', name: 'Suma' }, { id: 't2', name: 'Resta' }] }]
const grupo = (extra: Record<string, unknown> = {}) => ({ id: 3, status: 'open', subjectName: 'Matemática', teacherProgramId: 7, units: unidades, programaPendiente: false, assignments: [], ...extra })

function conGrupos(classrooms: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ classrooms }), { status: 200 })))
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AK2 · «Temas de tu profe» en /practicar', () => {
  it('sin grupo no dibuja nada (/practicar queda como hoy)', async () => {
    conGrupos([])
    const { container } = render(<TemasDeTuProfe />)
    // Se vacían las promesas pendientes: comprueba que NO se dibuja nada.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(container.innerHTML).toBe('')
  })

  it('con grupo: un botón «Practicar [tema]» por tema abierto', async () => {
    conGrupos([grupo({ unidadesDePractica: [{ ...unidades[0], topics: [unidades[0].topics[1]] }] })])
    render(<TemasDeTuProfe />)
    expect(await screen.findByRole('heading', { name: T.temasDeTuProfe })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.practicarTemaSolo('Resta') })).toBeTruthy()
    expect(screen.queryByRole('button', { name: T.practicarTemaSolo('Suma') })).toBeNull()
  })

  it('un grupo cerrado no se ofrece', async () => {
    conGrupos([grupo({ status: 'closed' })])
    const { container } = render(<TemasDeTuProfe />)
    // Se vacían las promesas pendientes: comprueba que NO se dibuja nada.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(container.innerHTML).toBe('')
  })

  it('sin temas abiertos dice qué hacer', async () => {
    conGrupos([grupo({ units: [], unidadesDePractica: [] })])
    render(<TemasDeTuProfe />)
    expect(await screen.findByText(T.sinTemas)).toBeTruthy()
  })

  it('AQ1 · con los grupos que trajo el servidor los dibuja ya y no los pide', () => {
    const pedir = vi.fn()
    vi.stubGlobal('fetch', pedir)
    const alResolver = vi.fn()
    render(<TemasDeTuProfe inicial={[grupo({ unidadesDePractica: unidades }) as never]} alResolver={alResolver} />)
    expect(screen.getByRole('heading', { name: T.temasDeTuProfe })).toBeTruthy()
    expect(pedir).not.toHaveBeenCalled()
  })

  it('AU4 · avisa con el alResolver de la última pintura, no con el del primer render', async () => {
    conGrupos([])
    const primero = vi.fn()
    const ultimo = vi.fn()
    const { rerender } = render(<TemasDeTuProfe alResolver={primero} />)
    rerender(<TemasDeTuProfe alResolver={ultimo} />)
    await waitFor(() => expect(ultimo).toHaveBeenCalledTimes(1))
    expect(primero).not.toHaveBeenCalled()
    expect(ultimo).toHaveBeenCalledTimes(1)
  })

  it('LS9 · un atajo arriba lleva a «Practicar por tu cuenta» y le da el foco', async () => {
    conGrupos([grupo({ unidadesDePractica: unidades })])
    render(<TemasDeTuProfe />)
    const atajo = await screen.findByRole('link', { name: /Ir a practicar por tu cuenta/ })
    const secciones = screen.getByRole('heading', { name: T.temasDeTuProfe })
    // El atajo va antes que las listas del profe (que no se mueven).
    expect(atajo.compareDocumentPosition(secciones) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(atajo)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: T.porTuCuenta }))
  })

  it('LS9 · sin grupo no hay atajo (el autodidacta no cambia)', async () => {
    conGrupos([])
    render(<TemasDeTuProfe />)
    const pedir = globalThis.fetch as ReturnType<typeof vi.fn>
    await waitFor(() => expect(pedir).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('link', { name: /por tu cuenta/ })).toBeNull())
  })
})

describe('BE6 · aviso mientras se arma y atajo', () => {
  it('al tocar un tema aparece el aviso con role=status y aria-live, y los otros botones quedan deshabilitados', async () => {
    conGrupos([grupo({ unidadesDePractica: unidades })])
    render(<TemasDeTuProfe />)
    await screen.findByRole('heading', { name: T.temasDeTuProfe })
    // La región de estado está siempre montada, pero vacía mientras no se arma nada.
    expect(document.querySelector('[data-armando-aviso]')?.textContent).toBe('')
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    fireEvent.click(screen.getByRole('button', { name: T.practicarTemaSolo('Suma') }))
    const aviso = document.querySelector('[data-armando-aviso]')!
    await waitFor(() => expect(aviso.textContent).toBe(T.armandoAviso(5)))
    expect(aviso.getAttribute('role')).toBe('status')
    expect((screen.getByRole('button', { name: T.armando }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('el atajo avisa a quien lo usa (para ocultar «Volver a Mis tareas»)', async () => {
    conGrupos([grupo({ unidadesDePractica: unidades })])
    const alIr = vi.fn()
    render(<TemasDeTuProfe alIrAPorTuCuenta={alIr} />)
    fireEvent.click(await screen.findByRole('link', { name: /Ir a practicar por tu cuenta/ }))
    expect(alIr).toHaveBeenCalledTimes(1)
  })
})

describe('LS10 · la bajada del bloque de práctica sin nota', () => {
  it('en /practicar dice lo mismo que en /aulas, desde una sola clave', async () => {
    conGrupos([grupo({ unidadesDePractica: unidades })])
    render(<TemasDeTuProfe />)
    expect(await screen.findByText('Elegí un tema para practicar. Un clic y empezás, sin nota.')).toBeTruthy()
    expect(T.practicarDetalle).toBe('Elegí un tema para practicar. Un clic y empezás, sin nota.')
  })
})
