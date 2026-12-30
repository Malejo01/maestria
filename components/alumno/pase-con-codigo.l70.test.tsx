// @vitest-environment jsdom
/** L70-3 · Por qué no sirvió el código se lee con el color del texto. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const pedirJson = vi.hoisted(() => vi.fn())
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { PaseConCodigo } from './pase-con-codigo'

afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})

describe('PaseConCodigo · contraste', () => {
  it('el motivo va en text-texto', async () => {
    window.sessionStorage.setItem('maestria:codigo-del-link', 'NOVALE')
    pedirJson.mockResolvedValue({ data: { codigo: { ok: false, motivo: 'Motivo ficticio.' }, canje: false } })
    render(<PaseConCodigo materiaId={57} textoDelPase="Sacar el pase" dias={5} />)
    const p = await screen.findByText(/Motivo ficticio|código del link/i)
    expect(p.className.split(' ')).toContain('text-texto')
    expect(p.className).not.toContain('text-texto-suave')
  })
})
