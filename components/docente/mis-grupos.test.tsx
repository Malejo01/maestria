// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisGrupos } from './mis-grupos'
import { MIS_GRUPOS, vocabularioDe } from '@/lib/textos'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'

/**
 * Tanda AF · AF1. «Mis grupos» según la modalidad: el particular ve «Tu link
 * para alumnos» en cada tarjeta y un vacío propio; el de curso no cambia.
 * Mientras lee, dice «Buscando tus grupos…». Fetch simulado, datos ficticios.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('./grupo/crear-grupo', () => ({ CrearGrupo: () => <button type="button">Crear curso</button> }))

afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const fila = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  join_code: `COD${id}`,
  status: 'open',
  member_count: 3,
  assignment_count: 1,
  teacher_program_id: 1,
  subject_name: 'Física de Prueba',
  ...extra,
})

function simular(grupos: unknown[], estado = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(estado === 200 ? { classrooms: grupos } : { error: 'Falló de prueba' }), { status: estado })))
}

describe('MisGrupos — según la modalidad (AF1)', () => {
  it('mientras lee dice «Buscando tus grupos…»', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<MisGrupos materias={[]} />)
    expect(screen.getByText(MIS_GRUPOS.cargando)).toBeTruthy()
  })

  it('EQB23.2 · particular: mientras lee dice «Buscando tu link…»', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    render(<MisGrupos materias={[]} modalidad="particular" />)
    expect(screen.getByText('Buscando tu link…')).toBeTruthy()
  })

  it('particular con un grupo: «Tu link para alumnos» en la tarjeta', async () => {
    simular([fila(1, 'Física de Prueba')])
    render(<MisGrupos materias={[]} modalidad="particular" />)
    expect(await screen.findByText(MIS_GRUPOS.particular.rotuloTarjeta)).toBeTruthy()
    expect(screen.getByText(MIS_GRUPOS.particular.explicacion('COD1'))).toBeTruthy()
  })

  it('EQB35.1 · sin grupos abiertos avisa al recorrido que no hay lista; leyendo o con grupos, no', async () => {
    const marca = () => document.querySelector('[data-recorrido-vacio="lista-de-grupos"]')
    simular([fila(1, 'Física de Prueba', { status: 'closed' })])
    const { unmount } = render(<MisGrupos materias={[]} modalidad="curso" />)
    expect(marca()).toBeNull()
    await screen.findByRole('button', { name: 'Crear curso' })
    expect(marca()).toBeTruthy()
    unmount()
    simular([fila(1, 'Física de Prueba')])
    render(<MisGrupos materias={[]} modalidad="curso" />)
    await screen.findByRole('link', { name: 'Física de Prueba: abrir el curso' })
    expect(marca()).toBeNull()
  })

  it('curso con un grupo: sin «Tu link para alumnos»', async () => {
    simular([fila(1, 'Física de Prueba')])
    render(<MisGrupos materias={[]} modalidad="curso" />)
    expect(await screen.findByRole('link', { name: 'Física de Prueba: abrir el curso' })).toBeTruthy()
    expect(screen.queryByText(MIS_GRUPOS.particular.rotuloTarjeta)).toBeNull()
  })

  it('sin grupos: el particular lee su vacío y el de curso, el de siempre', async () => {
    simular([])
    const { unmount } = render(<MisGrupos materias={[]} modalidad="particular" />)
    expect(await screen.findByText(MIS_GRUPOS.particular.vacio.titulo)).toBeTruthy()
    expect(screen.queryByText(MIS_GRUPOS.vacio.titulo)).toBeNull()
    unmount()
    render(<MisGrupos materias={[]} modalidad="curso" />)
    expect(await screen.findByText(vocabularioDe('curso')(MIS_GRUPOS.vacio.titulo))).toBeTruthy()
  })

  it('con varios grupos hay una tarjeta por cada uno', async () => {
    simular([fila(1, 'Grupo Uno'), fila(2, 'Grupo Dos'), fila(3, 'Grupo Tres')])
    render(<MisGrupos materias={[]} modalidad="curso" />)
    expect(await screen.findAllByRole('link', { name: /: abrir el curso$/ })).toHaveLength(3)
  })

  it('un error del servidor no se pinta como «no tenés grupos»', async () => {
    simular([], 500)
    render(<MisGrupos materias={[]} modalidad="curso" />)
    expect(await screen.findByText(/Falló de prueba/)).toBeTruthy()
    expect(screen.queryByText(MIS_GRUPOS.vacio.titulo)).toBeNull()
  })
})

describe('MisGrupos — búsqueda y filtro (AG)', () => {
  const muchos = () => Array.from({ length: 8 }, (_, i) => fila(i + 1, `Grupo ${i + 1}`, { teacher_program_id: i < 4 ? 1 : 2, subject_name: i < 4 ? 'Física de Prueba' : 'Química de Prueba' }))

  it('con 6 grupos o menos no hay búsqueda', async () => {
    simular(muchos().slice(0, 6))
    render(<MisGrupos materias={[]} />)
    await screen.findByRole('link', { name: 'Grupo 1: abrir el grupo' })
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('con más de 6 busca por nombre y, sin resultados, ofrece limpiar', async () => {
    simular(muchos())
    render(<MisGrupos materias={[]} />)
    const caja = await screen.findByRole('searchbox')
    fireEvent.change(caja, { target: { value: 'Grupo 3' } })
    expect(screen.getAllByRole('link', { name: /: abrir el grupo$/ })).toHaveLength(1)
    fireEvent.change(caja, { target: { value: 'zzz' } })
    expect(screen.getByText(MIS_GRUPOS.busqueda.ningunoCoincide)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: MIS_GRUPOS.busqueda.limpiar }))
    expect(screen.getAllByRole('link', { name: /: abrir el grupo$/ })).toHaveLength(8)
  })

  it('filtra por materia', async () => {
    simular(muchos())
    render(<MisGrupos materias={[]} />)
    const lista = await screen.findByRole('combobox')
    fireEvent.change(lista, { target: { value: '2' } })
    expect(screen.getAllByRole('link', { name: /: abrir el grupo$/ })).toHaveLength(4)
  })
})

describe('MisGrupos · LS95b · sesión vencida', () => {
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<MisGrupos materias={[]} />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    render(<MisGrupos materias={[]} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByText(MIS_GRUPOS.vacio.titulo)).toBeNull()
    expect(screen.queryByText(/Todavía no tenés/)).toBeNull()
  })
})

describe('EQB29.2 · el vacío de «Mis cursos»', () => {
  it('curso: invita a crear el primero, con «Crear curso» como único botón', async () => {
    simular([])
    render(<MisGrupos materias={[]} modalidad="curso" />)
    expect(await screen.findByText('Creá tu primer curso y pasales el link.')).toBeTruthy()
    const botones = screen.getAllByRole('button', { name: 'Crear curso' })
    expect(botones).toHaveLength(1)
    expect(botones[0].closest('[data-estado-vacio]')).toBeTruthy()
    expect(screen.queryByRole('link', { name: MIS_GRUPOS.vacio.agregar })).toBeNull()
  })
  it('sin modalidad: como estaba', async () => {
    simular([])
    render(<MisGrupos materias={[]} />)
    expect(await screen.findByText(MIS_GRUPOS.vacio.detalle)).toBeTruthy()
    expect(screen.getByRole('link', { name: MIS_GRUPOS.vacio.agregar })).toBeTruthy()
  })
  it('particular: su vacío, sin cambios de botón', async () => {
    simular([])
    render(<MisGrupos materias={[]} modalidad="particular" />)
    expect(await screen.findByRole('link', { name: MIS_GRUPOS.vacio.agregar })).toBeTruthy()
  })
})

describe('C556 · dos grupos de la misma materia se distinguen', () => {
  it('muestra el nombre del grupo solo donde la materia se repite', async () => {
    simular([fila(1, 'Lunes de prueba'), fila(2, 'Jueves de prueba'), fila(3, 'Único de prueba', { teacher_program_id: 2, subject_name: 'Química de Prueba' })])
    render(<MisGrupos materias={[]} modalidad="particular" />)
    expect(await screen.findByText('Lunes de prueba')).toBeTruthy()
    expect(screen.getByText('Jueves de prueba')).toBeTruthy()
    expect(screen.queryByText('Único de prueba')).toBeNull()
  })
})
