// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PanelTemario } from './panel-temario'
import { WIZARD_TEMARIO } from '@/lib/textos'

afterEach(cleanup)

const props = {
  units: [],
  topicCount: 0,
  modoSubirPrograma: false,
  activeUnitId: null,
  customTopicDraft: {},
  onActivar: vi.fn(),
  onRenombrar: vi.fn(),
  onMover: vi.fn(),
  onEliminar: vi.fn(),
  onQuitarTema: vi.fn(),
  onBorrador: vi.fn(),
  onAgregarTemaPropio: vi.fn(),
}

describe('BM2j · temario vacío', () => {
  it('con el plan oficial cerrado manda a abrirlo', () => {
    render(<PanelTemario {...props} />)
    expect(screen.getByText(WIZARD_TEMARIO.panel.vacio)).toBeTruthy()
  })
  it('con el plan oficial abierto no manda a abrir lo que ya está abierto', () => {
    render(<PanelTemario {...props} planOficialAbierto />)
    expect(screen.getByText(WIZARD_TEMARIO.panel.vacioConPlanAbierto)).toBeTruthy()
    expect(screen.queryByText(/Abrí "Elegir del plan oficial/)).toBeNull()
  })
})
