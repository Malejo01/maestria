// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { EVENTO_PARA_CORREGIR } from '@/lib/para-corregir'
import { CortasParaRevisar } from './cortas-para-revisar'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const corta = (id: number, ia: { isCorrect: boolean } | null, extra: Partial<CortaParaRevisar> = {}): CortaParaRevisar => ({
  respuestaId: id,
  intentoId: 100 + id,
  assignmentId: 3,
  alumno: `Alumno ${id}`,
  grupo: '3° A',
  tarea: 'Tarea 1',
  consigna: '¿Qué es la fotosíntesis?',
  respuesta: `Respuesta ${id}`,
  aceptadas: [],
  estado: 'ia',
  ia: ia ? { ...ia, feedback: 'Motivo' } : null,
  correcta: false,
  marca: null,
  respondidaEl: '2026-12-10T10:00:00.000Z',
  ...extra,
})
const tres = [corta(1, { isCorrect: false }), corta(2, { isCorrect: false }), corta(3, { isCorrect: false })]
const BOTON = /Estoy de acuerdo con la IA en las \d+ de esta pregunta/

/** `fetch` de prueba: cada pedido se resuelve a mano, para comprobar que el siguiente sale recién cuando vuelve el anterior. */
function servidorEnSerie(falla: (n: number) => boolean = () => false) {
  const pedidos: { url: string; cuerpo: Record<string, unknown> }[] = []
  let enVuelo = 0
  let solapados = false
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    enVuelo += 1
    if (enVuelo > 1) solapados = true
    pedidos.push({ url, cuerpo: JSON.parse(String(init?.body ?? '{}')) })
    const n = pedidos.length
    await new Promise((r) => setTimeout(r, 5))
    enVuelo -= 1
    return falla(n) ? new Response(JSON.stringify({ error: 'x' }), { status: 500 }) : new Response(JSON.stringify({ ok: true, nota: 5 }), { status: 200 })
  }))
  return { pedidos, haySolapados: () => solapados }
}

