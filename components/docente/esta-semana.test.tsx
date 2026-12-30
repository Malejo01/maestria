// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EstaSemana } from './esta-semana'
import { fechaParaMensaje } from '@/lib/compartir-tarea'
import { horaAR } from '@/lib/fecha-ar'
import { EVENTO_VER_DETALLE_SEMANA } from './use-esta-semana'
import { COMPARTIR_TAREA, ESTA_SEMANA, ETIQUETAS_ACCESIBLES } from '@/lib/textos'
import { MARGEN_LATERAL_DEL_REPORTE } from '@/lib/reserva-del-reporte'
import type { LecturaDeLaSemana } from './use-esta-semana'
import { dejarPasar } from '@/tests/lib/turnos'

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
      // Espera fija a propósito: se afirma que, con la promesa pendiente, NO aparece ni el vacío ni el error; no hay evento que esperar.
      await dejarPasar(30)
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

  it('«Ver quién no practicó» (del inicio) abre el detalle plegado', async () => {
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

describe('AT2 · Particulares y Cursos', () => {
  const base = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null }
  const particular = { ...base, nombre: 'Lucía Particular', soloParticular: true }
  const deCurso = { ...base, nombre: 'Beto de Curso', soloParticular: false }
  const curso = {
    grupoId: 4,
    nombre: '3.º B',
    materia: 'Matemática',
    entregaron: 12,
    noEntregaron: 18,
    faltan: ['Cami Paz', 'Dani Ruiz'],
    tarea: { id: 7, titulo: 'Fracciones', materia: 'Matemática', temas: [], codigo: 'ABC234', hasta: null },
  }
  const leer = (filas: object[], cursos: object[] = [curso]) => {
    const datos = { resumen: { total: filas.length, practicaron: 0, nadie: false, frase: 'Frase', filas }, ultimaTarea: null, programaPendiente: null, examenes: [], cursos }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
  }

  it('con las dos clases: pestañas Particulares y Cursos; Particulares va primero, uno por uno', async () => {
    leer([particular, deCurso])
    render(<EstaSemana />)
    const lista = await screen.findByRole('tablist', { name: ESTA_SEMANA.pestanas.etiqueta })
    expect(lista).toBeTruthy()
    const [primera, segunda] = screen.getAllByRole('tab')
    expect(primera.textContent).toBe(ESTA_SEMANA.pestanas.particulares(1))
    expect(segunda.textContent).toBe(ESTA_SEMANA.pestanas.cursos(1))
    expect(primera.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Lucía Particular')).toBeTruthy()
    expect(screen.queryByText('Beto de Curso')).toBeNull()
  })

  it('Cursos: una fila «3.º B · 12 de 30 entregaron» con «Ver quién» (a la tarea del grupo) y «Recordarles» por WhatsApp', async () => {
    leer([particular, deCurso])
    render(<EstaSemana />)
    await userEvent.click(await screen.findByRole('tab', { name: /^Cursos/ }))
    expect(screen.getByText('3.º B · 12 de 30 entregaron')).toBeTruthy()
    expect(screen.getByRole('link', { name: ETIQUETAS_ACCESIBLES.conContexto(ESTA_SEMANA.cursos.verQuien, '3.º B') }).getAttribute('href')).toBe('/teacher/grupos/4?faltan=7&pesta%C3%B1a=tareas')
    const whatsapp = screen.getByRole('link', { name: new RegExp(ESTA_SEMANA.cursos.recordarles) })
    const href = decodeURIComponent(whatsapp.getAttribute('href') ?? '')
    expect(href).toContain('https://wa.me/')
    expect(href).toContain('Fracciones')
    expect(href).toContain('Cami')
    expect(href).toContain('/aula/ABC234')
    expect(screen.queryByText('Lucía Particular')).toBeNull()
  })

  it('con las flechas se pasa de una pestaña a la otra', async () => {
    leer([particular, deCurso])
    render(<EstaSemana />)
    const [primera, segunda] = await screen.findAllByRole('tab')
    act(() => primera.focus()) // LS136b: Radix guarda qué pestaña tiene el foco; el foco manual va dentro de act
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(segunda)
    await userEvent.keyboard('{Enter}')
    expect(segunda.getAttribute('aria-selected')).toBe('true')
  })

  it('sólo cursos: sin pestañas, la fila de cada curso', async () => {
    leer([deCurso])
    render(<EstaSemana />)
    expect(await screen.findByText('3.º B · 12 de 30 entregaron')).toBeTruthy()
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  it('sólo particulares: sin pestañas, uno por uno como antes', async () => {
    leer([particular], [])
    render(<EstaSemana />)
    await screen.findByText('Lucía Particular')
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByText('3.º B · 12 de 30 entregaron')).toBeNull()
  })

  it('un curso sin tarea a la vista lo dice, sin números ni botones', async () => {
    leer([deCurso], [{ ...curso, tarea: null, entregaron: 0, noEntregaron: 0, faltan: [] }])
    render(<EstaSemana />)
    expect(await screen.findByText(ESTA_SEMANA.cursos.sinTarea('3.º B'))).toBeTruthy()
    expect(screen.queryByRole('link', { name: ETIQUETAS_ACCESIBLES.conContexto(ESTA_SEMANA.cursos.verQuien, '3.º B') })).toBeNull()
  })

  it('EQB40.3 · si todos entregaron, el link dice «Ver quién la hizo», no «Ver quién falta»', async () => {
    leer([deCurso], [{ ...curso, entregaron: 3, noEntregaron: 0, faltan: [] }])
    render(<EstaSemana />)
    const link = await screen.findByRole('link', { name: ETIQUETAS_ACCESIBLES.conContexto('Ver quién la hizo', '3.º B') })
    expect(link.textContent).toBe('Ver quién la hizo')
    expect(screen.queryByText(ESTA_SEMANA.cursos.verQuien)).toBeNull()
  })

  it('si todos entregaron, no ofrece «Recordarles»', async () => {
    leer([deCurso], [{ ...curso, entregaron: 5, noEntregaron: 0, faltan: [] }])
    render(<EstaSemana />)
    await screen.findByText('3.º B · 5 de 5 entregaron')
    expect(screen.queryByRole('link', { name: new RegExp(ESTA_SEMANA.cursos.recordarles) })).toBeNull()
  })
})

describe('EstaSemana — LS170, el botón flotante de reportar no tapa el borde de los botones', () => {
  it('el bloque reserva margen a la derecha', async () => {
    const fila = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null }
    const datos = { resumen: { total: 1, practicaron: 0, nadie: true, frase: 'Frase', filas: [{ ...fila, nombre: 'Luis Paz' }] }, ultimaTarea: null, programaPendiente: null, examenes: [] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    const { container } = render(<EstaSemana />)
    await screen.findByText('Frase')
    expect(container.querySelector('[data-esta-semana]')?.className).toContain(MARGEN_LATERAL_DEL_REPORTE)
  })
})

describe('LS153 · «nadie practicó»: la acción cambia según hayan entrado o no', () => {
  const fila = (nombre: string, extra: object = {}) => ({ nombre, intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null, ...extra })
  const leer = (filas: object[], frase: string) => {
    const tarea = { codigo: 'ABC123', titulo: 'T', alumnos: ['Ana'], temas: ['Funciones'], materia: 'Matemática', hasta: null }
    const datos = { resumen: { total: filas.length, practicaron: 0, nadie: true, frase, filas }, ultimaTarea: tarea, programaPendiente: null, examenes: [] }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
  }

  it('entraron y no practicaron: la frase pide recordárselo y el botón copia el recordatorio (no «ver links»)', async () => {
    leer([fila('Ana'), fila('Beto')], ESTA_SEMANA.nadiePractico.entraron.varios(2))
    render(<EstaSemana />)
    expect(await screen.findByText(ESTA_SEMANA.nadiePractico.entraron.varios(2))).toBeTruthy()
    expect(screen.getByRole('button', { name: ESTA_SEMANA.recordar })).toBeTruthy()
    expect(screen.queryByRole('link', { name: ESTA_SEMANA.verSusLinks })).toBeNull()
  })

  it('algunos no entraron: la frase lo dice y la acción lleva a sus links (no al recordatorio)', async () => {
    leer([fila('Ana', { todaviaNoEntro: true, invitacionId: 4 }), fila('Beto')], ESTA_SEMANA.nadiePractico.algunosSinEntrar(1, 2))
    render(<EstaSemana />)
    expect(await screen.findByText('Nadie practicó todavía: 1 de tus 2 alumnos todavía no entró.')).toBeTruthy()
    expect(screen.getByRole('link', { name: ESTA_SEMANA.verSuLink }).getAttribute('href')).toBe('/teacher/alumnos/invitacion/4')
    expect(screen.queryByRole('button', { name: ESTA_SEMANA.recordar })).toBeNull()
  })
})

describe('EQB20.4 · el recordatorio de una tarea programada dice desde cuándo la ven', () => {
  const fila = { intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null, nombre: 'Ana' }
  const textoDelRecordatorio = async (desde: string | null) => {
    const datos = {
      resumen: { total: 1, practicaron: 0, nadie: true, frase: 'Frase', filas: [fila] },
      ultimaTarea: { materia: 'Matemática', temas: ['Fracciones'], codigo: 'ABC234', hasta: null, desde, alumnos: [{ nombre: 'Ana' }] },
      programaPendiente: null,
      examenes: [],
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<EstaSemana />)
    const enlace = await screen.findByRole('link', { name: new RegExp(ESTA_SEMANA.abrirWhatsApp) })
    return decodeURIComponent(enlace.getAttribute('href') ?? '')
  }
  const enDias = (n: number) => new Date(Date.now() + n * 86_400_000)

  it('con apertura futura', async () => {
    const desde = enDias(7)
    expect(await textoDelRecordatorio(desde.toISOString())).toContain(COMPARTIR_TAREA.seAbre(fechaParaMensaje(desde), horaAR(desde)))
  })

  it('con apertura pasada no dice nada', async () => {
    expect(await textoDelRecordatorio(enDias(-1).toISOString())).not.toContain('Se abre')
  })

  it('sin apertura no dice nada', async () => {
    expect(await textoDelRecordatorio(null)).not.toContain('Se abre')
  })
})

describe('EQB21.2 · «Esta semana» según la modalidad', () => {
  const fila = { nombre: 'Ana', intentos: 1, ejercicios: 1, correctas: 1, calificadas: 1, temaMasFlojo: null, practico: true, activo: true, porcentajePractica: null, notaDeTareas: null }
  const lectura = { datos: { resumen: { total: 1, practicaron: 1, nadie: false, frase: 'Frase', filas: [fila] }, ultimaTarea: null, programaPendiente: null, examenes: [] }, fallo: false, leer: async () => {} } as unknown as LecturaDeLaSemana

  it('con curso dice «cursos», sin «grupos»', () => {
    render(<EstaSemana lectura={lectura} modalidad="curso" />)
    expect(screen.getByText('La última tarea de cada curso y la práctica de los últimos 7 días.')).toBeTruthy()
    expect(screen.queryByText(/grupos/)).toBeNull()
  })

  it('con particular habla de los alumnos', () => {
    render(<EstaSemana lectura={lectura} modalidad="particular" />)
    expect(screen.getByText(ESTA_SEMANA.detalleSinGrupos)).toBeTruthy()
  })

  it('C493 · sin modalidad dice lo que cuenta', () => {
    render(<EstaSemana lectura={lectura} />)
    expect(ESTA_SEMANA.detalle).toBe('La última tarea de cada grupo y la práctica de los últimos 7 días.')
    expect(screen.getByText(ESTA_SEMANA.detalle)).toBeTruthy()
  })
})

describe('EQB21.2 · el primer render no depende de window (hidratación)', () => {
  const tarea = { id: 7, titulo: 'Fracciones', codigo: 'ABC234', hasta: null }
  const curso = { grupoId: 4, nombre: '3.º B', entregaron: 1, noEntregaron: 2, faltan: ['Cami'], tarea }
  const fila = { nombre: 'Beto', intentos: 0, ejercicios: 0, correctas: 0, calificadas: 0, temaMasFlojo: null, practico: false, activo: false, porcentajePractica: null, notaDeTareas: null }
  const comun = { programaPendiente: null, examenes: [] }
  const deCurso = { ...comun, resumen: { total: 1, practicaron: 0, nadie: false, frase: 'Frase', filas: [{ ...fila, soloParticular: false }] }, ultimaTarea: null, cursos: [curso] }
  const nadie = {
    ...comun,
    resumen: { total: 1, practicaron: 0, nadie: true, frase: 'Frase', filas: [fila] },
    ultimaTarea: { materia: 'Matemática', temas: ['Fracciones'], codigo: 'ABC234', hasta: null, desde: null, alumnos: [{ nombre: 'Beto' }] },
  }
  const elemento = (datos: unknown) => <EstaSemana lectura={{ datos, fallo: false, leer: async () => {} } as unknown as LecturaDeLaSemana} />

  it.each([
    ['«Recordarles» del curso', deCurso],
    ['el recordatorio de «nadie practicó»', nadie],
  ])('%s: mismo HTML con y sin window, y no se puede tocar sin el dominio', (_, datos) => {
    const conWindow = renderToString(elemento(datos))
    vi.stubGlobal('window', undefined)
    const sinWindow = renderToString(elemento(datos))
    vi.unstubAllGlobals()
    expect(conWindow).toBe(sinWindow)
    expect(conWindow).not.toContain(encodeURIComponent(window.location.origin))
    const caja = document.createElement('div')
    caja.innerHTML = conWindow
    for (const enlace of caja.querySelectorAll('a[href^="https://wa.me/"]')) expect(enlace.closest('.invisible')).toBeTruthy()
    expect(caja.querySelector('a[href^="https://wa.me/"]')).toBeTruthy()
  })

  it.each([
    ['«Recordarles» del curso', deCurso],
    ['el recordatorio de «nadie practicó»', nadie],
  ])('%s: ya montado, el link lleva el dominio y se ve', async (_, datos) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ codigos: [] }))))
    const { container } = render(elemento(datos))
    const enlace = () => container.querySelector('a[href^="https://wa.me/"]')!
    await waitFor(() => expect(enlace().closest('.invisible')).toBeNull())
    expect(decodeURIComponent(enlace().getAttribute('href')!)).toContain(`${window.location.origin}/aula/ABC234`)
  })
})
