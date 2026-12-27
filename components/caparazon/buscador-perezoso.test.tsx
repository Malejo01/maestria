// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BuscadorEnLaBarra, LupaDelBuscador, olvidarBuscadorPerezoso } from './buscador-perezoso'
import { BUSCADOR_DE_LA_BARRA as T, CARGA_FALLIDA, PIEZA_QUE_NO_LLEGO } from '@/lib/textos'

const importar = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/components/caparazon/cargar-buscador', () => ({ importarBuscador: importar }))
vi.mock('@/hooks/use-toast', () => ({ toast }))

const modulo = {
  BuscadorEnLaBarra: (p: { enfocarDeEntrada?: boolean }) => <p>barra {String(p.enfocarDeEntrada)}</p>,
  LupaDelBuscador: (p: { abrirDeEntrada?: boolean; enfocarDeEntrada?: boolean }) => (
    <p>
      lupa {String(p.abrirDeEntrada)} {String(p.enfocarDeEntrada)}
    </p>
  ),
}
let llegar: () => Promise<void>
function lenta() {
  importar.mockReturnValue(new Promise((r) => (llegar = async () => act(async () => r(modulo)))))
}
function montar() {
  return render(
    <>
      <BuscadorEnLaBarra />
      <LupaDelBuscador />
    </>,
  )
}

beforeEach(() => {
  olvidarBuscadorPerezoso()
  importar.mockReset()
  toast.mockReset()
})
afterEach(cleanup)

describe('EQC14.1 · el buscador se baja aparte', () => {
  it('mientras llega están el campo y la lupa', () => {
    lenta()
    montar()
    expect(screen.getByRole('button', { name: T.placeholder })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.abrir }).hasAttribute('data-lupa-del-buscador')).toBe(true)
  })

  it('«/» antes de que llegue abre el buscador al llegar', async () => {
    lenta()
    montar()
    expect(fireEvent.keyDown(document.body, { key: '/' })).toBe(false)
    await llegar()
    expect(screen.getByText('lupa true false')).toBeTruthy()
  })

  it('«/» mientras se escribe en otro campo no hace nada', async () => {
    lenta()
    montar()
    const campo = document.body.appendChild(document.createElement('input'))
    expect(fireEvent.keyDown(campo, { key: '/' })).toBe(true)
    campo.remove()
    await llegar()
    expect(screen.getByText('lupa false false')).toBeTruthy()
  })

  it('tocar el campo antes de que llegue lo enfoca al llegar', async () => {
    lenta()
    montar()
    fireEvent.click(screen.getByRole('button', { name: T.placeholder }))
    await llegar()
    expect(screen.getByText('barra true')).toBeTruthy()
  })

  it('el foco que estaba en la lupa se queda en la lupa', async () => {
    lenta()
    montar()
    screen.getByRole('button', { name: T.abrir }).focus()
    await llegar()
    expect(screen.getByText('lupa false true')).toBeTruthy()
  })

  it('sin red avisa sólo si se pidió, y al volver a tocar se reintenta', async () => {
    importar.mockRejectedValue(new Error('sin red'))
    montar()
    await act(async () => {})
    expect(toast).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: T.abrir }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ description: CARGA_FALLIDA.titulo(PIEZA_QUE_NO_LLEGO.buscador) }))
    importar.mockResolvedValue(modulo)
    fireEvent.click(screen.getByRole('button', { name: T.abrir }))
    expect(await screen.findByText('lupa true false')).toBeTruthy()
  })
})
