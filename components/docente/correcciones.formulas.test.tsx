// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { Correcciones } from './correcciones'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

afterEach(cleanup)

const ensayo = (extra: Partial<EnsayoParaCorregir>) =>
  ({ respuestaId: 1, alumno: 'Alumna de Prueba', grupo: 'Grupo', tarea: 'Tarea', consigna: 'Explicá', respuesta: 'Texto', guia: null, rubrica: [{ criterio: 'Claridad' }], sugerencia: null, ...extra }) as unknown as EnsayoParaCorregir

describe('EQD5.2 · fórmulas en Correcciones', () => {
  it('la consigna, la guía y la respuesta las dibujan', async () => {
    const { container } = render(<Correcciones inicial={[ensayo({ consigna: 'Simplificá $\\frac{a}{b}$', guia: 'Vale $x^2$', respuesta: 'Da $\\sqrt{2}$' })]} />)
    await waitFor(() => expect(container.querySelector('h2 .katex')).toBeTruthy())
    await waitFor(() => expect(container.querySelector('header h3 ~ * .katex, header h3 ~ .katex')).toBeTruthy())
    await waitFor(() => expect(container.querySelector('[data-respuesta] .katex')).toBeTruthy())
    expect(container.querySelector('h2')?.textContent).not.toContain('$')
  })

  it('lo que el alumno escribió sin fórmulas queda igual: renglones, puntos decimales y un «$» suelto', () => {
    const respuesta = 'Primero gasté $5.\nDespués 3.5 y $10 más <b>no</b>'
    const { container } = render(<Correcciones inicial={[ensayo({ respuesta })]} />)
    const p = container.querySelector('[data-respuesta]')!
    expect(p.textContent).toBe(respuesta)
    expect(p.className).toContain('whitespace-pre-line')
    expect(p.querySelector('b, .katex')).toBeNull()
  })

  it.each([['Programación', '2.5'], ['Matemática', '2,5']])('EQE5.5 · en %s la fórmula de la consigna usa su notación', async (materia, visto) => {
    const { container } = render(<Correcciones inicial={[ensayo({ materia, consigna: 'Python 3.12 y $x = 2.5$' })]} />)
    await waitFor(() => expect(container.querySelector('h2 .katex-html')?.textContent).toContain(visto))
    expect(container.querySelector('h2')?.textContent).toContain('Python 3.12')
  })
})
