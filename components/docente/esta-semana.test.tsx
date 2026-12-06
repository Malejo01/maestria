// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { EstaSemana } from './esta-semana'
import { EVENTO_VER_DETALLE_SEMANA } from './use-esta-semana'
import { ESTA_SEMANA } from '@/lib/textos'

/** AG4 · «Esta semana» nunca queda en blanco: sin alumnos y con la lectura caída dice qué es y qué hacer. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EstaSemana — estados vacíos (AG4)', () => {
  it('sin alumnos: explica y ofrece agregar el primero', async () => {
    const datos = { resumen: { total: 0, filas: [], frase: '', nadie: true }, ultimaTarea: null, programaPendiente: null, examenes: [] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<EstaSemana />)
    expect(await screen.findByText(ESTA_SEMANA.vacio.detalle)).toBeTruthy()
    expect(screen.getByRole('link', { name: ESTA_SEMANA.vacio.agregar }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=alumnos&agregar=1')
  })

  it('AQ2 · en «Hoy» (sinAgregar) no repite «Agregar alumno»', async () => {
    const datos = { resumen: { total: 0, filas: [], frase: '', nadie: true }, ultimaTarea: null, programaPendiente: null, examenes: [] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<EstaSemana sinAgregar />)
    expect(await screen.findByText(ESTA_SEMANA.vacio.detalle)).toBeTruthy()
    expect(screen.queryByRole('link', { name: ESTA_SEMANA.vacio.agregar })).toBeNull()
  })

  it('si falla la lectura: lo dice y deja reintentar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    render(<EstaSemana />)
    expect(await screen.findByText(ESTA_SEMANA.fallo.detalle)).toBeTruthy()
    expect(screen.getByRole('button', { name: ESTA_SEMANA.fallo.reintentar })).toBeTruthy()
  })

  it('mientras la promesa está pendiente no aparece el vacío (ni «sin alumnos» ni el error)', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    const { container } = render(<EstaSemana />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    expect(container.querySelector('[data-esta-semana-vacia]')).toBeNull()
    expect(screen.queryByText(ESTA_SEMANA.vacio.detalle)).toBeNull()
    expect(screen.queryByText(ESTA_SEMANA.fallo.detalle)).toBeNull()
  })

  it('un alumno que todavía no entró dice «Camila todavía no entró», no «No practicó» (AM7c)', async () => {
    const fila = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null }
    const datos = {
      resumen: { total: 2, practicaron: 0, nadie: true, frase: 'Frase', filas: [{ ...fila, nombre: 'Camila Gómez', todaviaNoEntro: true }, { ...fila, nombre: 'Luis Paz' }] },
      ultimaTarea: null,
      programaPendiente: null,
      examenes: [],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<EstaSemana />)
    await screen.findByRole('button', { name: ESTA_SEMANA.verDetalle(2) })
    act(() => {
      window.dispatchEvent(new Event(EVENTO_VER_DETALLE_SEMANA))
    })
    expect(screen.getByText(ESTA_SEMANA.todaviaNoEntro('Camila'))).toBeTruthy()
    expect(screen.getAllByText(ESTA_SEMANA.noPractico)).toHaveLength(1)
  })

  it('«Ver quién» (del inicio) abre el detalle plegado', async () => {
    const datos = {
      resumen: { total: 1, practicaron: 0, nadie: false, frase: 'Frase', filas: [{ nombre: 'Ana', intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, porcentajePractica: null, notaDeTareas: null }] },
      ultimaTarea: null,
      programaPendiente: null,
      examenes: [],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<EstaSemana />)
    const boton = await screen.findByRole('button', { name: ESTA_SEMANA.verDetalle(1) })
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    act(() => {
      window.dispatchEvent(new Event(EVENTO_VER_DETALLE_SEMANA))
    })
    expect(screen.getByRole('button', { name: ESTA_SEMANA.ocultarDetalle }).getAttribute('aria-expanded')).toBe('true')
  })
})

describe('AR0 · nadie entró todavía', () => {
  const base = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null, todaviaNoEntro: true }
  const leer = (filas: object[]) => {
    const datos = { resumen: { total: filas.length, practicaron: 0, nadie: true, frase: 'Frase', filas }, ultimaTarea: null, programaPendiente: null, examenes: [] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
  }

  it('con un solo alumno: «Ver su link» lleva a la ficha de su invitación', async () => {
    leer([{ ...base, nombre: 'Camila', invitacionId: 9, soloParticular: true }])
    render(<EstaSemana />)
    const enlace = await screen.findByRole('link', { name: ESTA_SEMANA.verSuLink })
    expect(enlace.getAttribute('href')).toBe('/teacher/alumnos/invitacion/9')
    expect(screen.queryByRole('link', { name: ESTA_SEMANA.irATareas })).toBeNull()
    expect(screen.getByText(ESTA_SEMANA.detalleSinGrupos)).toBeTruthy()
  })

  it('con varios: «Ver sus links» lleva a la lista de alumnos', async () => {
    leer([{ ...base, nombre: 'Camila', invitacionId: 9 }, { ...base, nombre: 'Luis', invitacionId: 10 }])
    render(<EstaSemana />)
    const enlace = await screen.findByRole('link', { name: ESTA_SEMANA.verSusLinks })
    expect(enlace.getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=alumnos')
  })
})
