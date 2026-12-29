// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { Correcciones } from './correcciones'
import { CortasParaRevisar } from './cortas-para-revisar'
import { PreguntasErradas } from './preguntas-erradas'
import { CORTAS_REVISADAS as C, ENSAYO } from '@/lib/textos'
import { CODIGO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const larga = 'a'.repeat(300)
const corta: CortaParaRevisar = {
  respuestaId: 5, intentoId: 7, assignmentId: 3, alumno: 'Ana Ejemplo', grupo: '3° A', tarea: 'Tarea 1',
  consigna: '¿Qué es la fotosíntesis?', respuesta: larga, aceptadas: [], estado: 'ia',
  ia: { isCorrect: false, feedback: larga }, correcta: false, marca: null, respondidaEl: '2026-12-10T10:00:00.000Z',
}
const ensayo = {
  respuestaId: 1, alumno: 'Alumna', grupo: 'Grupo', tarea: 'Tarea', consigna: 'Explicá', respuesta: larga, guia: null,
  rubrica: [], sugerencia: null,
} as unknown as EnsayoParaCorregir
const res = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const CORTAR = '[overflow-wrap:anywhere]'

/** El navegador saca el foco de un botón que se deshabilita; jsdom no. */
function contestarTarde(cuerpo: unknown, status: number) {
  let contestar = () => {}
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => { contestar = () => r(res(cuerpo, status)) })))
  return async () => {
    const otro = document.body.appendChild(document.createElement('input'))
    otro.focus()
    otro.remove()
    expect(document.activeElement).toBe(document.body)
    await act(async () => contestar())
  }
}

describe('L44 · C562 · una palabra larga no ensancha la página', () => {
  it('las cortas: la tarjeta y la pregunta parten palabras; el grupo de opciones puede achicarse', () => {
    const { container } = render(<CortasParaRevisar inicial={[corta]} />)
    for (const selector of ['article', '[data-pregunta]']) {
      expect(container.querySelector(selector)!.className).toContain(CORTAR)
      expect(container.querySelector(selector)!.className).toContain('min-w-0')
    }
    expect(container.querySelector('article fieldset')!.className).toContain('min-w-0')
  })

  it('las largas plegadas: la vista resumida no usa `truncate` (white-space: nowrap no deja partir)', () => {
    const { container } = render(<Correcciones inicial={[ensayo]} />)
    fireEvent.click(container.querySelector('button[aria-expanded]')!)
    const resumen = container.querySelector(`[title="${larga}"]`)!
    expect(resumen.className).not.toContain('truncate')
    expect(resumen.className).toContain('line-clamp-1')
    expect(resumen.className).toContain(CORTAR)
    expect(container.querySelector('article')!.className).toContain('min-w-0')
  })

  it('«lo que erró»: cada tarjeta parte palabras', () => {
    const { container } = render(<PreguntasErradas preguntas={[{ id: 1, consigna: 'C', marco: larga, correcta: 'x', tema: null, veces: 1, sinDato: false } as never]} />)
    const tarjeta = container.querySelector('[data-pregunta-errada]')!
    expect(tarjeta.className).toContain(CORTAR)
    expect(tarjeta.className).toContain('min-w-0')
  })
})

describe('L44 · C564 · si falla guardar, el foco vuelve al botón', () => {
  it.each([
    ['«Estoy de acuerdo con la IA»', C.deAcuerdoDe('Ana Ejemplo')],
    ['«Guardar revisión»', C.guardarDe('Ana Ejemplo')],
  ])('cortas · %s', async (_caso, nombre) => {
    const contestar = contestarTarde({ error: 'x' }, 500)
    render(<CortasParaRevisar inicial={[corta]} />)
    const boton = screen.getByRole('button', { name: nombre })
    boton.focus()
    fireEvent.click(boton)
    await contestar()
    await waitFor(() => expect(document.activeElement).toBe(boton))
    expect(screen.getByRole('alert').textContent).toBe(C.noSePudo)
  })

  it('largas · «Confirmar»', async () => {
    const contestar = contestarTarde({ error: 'x' }, 500)
    render(<Correcciones inicial={[ensayo]} />)
    fireEvent.change(screen.getByRole('textbox', { name: ENSAYO.correcciones.nota }), { target: { value: '8' } })
    const boton = screen.getByRole('button', { name: ENSAYO.correcciones.confirmar })
    boton.focus()
    fireEvent.click(boton)
    await contestar()
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
})

describe('L44 · C567 · con la sesión vencida no se suma el texto local', () => {
  it('cortas: queda solo el aviso global', async () => {
    const contestar = contestarTarde({ error: CODIGO_SESION_VENCIDA, codigo: CODIGO_SESION_VENCIDA }, 401)
    render(<CortasParaRevisar inicial={[corta]} />)
    const boton = screen.getByRole('button', { name: C.guardarDe('Ana Ejemplo') })
    fireEvent.click(boton)
    await contestar()
    await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(false))
    expect(screen.getByRole('alert').textContent).toBe('')
  })

  it('largas · «Sugerir nota» tampoco', async () => {
    const contestar = contestarTarde({ error: CODIGO_SESION_VENCIDA, codigo: CODIGO_SESION_VENCIDA }, 401)
    render(<Correcciones inicial={[ensayo]} />)
    const boton = screen.getByRole('button', { name: ENSAYO.correcciones.sugerir })
    fireEvent.click(boton)
    await contestar()
    await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByText(ENSAYO.correcciones.noSePudoSugerir)).toBeNull()
  })
})
