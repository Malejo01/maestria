// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Toast, ToastClose, ToastProvider, ToastViewport } from './toast'

afterEach(cleanup)

/** LS348 · La «x» del aviso emergente es sólo un ícono: el botón tiene que tener nombre. */
describe('ToastClose', () => {
  it('el botón de cerrar se llama «Cerrar aviso»', () => {
    render(
      <ToastProvider>
        <Toast open>
          <ToastClose />
        </Toast>
        <ToastViewport />
      </ToastProvider>,
    )
    expect(screen.getByRole('button', { name: 'Cerrar aviso' })).toBeTruthy()
  })
})

/** LS405 · En el celular no hay hover: la «x» tiene que verse siempre. Con mouse queda oculta hasta el hover o el foco. */
describe('ToastClose · sin hover', () => {
  it('se muestra siempre en dispositivos sin hover y sigue oculta por defecto con mouse', () => {
    render(
      <ToastProvider>
        <Toast open>
          <ToastClose />
        </Toast>
        <ToastViewport />
      </ToastProvider>,
    )
    const clases = screen.getByRole('button', { name: 'Cerrar aviso' }).className
    expect(clases).toMatch(/(^|\s)opacity-0(\s|$)/)
    expect(clases).toContain('[@media(hover:none)]:opacity-100')
    expect(clases).toContain('group-hover:opacity-100')
  })
})
