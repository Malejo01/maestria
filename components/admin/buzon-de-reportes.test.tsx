// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BuzonDeReportes } from './buzon-de-reportes'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('BuzonDeReportes · LS95c · sesión vencida', () => {
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<BuzonDeReportes />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    render(<BuzonDeReportes />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
  })
})

describe('BuzonDeReportes · EQC15.2 · lo que la docente ya revisó', () => {
  const reporte = (extra: Record<string, unknown>) => ({
    id: 1, creadoEl: '2026-12-20T12:00:00.000Z', estado: 'nuevo', texto: 'La cuenta no da', ruta: null,
    quien: { nombre: 'Ana', rol: 'ALUMNO', invitado: false },
    dondeQuedo: { grupoId: null, grupo: null, cuestionarioId: null, cuestionario: null, asignacionId: null, preguntaIndice: null, preguntaId: null, preguntaTipo: null },
    pregunta: null, aviso: null, revisadoEl: null, ...extra,
  })
  const conReportes = (reportes: unknown[]) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ reportes, nuevos: 1 }), { status: 200 })))

  it('lo dice con la fecha, y el estado y la acción siguen igual', async () => {
    conReportes([reporte({ revisadoEl: '2026-12-21T12:00:00.000Z' })])
    render(<BuzonDeReportes />)
    expect(await screen.findByText('Su docente ya lo revisó el 21/12.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Marcar como visto' })).toBeTruthy()
  })

  it('sin revisar no dice nada', async () => {
    conReportes([reporte({})])
    render(<BuzonDeReportes />)
    await screen.findByText('La cuenta no da')
    expect(screen.queryByText(/ya lo revisó/)).toBeNull()
  })
})
