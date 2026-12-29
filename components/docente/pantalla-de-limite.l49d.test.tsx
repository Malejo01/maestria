// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'

import { DialogoDeLimite } from './pantalla-de-limite'
import { cuerpoDeBloqueo, mensajeTopeCuestionarios, mensajeTopeCuestionariosAula } from '@/lib/planes'

/** L49-d (C601, C602) · El 402: el foco vuelve a quien lo abrió y se habla de tareas. */
const TOPE = cuerpoDeBloqueo({ estado: 'gratis', tipo: 'particular', nivel: null, alumnos: 2, cupo: 2, cupoGratis: 2, cuestionarios: 10, topeCuestionarios: 10, modalidad: 'particular' } as never, 'tope_cuestionarios', {})

/** `remontar`: el botón que abrió se desmonta mientras «genera» y vuelve como otro nodo. */
function Pantalla({ remontar = false }: { remontar?: boolean }) {
  const [vista, setVista] = useState<'armar' | 'generando' | 'frenada'>('armar')
  return (
    <>
      <h1 tabIndex={-1}>Armar la tarea</h1>
      {vista !== 'generando' && (
        <button type="button" data-foco-de-limite="generar" onClick={() => setVista(remontar ? 'generando' : 'frenada')}>
          Generar
        </button>
      )}
      {vista === 'generando' && (
        <button type="button" data-responde ref={(el) => el?.addEventListener('llega', () => setVista('frenada'))}>
          llega el 402
        </button>
      )}
      <DialogoDeLimite bloqueo={vista === 'frenada' ? TOPE : null} onCerrar={() => setVista('armar')} />
    </>
  )
}
const clic = (el: HTMLElement) => {
  el.focus()
  fireEvent.click(el)
}

afterEach(async () => {
  cleanup()
  await new Promise<void>((r) => setTimeout(r, 0))
})

describe('C601 · el foco al cerrar el 402', () => {
  it('vuelve al botón que lo abrió', async () => {
    render(<Pantalla />)
    const boton = screen.getByRole('button', { name: 'Generar' })
    clic(boton)
    clic(await screen.findByRole('button', { name: 'Volver' }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
  it('si el botón se volvió a montar, va al nuevo', async () => {
    render(<Pantalla remontar />)
    clic(screen.getByRole('button', { name: 'Generar' }))
    act(() => screen.getByText('llega el 402').dispatchEvent(new Event('llega', { bubbles: true })))
    clic(await screen.findByRole('button', { name: 'Volver' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Generar' })))
  })
})

describe('C602 · «tareas», no «cuestionarios»', () => {
  it('el diálogo y los mensajes del servidor', () => {
    render(<DialogoDeLimite bloqueo={TOPE} onCerrar={() => {}} />)
    const texto = screen.getByRole('dialog').textContent ?? ''
    expect(texto).toContain('Armaste 10 de 10 tareas')
    expect(texto).toContain('El plan gratis arma hasta 10 tareas cada 30 días.')
    expect(texto).not.toContain('cuestionario')
    expect(mensajeTopeCuestionarios(10)).toBe('El plan gratis arma hasta 10 tareas cada 30 días, y ya llegaste.')
    expect(mensajeTopeCuestionariosAula(60)).toBe('El plan Aula arma hasta 60 tareas cada 30 días, y ya llegaste.')
  })
})
