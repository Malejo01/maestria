import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TopesPorPlan } from './topes-por-plan'
import { GastoDeIA } from './gasto-ia'
import { DocentesSobreElTope } from './docentes-sobre-el-tope'
import { CargarGasto } from './gasto-anuncios'
import { EMBUDO_HITOS, GASTO_IA, TOPES_POR_PLAN, etiquetaDeTabla } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

const regiones = (html: string) => [...html.matchAll(/<div[^>]*role="region"[^>]*>/g)].map((m) => m[0])

describe('LS199 · tablas del panel de admin con región con nombre', () => {
  it('gasto de IA por día', () => {
    const html = renderToStaticMarkup(<GastoDeIA filas={[]} hoy="2026-12-10" />)
    const r = regiones(html)
    expect(r).toHaveLength(1)
    // CC3: la región de la tabla no se llama igual que su sección (axe landmark-unique).
    expect(r[0]).toContain(`aria-label="${etiquetaDeTabla(GASTO_IA.panel.titulo)}"`)
    expect(r[0]).toContain('tabindex="0"')
  })
  it('docentes sobre el tope', () => {
    const html = renderToStaticMarkup(
      <DocentesSobreElTope filas={[{ id: 'stg-ls199-d', nombre: 'Docente de prueba', dia: '2026-12-10', usd: 0.9, llamadas: 4, planNivel: null }]} tope={0.5} />,
    )
    const r = regiones(html)
    expect(r).toHaveLength(1)
    // L42 · C546: no se llama como su sección.
    expect(r[0]).toContain(`aria-label="${etiquetaDeTabla(GASTO_IA.tope.titulo)}"`)
    expect(r[0]).toContain('tabindex="0"')
  })
  it('topes por plan: una región por ventana', () => {
    const datos = { dias7: [], dias28: [] } as never
    const html = renderToStaticMarkup(<TopesPorPlan datos={datos} />)
    const r = regiones(html)
    expect(r.length).toBeGreaterThanOrEqual(2)
    expect(r[0]).toContain(`aria-label="${TOPES_POR_PLAN.ventanas.dias7}"`)
  })
  it('lo cargado del embudo: la región no se llama como su sección (landmark-unique de /admin/embudo)', () => {
    const cargado = { semana: '2026-12-14', canal: 'meta', campana: '', montoArs: 1000, cargadoPor: null, cargadoEl: '2026-12-15T10:00:00Z' } as never
    const html = renderToStaticMarkup(<CargarGasto hoy="2026-12-20" cargados={[cargado]} />)
    const r = regiones(html)
    expect(r).toHaveLength(1)
    const titulo = EMBUDO_HITOS.gasto.cargados.titulo
    expect(r[0]).toContain(`aria-label="${etiquetaDeTabla(titulo)}"`)
    expect(r[0]).not.toContain(`aria-label="${titulo}"`)
  })
})
