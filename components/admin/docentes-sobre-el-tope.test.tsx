import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { DocentesSobreElTope } from './docentes-sobre-el-tope'

describe('L39-a (C531) · la fecha en formato argentino', () => {
  it('dice 10/12/2026, no 2026-12-10', () => {
    const html = renderToStaticMarkup(<DocentesSobreElTope filas={[{ id: 'd', nombre: 'Docente ficticia', dia: '2026-12-10', usd: 0.9, llamadas: 4, planNivel: null }]} tope={0.5} />)
    expect(html).toContain('10/12/2026')
    expect(html).not.toContain('>2026-12-10<')
  })
})
