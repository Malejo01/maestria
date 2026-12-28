import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

/** L42 (C542, C550) · /admin/codigos. Datos ficticios. */
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: vi.fn(async () => ({ id: 'admin' })) }))
vi.mock('@/lib/codigos-descuento-server', () => ({
  listarCodigos: vi.fn(async () => [{ id: 1, codigo: 'PRUEBA-10', porcentaje: 10, fundadora: false, activo: true, aplica: 'particular', forma: 'mensual', meses: null, usosHechos: 0, usosMaximos: 1, venceEl: null, nota: null, usos: [] }]),
}))
vi.mock('next/navigation', () => ({ notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }))

import CodigosAdminPage from './page'

const dibujar = async () => renderToStaticMarkup(await CodigosAdminPage())

describe('C542 · los márgenes y el ancho de las otras pantallas', () => {
  it('el div raíz', async () => {
    expect(await dibujar()).toMatch(/^<div class="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">/)
  })
})

describe('C550 · el botón dice qué código toca', () => {
  it('en la lista', async () => {
    expect(await dibujar()).toContain('aria-label="Desactivar PRUEBA-10"')
  })
})
