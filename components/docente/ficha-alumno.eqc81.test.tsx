// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { FichaAlumno } from './ficha-alumno'
import { FICHA_PREPARACION } from '@/lib/textos'
import { FICHA_VACIA } from '@/lib/fichas'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function montar(materiaDeLaFicha: number | null) {
  const inicial = {
    ficha: {
      userId: 'alu-1', nombre: 'Alumna', contexto: '', sinCuenta: false,
      materias: [{ id: 100, nombre: 'Matemática' }, { id: 200, nombre: 'Física' }],
      ultimaVez: null, temas: [], intentos: [], errores: [], grupoParaMarcar: 9, tareaPendiente: null,
      poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
      temaQueMejoro: null,
    },
    hayLa051: true,
    grupos: [
      { classroomId: 9, materiaId: 100, materia: 'Matemática', preparacion: null },
      { classroomId: 10, materiaId: 200, materia: 'Física', preparacion: null },
    ],
    pedagogica: { disponible: true, nombre: 'Alumna', origen: 'ficha', materias: [], grupo: null, ficha: { ...FICHA_VACIA, materiaId: materiaDeLaFicha, fechaExamen: '2999-03-10' } },
    ahora: '2026-12-08T10:00:00.000Z',
  } as unknown as FichaInicial
  render(<FichaAlumno userId="alu-1" inicial={inicial} />)
}
const fechaDe = (materia: string) => screen.getByRole('form', { name: materia, hidden: true }).querySelector('input[type="date"]') as HTMLInputElement

describe('EQC8.1 · la fecha de la ficha con varios grupos', () => {
  it('sólo la ofrece el grupo de la materia de la ficha', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    montar(100)
    expect(fechaDe('Matemática').value).toBe('2999-03-10')
    expect(fechaDe('Física').value).toBe('')
  })

  it('sin materia en la ficha la ofrecen los dos, y borrarla en uno la saca del otro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"fichaSinFecha":true}', { status: 200 })))
    montar(null)
    expect(fechaDe('Física').value).toBe('2999-03-10')
    fireEvent.change(fechaDe('Matemática'), { target: { value: '' } })
    const form = screen.getByRole('form', { name: 'Matemática', hidden: true })
    fireEvent.click(within(form).getByRole('button', { name: FICHA_PREPARACION.guardarEste, hidden: true }))
    await waitFor(() => expect(fechaDe('Física').value).toBe(''))
  })
})

describe('EQC8.1 · la materia de la ficha no es la de ningún grupo', () => {
  it('la ofrecen todos, para que se pueda borrar', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    montar(300)
    expect(fechaDe('Matemática').value).toBe('2999-03-10')
    expect(fechaDe('Física').value).toBe('2999-03-10')
  })
})
