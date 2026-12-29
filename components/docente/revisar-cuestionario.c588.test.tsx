// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { RevisarCuestionario, type RevisarCuestionarioProps } from './revisar-cuestionario'
import { useGenerarEnVivo } from '@/hooks/use-generar-en-vivo'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

/** L47 · C588, C590 y C591 (los de C587 están en `revisar-cuestionario.l47.test.tsx`). */
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const pregunta = (n: number): Question =>
  ({ id: `q${n}`, type: 'true_false', question: `Enunciado ${n}`, correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' }) as Question
const tres = [1, 2, 3].map((n) => ({ id: `q${n}`, indice: n, pregunta: pregunta(n) }))

function props(extra: Partial<RevisarCuestionarioProps> = {}): RevisarCuestionarioProps {
  return {
    titulo: 'Fotosíntesis', total: 3, estado: 'listo', preguntas: tres, guardando: false,
    onEditar: vi.fn(), onRehacer: vi.fn(), onBorrar: vi.fn(), onCompletarFaltantes: vi.fn(), onGuardar: vi.fn(),
    ...extra,
  }
}
const sinNada = (extra: Partial<RevisarCuestionarioProps> = {}) => props({ estado: 'error', preguntas: [], onReintentar: vi.fn(), ...extra })

describe('C588 · el mensaje del servidor y el plazo', () => {
  it('muestra el mensaje del servidor en vez de «se cortó la conexión»', () => {
    render(<RevisarCuestionario {...sinNada({ mensajeDelServidor: 'Llegaste al límite de hoy. Volvé en 12 minutos.' })} />)
    expect(screen.getByRole('alert').textContent).toContain('Llegaste al límite de hoy. Volvé en 12 minutos.')
    expect(screen.queryByText(/Revisá tu conexión/)).toBeNull()
  })

  it('sin mensaje (falla de red): «Revisá tu conexión y tocá Reintentar.»', () => {
    render(<RevisarCuestionario {...sinNada()} />)
    expect(screen.getByText('Revisá tu conexión y tocá Reintentar.')).toBeTruthy()
  })

  it('con plazo y sin preguntas no hay pie (nada está llegando); «Reintentar» aparece cuando pasa', () => {
    vi.useFakeTimers()
    render(<RevisarCuestionario {...sinNada({ mensajeDelServidor: 'Esperá.', reintentarDesde: Date.now() + 60_000 })} />)
    expect(document.querySelector('[data-pie-de-revision]')).toBeNull()
    expect(screen.queryByText(T.esperaLlegar)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    act(() => vi.advanceTimersByTime(59_000))
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    act(() => vi.advanceTimersByTime(1_500))
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('a mitad: tampoco «Pedir las que faltan» hasta que pase, sin motivo de espera, y el aviso es el del servidor', () => {
    vi.useFakeTimers()
    render(<RevisarCuestionario {...props({ estado: 'error', total: 5, onReintentar: vi.fn(), mensajeDelServidor: 'Esperá un rato.', reintentarDesde: Date.now() + 60_000 })} />)
    expect(screen.getByRole('alert').textContent).toContain('Esperá un rato.')
    expect(screen.queryByRole('button', { name: /^Pedir/ })).toBeNull()
    expect(document.querySelector('[data-motivo-de-espera]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Guardar las 3 que llegaron' })).toBeTruthy()
    act(() => vi.advanceTimersByTime(60_500))
    expect(screen.getByRole('button', { name: /^Pedir/ })).toBeTruthy()
  })

  describe('el hook', () => {
    const json = (cuerpo: unknown, status: number, headers: Record<string, string> = {}) =>
      new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json', ...headers } })
    const generar = async () => {
      const { result } = renderHook(() => useGenerarEnVivo())
      await act(() => result.current.generar({ questionCount: 3 }))
      return result.current
    }

    it('429: deja el mensaje y el plazo que manda el servidor', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Límite.' }, 429, { 'Retry-After': '90' })))
      const antes = Date.now()
      const r = await generar()
      expect(r.mensajeDelServidor).toBe('Límite.')
      expect(r.reintentarDesde).toBeGreaterThanOrEqual(antes + 90_000)
      expect(r.reintentarDesde).toBeLessThanOrEqual(Date.now() + 90_000)
    })

    it.each([
      ['un 504 en HTML', () => new Response('<html>', { status: 504 })],
      ['un JSON sin `error`', () => json({}, 500)],
    ])('%s no es un mensaje del servidor: va el de la red, sin plazo', async (_caso, respuesta) => {
      vi.stubGlobal('fetch', vi.fn(async () => respuesta()))
      const r = await generar()
      expect(r.estado).toBe('error')
      expect(r.mensajeDelServidor).toBeNull()
      expect(r.reintentarDesde).toBeNull()
    })

    it('falla de red: ni mensaje del servidor ni plazo', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
      const r = await generar()
      expect(r.estado).toBe('error')
      expect(r.mensajeDelServidor).toBeNull()
      expect(r.reintentarDesde).toBeNull()
    })
  })
})

describe('C590 · «Editar» abre con el foco en el enunciado', () => {
  it('el foco va al primer campo del editor', () => {
    render(<RevisarCuestionario {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar la pregunta 2' }))
    expect((document.activeElement as HTMLTextAreaElement).value).toBe('Enunciado 2')
  })
})

describe('C591 · el foco no cae a body', () => {
  const titulo = () => screen.getByRole('heading', { level: 2, name: 'Revisá y aprobá (3)' })

  it('al reintentar con éxito va al título «Revisá y aprobá»', () => {
    const { rerender } = render(<RevisarCuestionario {...sinNada()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    rerender(<RevisarCuestionario {...sinNada({ estado: 'generando' })} />)
    expect(document.activeElement).toBe(titulo())
    rerender(<RevisarCuestionario {...sinNada({ estado: 'listo', preguntas: tres })} />)
    expect(document.activeElement).toBe(titulo())
  })

  it('si el reintento vuelve a fallar, va al título del aviso', () => {
    const { rerender } = render(<RevisarCuestionario {...sinNada()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    rerender(<RevisarCuestionario {...sinNada({ estado: 'generando' })} />)
    rerender(<RevisarCuestionario {...sinNada()} />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }))
  })

  it.each([
    ['Rehaciendo…', { rehaciendo: ['q2'] }, 'onRehacer'],
    ['Guardando…', { guardando: true }, 'onGuardar'],
  ] as const)('«%s» se marca con aria-disabled (no pierde el foco) y no se repite', (nombre, extra, accion) => {
    const p = props(extra as Partial<RevisarCuestionarioProps>)
    render(<RevisarCuestionario {...p} />)
    const boton = screen.getByRole('button', { name: nombre }) as HTMLButtonElement
    expect(boton.disabled).toBe(false)
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(boton)
    expect(p[accion]).not.toHaveBeenCalled()
  })
})
