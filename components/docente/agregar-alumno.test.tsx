// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AgregarAlumno } from './agregar-alumno'
import { AGREGAR_ALUMNO, CURSO_DEL_ALTA, FICHA_PREPARACION } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

Element.prototype.scrollIntoView = vi.fn()

afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

const EN_UN_MES = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
const MATERIAS = [{ id: 7, nombre: 'Análisis I', nivel: 'Superior', grado: '1° año' }]
const DOS = [...MATERIAS, { id: 9, nombre: 'Álgebra', nivel: 'Superior', grado: '1° año' }]

const pinta = (props: Partial<Parameters<typeof AgregarAlumno>[0]> = {}) =>
  render(<AgregarAlumno abierto onCambiar={vi.fn()} materias={MATERIAS} alAgregar={vi.fn()} hayLa051 {...props} />)

const falso = () => {
  const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ grupo: { codigo: 'ABC123' }, materiaId: 31 }) })
  vi.stubGlobal('fetch', conGruposDelCurso(f))
  return f
}
/** L59 (K9): el diálogo pregunta al abrir qué es de un curso del instituto; acá, nada, y no cuenta como pedido del alta. */
const conGruposDelCurso = (f: (url: string, init?: RequestInit) => unknown) => (url: string, init?: RequestInit) =>
  url === '/api/teacher/grupos-del-curso' ? Promise.resolve(new Response(JSON.stringify({ codigos: [], grupos: [], materias: [] }))) : f(url, init)
const cuerpoDe = (f: ReturnType<typeof vi.fn>) => JSON.parse(f.mock.calls[0][1].body)
const escribirNombre = (v = 'Sofía Ramírez') => fireEvent.change(screen.getByLabelText('Nombre y apellido'), { target: { value: v } })
const enviar = () => fireEvent.click(screen.getByRole('button', { name: 'Agregar alumno' }))
const botonMas = () => screen.getByRole('button', { name: /Más datos/ })
const contenedor = () => document.getElementById(botonMas().getAttribute('aria-controls') as string) as HTMLElement

