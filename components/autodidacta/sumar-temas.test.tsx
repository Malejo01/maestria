// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SumarTemas } from './sumar-temas'
import { AUTODIDACTA } from '@/lib/textos'
import type { ProgramUnit } from '@/lib/types'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const unidades: ProgramUnit[] = [
  { id: 'u1', name: 'Límites', topics: [{ id: 'a', name: 'Continuidad' }] },
  { id: 'u2', name: 'Derivadas', topics: [{ id: 'b', name: 'Regla de la cadena' }] },
]
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const T = AUTODIDACTA.sumarTemas

const abrir = (props: Partial<React.ComponentProps<typeof SumarTemas>> = {}) => {
  render(<SumarTemas id={7} unidades={unidades} alGuardar={() => {}} {...props} />)
  fireEvent.click(screen.getByRole('button', { name: T.boton }))
}
const escribir = (v: string) => fireEvent.change(screen.getByLabelText(AUTODIDACTA.escribirTemas.etiqueta), { target: { value: v } })

describe('CO1 · SumarTemas', () => {
  it('el botón tiene aria-expanded, mide 44 px y abre el formulario con la última unidad elegida', () => {
    render(<SumarTemas id={7} unidades={unidades} alGuardar={() => {}} />)
    const b = screen.getByRole('button', { name: T.boton })
    expect(b.getAttribute('aria-expanded')).toBe('false')
    expect(b.className).toContain('min-h-11')
    expect(b.getAttribute('aria-controls')).toBeNull()
    fireEvent.click(b)
    expect((screen.getByLabelText(T.unidadLabel) as HTMLSelectElement).value).toBe('u2')
  })

  it('CO1 · aria-expanded sigue al formulario y aria-controls apunta a un id que existe', () => {
    render(<SumarTemas id={7} unidades={unidades} alGuardar={() => {}} />)
    const b = screen.getByRole('button', { name: T.boton })
    fireEvent.click(b)
    expect(b.getAttribute('aria-expanded')).toBe('true')
    const destino = b.getAttribute('aria-controls')
    expect(destino).toBeTruthy()
    expect(document.getElementById(destino as string)).toBeTruthy()
  })

  it('el select ofrece las unidades y «Una unidad nueva»; con ella aparece el campo del nombre', () => {
    abrir()
    const select = screen.getByLabelText(T.unidadLabel) as HTMLSelectElement
    expect([...select.options].map((o) => o.textContent)).toEqual(['1. Límites', '2. Derivadas', T.unidadNueva])
    expect(screen.queryByLabelText(T.nombreLabel)).toBeNull()
    fireEvent.change(select, { target: { value: select.options[2].value } })
    const nombre = screen.getByLabelText(T.nombreLabel)
    expect(nombre.getAttribute('aria-describedby')).toBeTruthy()
    expect(nombre.getAttribute('autocomplete')).toBe('off')
  })

  it('el campo de temas tiene etiqueta, ayuda unida y maxLength', () => {
    abrir()
    const campo = screen.getByLabelText(AUTODIDACTA.escribirTemas.etiqueta)
    expect(campo.getAttribute('maxlength')).toBe('30000')
    expect(campo.getAttribute('autocomplete')).toBe('off')
    expect(document.getElementById(campo.getAttribute('aria-describedby') as string)?.textContent).toContain(AUTODIDACTA.escribirTemas.ayuda)
  })

  it('manda solo nombres y la unidad, nunca ids de tema, y avisa cuántos sumó y cuántos ya estaban', async () => {
    const fetchMock = vi.fn(async (..._a: unknown[]) => json({ sumados: 2, yaEstaban: 1, unidades: 2 }))
    vi.stubGlobal('fetch', fetchMock)
    const alGuardar = vi.fn()
    abrir({ alGuardar })
    escribir('Series\nSucesiones\nseries')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    await waitFor(() => expect(alGuardar).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/autodidacta/7')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ agregar: [{ unidad: 'u2', temas: ['Series', 'Sucesiones'] }] })
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(`${T.sumados(2)} ${T.yaEstaban(1)}`))
    expect(fetchMock.mock.calls.every(([u]) => !/parse-program|generate-quiz/.test(String(u)))).toBe(true)
  })

  it('un encabezado abre una unidad nueva y lo de antes cae en la elegida', async () => {
    const fetchMock = vi.fn(async (..._a: unknown[]) => json({ sumados: 3, yaEstaban: 0, unidades: 3 }))
    vi.stubGlobal('fetch', fetchMock)
    abrir()
    fireEvent.change(screen.getByLabelText(T.unidadLabel), { target: { value: 'u1' } })
    escribir('Series\nUnidad 3: Integrales\nPartes\nSustitución')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({
      agregar: [
        { unidad: 'u1', temas: ['Series'] },
        { unidad: null, nombre: 'Unidad 3: Integrales', temas: ['Partes', 'Sustitución'] },
      ],
    })
  })

  it('con «Una unidad nueva» manda su nombre', async () => {
    const fetchMock = vi.fn(async (..._a: unknown[]) => json({ sumados: 1, yaEstaban: 0, unidades: 3 }))
    vi.stubGlobal('fetch', fetchMock)
    abrir()
    fireEvent.change(screen.getByLabelText(T.unidadLabel), { target: { value: (screen.getByLabelText(T.unidadLabel) as HTMLSelectElement).options[2].value } })
    fireEvent.change(screen.getByLabelText(T.nombreLabel), { target: { value: 'Extras' } })
    escribir('Series')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ agregar: [{ unidad: null, nombre: 'Extras', temas: ['Series'] }] })
  })

  it('los errores de la lectura salen junto al campo, con el foco ahí, y no se llama a la red', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    abrir()
    const campo = screen.getByLabelText(AUTODIDACTA.escribirTemas.etiqueta)
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe(AUTODIDACTA.escribirTemas.sinTemas)
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(campo.getAttribute('aria-describedby')).toContain(alerta.id)
    escribir('Unidad 1\nUnidad 2')
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    expect((await screen.findByRole('alert')).textContent).toBe(AUTODIDACTA.escribirTemas.sinTemasEnUnidades)
    escribir('Uno, dos, tres, cuatro, cinco, seis, siete, ocho, nueve, diez, once, doce')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    expect((await screen.findByRole('alert')).textContent).toBe(AUTODIDACTA.escribirTemas.todoEnUnRenglon)
    await new Promise((r) => setTimeout(r, 0))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('un error del servidor se dice con el foco en el campo y el formulario sigue abierto', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: T.tope }, 400)))
    abrir()
    escribir('Series')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.tope)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(AUTODIDACTA.escribirTemas.etiqueta)))
  })

  it('la región de estado está siempre montada, aun cerrado, y el foco vuelve al botón al cerrar', async () => {
    render(<SumarTemas id={7} unidades={unidades} alGuardar={() => {}} />)
    expect(screen.getByRole('status').textContent).toBe('')
    fireEvent.click(screen.getByRole('button', { name: T.boton }))
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.cancelar }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.boton })))
    expect(screen.getByRole('button', { name: T.boton }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByRole('status')).toBeTruthy()
  })

  it('si todo ya estaba, avisa sin recargar la materia', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ sumados: 0, yaEstaban: 2, unidades: 2 })))
    const alGuardar = vi.fn()
    abrir({ alGuardar })
    escribir('Continuidad')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(`${T.sumados(0)} ${T.yaEstaban(2)}`))
    expect(alGuardar).not.toHaveBeenCalled()
  })

  it('C105 · un tema de otra unidad se suma y se avisa en el mismo status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ sumados: 1, yaEstaban: 0, enOtraUnidad: [{ tema: 'Continuidad', unidad: 'Límites' }], unidades: 2 })))
    abrir()
    escribir('Continuidad')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(`${T.sumados(1)} ${T.enOtraUnidad('Continuidad', 'Límites')}`))
    expect(T.enOtraUnidad('Continuidad', 'Límites')).toBe('«Continuidad» ya estaba en Límites. Lo sumamos acá igual.')
  })

  it('C105 · con varios, un solo aviso con la cuenta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ sumados: 2, yaEstaban: 0, enOtraUnidad: [{ tema: 'A', unidad: 'U1' }, { tema: 'B', unidad: 'U2' }], unidades: 2 })))
    abrir()
    escribir('A\nB')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sumamos 2 temas. 2 ya estaban en otras unidades: «A» en U1, «B» en U2. Los sumamos acá igual.'))
  })

  it('P2-2 · la región status está siempre montada y el resultado tiene aspecto de confirmación', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ sumados: 1, yaEstaban: 0, unidades: 2 })))
    abrir()
    expect(screen.getByRole('status').textContent).toBe('')
    expect(screen.getByRole('status').className).not.toContain('bg-logrado-fondo')
    escribir('Series')
    fireEvent.click(screen.getByRole('button', { name: T.sumar }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.sumados(1)))
    expect(screen.getByRole('status').className).toContain('bg-logrado-fondo')
    expect(screen.getByRole('status').className).toContain('rounded-lg')
  })

  it('P2-3 · la ayuda del nombre aclara para qué se usa', () => {
    abrir()
    const select = screen.getByLabelText(T.unidadLabel) as HTMLSelectElement
    fireEvent.change(select, { target: { value: select.options[2].value } })
    expect(document.body.textContent).toContain('Se usa para los renglones que van antes del primer encabezado.')
  })
})
