// @vitest-environment jsdom
import { recordarQueHayAlguien } from '@/lib/sesion-vencida'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import { MisAulas } from './mis-aulas'
import { dejarPasar } from '@/tests/lib/turnos'

/** BK7 · `?codigo=1` lleva el foco al campo del código cuando la pantalla terminó de cargar. */
const consulta = vi.hoisted(() => ({ actual: '' }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(consulta.actual), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms: [], viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }) })),
  )
})
afterEach(() => {
  recordarQueHayAlguien(false)
  cleanup()
  vi.unstubAllGlobals()
})

describe('MisAulas · ?codigo=1 (BK7)', () => {
  it('con ?codigo el campo del código recibe el foco y se muestra', async () => {
    consulta.actual = 'codigo=1'
    render(<MisAulas />)
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('join-code')))
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
  it('sin ?codigo no roba el foco', async () => {
    consulta.actual = ''
    render(<MisAulas />)
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
    await vaciarPromesas()
    expect(document.activeElement).not.toBe(document.getElementById('join-code'))
  })
  it('LS157 · el cuadro «Sumarme a otro grupo» no está mientras carga: aparece al final, sin empujarse', async () => {
    consulta.actual = ''
    render(<MisAulas />)
    expect(document.getElementById('join-code')).toBeNull()
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
  })
})

describe('MisAulas · LS359 · doble envío', () => {
  it('Enter dos veces en el código manda un solo pedido de unirse', async () => {
    consulta.actual = ''
    let contestar!: () => void
    const enCamino = new Promise<void>((r) => (contestar = r))
    const f = vi.fn(async (url: string) => {
      // El primer pedido queda en camino mientras llega el segundo Enter: si contestara enseguida, no probaría la traba.
      if (url === '/api/classrooms/join') {
        await enCamino
        return { ok: true, status: 200, json: async () => ({ classroomId: 1, classroomName: 'Grupo de Prueba' }) }
      }
      return { ok: true, status: 200, json: async () => ({ classrooms: [], viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }) }
    })
    vi.stubGlobal('fetch', f)
    render(<MisAulas />)
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
    const campo = document.getElementById('join-code') as HTMLInputElement
    fireEvent.change(campo, { target: { value: 'ABC234' } })
    // LS452: es un formulario; Enter lo manda (user-event hace el envío implícito del navegador).
    campo.focus()
    await userEvent.keyboard('{Enter}{Enter}')
    const pedidos = () => f.mock.calls.filter(([u]) => u === '/api/classrooms/join')
    await waitFor(() => expect(pedidos().length).toBeGreaterThan(0))
    // Con el primero ya mandado, se deja lugar para un segundo que no tiene que salir.
    await dejarPasar(30)
    expect(pedidos()).toHaveLength(1)
    await act(async () => contestar())
  })
})

describe('MisAulas · LS412 · código incompleto', () => {
  it('con menos de 6 caracteres el error queda junto al campo (aria-invalid + aria-describedby), con foco, y se va al escribir; no se pide nada', async () => {
    consulta.actual = ''
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms: [], viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }) }))
    vi.stubGlobal('fetch', f)
    render(<MisAulas />)
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
    const campo = document.getElementById('join-code') as HTMLInputElement
    const llamadas = f.mock.calls.length
    fireEvent.change(campo, { target: { value: 'AB' } })
    // LS452: Enter en el campo envía el formulario.
    fireEvent.submit(campo.form!)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    const aviso = document.getElementById(campo.getAttribute('aria-describedby') ?? '')
    expect(aviso?.textContent).toContain('6 caracteres')
    expect(document.activeElement).toBe(campo)
    expect(f.mock.calls.length).toBe(llamadas)
    fireEvent.change(campo, { target: { value: 'ABC' } })
    expect(campo.getAttribute('aria-invalid')).toBeNull()
    expect(document.getElementById('join-code-error')).toBeNull()
  })
})

describe('MisAulas · LS425 · «Mis tareas» vacío', () => {
  it('sin ningún grupo: dice qué pasa y «Sumarme» lleva al campo del código', async () => {
    consulta.actual = ''
    render(<MisAulas />)
    expect(screen.queryByText(MIS_TAREAS_ALUMNO.sinGrupo.titulo)).toBeNull() // cargando no es vacío
    expect(await screen.findByText(MIS_TAREAS_ALUMNO.sinGrupo.titulo)).toBeTruthy()
    expect(screen.getByText(MIS_TAREAS_ALUMNO.sinGrupo.detalle)).toBeTruthy()
    // CD1: no manda a «pedirle el código a tu profe»; ofrece armar el plan propio como principal.
    expect(document.body.textContent).not.toContain('Pedile el código')
    expect(screen.getByRole('link', { name: MIS_TAREAS_ALUMNO.sinGrupo.prepararme }).getAttribute('href')).toBe('/autodidacta')
    // CD8: el campo del código ya está a la vista abajo: no hay un segundo botón que lo repita.
    expect(screen.queryByRole('button', { name: MIS_TAREAS_ALUMNO.sinGrupo.accion })).toBeNull()
    expect(document.getElementById('join-code')).toBeTruthy()
  })
})

describe('MisAulas · CD1 · vacío del invitado y mientras carga quién mira', () => {
  it('un invitado sin grupo ve el detalle del código y no «Prepararme para un examen»', async () => {
    consulta.actual = ''
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms: [], viewer: { isGuest: true, displayName: 'Invitado de Prueba' } }) })))
    render(<MisAulas />)
    expect(await screen.findByText(MIS_TAREAS_ALUMNO.sinGrupo.detalleInvitado)).toBeTruthy()
    expect(screen.queryByRole('link', { name: MIS_TAREAS_ALUMNO.sinGrupo.prepararme })).toBeNull()
    expect(screen.getByRole('button', { name: MIS_TAREAS_ALUMNO.sinGrupo.accion })).toBeTruthy()
  })

  it('mientras no se sabe quién mira (sin viewer), no se ofrece «Prepararme para un examen»', async () => {
    consulta.actual = ''
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ classrooms: [], viewer: null }) })))
    render(<MisAulas />)
    await screen.findByText(MIS_TAREAS_ALUMNO.sinGrupo.titulo)
    expect(screen.queryByRole('link', { name: MIS_TAREAS_ALUMNO.sinGrupo.prepararme })).toBeNull()
  })
})
