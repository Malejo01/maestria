// @vitest-environment jsdom
/** L56 · C674 (un link revocado no queda a la vista para copiar) y C677 (cuál es la recién generada y si queda otra que vale). */
import { useEffect, useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

/** La base de mentira: `router.refresh()` vuelve a dibujar la lista con lo que hay en ella. */
const servidor = vi.hoisted(() => ({ filas: [] as { id: number; vencida: boolean }[], refrescar: () => {} }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => servidor.refrescar() }) }))

import { DocentesDelInstituto } from '@/components/admin/instituciones/docentes-del-instituto'
import { GestionDeLaInstitucion, type InvitacionPendienteVista } from './gestion-de-la-institucion'
import { InvitarYRefrescar } from './invitar-y-refrescar'
import { INSTITUCION } from '@/lib/textos'

const T = INSTITUCION.invitar
const P = INSTITUCION.gestion.pendientes

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Cada POST crea la invitación siguiente (101, 102…); sin `conId`, el servidor no dice cuál es. */
function conServidor({ conId = true, antes = [] as number[], vencidas = [] as number[] } = {}) {
  let n = 100
  const falla = { proximo: false }
  servidor.filas = [...antes.map((id) => ({ id, vencida: false })), ...vencidas.map((id) => ({ id, vencida: true }))]
  vi.stubGlobal('fetch', vi.fn(async (url: string, opciones?: RequestInit) => {
    if (opciones?.method === 'DELETE') {
      servidor.filas = servidor.filas.filter((f) => f.id !== Number(url.split('/').pop()))
      return new Response('{}', { status: 200 })
    }
    if (falla.proximo) {
      falla.proximo = false
      return new Response('{}', { status: 500 })
    }
    n += 1
    servidor.filas = [{ id: n, vencida: false }, ...servidor.filas]
    return new Response(JSON.stringify({ ...(conId ? { id: n } : {}), token: `tok${n}`, venceEl: '2027-01-05T12:00:00.000Z' }), { status: 200 })
  }))
  return falla
}

const leer = (): InvitacionPendienteVista[] => servidor.filas.map((f) => ({ ...f, creada: `día ${f.id}`, vence: 'otro día' }))
function ConLista({ dibujar }: { dibujar: (filas: InvitacionPendienteVista[]) => React.ReactNode }) {
  const [filas, setFilas] = useState(leer)
  useEffect(() => {
    servidor.refrescar = () => act(() => setFilas(leer()))
  }, [])
  return dibujar(filas)
}
const coordinacion = () => render(<ConLista dibujar={(filas) => <><InvitarYRefrescar /><GestionDeLaInstitucion invitaciones={filas} docentes={[]} /></>} />)
const admin = () => render(<ConLista dibujar={(filas) => <DocentesDelInstituto institucionId={3} invitaciones={filas} docentes={[]} />} />)

const fila = (id: number) => document.querySelector(`[data-invitacion="${id}"]`) as HTMLElement
const campo = () => screen.queryByRole('textbox') as HTMLInputElement | null
const aviso = () => screen.queryByText(T.anteriorSigue)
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
    conServidor({ antes: [7] })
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
    conServidor({ conId: false, antes: [7] })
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
    expect(aviso()).toBeNull()
    await generar(102)
    expect(aviso()).toBeTruthy()
    expect(fila(102).textContent).toContain(P.recienGenerada)
    expect(fila(101).textContent).not.toContain(P.recienGenerada)
  })

  it('C677 · al revocar otra que no es la de la vista, el aviso se va, sin llevarse el foco al link', async () => {
    conServidor()
    montar()
    await generar(101)
    await generar(102)
    expect(aviso()).toBeTruthy()
    await revocar(101)
    expect(aviso()).toBeNull()
    expect(campo()?.value).toContain('tok102')
    expect(document.activeElement).not.toBe(campo())
  })

  it('C677 · se revoca la de la vista y queda una de antes: al generar, se avisa', async () => {
    conServidor()
    montar()
    await generar(101)
    await generar(102)
    await revocar(102)
    await generar(103)
    expect(aviso()).toBeTruthy()
  })

  it('C677 · después de un intento fallido, con una pendiente, se avisa', async () => {
    const falla = conServidor()
    montar()
    await generar(101)
    falla.proximo = true
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    await screen.findByRole('alert')
    await generar(102)
    expect(aviso()).toBeTruthy()
  })

  it('C677 · sin nada a la vista y con una pendiente en la lista (recién abierta la pantalla), se avisa', async () => {
    conServidor({ antes: [7] })
    montar()
    await generar(101)
    expect(aviso()).toBeTruthy()
  })

  it('C677 · si no queda ninguna otra pendiente, no se avisa; las vencidas no cuentan', async () => {
    conServidor({ vencidas: [8] })
    montar()
    await generar(101)
    expect(aviso()).toBeNull()
    await revocar(101)
    await generar(102)
    expect(aviso()).toBeNull()
  })

  it('C677 · cuenta la anterior aunque la lista todavía no se haya recargado', async () => {
    conServidor()
    montar()
    servidor.refrescar = () => {}
    await generar(101)
    await generar(102)
    expect(aviso()).toBeTruthy()
  })
})
