// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { moverBorradoresDelInvitado } from './traspaso-invitado'

/** C652 · Los cuestionarios a medias de una materia pasan a la cuenta solo con un traspaso confirmado. Datos ficticios. */
const { olvidarViewer } = vi.hoisted(() => ({ olvidarViewer: vi.fn() }))
vi.mock('@/lib/viewer-cliente', () => ({ olvidarViewer }))

const borrador = (materia: number, actualizadoEl: string, extra: object = {}) =>
  JSON.stringify({ version: 1, id: `materia-${materia}`, ordenDePreguntas: ['q'], huellas: ['h'], answers: [], currentIndex: 0, startedAt: null, venceEl: null, actualizadoEl, config: { subject: 'x', autodidacta: { programId: materia, tipo: 'practica', portal: { slug: 's', nombre: 'n' } } }, ...extra })
const clave = (quien: string, materia: number) => `maestria:borrador:${quien}:materia-${materia}`
const respuesta = { claimed: true, borradores: { de: ['guest_a', 'guest_b'], a: 'cuenta1' } }
const leer = (c: string) => JSON.parse(window.localStorage.getItem(c) ?? 'null')

beforeEach(() => {
  window.localStorage.clear()
  olvidarViewer.mockReset()
})

describe('L53 · moverBorradoresDelInvitado', () => {
  it('pasa los de las materias, de los dos invitados, sin el portal, y olvida al viewer', () => {
    window.localStorage.setItem(clave('guest_a', 7), borrador(7, '2026-12-29T10:00:00Z'))
    window.localStorage.setItem(clave('guest_b', 8), borrador(8, '2026-12-29T10:00:00Z'))
    moverBorradoresDelInvitado(respuesta)
    expect(leer(clave('cuenta1', 7)).config.autodidacta).toEqual({ programId: 7, tipo: 'practica' })
    expect(leer(clave('cuenta1', 8)).id).toBe('materia-8')
    expect(window.localStorage.getItem(clave('guest_a', 7))).toBeNull()
    expect(window.localStorage.getItem(clave('guest_b', 8))).toBeNull()
    expect(olvidarViewer).toHaveBeenCalled()
  })

  it('no toca los de otro invitado, la práctica suelta ni las tareas', () => {
    const otros = [clave('guest_otra', 7), 'maestria:borrador:guest_a:practica', 'maestria:borrador:guest_a:tarea-1']
    for (const c of otros) window.localStorage.setItem(c, borrador(7, '2026-12-29T10:00:00Z'))
    moverBorradoresDelInvitado(respuesta)
    for (const c of otros) expect(window.localStorage.getItem(c)).not.toBeNull()
    expect(window.localStorage.getItem(clave('cuenta1', 7))).toBeNull()
  })

  it('si la cuenta ya tiene uno más nuevo, se queda el de la cuenta', () => {
    window.localStorage.setItem(clave('guest_a', 7), borrador(7, '2026-12-28T10:00:00Z'))
    window.localStorage.setItem(clave('cuenta1', 7), borrador(7, '2026-12-29T10:00:00Z', { currentIndex: 3 }))
    moverBorradoresDelInvitado(respuesta)
    expect(leer(clave('cuenta1', 7)).currentIndex).toBe(3)
  })

  it.each([
    ['no hubo reclamo', { claimed: false, reason: 'preguntar', borradores: respuesta.borradores }],
    ['sin datos', { claimed: true }],
    ['un origen que no es de invitado', { claimed: true, borradores: { de: ['cuenta9'], a: 'cuenta1' } }],
    ['nada', null],
  ])('%s: no mueve nada', (_, r) => {
    window.localStorage.setItem(clave('guest_a', 7), borrador(7, '2026-12-29T10:00:00Z'))
    window.localStorage.setItem(clave('cuenta9', 7), borrador(7, '2026-12-29T10:00:00Z'))
    moverBorradoresDelInvitado(r)
    expect(window.localStorage.getItem(clave('guest_a', 7))).not.toBeNull()
    expect(window.localStorage.getItem(clave('cuenta9', 7))).not.toBeNull()
    expect(window.localStorage.getItem(clave('cuenta1', 7))).toBeNull()
  })
})
