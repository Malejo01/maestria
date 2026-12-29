// @vitest-environment jsdom
/** L42 · C543: una palabra larga (una URL) en la nota de un código o en un reporte no rompe la página. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const LARGA = `https://ejemplo.test/${'x'.repeat(200)}`
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'a@x' }) }))
vi.mock('@/lib/codigos-descuento-server', () => ({
  listarCodigos: async () => [{ id: 1, codigo: 'EQA', porcentaje: 10, fundadora: false, activo: true, aplica: 'todos', forma: 'mensual', meses: null, usosHechos: 0, usosMaximos: null, venceEl: null, nota: LARGA, usos: [] }],
}))
vi.mock('@/components/admin/codigos', () => ({ CrearCodigo: () => null, DesactivarCodigo: () => null }))
vi.mock('next/navigation', () => ({ notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }))

import CodigosAdminPage from '@/app/admin/codigos/page'
import { BuzonDeReportes } from './buzon-de-reportes'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L42 · C543', () => {
  it('la nota de un código corta las palabras largas', async () => {
    render(await CodigosAdminPage())
    expect(screen.getByText(LARGA).className).toContain('[overflow-wrap:anywhere]')
  })

  it('el texto del reporte y el mensaje de la respuesta, también; la tarjeta se puede achicar', async () => {
    const reporte = {
      id: 1, creadoEl: '2026-12-20T12:00:00.000Z', estado: 'resuelto', texto: LARGA, ruta: null,
      quien: { nombre: 'Ana', rol: 'ALUMNO', invitado: false },
      dondeQuedo: { grupoId: null, grupo: null, cuestionarioId: null, cuestionario: null, asignacionId: null, preguntaIndice: null, preguntaId: null, preguntaTipo: null },
      pregunta: null, revisadoEl: null, aviso: { estado: 'pendiente', vistoEl: null, respuesta: LARGA },
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ reportes: [reporte], nuevos: 0 }), { status: 200 })))
    render(<BuzonDeReportes />)
    const texto = await screen.findByText(LARGA)
    expect(texto.className).toContain('[overflow-wrap:anywhere]')
    expect(texto.closest('li')!.className).toContain('min-w-0')
    expect(screen.getByText((t) => t.endsWith(LARGA) && t !== LARGA).className).toContain('[overflow-wrap:anywhere]')
  })
})
