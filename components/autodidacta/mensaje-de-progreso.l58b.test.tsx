// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L58 · C693 — Sin cupo, el mensaje de después de practicar no ofrece «Practicar <tema>»: dice el aviso de cupo. Datos ficticios. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { guardarFoto } from '@/lib/autodidacta-progreso'
import { AUTODIDACTA as T } from '@/lib/textos'
import { ProgresoTrasPractica } from './mensaje-de-progreso'

afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})

async function montar(practica: number, basico = false) {
  guardarFoto(window.sessionStorage, 7, { niveles: { Límites: 'flojo' }, resultados: 1, tipo: 'practica' })
  pedirJson.mockResolvedValue({
    data: {
      fechaExamen: null,
      resultados: 2,
      estados: [{ tema: 'Límites', estado: 'reforzar', correctas: 0, total: 3 }],
      acceso: { pase: null, quedan: { diagnostico: 0, practica, simulacro: 0 }, ...(basico ? { basico: { cupo: { practica: 4, diagnostico: 1 }, renuevaEl: '2027-02-01' } } : {}) },
    },
  })
  render(<ProgresoTrasPractica materiaId={7} irA={vi.fn()} />)
  await screen.findByRole('heading')
}

const boton = () => screen.queryByRole('button', { name: /^Practicar/ })

describe('C693 · el mensaje de después de practicar', () => {
  it('con cupo ofrece practicar el tema', async () => {
    await montar(1)
    expect(boton()).toBeTruthy()
    expect(screen.queryByText(T.lista.sinCupo)).toBeNull()
  })

  it('sin cupo dice el aviso, sin botón', async () => {
    await montar(0)
    expect(screen.getByText(T.lista.sinCupo)).toBeTruthy()
    expect(boton()).toBeNull()
  })

  it('con el cupo del mes agotado dice el aviso del mes', async () => {
    await montar(0, true)
    expect(screen.getByText(T.lista.sinCupoDelMes)).toBeTruthy()
    expect(boton()).toBeNull()
  })
})
