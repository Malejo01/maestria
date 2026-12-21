// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** CN1 · Crear la materia escribiendo los temas, sin el archivo del programa: la lectura es local y no llama a la IA. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
vi.mock('@/components/autodidacta/archivo-del-programa', () => ({
  ArchivoDelPrograma: ({ onElegido }: { onElegido: (f: File) => void }) => (
    <button type="button" onClick={() => onElegido(new File(['x'], 'Antropologia.pdf', { type: 'application/pdf' }))}>
      Elegir programa de prueba
    </button>
  ),
}))

import { AutodidactaCliente as Pagina } from './autodidacta-cliente'
import { limitesDeLaFechaDeExamen } from '@/lib/autodidacta'
import { AUTODIDACTA } from '@/lib/textos'

const E = AUTODIDACTA.escribirTemas
const llamadas: { url: string; cuerpo: Record<string, unknown> | null }[] = []
let materias: unknown[]

beforeEach(() => {
  llamadas.length = 0
  materias = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
      llamadas.push({ url, cuerpo: init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null })
      if (url === '/api/curriculum/parse-program') {
        return { ok: true, status: 200, json: async () => ({ units: [{ name: 'Unidad A', topics: [{ name: 'Del archivo' }] }], extractionMethod: 'ai' }) }
      }
      if (init?.method === 'POST') return { ok: true, status: 200, json: async () => ({ id: 5 }) }
      return { ok: true, status: 200, json: async () => ({ disponible: true, materias, archivadas: [] }) }
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const sinParseProgram = () => expect(llamadas.filter((l) => l.url === '/api/curriculum/parse-program')).toEqual([])

async function abrirElCampo() {
  fireEvent.click(await screen.findByRole('button', { name: E.boton }))
  return (await screen.findByLabelText(E.etiqueta)) as HTMLTextAreaElement
}

describe('CN1 · escribir los temas', () => {
  it('el botón lleva aria-expanded y el campo etiqueta visible, ayuda unida, autoComplete y maxLength', async () => {
    render(<Pagina />)
    const boton = await screen.findByRole('button', { name: E.boton })
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    const campo = (await screen.findByLabelText(E.etiqueta)) as HTMLTextAreaElement
    expect(screen.getByText(E.etiqueta).tagName).toBe('LABEL')
    expect(document.getElementById(campo.getAttribute('aria-describedby')!.split(' ')[0])?.textContent).toBe(E.ayuda)
    expect(campo.getAttribute('autocomplete')).toBe('off')
    expect(Number(campo.getAttribute('maxlength'))).toBeGreaterThan(0)
    await waitFor(() => expect(document.activeElement).toBe(campo))
  })

  it('«Usar estos temas» muestra «Anotamos…» y la revisión, sin el aviso del método simple', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Unidad 1\n- Límites\n- Derivadas\nUnidad 2\nIntegrales; Series' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.anotamos(2, 4))).toBeTruthy()
    expect(screen.getByText(AUTODIDACTA.loLeido.vasACrear(2, 4))).toBeTruthy()
    expect(document.querySelector('[data-lectura-simple]')).toBeNull()
    expect(screen.queryByText(AUTODIDACTA.loLeido.avisoSimple)).toBeNull()
    sinParseProgram()
  })

  it('«Crear» manda las unidades sin área y nunca llama a parse-program', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Unidad 1\nLímites\nlimites\nDerivadas' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    await screen.findByText(E.anotamos(1, 2))
    fireEvent.change(screen.getByLabelText(AUTODIDACTA.nombre), { target: { value: 'Análisis' } })
    fireEvent.change(screen.getByLabelText(AUTODIDACTA.fechaExamen), { target: { value: limitesDeLaFechaDeExamen().min } })
    const crear = screen.getByRole('button', { name: AUTODIDACTA.crear }) as HTMLButtonElement
    await waitFor(() => expect(crear.disabled).toBe(false))
    fireEvent.click(crear)
    await waitFor(() => expect(llamadas.some((l) => l.url === '/api/autodidacta/materias')).toBe(true))
    const cuerpo = llamadas.find((l) => l.url === '/api/autodidacta/materias')!.cuerpo!
    expect(cuerpo.unidades).toEqual([{ name: 'Unidad 1', topics: [{ name: 'Límites' }, { name: 'Derivadas' }] }])
    expect('area' in cuerpo).toBe(false)
    sinParseProgram()
  })

  it('también desde «Agregar otra materia»', async () => {
    materias = [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }]
    render(<Pagina />)
    fireEvent.click(await screen.findByRole('button', { name: AUTODIDACTA.lista.agregarOtra }))
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Uno\nDos' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.anotamos(1, 2))).toBeTruthy()
    sinParseProgram()
  })

  it('elegir un archivo después reemplaza lo escrito; escribir después reemplaza lo leído', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Uno\nDos' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    await screen.findByText(E.anotamos(1, 2))
    fireEvent.click(screen.getByRole('button', { name: 'Elegir programa de prueba' }))
    expect(await screen.findByText(AUTODIDACTA.temasLeidos(1, 1))).toBeTruthy()
    expect(screen.queryByText(E.anotamos(1, 2))).toBeNull()
    expect(screen.queryByLabelText(E.etiqueta)).toBeNull()
    expect(screen.getByText(E.usamosElArchivo)).toBeTruthy()
    const otra = await abrirElCampo()
    fireEvent.change(otra, { target: { value: 'Solo uno' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.anotamos(1, 1))).toBeTruthy()
    expect(screen.queryByText(AUTODIDACTA.temasLeidos(1, 1))).toBeNull()
  })

  it('sin temas: el error queda junto al campo, con el foco, y no se arma nada', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: '  \n ' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    const aviso = await screen.findByText(E.sinTemas)
    expect(aviso.getAttribute('role')).toBe('alert')
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(campo.getAttribute('aria-describedby')).toContain(aviso.id)
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(screen.queryByText(/Anotamos/)).toBeNull()
  })

  it('con más de lo que entra, avisa que lo que sobra no se mandó', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: Array.from({ length: 201 }, (_, i) => `tema ${i}`).join('\n') } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.anotamos(1, 200))).toBeTruthy()
    expect(screen.getByText(E.recortado({ temas: 200 }))).toBeTruthy()
  })

  it('el texto de lo que falta nombra los dos caminos', async () => {
    render(<Pagina />)
    expect(await screen.findByText(AUTODIDACTA.faltaParaCrear(true, true))).toBeTruthy()
    expect(AUTODIDACTA.faltaParaCrear(true, false)).toMatch(/subí tu programa o escribí sus temas/)
  })

  it('solo viñetas: el error con la variante «con letras»', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: '-\n•\n1.' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.sinTemasConLetras)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(campo))
  })

  it('solo unidades: pide los temas debajo de cada unidad', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Unidad 1\nUnidad 2' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.sinTemasEnUnidades)).toBeTruthy()
  })

  it('un tema único largo se acepta con un aviso', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Resolución de ecuaciones diferenciales lineales de segundo orden con coeficientes constantes' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.anotamos(1, 1))).toBeTruthy()
    expect(screen.getByText(E.unSoloTema).getAttribute('role')).toBe('status')
  })

  it('un renglón que no entra se avisa con su cuenta', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Unidad 1\nLímites\n—\n\n3.' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.descartados(2))).toBeTruthy()
  })

  it('todo en un renglón: error junto al campo, con foco, y no se arma nada', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites, derivadas, integrales, series' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    const aviso = await screen.findByText(E.todoEnUnRenglon)
    expect(aviso.getAttribute('role')).toBe('alert')
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(screen.queryByText(/Anotamos/)).toBeNull()
  })

  it('editar el texto después de «Usar estos temas» invalida la lectura y avisa', async () => {
    render(<Pagina />)
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Uno\nDos' } })
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    await screen.findByText(E.anotamos(1, 2))
    fireEvent.change(campo, { target: { value: 'Uno\nDos\nTres' } })
    expect(screen.queryByText(E.anotamos(1, 2))).toBeNull()
    const estado = screen.getByText(E.cambiaste)
    expect(estado.getAttribute('role')).toBe('status')
    expect((screen.getByRole('button', { name: AUTODIDACTA.crear }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    expect(await screen.findByText(E.anotamos(1, 3))).toBeTruthy()
    expect(screen.queryByText(E.cambiaste)).toBeNull()
  })
})
