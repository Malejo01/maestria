// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { CambiarNombre } from './cambiar-nombre'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS24 · CambiarNombre', () => {
  it('muestra el botón y, al abrirlo, el campo con el nombre actual, Guardar y Cancelar', () => {
    render(<CambiarNombre id={7} nombre="didactica de la matematica" alCambiar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    expect((screen.getByLabelText('Nombre de la materia') as HTMLInputElement).value).toBe('didactica de la matematica')
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
  })

  it('guarda, avisa en role="status" y llama a alCambiar', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ nombre: 'Didáctica de la matemática' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const alCambiar = vi.fn()
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={alCambiar} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Didáctica de la matemática' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Listo, cambiamos el nombre.'))
    expect(alCambiar).toHaveBeenCalledWith('Didáctica de la matemática')
  })

  it('muestra el error en role="alert" y no cierra el formulario', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'No se pudo cambiar el nombre' }), { status: 400, headers: { 'Content-Type': 'application/json' } })))
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No se pudo cambiar el nombre'))
    expect(screen.getByLabelText('Nombre de la materia')).toBeTruthy()
  })

  it('el foco va al campo al abrir y vuelve al botón al cancelar', async () => {
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={() => {}} />)
    expect(screen.getByRole('status').textContent).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Nombre de la materia')))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar el nombre' })))
  })

  it('Escape cierra el formulario y devuelve el foco al botón', async () => {
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    fireEvent.keyDown(screen.getByLabelText('Nombre de la materia'), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cambiar el nombre' })))
    await waitFor(() => expect(screen.queryByLabelText('Nombre de la materia')).toBeNull())
  })

  it('con el nombre vacío o de 1 letra explica por qué Guardar está deshabilitado, asociado al campo', () => {
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    const campo = screen.getByLabelText('Nombre de la materia')
    expect(screen.queryByText('Escribí un nombre de al menos 2 letras.')).toBeNull()
    expect(campo.getAttribute('aria-describedby')).toBeNull()
    fireEvent.change(campo, { target: { value: ' a ' } })
    const ayuda = screen.getByText('Escribí un nombre de al menos 2 letras.')
    expect(ayuda.className).toContain('text-texto-suave')
    expect(ayuda.getAttribute('role')).toBeNull()
    expect(campo.getAttribute('aria-describedby')).toBe(ayuda.id)
    expect((screen.getByRole('button', { name: 'Guardar' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('BK6 · CambiarNombre con la sesión vencida', () => {
  it('no pinta un segundo alerta: lo dice la franja global', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401, headers: { 'Content-Type': 'application/json' } })))
    const avisos = vi.fn()
    window.addEventListener('maestria:sesion-vencida', avisos)
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(avisos).toHaveBeenCalled())
    await vaciarPromesas()
    expect(screen.queryByRole('alert')).toBeNull()
    window.removeEventListener('maestria:sesion-vencida', avisos)
  })
})

describe('BR14 · «Cambiar el nombre» se toca bien', () => {
  it('mide 44 px como mínimo de alto y de ancho', () => {
    render(<CambiarNombre id={7} nombre="Análisis" alCambiar={() => {}} />)
    const boton = screen.getByRole('button', { name: /Cambiar el nombre/ })
    expect(boton.className).toMatch(/\bmin-h-11\b/)
    expect(boton.className).toMatch(/\bmin-w-11\b/)
  })
})
