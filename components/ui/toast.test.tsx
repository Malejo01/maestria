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
