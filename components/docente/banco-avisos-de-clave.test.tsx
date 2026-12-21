// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ListaDelBanco } from './banco-de-preguntas'
import { preguntaDelFormulario } from './editar-guardada'
import { avisosDeClave } from '@/lib/avisos-de-clave'
import { AVISOS_DE_CLAVE, BANCO, BANCO_GUARDADAS as G } from '@/lib/textos'

const LARGA = 'Una respuesta muy larga, detallada y obvia ya'
const larga = { type: 'multiple_choice', question: '¿Cuál es la capital?', options: ['Lima de ahi', 'Quito de alla', LARGA, 'Bogota de aca'], correctAnswer: 2, explanation: '' }
const pareja = { type: 'multiple_choice', question: '¿Cuál es par?', options: ['Tres cosas', 'Ocho cosas', 'Cinco cosas'], correctAnswer: 1, explanation: '' }
const fila = (extra: object) => ({ clave: 'k', quizId: 0, indice: 0, cuestionario: '', materiaId: 7, materia: 'Mate', unidad: null, tema: 'T', tipo: 'multiple_choice', valoracion: 'sin', creadoEl: '2026-12-01T00:00:00Z', ...extra })
const respuesta = {
  preguntas: [fila({ clave: 'g:5', guardadaId: 5, pregunta: larga }), fila({ clave: 'g:6', guardadaId: 6, pregunta: pareja })],
  total: 2,
  facetas: { materias: [{ id: 7, nombre: 'Mate' }], unidades: [], temas: ['T'], tipos: ['multiple_choice'] },
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(respuesta), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('preguntaDelFormulario (CN4)', () => {
  const f = { enunciado: 'e', explicacion: 'x', opciones: ['a', 'b', 'c'], unica: 2, varias: [0, 1], verdadero: true, numero: '4,5', aceptadas: 'Lima\nlima' }
  it('pone lo editado sobre la original, por tipo', () => {
    expect(preguntaDelFormulario('multiple_choice', larga, f)).toMatchObject({ question: 'e', options: ['a', 'b', 'c'], correctAnswer: 2 })
    expect(preguntaDelFormulario('multiple_response', { type: 'multiple_response' }, f)).toMatchObject({ correctAnswers: [0, 1] })
    expect(preguntaDelFormulario('true_false', {}, f)).toMatchObject({ correctAnswer: true })
    expect(preguntaDelFormulario('numeric', {}, f)).toMatchObject({ correctAnswer: 4.5 })
    expect(preguntaDelFormulario('short_answer', {}, f)).toMatchObject({ acceptedAnswers: ['Lima', 'lima'] })
  })
  it('la correcta de 48 caracteres con distractores cortos avisa; con opciones parejas no', () => {
    const larga48 = 'x'.repeat(48)
    const conAviso = preguntaDelFormulario('multiple_choice', larga, { ...f, opciones: ['a'.repeat(12), 'b'.repeat(12), larga48, 'c'.repeat(12)], unica: 2 })
    expect(avisosDeClave(conAviso).length).toBeGreaterThan(0)
    const sin = preguntaDelFormulario('multiple_choice', larga, { ...f, opciones: ['a'.repeat(12), 'b'.repeat(12), 'c'.repeat(12), 'd'.repeat(12)], unica: 2 })
    expect(avisosDeClave(sin)).toEqual([])
  })
})

describe('avisos en el Banco (CN4)', () => {
  it('la lista avisa solo en la tarjeta que cumple la regla, sin «Editar» propio', async () => {
    render(<ListaDelBanco />)
    await screen.findAllByText(G.etiqueta)
    const notas = document.querySelectorAll('[data-aviso-de-clave]')
    expect(notas).toHaveLength(1)
    expect(notas[0].closest('li')?.getAttribute('data-pregunta-del-banco')).toBe('g:5')
    expect(within(notas[0] as HTMLElement).queryByRole('button')).toBeNull()
    expect(notas[0].getAttribute('role')).toBe('note')
  })

  it('el diálogo avisa en vivo, no bloquea y no tiene «Editar» propio', async () => {
    render(<ListaDelBanco />)
    await screen.findAllByText(G.etiqueta)
    fireEvent.click(screen.getAllByRole('button', { name: /^Editar:/ })[0])
    const dialogo = screen.getByRole('dialog')
    expect(dialogo.querySelector('[data-aviso-de-clave]')).toBeTruthy()
    expect(within(dialogo).getByText(AVISOS_DE_CLAVE.titulo)).toBeTruthy()
    expect(dialogo.querySelector('[data-aviso-de-clave] button')).toBeNull()
    expect(dialogo.querySelector('[data-aviso-de-clave] svg')?.getAttribute('aria-hidden')).toBe('true')
    const guardar = within(dialogo).getByRole('button', { name: G.guardar2 }) as HTMLButtonElement
    expect(guardar.disabled).toBe(false)
    const campo = within(dialogo).getByLabelText('Opción 3') as HTMLInputElement
    fireEvent.change(campo, { target: { value: 'Quito de ahi' } })
    expect(dialogo.querySelector('[data-aviso-de-clave]')).toBeNull()
    fireEvent.change(campo, { target: { value: LARGA } })
    expect(dialogo.querySelector('[data-aviso-de-clave]')).toBeTruthy()
    expect(guardar.disabled).toBe(false)
  })

  it('al elegir para armar, la casilla conserva su aria-label', async () => {
    render(<ListaDelBanco onElegir={() => {}} elegidas={new Map()} />)
    await screen.findAllByText(G.etiqueta)
    expect(screen.getAllByRole('checkbox', { name: /^Elegir/ }).length).toBeGreaterThan(0)
    expect(document.querySelectorAll('[data-aviso-de-clave]')).toHaveLength(1)
  })

  it('CN6b: el aviso va a todo el ancho, hijo directo del li y fuera de la columna de texto', async () => {
    for (const props of [{}, { onElegir: () => {}, elegidas: new Map() }]) {
      cleanup()
      render(<ListaDelBanco {...props} />)
      await screen.findAllByText(G.etiqueta)
      const nota = document.querySelector('[data-aviso-de-clave]') as HTMLElement
      const li = nota.closest('li') as HTMLElement
      expect(nota.parentElement?.parentElement).toBe(li)
      expect(nota.closest('[class*="flex-1"]')).toBeNull()
      expect(nota.closest('label')).toBeNull()
    }
  })
})

describe('filtro «Solo con aviso de clave» (CO4)', () => {
  const conFaceta = (n: number) => ({ ...respuesta, facetas: { ...respuesta.facetas, conAviso: n } })
  const pedidos = () => (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]))

  it('con N = 0 no hay casilla', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(conFaceta(0)), { status: 200 })))
    render(<ListaDelBanco />)
    await screen.findAllByText(G.etiqueta)
    expect(screen.queryByRole('checkbox', { name: /aviso de clave/ })).toBeNull()
  })

  it('CW6 · con 0 avisos, con o sin guardadas, ni línea suelta ni casilla', async () => {
    const con = (g: number) => ({ ...respuesta, facetas: { ...respuesta.facetas, conAviso: 0, guardadas: g } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(con(2)), { status: 200 })))
    const { unmount } = render(<ListaDelBanco />)
    await screen.findAllByText(G.etiqueta)
    expect(document.querySelector('[data-sin-avisos-de-clave]')).toBeNull()
    expect(document.querySelector('[data-filtro-con-aviso]')).toBeNull()
    expect(screen.queryByText('Ninguna de tus guardadas tiene aviso de clave.')).toBeNull()
    unmount()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(con(0)), { status: 200 })))
    render(<ListaDelBanco />)
    await screen.findAllByText(G.etiqueta)
    expect(screen.queryByText('Ninguna de tus guardadas tiene aviso de clave.')).toBeNull()
  })

  it('con N > 0, la casilla con su conteo; marcarla pide con aviso=1 y «Limpiar» la saca', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(conFaceta(1)), { status: 200 })))
    render(<ListaDelBanco />)
    await screen.findAllByText(G.etiqueta)
    const casilla = (await screen.findByRole('checkbox', { name: G.soloConAviso(1) })) as HTMLInputElement
    expect(casilla.checked).toBe(false)
    expect(pedidos().every((u) => !u.includes('aviso=1'))).toBe(true)
    fireEvent.click(casilla)
    await vi.waitFor(() => expect(pedidos().some((u) => u.includes('aviso=1'))).toBe(true))
    expect((screen.getByRole('checkbox', { name: G.soloConAviso(1) }) as HTMLInputElement).checked).toBe(true)
  })

  it('con el filtro puesto y la lista vacía, la casilla sigue (se puede sacar) y «Limpiar» la desmarca', async () => {
    const vacia = { ...conFaceta(0), preguntas: [], total: 0 }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(vacia), { status: 200 })))
    render(<ListaDelBanco inicial={{ aviso: '1' }} />)
    const limpiar = await screen.findByRole('button', { name: BANCO.vacio.limpiar })
    expect((screen.getByRole('checkbox', { name: G.soloConAviso(0) }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(limpiar)
    await vi.waitFor(() => expect(screen.queryByRole('checkbox', { name: /aviso de clave/ })).toBeNull())
  })

  it('en el modo de elegir, la casilla está y las de cada pregunta siguen con su aria-label', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(conFaceta(1)), { status: 200 })))
    render(<ListaDelBanco onElegir={() => {}} elegidas={new Map()} />)
    await screen.findAllByText(G.etiqueta)
    expect(await screen.findByRole('checkbox', { name: G.soloConAviso(1) })).toBeTruthy()
    expect(screen.getAllByRole('checkbox', { name: /^Elegir/ }).length).toBe(2)
  })
})
