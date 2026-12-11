// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { CortasParaRevisar } from './cortas-para-revisar'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const base: CortaParaRevisar = {
  respuestaId: 5,
  intentoId: 7,
  alumno: 'Ana Ejemplo',
  grupo: '3° A',
  tarea: 'Tarea 1',
  consigna: '¿Qué es la fotosíntesis?',
  respuesta: 'Cuando la planta hace comida con luz',
  aceptadas: ['Proceso por el cual las plantas producen su alimento con luz'],
  estado: 'ia',
  ia: { isCorrect: false, feedback: 'Falta nombrar la luz y el CO2.' },
  correcta: false,
  marca: null,
  respondidaEl: '2026-12-10T10:00:00.000Z',
}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const servidor = (respuesta: () => Response) => {
  const pedidos: { url: string; cuerpo: Record<string, unknown> }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push({ url, cuerpo: JSON.parse(String(init?.body ?? '{}')) })
    return respuesta()
  }))
  return pedidos
}

describe('BO3b · Respuestas cortas para revisar', () => {
  it('muestra la pregunta, lo que escribió, lo aceptado y la corrección de la IA con su motivo', () => {
    render(<CortasParaRevisar inicial={[base]} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Respuestas cortas para revisar' })).toBeTruthy()
    expect(screen.getByText('1 espera tu revisión')).toBeTruthy()
    expect(screen.getByText('¿Qué es la fotosíntesis?')).toBeTruthy()
    expect(screen.getByText('Cuando la planta hace comida con luz')).toBeTruthy()
    expect(screen.getByText(/Proceso por el cual las plantas/)).toBeTruthy()
    expect(screen.getByText('La dio por mala')).toBeTruthy()
    expect(screen.getByText('Falta nombrar la luz y el CO2.')).toBeTruthy()
  })

  it('sin motivo guardado lo dice; sin corrección de la IA, también', () => {
    render(<CortasParaRevisar inicial={[{ ...base, ia: null }, { ...base, respuestaId: 6, estado: 'sin-calificar', ia: null, correcta: null }]} />)
    expect(screen.getByText('El motivo no quedó guardado.')).toBeTruthy()
    expect(screen.getByText(/La IA no llegó a corregirla/)).toBeTruthy()
  })

  it('viene marcada con lo que dijo la IA; la IA sin corregir, sin nada marcado', () => {
    render(<CortasParaRevisar inicial={[base, { ...base, respuestaId: 6, estado: 'sin-calificar', ia: null, correcta: null }]} />)
    const [a, b] = screen.getAllByRole('article')
    expect((within(a).getByRole('radio', { name: 'Mal' }) as HTMLInputElement).checked).toBe(true)
    expect(within(b).getAllByRole('radio').every((r) => !(r as HTMLInputElement).checked)).toBe(true)
  })

  it('sin elegir Bien, Mal o Parcial no manda nada y avisa', async () => {
    const pedidos = servidor(() => json({ ok: true, nota: 5 }))
    render(<CortasParaRevisar inicial={[{ ...base, estado: 'sin-calificar', ia: null, correcta: null }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar revisión' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Elegí Bien, Mal o Parcial.')
    expect(pedidos).toHaveLength(0)
  })

  it('Parcial con una nota: manda la valoración y la nota, y se ve el resultado en el momento', async () => {
    const pedidos = servidor(() => json({ ok: true, valoracion: 'parcial', nota: 7.5 }))
    render(<CortasParaRevisar inicial={[base]} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Parcial' }))
    fireEvent.change(screen.getByRole('textbox', { name: /Nota para el alumno/ }), { target: { value: 'Casi: faltó la luz.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar revisión' }))
    expect(await screen.findByText('Listo: el intento de Ana Ejemplo quedó en 7,5 sobre 10.')).toBeTruthy()
    expect(pedidos[0].url).toBe('/api/teacher/correcciones/cortas')
    expect(pedidos[0].cuerpo).toEqual({ respuestaId: 5, valoracion: 'parcial', nota: 'Casi: faltó la luz.' })
    // Pasa a «revisada» y deja de esperar.
    expect(screen.getByText('Revisada por vos: Parcial')).toBeTruthy()
    expect(screen.queryByText('1 espera tu revisión')).toBeNull()
  })

  it('un fallo del servidor se dice y no cambia la tarjeta', async () => {
    servidor(() => json({ error: 'x' }, 500))
    render(<CortasParaRevisar inicial={[base]} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Bien' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar revisión' }))
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo guardar la revisión. Probá de nuevo.')
    expect(screen.queryByText(/Revisada por vos/)).toBeNull()
    expect(screen.getByText('1 espera tu revisión')).toBeTruthy()
  })

  it('las regiones con aviso existen desde el principio (para que se anuncien)', async () => {
    servidor(() => json({ ok: true, nota: 10 }))
    render(<CortasParaRevisar inicial={[base]} />)
    const estado = document.querySelector('[data-aviso-de-revision]')!
    expect(estado.getAttribute('role')).toBe('status')
    expect(estado.textContent).toBe('')
    fireEvent.click(screen.getByRole('radio', { name: 'Bien' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar revisión' }))
    await waitFor(() => expect(estado.textContent).toContain('quedó en 10 sobre 10'))
    expect(document.querySelector('[data-aviso-de-revision]')).toBe(estado)
  })

  it('una ya revisada se puede cambiar: viene con la valoración de la docente y su nota', () => {
    render(<CortasParaRevisar inicial={[{ ...base, estado: 'revisada', correcta: true, marca: { valoracion: 'parcial', nota: 'Casi.', el: 'x' } }]} />)
    expect(screen.getByText('Revisada por vos: Parcial')).toBeTruthy()
    expect((screen.getByRole('radio', { name: 'Parcial' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('textbox', { name: /Nota para el alumno/ }) as HTMLTextAreaElement).value).toBe('Casi.')
  })

  it('sin nada para revisar: estado vacío; sin poder leerlas: lo dice', () => {
    const { unmount } = render(<CortasParaRevisar inicial={[]} />)
    expect(screen.getByText('No hay respuestas cortas para revisar')).toBeTruthy()
    unmount()
    render(<CortasParaRevisar inicial={[]} disponible={false} />)
    expect(screen.getByText(/No se pudieron leer las respuestas cortas/)).toBeTruthy()
  })
})