describe('Agregar alumno (LS2)', () => {
  it('lo opcional está plegado y el botón apunta a un contenedor que existe', () => {
    pinta()
    expect(screen.getByLabelText('Nombre y apellido')).toBeTruthy()
    expect(screen.queryByLabelText('Año')).toBeNull()
    expect(screen.queryByText('Nivel')).toBeNull()
    expect(botonMas().textContent).toBe('Más datos (opcional)')
    expect(botonMas().getAttribute('aria-expanded')).toBe('false')
    expect(contenedor().hidden).toBe(true)
    fireEvent.click(botonMas())
    expect(botonMas().getAttribute('aria-expanded')).toBe('true')
    expect(contenedor().hidden).toBe(false)
  })

  it('con una sola materia, alcanza con el nombre para enviar', async () => {
    const f = falso()
    const alAgregar = vi.fn()
    pinta({ alAgregar })
    escribirNombre()
    enviar()
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    const cuerpo = cuerpoDe(f)
    expect(cuerpo.nombre).toBe('Sofía Ramírez')
    expect(cuerpo.materia).toEqual({ tipo: 'existente', id: 7 })
    expect(cuerpo.preparacion).toBeUndefined()
    await waitFor(() => expect(alAgregar).toHaveBeenCalled())
  })

  it('con varias materias: hay que elegir una, y se envía su id', async () => {
    const f = falso()
    pinta({ materias: DOS })
    escribirNombre()
    enviar()
    expect(await screen.findByText('Elegí la materia.')).toBeTruthy()
    expect(f).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Materia'), { target: { value: '9' } })
    enviar()
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f).materia).toEqual({ tipo: 'existente', id: 9 })
  })

  it('materia nueva: pide nombre, nivel y año, y los envía', async () => {
    const f = falso()
    pinta({ materias: [] })
    expect(screen.getByLabelText('Año')).toBeTruthy()
    escribirNombre()
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    fireEvent.click(screen.getByRole('button', { name: 'Secundario' }))
    fireEvent.change(screen.getByLabelText('Año'), { target: { value: (screen.getByLabelText('Año') as HTMLSelectElement).options[3].value } })
    enviar()
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    const cuerpo = cuerpoDe(f)
    expect(cuerpo.nivel).toBe('Secundario')
    expect(cuerpo.grado).toBeTruthy()
    expect(cuerpo.materia).toEqual({ tipo: 'nueva', nombre: 'Física' })
  })

  it('con preparación: se despliega, se completa y se envía; plegado muestra cuántos datos hay', async () => {
    const f = falso()
    pinta()
    escribirNombre()
    fireEvent.click(botonMas())
    fireEvent.change(screen.getByLabelText('Qué prepara'), { target: { value: 'mesa' } })
    fireEvent.change(screen.getByLabelText('Para cuándo'), { target: { value: EN_UN_MES } })
    fireEvent.click(botonMas())
    expect(botonMas().textContent).toBe('Más datos (2 completados)')
    enviar()
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f).preparacion).toMatchObject({ tipo: 'mesa', fecha: EN_UN_MES })
  })

  it('sin la 051: no hay «Más datos» y no se envía preparación', async () => {
    const f = falso()
    pinta({ hayLa051: false })
    expect(screen.queryByRole('button', { name: /Más datos/ })).toBeNull()
    escribirNombre()
    enviar()
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f).preparacion).toBeUndefined()
  })

  it('un error de fecha abre «Más datos» solo; plegar lo limpia y el botón no queda trabado', async () => {
    pinta()
    escribirNombre()
    fireEvent.click(botonMas())
    fireEvent.change(screen.getByLabelText('Para cuándo'), { target: { value: '1990-01-01' } })
    fireEvent.click(botonMas())
    expect(contenedor().hidden).toBe(true)
    enviar()
    expect(await screen.findByText(/fecha/i, { selector: '[role="alert"]' })).toBeTruthy()
    expect(botonMas().getAttribute('aria-expanded')).toBe('true')
    expect(contenedor().hidden).toBe(false)
    fireEvent.click(botonMas())
    expect(botonMas().getAttribute('aria-expanded')).toBe('false')
    expect(contenedor().hidden).toBe(true)
  })

  it('se reinicia al cerrar y volver a abrir', () => {
    const onCambiar = vi.fn()
    const props = { onCambiar, materias: MATERIAS, alAgregar: vi.fn(), hayLa051: true }
    const { rerender } = render(<AgregarAlumno abierto {...props} />)
    fireEvent.click(botonMas())
    expect(botonMas().getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    expect(onCambiar).toHaveBeenCalledWith(false)
    rerender(<AgregarAlumno abierto={false} {...props} />)
    rerender(<AgregarAlumno abierto {...props} />)
    expect(botonMas().getAttribute('aria-expanded')).toBe('false')
  })

  it('«Otra materia» arranca con nivel y año vacíos y los exige', async () => {
    const f = falso()
    pinta({ materias: DOS })
    fireEvent.change(screen.getByLabelText('Materia'), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText('Materia'), { target: { value: 'nueva' } })
    expect(screen.getByRole('button', { name: 'Superior' }).getAttribute('aria-pressed')).toBe('false')
    expect((screen.getByLabelText('Año') as HTMLSelectElement).value).toBe('')
    escribirNombre()
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    enviar()
    const alertas = await screen.findAllByRole('alert')
    expect(alertas.length).toBeGreaterThanOrEqual(2)
    expect(f).not.toHaveBeenCalled()
  })

  it('LS152 · una fecha pasada se avisa en un recuadro con peso (región viva, sin rojo) y queda enlazada al campo', () => {
    pinta()
    fireEvent.click(botonMas())
    const campo = screen.getByLabelText('Para cuándo')
    const region = document.querySelector('[data-aviso-fecha-pasada]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    fireEvent.change(campo, { target: { value: EN_UN_MES } })
    expect(region.textContent).toBe('')
    expect(campo.getAttribute('aria-describedby')).not.toContain('fecha-aviso')
    fireEvent.change(campo, { target: { value: '2020-01-10' } })
    const aviso = screen.getByText(FICHA_PREPARACION.avisos.fechaPasada)
    expect(aviso.parentElement).toBe(region)
    expect(aviso.className).toContain('border-flojo')
    expect(aviso.className).toContain('font-semibold')
    expect(aviso.className).not.toMatch(/red|rojo/)
    expect(campo.getAttribute('aria-describedby')).toContain(aviso.id)
    // Avisa, no bloquea.
    expect(campo.getAttribute('aria-invalid')).toBe('false')
  })

  it('LS154 · con varios campos vacíos, el foco va al primero en orden visual: nombre de la materia, nivel, año', async () => {
    pinta({ materias: [] })
    escribirNombre()
    enviar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Nombre de la materia')))
    fireEvent.change(screen.getByLabelText('Nombre de la materia'), { target: { value: 'Física' } })
    enviar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Primario' })))
    fireEvent.click(screen.getByRole('button', { name: 'Secundario' }))
    enviar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Año')))
  })

  it('LS154 · sin nombre del alumno, el nombre va antes que cualquier otro error', async () => {
    pinta({ materias: [] })
    enviar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Nombre y apellido')))
  })
})

describe('Agregar alumno · EQB28.1: campo «Curso»', () => {
  const CURSOS = [
    { id: 40, nombre: '3.º A', materiaId: 7 },
    { id: 41, nombre: '3.º B', materiaId: 7 },
  ]

  it('con 2 cursos abiertos no hay valor por defecto y hay que elegir; se envía su id', async () => {
    const f = falso()
    pinta({ cursos: CURSOS })
    const select = screen.getByLabelText('Curso') as HTMLSelectElement
    expect(select.value).toBe('')
    escribirNombre()
    enviar()
    expect(await screen.findByText('Elegí el curso.')).toBeTruthy()
    expect(f).not.toHaveBeenCalled()
    fireEvent.change(select, { target: { value: '41' } })
    enviar()
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f).grupoId).toBe(41)
  })

  it('con un solo curso no hay campo ni se envía', async () => {
    const f = falso()
    pinta({ cursos: CURSOS.slice(0, 1) })
    expect(screen.queryByLabelText('Curso')).toBeNull()
    escribirNombre()
    enviar()
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f).grupoId).toBeUndefined()
  })

  it('cambiar de materia suelta el curso: solo valen los de la materia elegida', () => {
    pinta({ materias: DOS, cursos: CURSOS })
    expect(screen.queryByLabelText('Curso')).toBeNull()
    fireEvent.change(screen.getByLabelText('Materia'), { target: { value: '7' } })
    expect(screen.getByLabelText('Curso')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Materia'), { target: { value: '9' } })
    expect(screen.queryByLabelText('Curso')).toBeNull()
  })
})

