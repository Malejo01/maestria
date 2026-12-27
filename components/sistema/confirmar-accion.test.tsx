// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmarAccion } from './confirmar-accion'

function montar(extra: Partial<React.ComponentProps<typeof ConfirmarAccion>> = {}) {
  const alConfirmar = vi.fn()
  const alCancelar = vi.fn()
  render(
    <ConfirmarAccion abierto titulo={'¿Borrar la tarea "Fracciones 2"?'} detalle="No se puede deshacer." textoConfirmar="Sí, borrarla" textoCancelar="No borrar" alConfirmar={alConfirmar} alCancelar={alCancelar} {...extra} />,
  )
  return { alConfirmar, alCancelar }
}

describe('LS444 · ConfirmarAccion', () => {
  it('es un diálogo de alerta que dice qué se borra, con su descripción', () => {
    montar()
    const dialogo = screen.getByRole('alertdialog')
    expect(dialogo.textContent).toContain('¿Borrar la tarea "Fracciones 2"?')
    expect(dialogo.getAttribute('aria-labelledby')).toBeTruthy()
    expect(dialogo.getAttribute('aria-describedby')).toBeTruthy()
  })

  it('el foco inicial queda en «Cancelar», no en el botón destructivo', () => {
    montar()
    expect(document.activeElement?.textContent).toBe('No borrar')
  })

  it('Escape cancela y no confirma', async () => {
    const { alConfirmar, alCancelar } = montar()
    await userEvent.keyboard('{Escape}')
    expect(alCancelar).toHaveBeenCalledTimes(1)
    expect(alConfirmar).not.toHaveBeenCalled()
  })

  it('confirmar llama a alConfirmar; cancelar, a alCancelar', async () => {
    const { alConfirmar, alCancelar } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, borrarla' }))
    expect(alConfirmar).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'No borrar' }))
    expect(alCancelar).toHaveBeenCalledTimes(1)
  })

  it('ocupado: los dos botones quedan deshabilitados, Escape no cierra y el botón dice lo que hace', async () => {
    const { alCancelar } = montar({ ocupado: true, textoOcupado: 'Borrando…' })
    expect((screen.getByRole('button', { name: 'Borrando…' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'No borrar' }) as HTMLButtonElement).disabled).toBe(true)
    await userEvent.keyboard('{Escape}')
    expect(alCancelar).not.toHaveBeenCalled()
  })

  it('el error se anuncia sin cerrar el diálogo', () => {
    montar({ error: 'No pudimos borrarla.' })
    expect(screen.getByRole('alert').textContent).toBe('No pudimos borrarla.')
    expect(screen.getByRole('alertdialog')).toBeTruthy()
  })

  it('el botón de confirmar es el destructivo del sistema (color de «flojo», sin rojo)', () => {
    montar()
    const clase = screen.getByRole('button', { name: 'Sí, borrarla' }).className
    expect(clase).toContain('text-flojo')
    expect(clase).toContain('border-flojo')
  })
})

describe('EQC7.3 · un nombre largo sin espacios no rompe el diálogo', () => {
  it('título, detalle y botones parten en renglones, y el contenido se puede desplazar', () => {
    const nombre = 'M'.repeat(80)
    render(<ConfirmarAccion abierto titulo={`¿No sos ${nombre}?`} detalle={`Lo de ${nombre}`} textoConfirmar="Entrar" textoCancelar={`Soy ${nombre}`} alConfirmar={() => {}} alCancelar={() => {}} />)
    for (const el of [screen.getByText(`¿No sos ${nombre}?`), screen.getByText(`Lo de ${nombre}`), screen.getByRole('button', { name: `Soy ${nombre}` })]) {
      expect(el.className).toContain('[overflow-wrap:anywhere]')
    }
    expect(screen.getByText(`¿No sos ${nombre}?`).className).toContain('min-w-0')
    expect(screen.getByRole('button', { name: `Soy ${nombre}` }).className).toContain('whitespace-normal')
    expect(screen.getByRole('alertdialog').className).toContain('overflow-y-auto')
  })
})
