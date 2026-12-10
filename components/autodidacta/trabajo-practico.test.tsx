// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TrabajoPractico } from './trabajo-practico'
import { TRABAJO_PRACTICO as T } from '@/lib/textos'

const consigna = (id: string, tema: string) => ({ id, tema, tipo: 'explicar', enunciado: `Explicá ${tema} con tus palabras.`, guia: 'g', criterios: ['Define el concepto', 'Da un ejemplo'] })
const consignas = [consigna('c1', 'Fracciones'), consigna('c2', 'Proporcionalidad')]
const correcciones = [
  { consignaId: 'c1', tema: 'Fracciones', nivel: 'logrado', bien: 'Definiste bien.', falto: 'Nada importante.', sugerencia: 'Probá con otro ejemplo.' },
  { consignaId: 'c2', tema: 'Proporcionalidad', nivel: 'inicial', bien: 'Intentaste.', falto: 'La constante.', sugerencia: 'Repasá la constante.' },
]
const largo = 'Una respuesta escrita con bastante detalle.'

let alTerminar: ReturnType<typeof vi.fn<() => void>>
beforeEach(() => {
  alTerminar = vi.fn<() => void>()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function simular(corregir: () => Response | Promise<Response> = () => Response.json({ correcciones, porTema: [] })) {
  const f = vi.fn(async (_url: string, init?: RequestInit) => {
    const { accion } = JSON.parse(String(init?.body))
    return accion === 'generar' ? Response.json({ consignas, firma: 'f1', emitidoEn: 123 }) : corregir()
  })
  vi.stubGlobal('fetch', f)
  return f
}

describe('BI3 · TrabajoPractico', () => {
  it('pide las consignas una sola vez y muestra un campo por consigna', async () => {
    const f = simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones', 'Proporcionalidad']} alTerminar={alTerminar} />)
    expect(screen.getByRole('status').textContent).toContain(T.armando)
    await screen.findAllByRole('textbox')
    expect(screen.getAllByRole('textbox')).toHaveLength(2)
    expect(new Set(screen.getAllByRole('textbox').map((t) => t.getAttribute('aria-label'))).size).toBe(2)
    expect(f).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ accion: 'generar', temas: ['Fracciones', 'Proporcionalidad'] })
  })

  it('«Entregar» espera a que haya una respuesta por consigna', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox')
    const entregar = screen.getByRole('button', { name: T.entregar }) as HTMLButtonElement
    expect(entregar.disabled).toBe(true)
    fireEvent.change(campos[0], { target: { value: largo } })
    expect(entregar.disabled).toBe(true)
    fireEvent.change(campos[1], { target: { value: largo } })
    expect(entregar.disabled).toBe(false)
  })

  it('mientras corrige avisa con role=status y después muestra la devolución sin nota', async () => {
    let soltar!: () => void
    simular(() => new Promise((ok) => (soltar = () => ok(Response.json({ correcciones, porTema: [] })))))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox')
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(T.corrigiendo))
    soltar()
    const h = await screen.findByText(T.devolucionTitulo)
    await waitFor(() => expect(document.activeElement).toBe(h))
    expect(screen.getByText(T.nivelDe('Logrado'))).toBeTruthy()
    expect(screen.getByText(T.nivelDe('Inicial'))).toBeTruthy()
    expect(screen.getByText('Definiste bien.')).toBeTruthy()
    expect(screen.getByText('La constante.')).toBeTruthy()
    expect(screen.getByText('Repasá la constante.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\b\d+(,\d)?\s*\/\s*10\b/)
    fireEvent.click(screen.getByRole('button', { name: T.volver }))
    expect(alTerminar).toHaveBeenCalledTimes(1)
  })

  it('si la corrección falla, avisa y conserva lo escrito', async () => {
    simular(() => Response.json({ error: T.noSePudoCorregir }, { status: 502 }))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox')
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    const alerta = await screen.findByRole('alert')
    // El foco se mueve en un efecto posterior al render: con la máquina cargada no es instantáneo.
    await waitFor(() => expect(document.activeElement).toBe(alerta))
    expect((screen.getAllByRole('textbox')[0] as HTMLTextAreaElement).value).toBe(largo)
    expect((screen.getByRole('button', { name: T.entregar }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('si no se pueden armar las consignas (por ejemplo, sin pase), muestra el motivo y deja volver', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Ya usaste lo gratis de esta materia.' }, { status: 402 })))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    expect((await screen.findByRole('alert')).textContent).toContain('Ya usaste lo gratis')
    fireEvent.click(screen.getByRole('button', { name: T.volver }))
    expect(alTerminar).toHaveBeenCalled()
  })
})

describe('BK6 · TrabajoPractico con la sesión vencida', () => {
  it('si venció al armar las consignas, no pinta un segundo alerta y deja volver', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'sesion_vencida' }, { status: 401 })))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    expect(await screen.findByRole('button', { name: T.volver })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
