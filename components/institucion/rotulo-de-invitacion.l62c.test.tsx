// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L62-6 · El campo «¿Para quién es?» al invitar, y el rótulo en las dos listas. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { InvitarDocente } from './invitar-docente'
import { GestionDeLaInstitucion } from './gestion-de-la-institucion'
import { DocentesDelInstituto } from '@/components/admin/instituciones/docentes-del-instituto'
import { INSTITUCION as T } from '@/lib/textos'

let pedidos: (RequestInit | undefined)[] = []
beforeEach(() => {
  pedidos = []
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    pedidos.push(init)
    return new Response(JSON.stringify({ id: 1, token: 'tok', venceEl: '2027-01-10T00:00:00Z' }))
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const generar = () => fireEvent.click(screen.getByRole('button', { name: T.invitar.boton }))

describe('L62-6 · al invitar', () => {
  it('Enter en el campo genera el link de docente: el botón envía el formulario', async () => {
    render(<InvitarDocente conRotulo />)
    const campo = screen.getByLabelText(T.invitar.paraQuien) as HTMLInputElement
    const boton = screen.getByRole('button', { name: T.invitar.boton }) as HTMLButtonElement
    expect(boton.type).toBe('submit')
    expect(campo.form).toBe(boton.form)
    fireEvent.change(campo, { target: { value: 'Ana' } })
    fireEvent.submit(campo.form!)
    await screen.findByLabelText(T.invitar.copiar, { selector: 'input' })
    expect(pedidos).toHaveLength(1)
    expect(JSON.parse(String(pedidos[0]?.body))).toEqual({ paraQuien: 'Ana' })
  })

  it('sin la columna no se pide', () => {
    render(<InvitarDocente />)
    expect(screen.queryByLabelText(T.invitar.paraQuien)).toBeNull()
  })

  it('lo escrito viaja en el cuerpo, no en la dirección, y el link no lo lleva', async () => {
    render(<InvitarDocente conRotulo />)
    const campo = screen.getByLabelText(T.invitar.paraQuien) as HTMLInputElement
    expect(campo.maxLength).toBe(80)
    fireEvent.change(campo, { target: { value: ' Ana ' } })
    generar()
    const link = (await screen.findByLabelText(T.invitar.copiar, { selector: 'input' })) as HTMLInputElement
    expect(JSON.parse(String(pedidos[0]?.body))).toEqual({ paraQuien: 'Ana' })
    expect(link.value).not.toContain('Ana')
    await waitFor(() => expect(campo.value).toBe(''))
  })

  it('si el servidor rechaza el rótulo, el campo queda marcado con el motivo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'No sirve.' }), { status: 400 })))
    render(<InvitarDocente conRotulo />)
    const campo = screen.getByLabelText(T.invitar.paraQuien)
    fireEvent.change(campo, { target: { value: 'Ana' } })
    generar()
    expect((await screen.findByRole('alert')).textContent).toBe('No sirve.')
    expect(campo.getAttribute('aria-invalid')).toBe('true')
  })

  it('vacío: el pedido es el de siempre', async () => {
    render(<InvitarDocente conRotulo />)
    generar()
    await screen.findByLabelText(T.invitar.copiar, { selector: 'input' })
    expect(pedidos[0]).toEqual({ method: 'POST' })
  })
})

describe('L62-6 · en las listas', () => {
  const fila = { id: 5, creada: 'x', vence: 'y', vencida: false, paraQuien: 'Ana' }

  it('la coordinación lo ve', () => {
    render(<GestionDeLaInstitucion invitaciones={[fila]} docentes={[]} />)
    expect(screen.getByText(T.gestion.pendientes.paraQuien('Ana'))).toBeTruthy()
  })

  it('el admin lo ve', () => {
    render(<DocentesDelInstituto institucionId={3} invitaciones={[fila]} docentes={[]} />)
    expect(screen.getByText(T.gestion.pendientes.paraQuien('Ana'))).toBeTruthy()
  })
})
