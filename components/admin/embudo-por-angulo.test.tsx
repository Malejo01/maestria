// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { EmbudoPorAngulo } from './embudo-por-angulo'
import { EMBUDO_ANGULOS as T } from '@/lib/textos'
import type { DocenteConHitos, GastoCargado } from '@/lib/embudo-hitos'

afterEach(() => cleanup())

const d = (id: string, utmContent: string | null, hitos: DocenteConHitos['hitos'] = {}): DocenteConHitos => ({ id, registro: '2026-12-09T15:00:00Z', canal: 'meta', campana: null, utmContent, hitos })
const g = (campana: string, montoArs: number): GastoCargado => ({ semana: '2026-12-07', canal: 'meta', campana, montoArs })
const docentes = [d('1', 'a1-falta-feed45', { activado: '2026-12-10' }), d('2', 'a2-revisas-feed45'), d('3', null)]

const montar = (p: Partial<Parameters<typeof EmbudoPorAngulo>[0]> = {}) =>
  render(<EmbudoPorAngulo docentes={docentes} gastos={[]} tieneLa067 conFiltro={false} {...p} />)

describe('EmbudoPorAngulo (BU3)', () => {
  it('sin la 067 solo avisa y no dibuja tabla', () => {
    const { container } = montar({ tieneLa067: false })
    expect(container.querySelector('[data-sin-067]')?.textContent).toBe(T.sinLa067)
    expect(container.querySelector('table')).toBeNull()
  })

  it('dice el período', () => {
    const { container } = montar()
    expect(container.querySelector('[data-periodo]')?.textContent).toBe('Período: registros de siempre, gasto de todas las semanas cargadas.')
  })

  it('sin nadie con ángulo lo dice', () => {
    const { container } = montar({ docentes: [d('1', null)] })
    expect(container.querySelector('[data-sin-angulos]')).toBeTruthy()
    expect(container.querySelector('table')).toBeNull()
  })

  it('una fila por ángulo con sus números', () => {
    const { container } = montar()
    const a1 = container.querySelector('[data-angulo="a1"]') as HTMLElement
    expect(within(a1).getByRole('rowheader').textContent).toBe(T.nombres.a1)
    const celdas = [...a1.querySelectorAll('td')].map((c) => c.textContent)
    expect(celdas.slice(0, 3)).toEqual(['1', '1', '0'])
    expect(container.querySelectorAll('[data-angulo]')).toHaveLength(4)
  })

  it('si la campaña no distingue el ángulo, lo dice en pantalla y los costos son «—»', () => {
    const { container } = montar({ gastos: [g('AD-PRUEBA', 90000)] })
    expect(container.querySelector('[data-sin-gasto-por-angulo]')?.textContent).toBe(T.sinGasto)
    expect(container.querySelector('[data-gasto-sin-atribuir]')?.textContent).toContain('$ 90.000')
    const a1 = container.querySelector('[data-angulo="a1"]') as HTMLElement
    expect([...a1.querySelectorAll('td')].slice(3).map((c) => c.textContent)).toEqual(['—', '—', '—', '—'])
  })

  it('si la campaña lleva el ángulo, muestra el costo y no el aviso', () => {
    const { container } = montar({ gastos: [g('AD-A2-REVISAS', 30000)] })
    expect(container.querySelector('[data-sin-gasto-por-angulo]')).toBeNull()
    const a2 = container.querySelector('[data-angulo="a2"]') as HTMLElement
    expect(a2.textContent).toContain('$ 30.000')
  })

  it('con el filtro puesto no calcula el costo y lo explica', () => {
    const { container } = montar({ gastos: [g('AD-A2-REVISAS', 30000)], conFiltro: true })
    expect(container.querySelector('[data-con-filtro]')?.textContent).toBe(T.conFiltro)
    expect(container.querySelector('[data-angulo="a2"]')?.textContent).not.toContain('$ 30.000')
    expect(screen.queryByText(T.sinGasto)).toBeNull()
  })
})
