// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ListaDelBanco } from './banco-de-preguntas'
import { BANCO as T, CARGA_FALLIDA } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

/** L44 · C563: si la carga del Banco falla, se dice y se puede reintentar. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }))

const facetas = { materias: [], unidades: [], temas: [], tipos: [] }
const bien = () => new Response(JSON.stringify({ preguntas: [], total: 0, facetas }))
const mal = () => new Response(JSON.stringify({ error: 'detalle interno' }), { status: 500 })

afterEach(() => {
  cleanup()
  olvidarLecturas()
  vi.unstubAllGlobals()
})

describe('C563 · la carga del Banco falla', () => {
  it('muestra el bloque con el texto y «Reintentar», sin el vacío ni el detalle técnico', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mal()))
    render(<ListaDelBanco />)
    expect(await screen.findByText('No pudimos cargar tu banco.')).toBeTruthy()
    expect(screen.getByText('Tus preguntas están guardadas. Probá de nuevo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: CARGA_FALLIDA.reintentar })).toBeTruthy()
    expect(screen.queryByText(T.sinPreguntas.titulo)).toBeNull()
    expect(document.body.textContent).not.toContain('detalle interno')
  })

  it('«Reintentar» vuelve a pedir y, si anda, saca el bloque', async () => {
    const pedir = vi.fn(async () => mal())
    vi.stubGlobal('fetch', pedir)
    render(<ListaDelBanco />)
    const boton = await screen.findByRole('button', { name: CARGA_FALLIDA.reintentar })
    pedir.mockImplementation(async () => bien())
    fireEvent.click(boton)
    expect(await screen.findByText(T.sinPreguntas.titulo)).toBeTruthy()
    expect(screen.queryByText('No pudimos cargar tu banco.')).toBeNull()
    expect(pedir).toHaveBeenCalledTimes(2)
  })
})
