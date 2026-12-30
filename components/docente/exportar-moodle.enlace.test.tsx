// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ExportarMoodle } from './exportar-moodle'
import { EXPORTAR_MOODLE } from '@/lib/textos'

afterEach(cleanup)

describe('ExportarMoodle · ux82: la variante enlace', () => {
  it('lleva el color de acción, como «Imprimir» al lado: en gris parecía deshabilitado', () => {
    render(<ExportarMoodle como="enlace" onExportar={() => {}} />)
    const clases = screen.getByRole('button', { name: EXPORTAR_MOODLE.boton }).className.split(' ')
    expect(clases).toContain('text-accion')
    expect(clases).toContain('font-semibold')
    expect(clases).not.toContain('text-texto-suave')
  })
})
