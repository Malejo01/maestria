// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

/** C662 · En la materia de quien era de un curso cerrado, se dice. */
const { pedirJson, inicial } = vi.hoisted(() => ({ pedirJson: vi.fn(), inicial: { actual: undefined as unknown } }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/components/autodidacta/materia-inicial', () => ({ useCursoInicial: () => inicial.actual }))

import { CompartirConElDocente } from './compartir-con-el-docente'

const texto = `${T.cerrado.titulo}. ${T.cerrado.detalle}`
afterEach(() => {
  cleanup()
  pedirJson.mockReset()
  inicial.actual = undefined
})

describe('L54 · la tarjeta con el curso cerrado', () => {
  it('con la lectura del servidor', () => {
    inicial.actual = { curso: null, cerrado: true }
    render(<CompartirConElDocente materiaId={70} />)
    expect(screen.getByText(texto)).toBeTruthy()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('con la lectura por fetch', async () => {
    pedirJson.mockResolvedValue({ data: { curso: null, cerrado: true } })
    render(<CompartirConElDocente materiaId={70} />)
    expect(await screen.findByText(texto)).toBeTruthy()
  })

  it('sin curso y sin cierre no dibuja nada', () => {
    inicial.actual = { curso: null }
    const { container } = render(<CompartirConElDocente materiaId={70} />)
    expect(container.textContent).toBe('')
  })
})
