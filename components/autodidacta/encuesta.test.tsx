// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))

import { ENCUESTA } from '@/lib/textos'
import { Encuesta, olvidarEncuestasResueltas } from './encuesta'

const cuerpos = () => pedirJson.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST').map(([, init]) => JSON.parse((init as RequestInit).body as string))

beforeEach(() => {
  olvidarEncuestasResueltas()
  pedirJson.mockReset()
  pedirJson.mockImplementation(async (_url: string, init?: RequestInit) => (init?.method === 'POST' ? { data: { ok: true } } : { data: { pendiente: true } }))
})
afterEach(cleanup)

describe('Encuesta (BR4)', () => {
  it('no aparece si el servidor dice que no hay nada pendiente', async () => {
    pedirJson.mockResolvedValue({ data: { pendiente: false } })
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('tampoco aparece si el pedido falla (sin migración, sin sesión)', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalled())
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('LS226 · el puntaje y la recomendación elegidos llevan el tilde; los demás no', async () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    await screen.findByRole('heading', { name: '¿Te sirvieron estas prácticas?' })
    const marca = (nombre: string) => screen.getByRole('button', { name: nombre }).querySelector('[data-opcion-elegida]')
    expect(marca('4 de 5')).toBeNull()
    expect(marca('Tal vez')?.getAttribute('data-opcion-elegida')).toBe('false')
    await userEvent.click(screen.getByRole('button', { name: '4 de 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tal vez' }))
    expect(marca('4 de 5')?.getAttribute('data-opcion-elegida')).toBe('true')
    expect(marca('4 de 5')?.getAttribute('aria-hidden')).toBe('true')
    expect(marca('3 de 5')).toBeNull()
    expect(marca('Tal vez')?.getAttribute('data-opcion-elegida')).toBe('true')
    expect(marca('Sí')?.getAttribute('data-opcion-elegida')).toBe('false')
    expect(screen.getByRole('button', { name: '4 de 5' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('2.ª práctica: 1 a 5, comentario y recomendaría; «Enviar» espera el puntaje', async () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    expect(await screen.findByRole('heading', { name: '¿Te sirvieron estas prácticas?' })).toBeTruthy()
    expect(pedirJson.mock.calls[0][0]).toBe('/api/autodidacta/7/opinion?momento=segunda_practica')
    expect((screen.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement).disabled).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: '4 de 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tal vez' }))
    await userEvent.type(screen.getByLabelText('¿Qué cambiarías? (opcional)'), 'Más ejemplos')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByText('Gracias por contarnos.')).toBeTruthy()
    expect(cuerpos()).toEqual([{ momento: 'segunda_practica', puntaje: 4, recomendaria: 'tal_vez', comentario: 'Más ejemplos' }])
  })

  it('el comentario tiene tope de 500 caracteres', async () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    const campo = (await screen.findByLabelText('¿Qué cambiarías? (opcional)')) as HTMLTextAreaElement
    expect(campo.maxLength).toBe(500)
  })

  it('post examen: pregunta de ayuda, sin «recomendaría»', async () => {
    render(<Encuesta materiaId={7} momento="post_examen" />)
    expect(await screen.findByRole('heading', { name: '¿MaestrIA te ayudó a prepararte?' })).toBeTruthy()
    expect(screen.queryByText('¿Recomendarías MaestrIA a un compañero?')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: '5 de 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await screen.findByText('Gracias por contarnos.')
    expect(cuerpos()).toEqual([{ momento: 'post_examen', puntaje: 5 }])
  })

  it('«Ahora no» la cierra y se lo avisa al servidor para que no vuelva', async () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ahora no' }))
    expect(screen.queryByRole('heading')).toBeNull()
    await waitFor(() => expect(cuerpos()).toEqual([{ momento: 'segunda_practica', cerrada: true }]))
  })

  it('si guardar falla, lo dice y deja la tarjeta para reintentar', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'POST' ? { error: 'x' } : { data: { pendiente: true } }))
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    await userEvent.click(await screen.findByRole('button', { name: '3 de 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect(screen.getByRole('heading', { name: '¿Te sirvieron estas prácticas?' })).toBeTruthy()
  })
})

describe('Encuesta (BR4b)', () => {
  it('al enviar, el foco pasa al «Gracias»', async () => {
    render(<Encuesta materiaId={7} momento="post_examen" />)
    await userEvent.click(await screen.findByRole('button', { name: '5 de 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    const gracias = await screen.findByText('Gracias por contarnos.')
    await waitFor(() => expect(document.activeElement).toBe(gracias))
  })
  it('al cerrar, el foco pasa al aviso', async () => {
    render(<Encuesta materiaId={7} momento="post_examen" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ahora no' }))
    const listo = await screen.findByText(/no te lo volvemos a preguntar/)
    await waitFor(() => expect(document.activeElement).toBe(listo))
  })
  it('si el cierre no se pudo anotar, la tarjeta sigue con el error', async () => {
    pedirJson.mockImplementation(async (_u: string, init?: RequestInit) => (init?.method === 'POST' ? { error: 'x' } : { data: { pendiente: true } }))
    render(<Encuesta materiaId={7} momento="post_examen" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ahora no' }))
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar')
    expect(screen.getByRole('heading', { name: '¿MaestrIA te ayudó a prepararte?' })).toBeTruthy()
  })
})

describe('Encuesta · BR14 · accesibilidad del puntaje', () => {
  it('el grupo de 1 a 5 se llama con la pregunta y la escala, y cada botón se lee «N de 5»', async () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" />)
    const grupo = await screen.findByRole('group', { name: /¿Te sirvieron estas prácticas\? 1 = poco · 5 = mucho/ })
    for (const n of [1, 2, 3, 4, 5]) {
      const boton = screen.getByRole('button', { name: `${n} de 5` })
      expect(grupo.contains(boton)).toBe(true)
    }
  })
  it('después del examen el grupo se llama con la pregunta del examen', async () => {
    render(<Encuesta materiaId={7} momento="post_examen" />)
    expect(await screen.findByRole('group', { name: /¿MaestrIA te ayudó a prepararte\? 1 = poco · 5 = mucho/ })).toBeTruthy()
  })
})

describe('Encuesta · CI5 · lo que el servidor ya leyó', () => {
  it('con `inicial` true la tarjeta está en el primer render y no pregunta nada al montar', () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" inicial />)
    expect(screen.getByRole('heading', { name: '¿Te sirvieron estas prácticas?' })).toBeTruthy()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('con `inicial` false no dibuja nada y tampoco pregunta', () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" inicial={false} />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('con `inicial` true, cerrarla sigue anotándolo en el servidor', async () => {
    render(<Encuesta materiaId={7} momento="segunda_practica" inicial />)
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    await waitFor(() => expect(cuerpos()).toEqual([{ momento: 'segunda_practica', cerrada: true }]))
  })
})

describe('L41 · C537 · leída en el servidor', () => {
  it('post examen con la lectura: nace dibujada y no pregunta al montar', async () => {
    render(<Encuesta materiaId={41} momento="post_examen" inicial />)
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy()
    await vaciarPromesas()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('contestada o cerrada en esta pestaña, una lectura vieja del servidor no la trae de vuelta', async () => {
    const primera = render(<Encuesta materiaId={42} momento="post_examen" inicial />)
    await userEvent.click(screen.getByRole('button', { name: ENCUESTA.cerrar }))
    await waitFor(() => expect(screen.queryByRole('heading')).toBeNull())
    primera.unmount()
    render(<Encuesta materiaId={42} momento="post_examen" inicial />)
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
  })
})
