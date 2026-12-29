// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L39-a (C531) · El formulario está plegado y acreditar pide confirmar. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { AcreditarPlan } from './acreditar-plan'
import { PLANES_ADMIN as T } from '@/lib/textos'

const pedir = vi.fn()
beforeEach(() => {
  pedir.mockReset().mockResolvedValue(new Response(JSON.stringify({ venceEl: '2027-01-27T12:00:00Z' }), { status: 200 }))
  vi.stubGlobal('fetch', pedir)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const abrir = () => fireEvent.click(screen.getByRole('button', { name: T.abrirFormularioDe('Docente ficticia') }))
const enviar = () => screen.getByRole('button', { name: 'Acreditar' })
function montar() {
  render(<AcreditarPlan docenteId="d1" docenteNombre="Docente ficticia" nivelActual={null} />)
}

describe('C531 · acreditar', () => {
  it('el formulario arranca plegado', () => {
    montar()
    expect(screen.queryByRole('button', { name: 'Acreditar' })).toBeNull()
    expect(screen.getByRole('button', { name: T.abrirFormularioDe('Docente ficticia') }).getAttribute('aria-expanded')).toBe('false')
    abrir()
    expect(screen.getByRole('button', { name: T.abrirFormularioDe('Docente ficticia') }).getAttribute('aria-expanded')).toBe('true')
    expect(enviar()).toBeTruthy()
  })

  it('pide confirmar antes de mandar nada, y nombra a quién', async () => {
    montar()
    abrir()
    fireEvent.click(enviar())
    expect(await screen.findByRole('alertdialog', { name: T.confirmar.titulo('Docente ficticia') })).toBeTruthy()
    expect(pedir).not.toHaveBeenCalled()
  })

  it('«No acreditar» no manda nada y el foco vuelve al botón', async () => {
    montar()
    abrir()
    enviar().focus()
    fireEvent.click(enviar())
    fireEvent.click(await screen.findByRole('button', { name: T.confirmar.no }))
    await waitFor(() => expect(document.activeElement).toBe(enviar()))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(pedir).not.toHaveBeenCalled()
  })

  it('al confirmar manda una sola vez, avisa y el foco vuelve al botón', async () => {
    montar()
    abrir()
    fireEvent.click(enviar())
    fireEvent.click(await screen.findByRole('button', { name: T.confirmar.si }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Acreditado hasta el 27/1/2027'))
    await waitFor(() => expect(document.activeElement).toBe(enviar()))
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(JSON.parse(pedir.mock.calls[0][1].body)).toMatchObject({ docenteId: 'd1', dias: 30, nivel: 1 })
  })

  it('si falla, lo dice', async () => {
    pedir.mockRejectedValue(new TypeError('Failed to fetch'))
    montar()
    abrir()
    fireEvent.click(enviar())
    fireEvent.click(await screen.findByRole('button', { name: T.confirmar.si }))
    expect((await screen.findByRole('alert')).textContent).toBeTruthy()
  })
})

describe('L39-d · el botón que despliega', () => {
  it('nombra a la docente para el lector de pantalla', () => {
    montar()
    expect(screen.getByRole('button', { name: 'Acreditar un pago de Docente ficticia' }).textContent).toBe(T.abrirFormulario)
  })
})
