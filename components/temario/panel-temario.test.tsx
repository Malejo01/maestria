// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

describe('LS447 · elegir la unidad donde caen los temas, con el teclado', () => {
  const unidades = [
    { id: 'u1', name: 'Unidad uno', topics: [] },
    { id: 'u2', name: 'Unidad dos', topics: [] },
  ]
  it('llegar con Tab al campo de una unidad la activa (no hace falta el mouse)', async () => {
    const onActivar = vi.fn()
    render(<PanelTemario {...props} units={unidades} onActivar={onActivar} />)
    await userEvent.tab()
    expect(onActivar).toHaveBeenLastCalledWith('u1')
    await userEvent.tab() // sube
    await userEvent.tab() // baja
    await userEvent.tab() // eliminar
    await userEvent.tab() // escribir tema de u1
    await userEvent.tab() // agregar tema de u1
    await userEvent.tab() // campo de u2
    expect(onActivar).toHaveBeenLastCalledWith('u2')
  })

  it('los botones de mover y borrar no cambian la unidad activa', async () => {
    const onActivar = vi.fn()
    render(<PanelTemario {...props} units={unidades} onActivar={onActivar} />)
    onActivar.mockClear()
    fireEvent.pointerDown(screen.getAllByRole('button', { name: WIZARD_TEMARIO.panel.bajar })[0]!)
    screen.getAllByRole('button', { name: WIZARD_TEMARIO.panel.bajar })[0]!.focus()
    expect(onActivar).not.toHaveBeenCalled()
  })

  it('el toque en un lugar libre de la tarjeta sigue eligiendo la unidad', () => {
    const onActivar = vi.fn()
    render(<PanelTemario {...props} units={unidades} onActivar={onActivar} />)
    fireEvent.pointerDown(screen.getByText('2.'))
    expect(onActivar).toHaveBeenCalledWith('u2')
  })
})
