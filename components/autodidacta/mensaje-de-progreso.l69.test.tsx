// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

/** L69-8 (para-equipo-b §54.1) — Sin prácticas gratis, el mensaje ofrece ver el pase solo si está a la venta. Datos ficticios. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { guardarFoto } from '@/lib/autodidacta-progreso'
import { AUTODIDACTA as T } from '@/lib/textos'
import { ProgresoTrasPractica } from './mensaje-de-progreso'

afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})

async function montar(extra: Record<string, unknown> = {}, quedan = 0, irA = vi.fn()) {
  guardarFoto(window.sessionStorage, 7, { niveles: { Límites: 'flojo' }, resultados: 1, tipo: 'practica' })
  pedirJson.mockResolvedValue({
    data: {
      fechaExamen: null,
      resultados: 2,
      estados: [{ tema: 'Límites', estado: 'reforzar', correctas: 0, total: 3 }],
      acceso: { pase: null, quedan: { diagnostico: 0, practica: quedan, simulacro: 0 } },
      precioPase: 9000,
      portal: null,
      ...extra,
    },
  })
  render(<ProgresoTrasPractica materiaId={7} irA={irA} />)
  await screen.findByRole('heading')
  return irA
}

const verPase = () => screen.queryByRole('button', { name: 'Ver el pase de la materia' })

describe('L69-8 · «Ver el pase de la materia» después de la última práctica gratis', () => {
  it('con el pase a la venta se ofrece, y lleva a la materia', async () => {
    const irA = await montar()
    expect(screen.getByText(T.lista.sinCupo)).toBeTruthy()
    fireEvent.click(verPase()!)
    // L70-2: con la consulta, `assign` recarga la materia aunque ya se esté en ella (solo con el `#` no recargaría).
    expect(irA).toHaveBeenCalledWith('/autodidacta/7?ver=pase#pase')
  })

  it('sin precio de lista pero con pases del instituto, también', async () => {
    await montar({ precioPase: null, ofertas: [{ alcance: 'materia' }] })
    expect(verPase()).toBeTruthy()
  })

  it.each([
    ['sin pase a la venta', { precioPase: null }, 0],
    ['en la vista del portal', { portal: { slug: 'x' } }, 0],
    ['con el examen ya pasado y sin ofertas', { fechaExamen: '2020-01-01' }, 0],
    ['con cupo todavía', {}, 1],
  ])('%s no se ofrece', async (_caso, extra, quedan) => {
    await montar(extra, quedan)
    expect(verPase()).toBeNull()
  })
})
