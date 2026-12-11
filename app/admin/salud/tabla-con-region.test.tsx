import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SALUD as T } from '@/lib/textos'

vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('@/lib/salud-server', () => ({
  leerSalud: async () => ({
    dia: { total: 10, fallidas: 1, crudas: null, descartadas: null },
    hora: { total: 1, fallidas: 0, crudas: null, descartadas: null },
    ia: { hoyUsd: 0.1, mesUsd: 1, porEndpoint: [{ endpoint: '/api/quiz/generate', llamadas: 3, fallidas: 0, usd: 0.05 }] },
    pagos: [],
    sinPagar: 0,
    sentry: { errores: null, link: null },
    respaldo: { faltan: [], ultimo: null, cantidad: 0 },
  }),
}))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))

import SaludPage from './page'

describe('LS199 · /admin/salud: la tabla que se desplaza es una región con nombre', () => {
  it('la tabla de IA por endpoint queda en una región alcanzable con teclado', async () => {
    const html = renderToStaticMarkup(await SaludPage())
    const region = html.match(/<div[^>]*role="region"[^>]*>/)?.[0] ?? ''
    expect(region).toContain(`aria-label="${T.ia.porEndpoint}"`)
    expect(region).toContain('tabindex="0"')
    expect(html.slice(html.indexOf(region))).toContain('<table')
  })
})
