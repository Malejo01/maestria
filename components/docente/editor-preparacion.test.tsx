// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
    expect(aviso.getAttribute('role')).toBe('status')
    expect(aviso.className).toContain('border-flojo')
  })
})
