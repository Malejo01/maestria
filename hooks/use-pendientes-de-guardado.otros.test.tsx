// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'

/** EQC6.3 · Lo que quedó bajo un id anterior (se juntaron dos invitados, o entró con Google) se prueba una vez por carga. */
const m = vi.hoisted(() => ({ viewer: 'cuenta' }))
vi.mock('./use-viewer-id', () => ({ useViewerId: () => m.viewer }))

import { usePendientesDeGuardado } from './use-pendientes-de-guardado'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { dejarPasar } from '@/tests/lib/turnos'

const dejar = (viewer: string, id: string, duenio: string | undefined = viewer) =>
  localStorage.setItem(claveDePendiente(viewer, id), JSON.stringify({ clientAttemptId: id, cuerpo: { clientAttemptId: id, duenio }, creadoEl: new Date().toISOString() }))
const queda = (viewer: string, id: string) => localStorage.getItem(claveDePendiente(viewer, id))

let enviados: string[] = []
beforeEach(() => {
  localStorage.clear()
  enviados = []
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const { clientAttemptId: id } = JSON.parse(init!.body as string) as { clientAttemptId: string }
    enviados.push(id)
    if (id.startsWith('mio')) return Response.json({ quizAttemptId: 3 })
    if (id.startsWith('ajeno')) return Response.json({ codigo: 'resultado_de_otra_cuenta', error: 'x' }, { status: 409 })
    if (id.startsWith('vencido')) return Response.json({ error: 'La tarea ya venció.' }, { status: 403 })
    return new Response('', { status: 500 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('pendientes de otros dueños', () => {
  it('el que el servidor acepta se borra; los demás quedan como estaban, sin reintentos ni avisos', async () => {
    dejar('guest_viejo', 'mio-1')
    dejar('guest_ajeno', 'ajeno-1')
    dejar('guest_ajeno', 'vencido-1')
    dejar('guest_ajeno', 'caido-1')
    const antes = [queda('guest_ajeno', 'ajeno-1'), queda('guest_ajeno', 'vencido-1'), queda('guest_ajeno', 'caido-1')]
    const { result } = renderHook(() => usePendientesDeGuardado())
    await waitFor(() => expect(queda('guest_viejo', 'mio-1')).toBeNull())
    await waitFor(() => expect(enviados).toHaveLength(4))
    expect([queda('guest_ajeno', 'ajeno-1'), queda('guest_ajeno', 'vencido-1'), queda('guest_ajeno', 'caido-1')]).toEqual(antes)
    expect(result.current.cola!.rechazados()).toEqual([])

    // Otra pantalla en la misma carga no los vuelve a probar.
    renderHook(() => usePendientesDeGuardado())
    await dejarPasar(20)
    expect(enviados).toHaveLength(4)
  })

  it('uno sin `duenio` (anterior) no se manda: se guardaría a nombre de quien está ahora', async () => {
    m.viewer = 'otra-cuenta'
    localStorage.setItem(claveDePendiente('guest_x', 'mio-2'), JSON.stringify({ clientAttemptId: 'mio-2', cuerpo: { clientAttemptId: 'mio-2' }, creadoEl: new Date().toISOString() }))
    renderHook(() => usePendientesDeGuardado())
    await dejarPasar(20)
    expect(enviados).toEqual([])
    expect(queda('guest_x', 'mio-2')).not.toBeNull()
  })
})

describe('EQC6.4 · vencidos de otros dueños', () => {
  it('el que esperaba una sesión hace más de 14 días se descarta sin mandarlo, como en la cola propia; el reciente no', async () => {
    m.viewer = 'tercera-cuenta'
    const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString()
    const poner = (id: string, creadoEl: string, sinSesion: boolean) =>
      localStorage.setItem(claveDePendiente('guest_v', id), JSON.stringify({ clientAttemptId: id, cuerpo: { clientAttemptId: id, duenio: 'guest_v' }, creadoEl, sinSesion }))
    poner('mio-viejo', hace(15), true)
    poner('ajeno-nuevo', hace(13), true)
    poner('ajeno-sin-marca', hace(40), false)
    renderHook(() => usePendientesDeGuardado())
    await waitFor(() => expect(enviados).toHaveLength(2))
    expect(enviados.sort()).toEqual(['ajeno-nuevo', 'ajeno-sin-marca'])
    expect(queda('guest_v', 'mio-viejo')).toBeNull()
    expect(queda('guest_v', 'ajeno-nuevo')).not.toBeNull()
    expect(queda('guest_v', 'ajeno-sin-marca')).not.toBeNull()
  })
})
