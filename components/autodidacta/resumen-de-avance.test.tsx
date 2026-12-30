// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ResumenDeAvance } from './resumen-de-avance'
import { AUTODIDACTA_PROGRESO as P } from '@/lib/textos'

afterEach(cleanup)

const unidades = [
  { id: 'u1', name: 'Números', topics: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] },
  { id: 'u2', name: 'Geometría', topics: [{ name: 'D' }, { name: 'E' }] },
]
const e = (tema: string, estado: 'sabido' | 'reforzar' | 'sin_datos', correctas: number, total: number) => ({ tema, estado, correctas, total })

describe('P3-17 · «Tu avance»', () => {
  it('dice «N de M temas en Bien» en texto y la barra es aria-hidden', () => {
    const { container } = render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4), e('B', 'sabido', 3, 3), e('C', 'sabido', 2, 2), e('D', 'reforzar', 1, 5)]} conResultados />)
    expect(screen.getByRole('heading', { name: P.avance.titulo })).toBeTruthy()
    expect(screen.getByText('3 de 5 temas en Bien')).toBeTruthy()
    expect(container.querySelector('[data-avance-barra]')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('la línea de detalle solo trae las partes mayores que 0, con «·»', () => {
    render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4), e('B', 'reforzar', 1, 5)]} conResultados />)
    // B flojo (1 de 5), C, D y E sin datos; ningún Regular.
    expect(document.querySelector('[data-avance-detalle]')?.textContent).toBe(`1 tema a reforzar · ${P.resumenSinDatos(3)}`)
  })

  it('E13 · con dos o más, en plural', () => {
    render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4), e('B', 'reforzar', 1, 5), e('C', 'reforzar', 1, 5)]} conResultados />)
    expect(document.querySelector('[data-avance-detalle]')?.textContent).toContain('2 temas a reforzar')
  })

  it('sin resultados no dibuja nada', () => {
    const { container } = render(<ResumenDeAvance unidades={unidades} estados={[]} conResultados={false} />)
    expect(container.innerHTML).toBe('')
  })

  it('con resultados pero todos los temas sin datos, no dibuja nada (no se lee un «0 de 5»)', () => {
    const { container } = render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sin_datos', 1, 1), e('D', 'sin_datos', 1, 1)]} conResultados />)
    expect(container.innerHTML).toBe('')
  })

  it('con todos en Bien, lo dice sin «5 de 5» ni línea de detalle', () => {
    render(<ResumenDeAvance unidades={[unidades[1]]} estados={[e('D', 'sabido', 3, 3), e('E', 'sabido', 3, 3)]} conResultados />)
    expect(screen.getByText(P.avance.todoEnBien)).toBeTruthy()
    expect(document.querySelector('[data-avance-detalle]')).toBeNull()
  })

  it('el enlace lleva al detalle por unidad', () => {
    render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4)]} conResultados />)
    expect(screen.getByRole('link', { name: P.avance.verPorUnidad }).getAttribute('href')).toBe('#progreso-unidades')
  })

  it('L10-3 · «ver por unidad» baja a la sección con el foco, sin entrada en el historial', async () => {
    render(<><ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4)]} conResultados /><h2 id="progreso-unidades">Unidades</h2></>)
    history.replaceState(null, '', location.pathname)
    const push = vi.spyOn(history, 'pushState')
    const destino = document.getElementById('progreso-unidades') as HTMLElement
    destino.scrollIntoView = vi.fn()
    await userEvent.click(screen.getByRole('link', { name: P.avance.verPorUnidad }))
    await new Promise((r) => setTimeout(r, 0))
    expect(push).not.toHaveBeenCalled()
    expect(location.hash).toBe('')
    expect(document.activeElement).toBe(destino)
    expect(destino.scrollIntoView).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: P.avance.verPorUnidad }).getAttribute('href')).toBe('#progreso-unidades')
    push.mockRestore()
  })

  it('no dice que el progreso «queda guardado»', () => {
    const { container } = render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4)]} conResultados />)
    expect(container.textContent).not.toMatch(/guard/i)
  })

  it('los segmentos pintan su parte del total (sin animar, ancho fijo desde el primer cuadro)', () => {
    const { container } = render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4), e('B', 'sabido', 3, 3)]} conResultados />)
    const bien = container.querySelector('[data-nivel="bien"]') as HTMLElement
    expect(bien.style.width).toBe('40%')
  })
})

describe('ux84 · la barra es solo lo que está en Bien', () => {
  it('con todo flojo, la barra va vacía', () => {
    const { container } = render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'reforzar', 1, 5), e('B', 'reforzar', 1, 5), e('C', 'reforzar', 1, 5)]} conResultados />)
    expect(container.querySelector('[data-avance-barra]')!.children).toHaveLength(0)
  })
  it('con algunos en Bien, solo ese tramo', () => {
    const { container } = render(<ResumenDeAvance unidades={unidades} estados={[e('A', 'sabido', 4, 4), e('B', 'reforzar', 1, 5)]} conResultados />)
    expect([...container.querySelector('[data-avance-barra]')!.children].map((n) => n.getAttribute('data-nivel'))).toEqual(['bien'])
  })
})
