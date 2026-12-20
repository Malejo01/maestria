import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { TopesPorPlan } from './topes-por-plan'
import { GastoDeIA } from './gasto-ia'
import { DocentesSobreElTope } from './docentes-sobre-el-tope'
import { GASTO_IA, TOPES_POR_PLAN, etiquetaDeTabla } from '@/lib/textos'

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
    expect(r[0]).toContain(`aria-label="${GASTO_IA.tope.titulo}"`)
    expect(r[0]).toContain('tabindex="0"')
  })
  it('topes por plan: una región por ventana', () => {
    const datos = { dias7: [], dias28: [] } as never
    const html = renderToStaticMarkup(<TopesPorPlan datos={datos} />)
    const r = regiones(html)
    expect(r.length).toBeGreaterThanOrEqual(2)
    expect(r[0]).toContain(`aria-label="${TOPES_POR_PLAN.ventanas.dias7}"`)
  })
})
