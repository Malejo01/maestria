// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { ProgresoTrasPractica } from './mensaje-de-progreso'
import { guardarFoto } from '@/lib/autodidacta-progreso'
import { MENSAJE_DE_PROGRESO as T } from '@/lib/textos'

afterEach(cleanup)
beforeEach(() => {
  pedirJson.mockReset()
  window.sessionStorage.clear()
  guardarFoto(window.sessionStorage, 7, { niveles: { Fracciones: 'flojo' }, resultados: 1 })
})

const PORTAL = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
async function dibujar(estado: 'sabido' | 'reforzar', correctas: number, portal: typeof PORTAL | null) {
  pedirJson.mockResolvedValueOnce({ data: { id: 7, resultados: 2, fechaExamen: null, portal, estados: [{ tema: 'Fracciones', estado, correctas, total: 5 }] } })
  const r = render(<ProgresoTrasPractica materiaId={7} irA={vi.fn()} />)
  await screen.findByText(T.titulo)
  return r
}

describe('ProgresoTrasPractica · L20-d · el portal no tiene plan', () => {
  it('en el portal no ofrece «Volver a mi plan», ni su encabezado', async () => {
    const { container } = await dibujar('sabido', 5, PORTAL)
    expect(container.textContent).toContain('Fracciones subió a Bien.')
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.textContent).not.toContain(T.queConviene)
  })

  it('en el portal sigue ofreciendo practicar lo que cuesta', async () => {
    await dibujar('reforzar', 1, PORTAL)
    expect(screen.getByRole('button', { name: T.practicar('Fracciones') })).toBeTruthy()
  })

  it('con cuenta, «Volver a mi plan» sigue', async () => {
    await dibujar('sabido', 5, null)
    expect(screen.getByRole('button', { name: T.plan })).toBeTruthy()
  })
})
