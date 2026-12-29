// @vitest-environment jsdom
/** L56 · C674 (un link revocado no queda a la vista para copiar) y C677 (cuál es la recién generada y qué pasa con la anterior). */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { DocentesDelInstituto } from '@/components/admin/instituciones/docentes-del-instituto'
import { GestionDeLaInstitucion } from './gestion-de-la-institucion'
import { InvitarDocente } from './invitar-docente'
import { INSTITUCION } from '@/lib/textos'

const T = INSTITUCION.invitar
const P = INSTITUCION.gestion.pendientes

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Cada POST crea la invitación siguiente (101, 102…); sin `conId`, el servidor no dice cuál es. */
function conServidor(conId = true) {
  let n = 100
  vi.stubGlobal('fetch', vi.fn(async (_url: string, opciones?: RequestInit) => {
    if (opciones?.method === 'DELETE') return new Response('{}', { status: 200 })
    n += 1
    return new Response(JSON.stringify({ ...(conId ? { id: n } : {}), token: `tok${n}`, venceEl: '2027-01-05T12:00:00.000Z' }), { status: 200 })
  }))
}

const invitaciones = [101, 102, 7].map((id) => ({ id, creada: `día ${id}`, vence: 'otro día', vencida: false }))
const coordinacion = () => render(<><InvitarDocente /><GestionDeLaInstitucion invitaciones={invitaciones} docentes={[]} /></>)
const admin = () => render(<DocentesDelInstituto institucionId={3} invitaciones={invitaciones} docentes={[]} />)

const fila = (id: number) => document.querySelector(`[data-invitacion="${id}"]`) as HTMLElement
const campo = () => screen.queryByRole('textbox') as HTMLInputElement | null
async function generar(n: number) {
  fireEvent.click(screen.getByRole('button', { name: T.boton }))
  await waitFor(() => expect(campo()?.value).toContain(`tok${n}`))
}
async function revocar(id: number) {
  fireEvent.click(fila(id).querySelector('button')!)
  fireEvent.click(await screen.findByRole('button', { name: P.revocarDialogo.si }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
}

describe.each([['la coordinación', coordinacion], ['el admin', admin]])('%s', (_quien, montar) => {
  it('C674 · al revocar el link a la vista, desaparece; al revocar otro, sigue', async () => {
    conServidor()
    montar()
    await generar(101)
    await revocar(7)
    expect(campo()?.value).toContain('tok101')
    await revocar(101)
    expect(campo()).toBeNull()
    expect(screen.queryByRole('button', { name: T.copiar })).toBeNull()
    expect(screen.queryByText(T.listo)).toBeNull()
  })

  it('C674 · si no se sabe cuál es, se oculta ante cualquier revocación', async () => {
    conServidor(false)
    montar()
    await generar(101)
    await revocar(7)
    expect(campo()).toBeNull()
  })

  it('C677 · la fila recién generada lo dice, y al generar otra se avisa que la anterior sigue valiendo', async () => {
    conServidor()
    montar()
    expect(screen.queryByText(P.recienGenerada)).toBeNull()
    await generar(101)
    expect(screen.getAllByText(P.recienGenerada)).toHaveLength(1)
    expect(fila(101).textContent).toContain(P.recienGenerada)
    expect(screen.queryByText(T.anteriorSigue)).toBeNull()
    await generar(102)
    expect(screen.getByText(T.anteriorSigue)).toBeTruthy()
    expect(fila(102).textContent).toContain(P.recienGenerada)
    expect(fila(101).textContent).not.toContain(P.recienGenerada)
  })

  it('C677 · al revocar otra que no es la de la vista, deja de decirse que la anterior sigue valiendo, sin llevarse el foco al link', async () => {
    conServidor()
    montar()
    await generar(101)
    await generar(102)
    expect(screen.getByText(T.anteriorSigue)).toBeTruthy()
    await revocar(101)
    expect(screen.queryByText(T.anteriorSigue)).toBeNull()
    expect(campo()?.value).toContain('tok102')
    expect(document.activeElement).not.toBe(campo())
  })

  it('C677 · si la anterior se revocó, no se dice que sigue valiendo', async () => {
    conServidor()
    montar()
    await generar(101)
    await revocar(101)
    await generar(102)
    expect(screen.queryByText(T.anteriorSigue)).toBeNull()
  })
})
