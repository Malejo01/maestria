// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { FiltroDeRevision } from './filtro-de-revision'
import { PreguntasErradas } from './preguntas-erradas'
import { PreguntasDeLaTarea } from './grupo/preguntas-de-la-tarea'

vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn(async () => ({ data: { preguntas: [] } })) }))

afterEach(cleanup)

const errada = { id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null, clave: '9:0' }

describe('ux73-2 · «Ver lo que erró» sin repetidos', () => {
  it('si la página ya dice de quién y qué tarea, el encabezado queda con las dos salidas', () => {
    render(<FiltroDeRevision alumno="Sofía" tarea="TP" hayAlgo erradas={3} conTitulo={false} fichaHref="/teacher/alumnos/s" />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Volver a la ficha de Sofía', 'Ver las de todos'])
  })
  it('«Ir a lo que erró» solo está si hay correcciones en el medio', () => {
    render(<FiltroDeRevision alumno="Sofía" tarea="TP" hayAlgo erradas={3} hayEnElMedio />)
    expect(screen.getByRole('link', { name: 'Ir a lo que erró (3)' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy()
  })
  it('el repaso es la acción principal', () => {
    render(<PreguntasErradas preguntas={[errada]} repaso={{ materiaId: 7, alumnoId: 'u', alumno: 'Sofía' }} />)
    expect(screen.getByRole('link', { name: 'Armarle un repaso con esta (1)' }).className).toContain('bg-accion')
  })
})

describe('ux73-3 · con una sola entrega, «Las que más erraron» lleva a sus respuestas', () => {
  it('muestra el enlace en lugar de «cuando 2 o más…»', async () => {
    render(<PreguntasDeLaTarea grupoId={1} tareaId={55} particular unicaEntrega={{ userId: 'u 1', nombre: 'Sofía B' }} />)
    const enlace = await screen.findByRole('link', { name: 'Ver lo que erró Sofía B' })
    expect(enlace.getAttribute('href')).toBe('/teacher/correcciones?alumno=u%201&tarea=55#lo-que-erro')
    expect(screen.queryByText(/2 o más/)).toBeNull()
  })
  it('sin ese dato, como antes', async () => {
    render(<PreguntasDeLaTarea grupoId={1} tareaId={55} particular />)
    expect(await screen.findByText(/cuando 2 o más/)).toBeTruthy()
  })
})
