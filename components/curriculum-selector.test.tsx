// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CurriculumSelector } from './curriculum-selector'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
})

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

/** Una API del currículum por ruta; lo que devuelve cada una se cambia por test. */
function simular(rutas: Record<string, () => Response | Promise<Response>>) {
  const llamadas: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      llamadas.push(url)
      const ruta = Object.keys(rutas).find((r) => url.startsWith(r))
      return ruta ? rutas[ruta]() : json({})
    }),
  )
  return llamadas
}
const montar = (props: Partial<React.ComponentProps<typeof CurriculumSelector>> = {}) => render(<CurriculumSelector onStartQuiz={vi.fn()} {...props} />)
const elegirNivel = (nombre: RegExp) => fireEvent.click(screen.getByRole('button', { name: nombre }))
const HAY_ERROR = /Reintentar/

describe('LS131 · CurriculumSelector: las cuatro lecturas de la cascada', () => {
  it('años: éxito lista los años; la carrera no viaja', async () => {
    const llamadas = simular({ '/api/curriculum/grades': () => json({ grades: ['1er Año', '2do Año'] }) })
    montar()
    elegirNivel(/Secundario/)
    expect(await screen.findByRole('button', { name: /1er Año/ })).toBeTruthy()
    expect(llamadas[0]).toBe('/api/curriculum/grades?nivel=Secundario')
  })

  it('años: un error se ve como error con «Reintentar», no como «no hay contenidos»', async () => {
    simular({ '/api/curriculum/grades': () => json({ error: 'Se cayó' }, 500) })
    montar()
    elegirNivel(/Secundario/)
    expect(await screen.findByRole('button', { name: HAY_ERROR })).toBeTruthy()
    expect(screen.queryByText(/No hay contenidos cargados/)).toBeNull()
  })

  it('materias: éxito, error y reintento (precargado: arranca en la materia)', async () => {
    let falla = true
    const llamadas = simular({ '/api/curriculum/subjects': () => (falla ? json({ error: 'Se cayó' }, 500) : json({ subjects: ['Matemática'] })) })
    montar({ initialNivel: 'Secundario', initialGrado: '2do Año' })
    const reintentar = await screen.findByRole('button', { name: HAY_ERROR })
    falla = false
    fireEvent.click(reintentar)
    expect(await screen.findByRole('button', { name: /Matemática/ })).toBeTruthy()
    expect(llamadas[0]).toBe('/api/curriculum/subjects?nivel=Secundario&grado=2do%20A%C3%B1o')
    expect(llamadas).toHaveLength(2)
  })

  it('temas: éxito (ejes) y error (CargaFallida) tras elegir la materia', async () => {
    let falla = false
    simular({
      '/api/curriculum/subjects': () => json({ subjects: ['Matemática'] }),
      '/api/curriculum/topics': () => (falla ? json({ error: 'Se cayó' }, 500) : json({ axes: [{ eje: 'Álgebra', temas: ['Ecuaciones'] }] })),
    })
    montar({ initialNivel: 'Secundario', initialGrado: '2do Año' })
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    expect(await screen.findByText('Álgebra')).toBeTruthy()
    // Volver y probar con el error.
    falla = true
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Matemática/ }))
    expect(await screen.findByRole('button', { name: HAY_ERROR })).toBeTruthy()
    expect(screen.queryByText('Álgebra')).toBeNull()
  })

  it('carreras (Superior precargado): éxito lista las carreras; sin lista y con error se puede seguir con el programa propio', async () => {
    simular({ '/api/curriculum/careers': () => json({ careers: ['Tecnicatura en Programación'] }) })
    montar({ initialNivel: 'Superior', initialGrado: '1er Año' })
    expect(await screen.findByRole('button', { name: /Tecnicatura en Programación/ })).toBeTruthy()
    cleanup()
    simular({ '/api/curriculum/careers': () => json({ error: 'Se cayó' }, 500) })
    montar({ initialNivel: 'Superior', initialGrado: '1er Año' })
    // Degrada: sin carreras sigue al formulario del programa propio.
    expect(await screen.findByRole('heading', { name: 'Datos de la carrera' })).toBeTruthy()
  })

  it('desmontaje: si la respuesta llega con el selector ya desmontado, no pasa nada', async () => {
    let soltar: (r: Response) => void = () => {}
    const espera = new Promise<Response>((r) => (soltar = r))
    const llamadas = simular({ '/api/curriculum/grades': () => espera })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = montar()
    elegirNivel(/Secundario/)
    await waitFor(() => expect(llamadas).toHaveLength(1))
    unmount()
    soltar(json({ grades: ['1er Año'] }))
    await new Promise<void>((r) => setTimeout(r, 0))
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
