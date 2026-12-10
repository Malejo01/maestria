// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { EditorPreparacion } from './editor-preparacion'
import { PREPARACION_VACIA } from '@/lib/preparacion'
import { FICHA_PREPARACION } from '@/lib/textos'

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

describe('AQ4 · EditorPreparacion', () => {
  it('llegando con ?preparar=1 el foco va al selector «Qué prepara»', () => {
    window.history.replaceState(null, '', '/teacher/alumnos/x?preparar=1')
    render(<EditorPreparacion url="/api/x" inicial={null} enfocarAlAbrir />)
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
  })

  it('sin el parámetro, o sin pedirlo, no roba el foco', () => {
    render(<EditorPreparacion url="/api/x" inicial={null} enfocarAlAbrir />)
    expect(document.activeElement).toBe(document.body)
    cleanup()
    window.history.replaceState(null, '', '/?preparar=1')
    render(<EditorPreparacion url="/api/x" inicial={null} />)
    expect(document.activeElement).toBe(document.body)
  })

  it('una fecha pasada se avisa en un recuadro visible (role=status), sin bloquear', () => {
    render(<EditorPreparacion url="/api/x" inicial={{ ...PREPARACION_VACIA, tipo: 'parcial_final', fecha: '2020-01-10' }} />)
    const aviso = screen.getByText(FICHA_PREPARACION.avisos.fechaPasada)
    // LS124a · El rol lo lleva la región que lo contiene (siempre montada), no el recuadro.
    expect(aviso.parentElement?.getAttribute('role')).toBe('status')
    expect(aviso.className).toContain('border-flojo')
  })

  it('LS124a · el aviso de la fecha pasada entra a una región viva que ya estaba montada', () => {
    const { container } = render(<EditorPreparacion url="/api/x" inicial={{ ...PREPARACION_VACIA, tipo: 'parcial_final', fecha: '2999-01-10' }} />)
    const region = container.querySelector('[data-aviso-fecha-pasada]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    // Vacía sale del flujo y no es el último hijo en un `space-y`: acá el bloque no lo es, pero no debe sumar lugar.
    expect(region.className).toContain('empty:sr-only')
    fireEvent.change(container.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: '2020-01-10' } })
    expect(region.textContent).toBe(FICHA_PREPARACION.avisos.fechaPasada)
    expect(container.querySelector('[data-aviso-fecha-pasada]')).toBe(region)
  })
})
