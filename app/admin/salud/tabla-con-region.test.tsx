import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { GARANTIA, SALUD as T } from '@/lib/textos'

vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
const m = vi.hoisted(() => ({ paraDevolver: [] as { id: number; docente: string; monto: number; mpPaymentId: string | null }[] }))
vi.mock('@/lib/salud-server', () => ({
  leerSalud: async () => ({
    dia: { total: 10, fallidas: 1, crudas: null, descartadas: null },
    hora: { total: 1, fallidas: 0, crudas: null, descartadas: null },
    ia: { hoyUsd: 0.1, mesUsd: 1, porEndpoint: [{ endpoint: '/api/quiz/generate', llamadas: 3, fallidas: 0, usd: 0.05 }] },
    pagos: [],
    paraDevolver: m.paraDevolver,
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

describe('L32-c · /admin/salud: «Para devolver»', () => {
  it('no aparece si no hay ninguno', async () => {
    expect(renderToStaticMarkup(await SaludPage())).not.toContain(T.pagos.paraDevolver)
  })

  it('lista cada pago sin persona con su monto y su número de Mercado Pago', async () => {
    m.paraDevolver.push({ id: 41, docente: 'Cuenta borrada', monto: 10000, mpPaymentId: '9001' })
    const html = renderToStaticMarkup(await SaludPage())
    expect(T.pagos.paraDevolver).toBe('Para devolver')
    expect(html).toContain(T.pagos.paraDevolver)
    expect(html).toContain(T.pagos.paraDevolverDetalle)
    expect(html).toContain('data-pagos-para-devolver="1"')
    expect(html).toContain(T.pagos.fila(41, 'Cuenta borrada'))
    expect(html).toContain(GARANTIA.pagoMp('9001'))
    m.paraDevolver.length = 0
  })
})
