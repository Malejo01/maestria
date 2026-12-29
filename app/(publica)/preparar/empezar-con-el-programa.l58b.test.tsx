// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** C690 · Desde el link del programa, «Empezar con el diagnóstico» crea la materia y deja pedido que se abra. */
const { replace, pedirJson } = vi.hoisted(() => ({ replace: vi.fn(), pedirJson: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))

import { tomarPedidoDeDiagnostico } from '@/lib/abrir-diagnostico'
import { PREPARAR } from '@/lib/textos'
import { EmpezarConElPrograma } from './empezar-con-el-programa'

afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})

describe('C690 · el formulario del programa', () => {
  it('crea la materia y pide abrir su diagnóstico', async () => {
    pedirJson.mockResolvedValue({ data: { id: 33 } })
    render(<EmpezarConElPrograma slug="abcdefg" codigo={null} />)
    fireEvent.click(screen.getByRole('button', { name: PREPARAR.programa.cuando.noSe }))
    fireEvent.click(screen.getByRole('button', { name: PREPARAR.programa.empezar }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta/33'))
    expect(tomarPedidoDeDiagnostico(33)).toBe(true)
  })
})
