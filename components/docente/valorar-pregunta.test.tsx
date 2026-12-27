// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ValorarPregunta } from './valorar-pregunta'
import { VALORACIONES as T } from '@/lib/textos'

/** EQC14.3 · Guardar la valoración no le saca el foco a quien la tocó, y cada botón dice de qué pregunta es. */
afterEach(cleanup)

function montar() {
  let soltar: (ok: boolean) => void = () => {}
  const alValorar = vi.fn(() => new Promise<boolean>((resolver) => (soltar = resolver)))
  render(<ValorarPregunta numero={3} valoracion={null} alValorar={alValorar} alSacar={vi.fn(async () => true)} />)
  return { alValorar, soltar: (ok: boolean) => act(async () => soltar(ok)) }
}

describe('ValorarPregunta', () => {
  it('nombra la pregunta, empezando por el texto visible', () => {
    montar()
    expect(screen.getByRole('button', { name: `${T.arriba} (pregunta 3)` }).textContent).toBe(T.arriba)
    expect(screen.getByRole('button', { name: `${T.abajo} (pregunta 3)` }).textContent).toBe(T.abajo)
  })

  it('mientras guarda queda enfocable y el segundo clic no hace nada', async () => {
    const { alValorar, soltar } = montar()
    const boton = screen.getByRole('button', { name: `${T.arriba} (pregunta 3)` }) as HTMLButtonElement
    boton.focus()
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(alValorar).toHaveBeenCalledTimes(1)
    expect(boton.disabled).toBe(false)
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(boton)
    await soltar(true)
    expect(boton.getAttribute('aria-disabled')).toBeNull()
  })

  it('al elegir el motivo, los motivos se van y el foco queda en «Está mal»', async () => {
    const { soltar } = montar()
    const abajo = screen.getByRole('button', { name: `${T.abajo} (pregunta 3)` })
    fireEvent.click(abajo)
    const motivo = screen.getByRole('button', { name: T.motivos.mal_redactada })
    motivo.focus()
    fireEvent.click(motivo)
    await soltar(true)
    expect(screen.queryByRole('button', { name: T.motivos.mal_redactada })).toBeNull()
    expect(document.activeElement).toBe(abajo)
  })
})
