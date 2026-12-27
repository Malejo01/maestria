// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CARGA_FALLIDA, CREAR_GRUPO, MIS_MATERIAS, PANEL_DOCENTE } from '@/lib/textos'
import { CrearGrupo } from './crear-grupo'
import type { TeacherProgram } from '@/lib/types'
import { CREAR_GRUPO as T } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
afterEach(cleanup)

const materias = [{ id: 1, subjectName: 'Matemática' }] as unknown as TeacherProgram[]

describe('CrearGrupo · AC1', () => {
  it('EQB23.1 · al docente particular no se le habla de cursos: ni botón ni nota', () => {
    const { container } = render(<CrearGrupo materias={materias} modalidad="particular" />)
    expect(container.textContent).toBe('')
    expect(screen.queryByRole('button', { name: /Crear grupo/ })).toBeNull()
  })

  it('al de curso y al que no eligió (null): habilitado, como siempre', () => {
    render(<CrearGrupo materias={materias} modalidad="curso" />)
    expect(screen.getByRole('button', { name: /Crear curso/ }).hasAttribute('disabled')).toBe(false)
    cleanup()
    render(<CrearGrupo materias={materias} />)
    expect(screen.getByRole('button', { name: /Crear grupo/ }).hasAttribute('disabled')).toBe(false)
  })
})