describe('Agregar alumno · EQB28.1b: el 400 del curso', () => {
  it('marca el campo, lo asocia a su mensaje y le da el foco', async () => {
    const error = 'Ese curso no está disponible. Elegí otro.'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ error, errores: { curso: error } }) }))
    const alAgregar = vi.fn()
    pinta({ alAgregar, cursos: [{ id: 40, nombre: '3.º A', materiaId: 7 }, { id: 41, nombre: '3.º B', materiaId: 7 }] })
    const select = screen.getByLabelText('Curso') as HTMLSelectElement
    escribirNombre()
    fireEvent.change(select, { target: { value: '41' } })
    enviar()
    await waitFor(() => expect(document.activeElement).toBe(select))
    expect(select.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(select.getAttribute('aria-describedby') as string)?.textContent).toContain(error)
    expect(screen.getAllByText(error)).toHaveLength(1)
    expect(alAgregar).toHaveBeenCalled()
  })
})

describe('Agregar alumno · EQB29.1: el muro sabe qué curso se eligió', () => {
  const fila = (id: number, name: string, recibePorLink: boolean) => ({ id, name, join_code: `COD${id}`, status: 'open', member_count: 0, recibePorLink })
  const plan = { motivo: 'sin_cupo', estado: 'gratis', tipo: 'particular', modalidad: 'curso', cupoGratis: 2, alumnosPorCurso: 35, siguiente: null }

  it('elegir el que no recibe no ofrece copiar el link del otro', async () => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url === '/api/teacher/classrooms'
        ? new Response(JSON.stringify({ classrooms: [fila(40, '3.º A', true), fila(41, '3.º B', false)] }), { status: 200 })
        : new Response(JSON.stringify({ error: 'Sin cupo', plan }), { status: 402 }),
    ))
    pinta({ cursos: [{ id: 40, nombre: '3.º A', materiaId: 7 }, { id: 41, nombre: '3.º B', materiaId: 7 }] })
    fireEvent.change(screen.getByLabelText('Curso'), { target: { value: '41' } })
    escribirNombre()
    enviar()
    expect(await screen.findByRole('heading', { name: CURSO_DEL_ALTA.sinLinkTitulo('3.º B') })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Copiar el link/ })).toBeNull()
  })
})

describe('EQD5.1 (2) · ya hay un alumno con ese nombre', () => {
  const respuestas = () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ codigo: 'yaEsta', error: 'x', grupo: { codigo: 'ABC123' }, materiaId: 7, materiaNueva: false, invitacionId: 41, vistos: [41] }) })
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ grupo: { codigo: 'ABC123' }, materiaId: 7 }) })
    vi.stubGlobal('fetch', conGruposDelCurso(f))
    return f
  }
  const preguntar = async () => {
    const f = respuestas()
    const alAgregar = vi.fn()
    pinta({ alAgregar })
    escribirNombre()
    enviar()
    expect((await screen.findByRole('alert')).textContent).toContain(AGREGAR_ALUMNO.repetido.pregunta('Sofía Ramírez'))
    return { f, alAgregar }
  }

  it('«Es el mismo»: muestra su link sin volver a mandar', async () => {
    const { f, alAgregar } = await preguntar()
    fireEvent.click(screen.getByRole('button', { name: AGREGAR_ALUMNO.repetido.esElMismo }))
    expect(((await screen.findByRole('textbox')) as HTMLInputElement).value).toContain('/aula/ABC123')
    // L59 (K9): además se pregunta si el grupo es de un curso; acá importa que no se vuelva a mandar.
    expect(f.mock.calls.filter(([u]) => String(u) === '/api/teacher/alumnos')).toHaveLength(1)
    expect(alAgregar).toHaveBeenCalled()
  })

  it('«Es otro»: se suma igual', async () => {
    const { f } = await preguntar()
    fireEvent.click(screen.getByRole('button', { name: AGREGAR_ALUMNO.repetido.esOtro }))
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2))
    expect(JSON.parse(f.mock.calls[1][1].body)).toMatchObject({ igual: true, conocidas: [41] })
  })

  it('al cambiar el nombre, la pregunta se va', async () => {
    await preguntar()
    escribirNombre('Sofía Ramos')
    expect(screen.queryByRole('button', { name: AGREGAR_ALUMNO.repetido.esOtro })).toBeNull()
    expect(screen.getByRole('button', { name: 'Agregar alumno' })).toBeTruthy()
  })
})
