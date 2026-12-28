// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { useDetalleDelBorrado } from './use-detalle-del-borrado'
import { MIS_MATERIAS } from '@/lib/textos'

/** L43 · C553: el diálogo de «Borrar materia» cuenta lo que se borra. */
const T = MIS_MATERIAS.borrarDialogo

function Detalle({ id, modalidad = null }: { id: number | null; modalidad?: 'particular' | 'curso' | null }) {
  return <p data-testid="detalle">{useDetalleDelBorrado(id, modalidad)}</p>
}
const texto = () => screen.getByTestId('detalle').textContent
const responder = (cuerpo: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status })))

afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
})

describe('el detalle del borrado', () => {
  it('cerrado no pide nada', () => {
    const pedir = vi.fn()
    vi.stubGlobal('fetch', pedir)
    render(<Detalle id={null} />)
    expect(pedir).not.toHaveBeenCalled()
  })

  it('particular: tareas y alumnos', async () => {
    responder({ tareas: 3, grupos: 2, alumnos: 4, modalidad: 'particular' })
    render(<Detalle id={7} />)
    await waitFor(() =>
      expect(texto()).toBe(
        'Se borra con su temario y sus 3 tareas. Tus 4 alumnos dejan de verla y perdés su seguimiento. No se puede deshacer.',
      ),
    )
    expect(fetch).toHaveBeenCalledWith('/api/teacher/programs/7/contenido', expect.anything())
  })

  it('curso: tareas, cursos y las entregas', async () => {
    responder({ tareas: 3, grupos: 2, alumnos: 40, modalidad: 'curso' })
    render(<Detalle id={7} />)
    await waitFor(() =>
      expect(texto()).toBe(
        'Se borra con su temario, sus 3 tareas y sus 2 cursos, y dejás de ver las entregas de sus 40 alumnos. No se puede deshacer.',
      ),
    )
  })

  it('de a uno, en singular', () => {
    expect(T.detalleConContenido({ tareas: 1, grupos: 1, alumnos: 1, modalidad: 'particular' })).toBe(
      'Se borra con su temario y su tarea. Tu alumno deja de verla y perdés su seguimiento. No se puede deshacer.',
    )
    expect(T.detalleConContenido({ tareas: 1, grupos: 1, alumnos: 1, modalidad: 'curso' })).toBe(
      'Se borra con su temario, su tarea y su curso, y dejás de ver las entregas de su alumno. No se puede deshacer.',
    )
  })

  it('lo que está en cero no se nombra', () => {
    expect(T.detalleConContenido({ tareas: 0, grupos: 1, alumnos: 2, modalidad: 'particular' })).toBe(
      'Se borra con su temario. Tus 2 alumnos dejan de verla y perdés su seguimiento. No se puede deshacer.',
    )
    expect(T.detalleConContenido({ tareas: 0, grupos: 2, alumnos: 0, modalidad: null })).toBe(
      'Se borra con su temario y sus 2 grupos. No se puede deshacer.',
    )
  })

  it('sin nada asociado, el texto de siempre', async () => {
    responder({ tareas: 0, grupos: 0, alumnos: 0, modalidad: 'curso' })
    render(<Detalle id={7} />)
    await waitFor(() => expect(texto()).toBe(T.detalle))
  })

  it('si la cuenta falla, el genérico que nombra tareas y grupos', async () => {
    responder({ error: 'x' }, 500)
    render(<Detalle id={7} />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(texto()).toBe(T.detalleSinCuenta(null))
    expect(T.detalleSinCuenta(null)).toMatch(/tareas y sus grupos/)
  })

  it('a la docente de curso, el genérico le habla de cursos', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<Detalle id={7} modalidad="curso" />)
    expect(texto()).toMatch(/tareas y sus cursos/)
    expect(texto()).not.toMatch(/grupos/)
  })

  it('al cerrar queda el último texto, y al reabrir se cuenta de nuevo', async () => {
    responder({ tareas: 3, grupos: 0, alumnos: 0, modalidad: 'particular' })
    const vista = render(<Detalle id={7} />)
    const contado = 'Se borra con su temario y sus 3 tareas. No se puede deshacer.'
    await waitFor(() => expect(texto()).toBe(contado))
    vista.rerender(<Detalle id={null} />)
    expect(texto()).toBe(contado)
    vista.rerender(<Detalle id={7} />)
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(texto()).toBe(contado))
  })
})
