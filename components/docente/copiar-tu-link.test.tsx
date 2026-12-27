// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CopiarTuLink } from './copiar-tu-link'
import { MIS_GRUPOS } from '@/lib/textos'

/** EQC9.3 · «Copiar tu link» con dos materias o más pregunta de cuál. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const grupo = (join_code: string, subject_name: string, name = subject_name, status = 'open') => ({ join_code, subject_name, name, status })

async function dibujar(classrooms: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ classrooms }))))
  const user = userEvent.setup()
  // `setup()` pone su propio portapapeles: se escucha ese.
  const copiado = vi.spyOn(navigator.clipboard, 'writeText')
  render(<CopiarTuLink />)
  const boton = await screen.findByRole('button', { name: new RegExp(MIS_GRUPOS.copiarTuLink.replace(/[()]/g, '\\$&')) })
  return { user, copiado, boton }
}

describe('CopiarTuLink', () => {
  it('con un grupo abierto copia directo, sin menú', async () => {
    const { user, copiado, boton } = await dibujar([grupo('MATE', 'Matemática'), grupo('VIEJO', 'Física', 'Física', 'closed')])
    expect(boton.getAttribute('aria-haspopup')).toBeNull()
    await user.click(boton)
    expect(copiado).toHaveBeenCalledWith(`${window.location.origin}/aula/MATE`)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(boton.textContent).toBe(MIS_GRUPOS.copiado)
    // EQC10.4 · A 390 el contenedor ocupa su línea: al acortarse el texto, el botón no salta.
    expect(boton.closest('[data-copiar-tu-link]')!.className).toContain('max-sm:basis-full max-sm:justify-start')
  })

  it('con dos, pregunta de cuál y copia el elegido, con teclado, y devuelve el foco al botón', async () => {
    const { user, copiado, boton } = await dibujar([grupo('MATE', 'Matemática'), grupo('FIS', 'Física', '4.º B')])
    boton.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('menu')).toBeTruthy()
    expect(screen.getByText('¿De cuál es el link?')).toBeTruthy()
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Matemática', 'Física · 4.º B'])
    expect(copiado).not.toHaveBeenCalled()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(copiado).toHaveBeenCalledWith(`${window.location.origin}/aula/FIS`)
    await waitFor(() => expect(document.activeElement).toBe(boton))
    // Dice cuál, en la región que se anuncia, y parte en renglones en vez de desbordar.
    const aviso = boton.querySelector('[aria-live="polite"]') as HTMLElement
    expect(aviso.textContent).toBe('Copiado: Física · 4.º B')
    expect(aviso.className).toContain('whitespace-normal')
    expect(boton.className).toContain('max-w-full')
  })
})
