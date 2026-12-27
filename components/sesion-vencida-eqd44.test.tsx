// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AvisoSesionVencida } from '@/components/sistema/aviso-sesion-vencida'
import { EstadoDelGuardado } from '@/components/estado-del-guardado'
import { EntregaEnElEquipo } from '@/components/alumno/entrega-en-el-equipo'
import { claveDePendiente, yaCerro } from '@/lib/guardado-pendiente'
import { EVENTO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { SESION_VENCIDA as T } from '@/lib/textos'
import { leerFuente as fuente } from '../tests/lib/fuente'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  window.history.pushState({}, '', '/')
  vi.unstubAllGlobals()
})

const AYER = new Date(Date.now() - 86_400_000).toISOString()
const MANANA = new Date(Date.now() + 86_400_000).toISOString()
const pendiente = (id: string, cierraEl: string) =>
  window.localStorage.setItem(claveDePendiente('v1', id), JSON.stringify({ clientAttemptId: id, cuerpo: { assignmentId: 3 }, creadoEl: new Date().toISOString(), sinSesion: true, cierra: true, cierraEl }))

describe('EQD4.4 · con la tarea ya cerrada no se pide entrar «antes de que cierre»', () => {
  it('yaCerro', () => {
    expect([yaCerro(AYER), yaCerro(MANANA), yaCerro(null), yaCerro('x')]).toEqual([true, false, false, false])
  })

  it('en la franja del guardado', () => {
    render(<EstadoDelGuardado estado={{ tipo: 'sesion-vencida' }} conCierre cerro />)
    expect(screen.getByText(T.tareaCerrada(1))).toBeTruthy()
    expect(document.body.textContent).not.toContain('antes de que cierre')
  })

  it('en la lista de tareas caída', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401 })))
    pendiente('a', AYER)
    render(<EntregaEnElEquipo viewerId="v1" sinLista alMandarse={() => {}} />)
    expect(document.querySelector('[data-entrega-guardada]')!.textContent).toBe(T.tareaCerrada(1))
  })

  it('los resultados miran la fecha y la guardan con el pendiente', () => {
    const r = fuente('components/results-screen.tsx')
    expect(r).toContain('cierraEl: config.dueAt')
    expect(r).toContain('SESION_VENCIDA.tareaCerrada(1)')
    expect(r).toContain('cerro={yaCerro(config?.dueAt)}')
  })
})

const abrirFranja = (props: { esInvitado: boolean }) => {
  render(<AvisoSesionVencida {...props} />)
  act(() => void window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA)))
}

describe('EQD4.4 · la franja del invitado', () => {
  it('se puede cerrar', async () => {
    abrirFranja({ esInvitado: true })
    fireEvent.click(screen.getByRole('button', { name: T.cerrar }))
    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('en «Me preparo solo» (la invitada del portal) no la manda a su docente', () => {
    window.history.pushState({}, '', '/autodidacta/5')
    abrirFranja({ esInvitado: true })
    expect(screen.getByRole('alert').textContent).toContain(T.detalleInvitadoDelPortal)
    expect(screen.getByRole('alert').textContent).not.toMatch(/docente|link personal/)
  })
})

describe('EQD4.4 · explicar y revancha dicen que la sesión venció', () => {
  it.each(['components/quiz-engine.tsx', 'components/results-screen.tsx', 'components/explanation-modal.tsx'])('%s', (ruta) => {
    expect(fuente(ruta)).toMatch(/esRespuestaDeSesionVencida\((response|res)\)[\s\S]{0,200}SESION_VENCIDA\.titulo/)
  })
})