describe('CP3 · «Estoy de acuerdo con la IA en las N de esta pregunta»', () => {
  it('EQB14.2 · N7: el botón corta el texto en varias líneas y no desborda a 390', () => {
    render(<CortasParaRevisar inicial={tres} />)
    const clases = screen.getByRole('button', { name: BOTON }).classList
    for (const clase of ['h-auto', 'min-h-11', 'max-w-full', 'whitespace-normal', 'text-left', 'py-2']) expect(clases.contains(clase)).toBe(true)
    expect(clases.contains('whitespace-nowrap')).toBe(false)
  })

  it('con 1 confirmable no hay botón; con 2 o más, sí, con N en el texto', () => {
    const { unmount } = render(<CortasParaRevisar inicial={[tres[0]]} />)
    expect(screen.queryByRole('button', { name: BOTON })).toBeNull()
    unmount()
    render(<CortasParaRevisar inicial={tres} />)
    expect(screen.getByRole('button', { name: 'Estoy de acuerdo con la IA en las 3 de esta pregunta' })).toBeTruthy()
  })

  it('el diálogo dice los conteos; «Volver» no manda nada y devuelve el foco al botón', async () => {
    const { pedidos } = servidorEnSerie()
    render(<CortasParaRevisar inicial={[...tres, corta(4, { isCorrect: true })]} />)
    const boton = screen.getByRole('button', { name: BOTON })
    fireEvent.click(boton)
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getByText('¿Confirmás las 4 correcciones de la IA?')).toBeTruthy()
    expect(within(dialogo).getByText('1 queda Bien y 3 quedan Mal. Cada una se puede cambiar después en «Ya revisadas».')).toBeTruthy()
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Volver' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(boton))
    expect(pedidos).toHaveLength(0)
  })

  it('confirmar manda N pedidos en serie, cada uno con su respuesta y la valoración de la IA, nunca parcial; la pestaña se recuenta una vez', async () => {
    const { pedidos, haySolapados } = servidorEnSerie()
    const eventos = vi.fn()
    window.addEventListener(EVENTO_PARA_CORREGIR, eventos)
    render(<CortasParaRevisar inicial={[corta(1, { isCorrect: false }), corta(2, { isCorrect: true }), corta(3, { isCorrect: false })]} />)
    fireEvent.click(screen.getByRole('button', { name: BOTON }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 3' }))
    await waitFor(() => expect(screen.getByText(/Ya revisadas \(3\)/)).toBeTruthy())
    expect(pedidos.map((p) => p.cuerpo)).toEqual([
      { respuestaId: 1, valoracion: 'mal', nota: '' },
      { respuestaId: 2, valoracion: 'bien', nota: '' },
      { respuestaId: 3, valoracion: 'mal', nota: '' },
    ])
    expect(pedidos.every((p) => p.url === '/api/teacher/correcciones/cortas')).toBe(true)
    expect(haySolapados()).toBe(false)
    expect(JSON.stringify(pedidos)).not.toContain('parcial')
    expect(eventos).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Confirmamos 3 respuestas.')).toBeTruthy()
    window.removeEventListener(EVENTO_PARA_CORREGIR, eventos)
  })

  it('una tarjeta con otra opción elegida sin guardar no se manda', async () => {
    const { pedidos } = servidorEnSerie()
    render(<CortasParaRevisar inicial={tres} />)
    const tarjeta = screen.getAllByRole('article')[0]
    fireEvent.click(within(tarjeta).getByRole('radio', { name: 'Parcial (cuenta como bien)' }))
    expect(screen.getByRole('button', { name: 'Estoy de acuerdo con la IA en las 2 de esta pregunta' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: BOTON }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 2' }))
    await waitFor(() => expect(pedidos).toHaveLength(2))
    expect(pedidos.map((p) => p.cuerpo.respuestaId)).toEqual([2, 3])
  })

  it('si el 2.º de 3 falla, el 3.º no sale, avisa «Confirmamos 1 de 3…», el foco va al aviso y el botón vuelve con N = 2', async () => {
    const { pedidos } = servidorEnSerie((n) => n === 2)
    const eventos = vi.fn()
    window.addEventListener(EVENTO_PARA_CORREGIR, eventos)
    render(<CortasParaRevisar inicial={tres} />)
    fireEvent.click(screen.getByRole('button', { name: BOTON }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 3' }))
    const aviso = await screen.findByText('Confirmamos 1 de 3. Las otras siguen para revisar. x')
    await waitFor(() => expect(document.activeElement).toBe(aviso))
    expect(pedidos).toHaveLength(2)
    const boton = screen.getByRole('button', { name: 'Estoy de acuerdo con la IA en las 2 de esta pregunta' }) as HTMLButtonElement
    expect(boton.disabled).toBe(false)
    expect(eventos).toHaveBeenCalledTimes(1)
    window.removeEventListener(EVENTO_PARA_CORREGIR, eventos)
  })

  it('C1 · durante el lote las tarjetas están deshabilitadas y la sección está ocupada', async () => {
    servidorEnSerie()
    const { container } = render(<CortasParaRevisar inicial={tres} />)
    fireEvent.click(screen.getByRole('button', { name: BOTON }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 3' }))
    await waitFor(() => expect(screen.getAllByRole('radio').every((r) => (r as HTMLInputElement).disabled)).toBe(true))
    expect(screen.getAllByRole('textbox').every((t) => (t as HTMLTextAreaElement).disabled)).toBe(true)
    expect(container.querySelector('#cortas')?.getAttribute('aria-busy')).toBe('true')
    await waitFor(() => expect(screen.getByText(/Ya revisadas \(3\)/)).toBeTruthy())
    expect(container.querySelector('#cortas')?.getAttribute('aria-busy')).toBe('false')
  })

  it('C2 · con un lote corriendo, el botón de otro grupo está deshabilitado', async () => {
    servidorEnSerie()
    const otra = (id: number) => corta(id, { isCorrect: false }, { consigna: 'Otra pregunta distinta', tarea: 'Tarea 2' })
    render(<CortasParaRevisar inicial={[...tres, otra(10), otra(11)]} />)
    const botones = screen.getAllByRole('button', { name: BOTON })
    expect(botones).toHaveLength(2)
    fireEvent.click(botones[0])
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 3' }))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Estoy de acuerdo con la IA en las 2 de esta pregunta' }) as HTMLButtonElement).disabled).toBe(true))
    // Que el lote termine antes de seguir: no puede pisar el `fetch` del test siguiente.
    await waitFor(() => expect(screen.getByText('Confirmamos 3 respuestas.')).toBeTruthy())
  })

  it('C3 · un error en la primera muestra el motivo y no «0 de 3»', async () => {
    servidorEnSerie((n) => n === 1)
    render(<CortasParaRevisar inicial={tres} />)
    fireEvent.click(screen.getByRole('button', { name: BOTON }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 3' }))
    // Sin nada confirmado: el motivo que trae el servidor, no «Confirmamos 0 de 3».
    await screen.findByText('x')
    expect(screen.queryByText(/0 de 3/)).toBeNull()
  })

  it('M1 · al confirmar el foco no queda en body', async () => {
    servidorEnSerie()
    render(<CortasParaRevisar inicial={tres} />)
    fireEvent.click(screen.getByRole('button', { name: BOTON }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 3' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    await waitFor(() => expect(screen.getByText(/Ya revisadas \(3\)/)).toBeTruthy())
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })

  it('nunca llama a una ruta de IA', async () => {
    const { pedidos } = servidorEnSerie()
    render(<CortasParaRevisar inicial={tres} />)
    fireEvent.click(screen.getByRole('button', { name: BOTON }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sí, confirmar las 3' }))
    await waitFor(() => expect(screen.getByText(/Ya revisadas \(3\)/)).toBeTruthy())
    expect(pedidos.some((p) => /grade-short-answer|generate-quiz/.test(p.url))).toBe(false)
  })
})