describe('CrearGrupo · AG, la materia viene elegida', () => {
  const dos = [...materias, { id: 2, subjectName: 'Física' }] as unknown as TeacherProgram[]

  it('con una sola materia, el diálogo la trae preseleccionada', () => {
    render(<CrearGrupo materias={materias} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    expect(screen.getByRole('button', { name: /Matemática/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('si la lista llega después de abrir la pantalla, también', () => {
    const { rerender } = render(<CrearGrupo materias={[]} />)
    rerender(<CrearGrupo materias={materias} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    expect(screen.getByRole('button', { name: /Matemática/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('con varias materias no elige por el docente', () => {
    render(<CrearGrupo materias={dos} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    expect(screen.getByRole('button', { name: /Matemática/ }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: /Física/ }).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('CrearGrupo · LS377 · volver atrás después de crear', () => {
  it('al crear va al grupo y deja el diálogo cerrado, vacío y sin «creando»: «atrás» no devuelve un formulario listo para crear otro igual', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ classroom: { id: 8 } }), { status: 200 })))
    render(<CrearGrupo materias={materias} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '4.º A' } })
    fireEvent.click(screen.getByRole('button', { name: CREAR_GRUPO.crear }))
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Se vuelve a abrir (como si «atrás» devolviera la pantalla): el nombre no quedó y el botón no quedó trabado.
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('')
    expect((screen.getByRole('button', { name: CREAR_GRUPO.crear }) as HTMLButtonElement).disabled).toBe(false)
    vi.unstubAllGlobals()
  })
})

describe('LS359 · doble envío', () => {
  it('Enter dos veces en el nombre manda un solo POST', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ classroom: { id: 5 } }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    render(<CrearGrupo materias={materias} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    const campo = screen.getByPlaceholderText(T.ejemplo)
    fireEvent.change(campo, { target: { value: '3.º B' } })
    fireEvent.keyDown(campo, { key: 'Enter' })
    fireEvent.keyDown(campo, { key: 'Enter' })
    const posts = () => f.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST')
    await waitFor(() => expect(posts().length).toBeGreaterThan(0))
    // Con el primero ya mandado, se deja lugar para un segundo que no tiene que salir.
    await dejarPasar(20)
    expect(posts()).toHaveLength(1)
    vi.unstubAllGlobals()
  })
})

describe('CrearGrupo · LS412 · errores de formulario', () => {
  it('sin nombre: el error queda unido al campo (aria-invalid + aria-describedby), el foco va al campo y se limpia al escribir', () => {
    render(<CrearGrupo materias={materias} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    const campo = screen.getByRole('textbox') as HTMLInputElement
    expect(campo.getAttribute('aria-required')).toBe('true')
    expect(campo.getAttribute('aria-invalid')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: CREAR_GRUPO.crear }))
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toBe(CREAR_GRUPO.faltaNombre)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(campo.getAttribute('aria-describedby')).toBe(aviso.id)
    expect(document.activeElement).toBe(campo)
    fireEvent.change(campo, { target: { value: '4.º A' } })
    expect(campo.getAttribute('aria-invalid')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('sin materia elegida: el aviso describe al grupo de materias y el foco va a la primera', () => {
    const dos = [...materias, { id: 2, subjectName: 'Física' }] as unknown as TeacherProgram[]
    render(<CrearGrupo materias={dos} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    fireEvent.click(screen.getByRole('button', { name: CREAR_GRUPO.crear }))
    const aviso = screen.getByRole('alert')
    expect(aviso.textContent).toBe(CREAR_GRUPO.faltaMateria)
    expect(screen.getByRole('group').getAttribute('aria-describedby')).toBe(aviso.id)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Matemática/ }))
    fireEvent.click(screen.getByRole('button', { name: /Física/ }))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('EQB27.2 · «+ Curso» con la pantalla ya abierta (H2)', () => {
  it('abre cuando el pedido de la URL llega después de montar, y al cerrar saca `crear=grupo`', () => {
    window.history.replaceState(null, '', '/teacher?seccion=alumnos&vista=grupos')
    const { rerender } = render(<CrearGrupo materias={[]} modalidad="curso" />)
    expect(screen.queryByRole('dialog')).toBeNull()
    window.history.replaceState(null, '', '/teacher?seccion=alumnos&vista=grupos&crear=grupo')
    rerender(<CrearGrupo materias={[]} modalidad="curso" abrirAlMontar />)
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: CREAR_GRUPO.cancelar }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.location.search).toBe('?seccion=alumnos&vista=grupos')
  })

  it('puede volver a pedirse después de cerrar', () => {
    const { rerender } = render(<CrearGrupo materias={[]} abrirAlMontar />)
    fireEvent.click(screen.getByRole('button', { name: CREAR_GRUPO.cancelar }))
    rerender(<CrearGrupo materias={[]} />)
    rerender(<CrearGrupo materias={[]} abrirAlMontar />)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('EQB27.2 · con modalidad curso dice «curso» (H5)', () => {
  it.each([
    ['curso', 'curso', 'grupo'],
    [null, 'grupo', 'curso'],
  ] as const)('modalidad %s', (modalidad, dice, noDice) => {
    render(<CrearGrupo materias={materias} modalidad={modalidad} abrirAlMontar />)
    const dialogo = screen.getByRole('dialog', { name: `Crear un ${dice}` })
    expect(dialogo.textContent).toContain(`Cada ${dice} trabaja con una materia`)
    expect(dialogo.textContent).toContain(`Nombre del ${dice}`)
    expect(screen.getByRole('button', { name: `Crear ${dice}` })).toBeTruthy()
    expect(dialogo.textContent).not.toContain(noDice)
  })

  it('el aviso de nombre faltante', () => {
    render(<CrearGrupo materias={[{ id: 1, subjectName: 'Física' } as never]} modalidad="curso" abrirAlMontar />)
    fireEvent.click(screen.getByRole('button', { name: 'Crear curso' }))
    expect(screen.getByRole('alert').textContent).toBe('Ponele un nombre al curso.')
  })
})

describe('EQB30.2 · sin materias hay salida', () => {
  it.each([
    ['curso', 'Primero creá la materia de este curso.'],
    [null, 'Primero creá la materia de este grupo.'],
  ] as const)('modalidad %s: el aviso y «Crear materia», sin nombre ni botón apagado', (modalidad, aviso) => {
    render(<CrearGrupo materias={[]} modalidad={modalidad} abrirAlMontar />)
    expect(screen.getByText(aviso)).toBeTruthy()
    expect(screen.getByRole('link', { name: T.crearMateria }).getAttribute('href')).toBe('/teacher?seccion=materias&crear=materia&despues=curso')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Crear (curso|grupo)$/ })).toBeNull()
  })

  it('mientras no se leyeron las materias no dice que faltan', () => {
    render(<CrearGrupo materias={[]} materiasLeidas={false} modalidad="curso" abrirAlMontar />)
    expect(screen.queryByRole('link', { name: T.crearMateria })).toBeNull()
    expect(screen.queryByText('Primero creá la materia de este curso.')).toBeNull()
  })
})

describe('EQB30.2b · si no se pudieron leer las materias, o se están leyendo', () => {
  it('error: lo dice y ofrece «Reintentar», sin «Crear materia» ni girador', () => {
    const reintentar = vi.fn()
    render(<CrearGrupo materias={[]} materiasConError onReintentarMaterias={reintentar} modalidad="curso" abrirAlMontar />)
    expect(screen.getByRole('alert').textContent).toContain(CARGA_FALLIDA.titulo(MIS_MATERIAS.queCargamos))
    expect(screen.queryByRole('link', { name: T.crearMateria })).toBeNull()
    expect(screen.queryByText(PANEL_DOCENTE.cargando.materias)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: CARGA_FALLIDA.reintentar }))
    expect(reintentar).toHaveBeenCalledTimes(1)
  })

  it('mientras lee, el lector de pantalla lo escucha', () => {
    render(<CrearGrupo materias={[]} materiasLeidas={false} modalidad="curso" abrirAlMontar />)
    expect(screen.getByText(PANEL_DOCENTE.cargando.materias).closest('[role="status"]')).toBeTruthy()
  })
})

describe('EQB31.2 · `&materia=` del muro', () => {
  const dos = [...materias, { id: 2, subjectName: 'Biología' }] as unknown as TeacherProgram[]
  const elegida = (nombre: RegExp) => screen.getByRole('button', { name: nombre }).getAttribute('aria-pressed')

  it('viene elegida, también si la lista llega después; al cerrar salen `crear` y `materia`', () => {
    window.history.replaceState(null, '', '/teacher?seccion=alumnos&vista=grupos&crear=grupo&materia=2')
    const { rerender } = render(<CrearGrupo materias={[]} materiasLeidas={false} modalidad="curso" abrirAlMontar materiaPedida={2} />)
    rerender(<CrearGrupo materias={dos} modalidad="curso" abrirAlMontar materiaPedida={2} />)
    expect(elegida(/Biología/)).toBe('true')
    expect(elegida(/Matemática/)).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: CREAR_GRUPO.cancelar }))
    expect(window.location.search).toBe('?seccion=alumnos&vista=grupos')
  })

  it('una que no existe no elige nada', () => {
    render(<CrearGrupo materias={dos} modalidad="curso" abrirAlMontar materiaPedida={99} />)
    expect(elegida(/Biología/)).toBe('false')
    expect(elegida(/Matemática/)).toBe('false')
  })

  it('un pedido nuevo pisa la que se había tocado antes', () => {
    const { rerender } = render(<CrearGrupo materias={dos} modalidad="curso" />)
    fireEvent.click(screen.getByRole('button', { name: /Crear curso/ }))
    fireEvent.click(screen.getByRole('button', { name: /Matemática/ }))
    fireEvent.click(screen.getByRole('button', { name: CREAR_GRUPO.cancelar }))
    rerender(<CrearGrupo materias={dos} modalidad="curso" abrirAlMontar materiaPedida={2} />)
    expect(elegida(/Biología/)).toBe('true')
  })
})
