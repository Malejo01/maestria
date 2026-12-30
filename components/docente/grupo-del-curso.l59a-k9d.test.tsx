// @vitest-environment jsdom
/** L59 (K9, revisión) · Nada para copiar hasta saber si el grupo es de un curso; y en esos grupos no hay alta por nombre. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AccionesDelLink } from './acciones-del-link'
import { AgregarAlumno } from './agregar-alumno'
import { ImportarAlumnos } from './importar-alumnos'
import { TarjetaDeGrupo } from './tarjeta-de-grupo'
import { olvidarLecturas } from '@/lib/pedir-json'
import { AGREGAR_ALUMNO, CURSO_DEL_INSTITUTO, IMPORTAR_ALUMNOS } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }) }))
afterEach(async () => {
  cleanup()
  olvidarLecturas()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
function servidor(delCurso: object | 'sin-respuesta') {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === '/api/teacher/grupos-del-curso') return delCurso === 'sin-respuesta' ? new Promise<Response>(() => {}) : Promise.resolve(json(delCurso))
      return Promise.resolve(json({ existentes: [], libres: null }))
    }),
  )
}
const DEL_CURSO = { codigos: ['ABC234'], grupos: [4], materias: [31] }
const NINGUNO = { codigos: [], grupos: [], materias: [] }

const grupo = { id: 4, name: '3.º B', join_code: 'ABC234', status: 'open', teacher_program_id: 31, program_name: 'Física', member_count: 0 }
const tarjeta = () => <TarjetaDeGrupo grupo={grupo as never} materia="Física" ocupado={false} alCerrar={() => {}} particular={false} />

describe('K9 · mientras no se sabe si es de un curso', () => {
  it('la fila del link de la tarjeta no se ve ni se toca', async () => {
    servidor('sin-respuesta')
    const { container } = render(tarjeta())
    expect(container.querySelector('code')?.parentElement?.className).toContain('invisible')
  })
  it('las acciones del link no se ven ni se tocan', () => {
    servidor('sin-respuesta')
    render(<AccionesDelLink nombre="Ana" codigo="ABC234" />)
    expect(document.querySelector('[data-acciones-del-link]')?.className).toContain('invisible')
  })
  it('cuando contesta que es común, aparecen', async () => {
    servidor(NINGUNO)
    const { container } = render(tarjeta())
    await waitFor(() => expect(container.querySelector('code')?.parentElement?.className).not.toContain('invisible'))
    expect(container.querySelector('code')?.textContent).toContain('/aula/ABC234')
  })
})

const agregar = (materias: { id: number; nombre: string }[]) => <AgregarAlumno abierto onCambiar={() => {}} materias={materias} alAgregar={() => {}} />
const campoDelNombre = () => screen.queryByLabelText(AGREGAR_ALUMNO.nombre.etiqueta)

describe('K9 · «Agregar alumno» en una materia de un curso del instituto', () => {
  it('en lugar del formulario, la línea de K9', async () => {
    servidor(DEL_CURSO)
    render(agregar([{ id: 31, nombre: 'Física' }]))
    expect(await screen.findByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)).toBeTruthy()
    expect(campoDelNombre()).toBeNull()
    expect(screen.queryByRole('button', { name: AGREGAR_ALUMNO.boton })).toBeNull()
  })
  it('se puede cambiar a una materia común y vuelve el formulario', async () => {
    servidor(DEL_CURSO)
    render(agregar([{ id: 31, nombre: 'Física' }, { id: 32, nombre: 'Química' }]))
    const materia = screen.getByLabelText(AGREGAR_ALUMNO.materia.etiqueta)
    fireEvent.change(materia, { target: { value: '31' } })
    expect(await screen.findByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(AGREGAR_ALUMNO.materia.etiqueta), { target: { value: '32' } })
    expect(campoDelNombre()).toBeTruthy()
    expect(screen.queryByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)).toBeNull()
  })
})

describe('K9 · importar una lista a un grupo de un curso', () => {
  it('no ofrece pegar nombres: la línea de K9', async () => {
    servidor(DEL_CURSO)
    render(<ImportarAlumnos grupoId={4} nombreDelGrupo="3.º B" alImportar={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: IMPORTAR_ALUMNOS.boton }))
    expect(await screen.findByText(CURSO_DEL_INSTITUTO.mandarElLinkDelCurso)).toBeTruthy()
    expect(screen.queryByLabelText(IMPORTAR_ALUMNOS.pegar.etiqueta)).toBeNull()
  })
})
