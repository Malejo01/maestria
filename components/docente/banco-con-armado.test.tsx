// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BancoConArmado } from './banco-con-armado'
import { BANCO as T } from '@/lib/textos'

// LS174: este archivo prueba la selección, no cómo se dibuja una fórmula: con KaTeX real cada clic volvía a dibujar las 51 tarjetas (14 s).
vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => content }))

const empujar = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: empujar }), useSearchParams: () => new URLSearchParams() }))

const mc = (texto: string) => ({ type: 'multiple_choice', question: texto, options: ['a', 'b'], correctAnswer: 0, explanation: 'x' })
const fila = (clave: string, texto: string, materiaId: number | null, materia: string, tema: string) => ({
  clave, quizId: 1, indice: 0, cuestionario: 'Tarea', materiaId, materia, unidad: null, tema, tipo: 'multiple_choice', valoracion: 'sin', creadoEl: '2026-12-01T10:00:00Z', pregunta: mc(texto),
})
const TODAS = [
  fila('1:0', 'Pregunta de fracciones', 7, 'Matemática', 'Fracciones'),
  fila('1:1', 'Pregunta de ecuaciones', 7, 'Matemática', 'Ecuaciones'),
  fila('2:0', 'Pregunta de verbos', 8, 'Lengua', 'Verbos'),
]
const facetas = { materias: [{ id: 7, nombre: 'Matemática' }, { id: 8, nombre: 'Lengua' }], unidades: [], temas: [], tipos: ['multiple_choice'] }

