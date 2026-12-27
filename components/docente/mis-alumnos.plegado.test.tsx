// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { BUSCAR_ALUMNO } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

/** EQD5.2 · Con muchos alumnos y más de un curso, cada curso viene plegado. */
let cuantos = 61
let cursos = 2
const alumno = (i: number) => ({
  clave: `u${i}`, userId: `u${i}`, pendiente: null, nombre: i === 7 ? 'Zulema Prueba' : `Alumno ${i} Prueba`, contexto: '', materias: [], chips: [],
  temaMasFlojo: null, ultimaVez: null, intentos: 0, tareasEntregadas: 0, correctas: 0, calificadas: 0, fechaExamen: null,
  pertenencias: [{ grupoId: (i % cursos) + 1, grupo: `Curso ${(i % cursos) + 1}`, materia: 'Historia', particular: false }],
})
const datos = () => ({ alumnos: Array.from({ length: cuantos }, (_, i) => alumno(i)), quitados: [], sugerencia: null, resumen: { temaMasFlojo: null, tareasEstaSemana: 0 }, materias: [] })

beforeEach(() => {
  cuantos = 61
  cursos = 2
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos()), { status: 200 })))
})
afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const montar = async () => {
  const r = render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
  await screen.findByText('Zulema Prueba')
  return r
}
const plegados = () => [...document.querySelectorAll<HTMLDetailsElement>('details[data-seccion-plegable]')]

describe('MisAlumnos · cursos plegados (EQD5.2)', () => {
  it('con más de 60 y dos cursos, cada uno plegado con su cantidad', async () => {
    await montar()
    expect(plegados().map((d) => d.open)).toEqual([false, false])
    expect(plegados().map((d) => d.querySelector('summary')!.textContent)).toEqual(['Historia · Curso 1' + BUSCAR_ALUMNO.cuantos(31), 'Historia · Curso 2' + BUSCAR_ALUMNO.cuantos(30)])
  })

  it.each([
    ['con 60', 60, 2],
    ['con un solo curso', 90, 1],
  ])('%s no se pliega', async (_n, n, c) => {
    cuantos = n
    cursos = c
    await montar()
    expect(plegados()).toEqual([])
  })

  it('al buscar se abre el curso donde está; al borrar, se vuelve a plegar', async () => {
    await montar()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Zulema' } })
    expect(plegados().map((d) => d.open)).toEqual([false, true])
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } })
    expect(plegados().map((d) => d.open)).toEqual([false, false])
  })

  it('con muchos resultados también se abren; al borrar, queda como lo dejó la persona', async () => {
    await montar()
    const primero = plegados()[0]
    primero.open = true
    fireEvent(primero, new Event('toggle'))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Alumno' } })
    expect(plegados().map((d) => d.open)).toEqual([true, true])
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } })
    expect(plegados().map((d) => d.open)).toEqual([true, false])
  })

  it('cada curso sigue siendo un encabezado, fuera del summary', async () => {
    await montar()
    const titulos = screen.getAllByRole('heading', { level: 2, name: /Historia · Curso/ })
    expect(titulos).toHaveLength(2)
    expect(titulos.every((h) => !h.closest('summary'))).toBe(true)
  })

  it('al imprimir se abre todo y después vuelve', async () => {
    await montar()
    fireEvent(window, new Event('beforeprint'))
    expect(plegados().map((d) => d.open)).toEqual([true, true])
    fireEvent(window, new Event('afterprint'))
    expect(plegados().map((d) => d.open)).toEqual([false, false])
  })

  it('el filtro de un curso lo muestra abierto', async () => {
    await montar()
    fireEvent.click(screen.getByRole('button', { name: 'Historia · Curso 2' }))
    expect(plegados()).toEqual([])
    expect(screen.getByText('Zulema Prueba')).toBeTruthy()
  })
})
