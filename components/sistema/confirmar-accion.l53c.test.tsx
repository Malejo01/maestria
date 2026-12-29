// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ConfirmarAccion } from './confirmar-accion'

/** L53 (C650): «Cancelar» como principal no puede quedar blanco sobre claro por la variante outline de shadcn. Datos ficticios. */
afterEach(cleanup)

const montar = (cancelarComo?: 'principal') => {
  const alCancelar = vi.fn()
  render(<ConfirmarAccion abierto titulo="¿Empezar de nuevo?" textoConfirmar="Sí, borrar" textoCancelar="Seguir como Ana" confirmarComo="secundario" cancelarComo={cancelarComo} alConfirmar={() => {}} alCancelar={alCancelar} />)
  return { boton: screen.getByRole('button', { name: 'Seguir como Ana' }), alCancelar }
}

describe('ConfirmarAccion · cancelar como principal', () => {
  it('lleva el relleno del sistema y nada del fondo claro de outline', () => {
    const clases = montar('principal').boton.className.split(/\s+/)
    expect(clases).toEqual(expect.arrayContaining(['bg-accion', 'text-texto-sobre-accion']))
    expect(clases).not.toContain('bg-background')
    expect(clases).not.toContain('border')
  })

  it('sigue siendo el Cancelar del diálogo: tiene el foco al abrir y cancela', async () => {
    const { boton, alCancelar } = montar('principal')
    await waitFor(() => expect(document.activeElement).toBe(boton))
    fireEvent.click(boton)
    expect(alCancelar).toHaveBeenCalledTimes(1)
  })
})
