// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CampoCodigo } from './entrada/campo-codigo'
import { ComoHago } from './ayuda/como-hago'
import { FichaPedagogica } from './docente/ficha-pedagogica'
import { ResumenDePago } from './pagos/resumen-de-pago'
import { CambiarFechaDelExamen } from './alumno/cambiar-fecha-del-examen'
import { CambiarNombre } from './autodidacta/cambiar-nombre'
import { FICHA_VACIA } from '@/lib/fichas'
import { pedirJson } from '@/lib/pedir-json'
import { COMO_HAGO, FICHA_PEDAGOGICA } from '@/lib/textos'
import type { PedidoDePago } from '@/lib/pagos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/pedir-json', async (original) => ({ ...(await original<typeof import('@/lib/pedir-json')>()), pedirJson: vi.fn() }))

beforeEach(() => {
  vi.mocked(pedirJson).mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/**
 * LS358 · Cuando un campo da error: el campo dice `aria-invalid`, el mensaje es su descripción (`aria-describedby`) y, si el error se
 * detecta al enviar, el foco va al campo. Un test por formulario corregido.
 */
/** Todo lo que lee un lector de pantalla como descripción del campo. */
const describedPor = (campo: HTMLElement) =>
  (campo.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((i) => document.getElementById(i)?.textContent ?? '')
    .join(' ')
    .trim()

describe('errores de campo', () => {
  it('código del grupo incompleto: el campo es inválido, el mensaje lo describe y el foco vuelve al campo', () => {
    const { container } = render(<CampoCodigo />)
    const campo = screen.getByRole('textbox')
    expect(campo.getAttribute('aria-invalid')).not.toBe('true')
    fireEvent.change(campo, { target: { value: 'AB' } })
    fireEvent.submit(container.querySelector('form')!)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(describedPor(campo)).not.toBe('')
    expect(document.activeElement).toBe(campo)
  })

  it('«¿Cómo hago…?» vacío: el campo es inválido, el aviso lo describe y el foco vuelve al campo', async () => {
    render(<ComoHago />)
    const campo = screen.getByLabelText(COMO_HAGO.etiqueta)
    expect(campo.getAttribute('aria-invalid')).not.toBe('true')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: COMO_HAGO.preguntar }))
    })
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(describedPor(campo)).toContain(COMO_HAGO.preguntaVacia)
    await waitFor(() => expect(document.activeElement).toBe(campo))
    fireEvent.change(campo, { target: { value: 'algo' } })
    expect(campo.getAttribute('aria-invalid')).not.toBe('true')
  })

  it('ficha del alumno sin nombre: el campo lo describe el aviso y el foco va al nombre', () => {
    render(<FichaPedagogica url="/x" nombreInicial="" inicial={FICHA_VACIA} materias={[]} />)
    fireEvent.click(screen.getByRole('button', { name: FICHA_PEDAGOGICA.guardar }))
    const campo = screen.getByLabelText(new RegExp(FICHA_PEDAGOGICA.campos.nombre.etiqueta))
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(describedPor(campo)).toContain(FICHA_PEDAGOGICA.sinNombre)
    expect(document.activeElement).toBe(campo)
  })

  it('código de descuento que no sirve: el campo es inválido y el motivo lo describe', async () => {
    const pedido = { plan: 'particular', forma: 'mensual', cantidad: 2 } as PedidoDePago
    vi.mocked(pedirJson).mockResolvedValue({ data: { cobro: null, codigo: { ok: false, motivo: 'Ese código no existe.' } } } as never)
    const { container } = render(<ResumenDePago pedido={pedido} />)
    const campo = container.querySelector('#codigo') as HTMLInputElement
    fireEvent.change(campo, { target: { value: 'NOEXISTE' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
    expect(describedPor(campo)).toContain('Ese código no existe.')
  })

  it('cambiar la fecha del examen, con error del servidor: el campo es inválido, el error lo describe y el foco vuelve al campo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Esa fecha ya pasó.' }), { status: 400, headers: { 'Content-Type': 'application/json' } })))
    vi.mocked(pedirJson).mockResolvedValue({ error: 'Esa fecha ya pasó.' } as never)
    render(<CambiarFechaDelExamen materiaId={7} fechaExamen="2026-12-20" onCambio={() => {}} />)
    fireEvent.click(screen.getAllByRole('button')[0])
    const campo = document.querySelector('input[type="date"]') as HTMLInputElement
    fireEvent.click(screen.getByRole('button', { name: /guardar/i }))
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
    expect(describedPor(campo)).toContain('Esa fecha ya pasó.')
    await waitFor(() => expect(document.activeElement).toBe(campo))
  })

  it('cambiar el nombre de la materia, con error del servidor: el campo es inválido, el error lo describe y el foco vuelve al campo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'No se pudo cambiar el nombre' }), { status: 400, headers: { 'Content-Type': 'application/json' } })))
    vi.mocked(pedirJson).mockResolvedValue({ error: 'No se pudo cambiar el nombre' } as never)
    render(<CambiarNombre id={7} nombre="didactica" alCambiar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar el nombre' }))
    const campo = screen.getByLabelText('Nombre de la materia')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(campo.getAttribute('aria-invalid')).toBe('true'))
    expect(describedPor(campo)).toContain('No se pudo cambiar el nombre')
    await waitFor(() => expect(document.activeElement).toBe(campo))
  })
})
