// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ImportarDeMoodle } from './importar-de-moodle'
import { IMPORTAR_MOODLE as T } from '@/lib/textos'

const XML = `<?xml version="1.0"?><quiz><question type="truefalse"><name><text>Suma</text></name><questiontext format="html"><text>&lt;p&gt;2 + 2 es 4.&lt;/p&gt;</text></questiontext><answer fraction="100"><text>true</text></answer><answer fraction="0"><text>false</text></answer></question></quiz>`

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (url === '/api/teacher/programs') return json({ programs: [{ id: 7, subjectName: 'A' }, { id: 8, subjectName: 'B' }] })
      if (url === '/api/teacher/banco/guardadas') return json({ disponible: true })
      if (url === '/api/teacher/banco/importar') {
        const cuerpo = JSON.parse(String(init?.body)) as { preguntas: { numero: number; nombre: string; tipo: string }[] }
        return json({ items: cuerpo.preguntas.map((p) => ({ numero: p.numero, nombre: p.nombre, tipo: p.tipo, estado: 'nueva' })), guardadas: 0 })
      }
      return json({})
    }),
  )
})
afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

describe('ImportarDeMoodle al banco (BB5)', () => {
  it('sin materia elegida, «Guardar» queda apagado con la nota; con materia, se prende', async () => {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    const boton = (await screen.findByRole('button', { name: T.banco.guardar(1) })) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(screen.getByText(T.banco.elegirLaMateria)).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: '8' } })
    await waitFor(() => expect((screen.getByRole('button', { name: T.banco.guardar(1) }) as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByText(T.banco.elegirLaMateria)).toBeNull()
  })
})

describe('ImportarDeMoodle · LS124c · «Revisando…» y el resumen del banco son una sola región', () => {
  it('el resumen entra en el mismo nodo que mostraba «Revisando…»', async () => {
    let soltar: () => void = () => {}
    const compuerta = new Promise<void>((r) => { soltar = r })
    const base = globalThis.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => {
      if (u === '/api/teacher/banco/importar') await compuerta
      return base(u, i)
    }))
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    const revisando = await screen.findByText(T.banco.revisando)
    expect(revisando.getAttribute('role')).toBe('status')
    soltar()
    await waitFor(() => expect(screen.queryByText(T.banco.revisando)).toBeNull())
    const resumen = container.querySelector('[data-vista-banco] > [role="status"]')
    expect(resumen).toBe(revisando)
    expect(resumen?.textContent).toBe(T.banco.resumen(1, 0, 0))
  })
})

describe('ImportarDeMoodle · LS118b2 · la región de «leyendo» no mueve el espaciado', () => {
  it('vive en un contenedor flex con gap, no en uno con space-y', async () => {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    const region = screen.getAllByRole('status').find((r) => r.parentElement?.className && r.parentElement.contains(container.querySelector('select'))) as HTMLElement
    expect(region).toBeTruthy()
    expect(region!.className).toContain('empty:sr-only')
    expect(region!.parentElement?.className).not.toMatch(/space-y/)
    expect(region!.parentElement?.className).toMatch(/flex-col/)
  })
})

describe('ImportarDeMoodle · LS118b · la región viva existe antes del «listo»', () => {
  it('la región de «listo» está desde el primer render, vacía, y el resultado entra en ese mismo nodo', async () => {
    const { container } = render(<ImportarDeMoodle />)
    await screen.findByRole('option', { name: 'B' })
    const regiones = () => screen.getAllByRole('status').filter((r) => r.className.includes('empty:sr-only'))
    const region = regiones()[0]
    expect(region.textContent).toBe('')
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File([XML], 'q.xml', { type: 'application/xml' })] } })
    await screen.findByRole('button', { name: T.banco.guardar(1) })
    fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: '8' } })
    await waitFor(() => expect((screen.getByRole('button', { name: T.banco.guardar(1) }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: T.banco.guardar(1) }))
    await waitFor(() => expect(container.querySelector('[data-importado-banco]')).toBeTruthy())
    expect(regiones()[0]).toBe(region)
    expect(region.contains(container.querySelector('[data-importado-banco]'))).toBe(true)
  })
})