beforeEach(() => {
  empujar.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const materia = new URL(url, 'http://x').searchParams.get('materia')
      const preguntas = materia ? TODAS.filter((p) => String(p.materiaId) === materia) : TODAS
      return new Response(JSON.stringify({ preguntas, total: preguntas.length, facetas }))
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const casilla = (texto: string) => screen.getByRole('checkbox', { name: new RegExp(`^${T.elegir(texto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })

/**
 * LS174: `getByRole` recorre todo el DOM calculando nombres accesibles; con 51 tarjetas y 50 clics tardaba 14 s. Esta busca la casilla por su
 * `aria-label` (el mismo nombre que verifica `casilla`, que sigue usándose en el resto de los tests) y es instantánea.
 */
const casillaRapida = (texto: string) => {
  const nombre = T.elegir(texto)
  const c = Array.from(document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')).find((x) => (x.getAttribute('aria-label') ?? '').startsWith(nombre))
  if (!c) throw new Error(`No hay casilla «${nombre}»`)
  return c
}

describe('BO5 · el Banco con casillas', () => {
  it('cada tarjeta tiene su casilla con nombre; sin elegir nada no hay barra ni botón', async () => {
    render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    expect(casilla('Pregunta de fracciones')).toBeTruthy()
    expect(screen.queryByRole('region', { name: T.barraAria })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Armar tarea con estas/ })).toBeNull()
  })

  it('el contador y el botón siguen lo elegido, y «Quitar la selección» la vacía', async () => {
    render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    fireEvent.click(casilla('Pregunta de fracciones'))
    expect(screen.getByText(T.elegidas(1))).toBeTruthy()
    fireEvent.click(casilla('Pregunta de ecuaciones'))
    expect(screen.getByText(T.elegidas(2))).toBeTruthy()
    expect(screen.getByRole('button', { name: T.armarConEstas(2) })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.quitarSeleccion }))
    expect(screen.queryByText(T.elegidas(2))).toBeNull()
  })

  it('las casillas se operan con el teclado (son casillas nativas con su etiqueta)', async () => {
    render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    const c = casilla('Pregunta de verbos') as HTMLInputElement
    expect(c.type).toBe('checkbox')
    expect(c.tabIndex).toBeGreaterThanOrEqual(0)
    c.focus()
    expect(document.activeElement).toBe(c)
  })

  it('C559 · sin filtro, con preguntas de una sola materia va directo a Armar, sin preguntar', async () => {
    render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    fireEvent.click(casilla('Pregunta de fracciones'))
    fireEvent.click(casilla('Pregunta de ecuaciones'))
    fireEvent.click(screen.getByRole('button', { name: T.armarConEstas(2) }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(empujar).toHaveBeenCalledTimes(1)
    const q = new URL(empujar.mock.calls[0][0], 'http://x').searchParams
    expect(q.get('materia')).toBe('7')
    expect(q.getAll('preguntas')).toEqual(['1:0', '1:1'])
    expect(q.getAll('temas')).toEqual(['Fracciones', 'Ecuaciones'])
  })

  it('C559 · una materia más una pregunta sin materia: pregunta, con la materia marcada, y avisa la que queda afuera', async () => {
    TODAS.push(fila('g:9', 'Pregunta sin materia', null, '', 'Suelto'))
    render(<BancoConArmado />)
    await screen.findByText('Pregunta sin materia')
    fireEvent.click(casilla('Pregunta de fracciones'))
    fireEvent.click(casilla('Pregunta sin materia'))
    fireEvent.click(screen.getByRole('button', { name: T.armarConEstas(2) }))
    const dialogo = await screen.findByRole('dialog')
    expect((within(dialogo).getByLabelText(T.materiaEtiqueta) as HTMLSelectElement).value).toBe('7')
    expect(within(dialogo).getByText(T.materiaAfuera(1))).toBeTruthy()
    expect(empujar).not.toHaveBeenCalled()
    TODAS.pop()
  })

  it('con preguntas de dos materias hay que elegir; las de la otra no van y se avisa', async () => {
    render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    fireEvent.click(casilla('Pregunta de fracciones'))
    fireEvent.click(casilla('Pregunta de verbos'))
    fireEvent.click(screen.getByRole('button', { name: T.armarConEstas(2) }))
    const dialogo = await screen.findByRole('dialog')
    const ir = within(dialogo).getByRole('button', { name: T.materiaIr }) as HTMLButtonElement
    expect(ir.disabled).toBe(true)
    fireEvent.change(within(dialogo).getByLabelText(T.materiaEtiqueta), { target: { value: '8' } })
    expect(within(dialogo).getByText(T.materiaAfuera(1))).toBeTruthy()
    fireEvent.click(ir)
    const q = new URL(empujar.mock.calls[0][0], 'http://x').searchParams
    expect(q.get('materia')).toBe('8')
    expect(q.getAll('preguntas')).toEqual(['2:0'])
  })

  it('con el filtro de materia puesto no pregunta: va directo con esa materia', async () => {
    render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    const selector = screen.getAllByRole('combobox').find((s) => within(s as HTMLElement).queryByText('Matemática')) as HTMLSelectElement
    fireEvent.change(selector, { target: { value: '7' } })
    await waitFor(() => expect(screen.queryByText('Pregunta de verbos')).toBeNull())
    fireEvent.click(casilla('Pregunta de fracciones'))
    fireEvent.click(screen.getByRole('button', { name: T.armarConEstas(1) }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(new URL(empujar.mock.calls[0][0], 'http://x').searchParams.get('materia')).toBe('7')
  })

  it('lo elegido sobrevive al cambiar de filtro', async () => {
    render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    fireEvent.click(casilla('Pregunta de verbos'))
    const selector = screen.getAllByRole('combobox').find((s) => within(s as HTMLElement).queryByText('Matemática')) as HTMLSelectElement
    fireEvent.change(selector, { target: { value: '7' } })
    await waitFor(() => expect(screen.queryByText('Pregunta de verbos')).toBeNull())
    expect(screen.getByText(T.elegidas(1))).toBeTruthy()
  })

  it('en el Banco las casillas conviven con editar y sacar de las guardadas', async () => {
    TODAS.push({ ...fila('g:5', 'Pregunta guardada', 7, 'Matemática', 'Fracciones'), guardadaId: 5 } as never)
    render(<BancoConArmado />)
    await screen.findByText('Pregunta guardada')
    expect(screen.getAllByRole('button', { name: /^Editar:/ })).toHaveLength(1)
    expect(casilla('Pregunta guardada')).toBeTruthy()
    TODAS.pop()
  })

  it('BO5b · con la selección en el tope no se puede elegir otra (y se avisa); destildar la libera', async () => {
    const muchas = Array.from({ length: 51 }, (_, i) => fila(`${i + 1}:0`, `Pregunta número ${i + 1} del banco`, 7, 'Matemática', 'Fracciones'))
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ preguntas: muchas, total: 51, facetas }))))
    render(<BancoConArmado />)
    await screen.findByText('Pregunta número 51 del banco')
    for (let i = 1; i <= 50; i++) fireEvent.click(casillaRapida(`Pregunta número ${i} del banco`))
    expect(screen.getByText(T.elegidas(50))).toBeTruthy()
    expect(screen.getByText(T.tope(50))).toBeTruthy()
    const ultima = casillaRapida('Pregunta número 51 del banco') as HTMLInputElement
    expect(ultima.disabled).toBe(true)
    // Aunque se fuerce el cambio, no pasa de 50.
    fireEvent.click(ultima)
    expect(screen.getByText(T.elegidas(50))).toBeTruthy()
    // Las elegidas siguen pudiéndose destildar, y eso libera lugar.
    const primera = casillaRapida('Pregunta número 1 del banco') as HTMLInputElement
    expect(primera.disabled).toBe(false)
    fireEvent.click(primera)
    expect(screen.queryByText(T.tope(50))).toBeNull()
    expect((casillaRapida('Pregunta número 51 del banco') as HTMLInputElement).disabled).toBe(false)
  })

  it('BO5b · si se saca del banco una pregunta elegida, deja de estar elegida', async () => {
    TODAS.push({ ...fila('g:5', 'Pregunta guardada', 7, 'Matemática', 'Fracciones'), guardadaId: 5 } as never)
    render(<BancoConArmado />)
    await screen.findByText('Pregunta guardada')
    fireEvent.click(casilla('Pregunta guardada'))
    fireEvent.click(casilla('Pregunta de fracciones'))
    expect(screen.getByText(T.elegidas(2))).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Sacar del banco:/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, sacarla' }))
    await waitFor(() => expect(screen.getByText(T.elegidas(1))).toBeTruthy())
    TODAS.pop()
  })

  it('BO5b · con algo elegido la lista deja un respiro abajo para que la barra no tape el último ítem', async () => {
    const { container } = render(<BancoConArmado />)
    await screen.findByText('Pregunta de verbos')
    expect(container.firstElementChild!.className).not.toContain('pb-24')
    fireEvent.click(casilla('Pregunta de verbos'))
    expect(container.firstElementChild!.className).toContain('pb-24')
  })
})
