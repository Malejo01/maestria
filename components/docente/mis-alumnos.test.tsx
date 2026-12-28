// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MisAlumnos } from './mis-alumnos'
import { CONFIRMAR, FICHA_ALUMNO, MIS_ALUMNOS, vocabularioDe } from '@/lib/textos'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'
import { dejarPasar } from '@/tests/lib/turnos'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))

/**
 * I5: al crear la primera materia, "Mis alumnos" se vuelve a leer. Antes la
 * tarjeta de hitos decía "2 de 4 pasos" y esta sección seguía con "Primero
 * armá tu materia" hasta recargar la página.
 */
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const sinNada = { alumnos: [], sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 }, materias: [] }
const conMateria = { ...sinNada, materias: [{ id: 1, nombre: 'Matemática', nivel: 'Secundario', grado: '3er Año' }] }

function respuesta(cuerpo: unknown) {
  return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

describe('MisAlumnos — se pone al día con las materias (I5)', () => {
  it('cuando cambia la cantidad de materias, vuelve a leer y deja de pedir que arme una', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(respuesta(sinNada)).mockResolvedValueOnce(respuesta(conMateria))
    vi.stubGlobal('fetch', fetchMock)
    const props = { agregarAbierto: false, onAgregarCambia: () => {}, onArmarTarea: () => {} }

    const { rerender } = render(<MisAlumnos {...props} refrescarCon={0} />)
    expect(await screen.findByText(MIS_ALUMNOS.sinMateria.titulo)).toBeTruthy()

    // El docente crea su primera materia: el panel pasa de 0 a 1.
    rerender(<MisAlumnos {...props} refrescarCon={1} />)
    expect(await screen.findByText(MIS_ALUMNOS.vacio.titulo)).toBeTruthy()
    await waitFor(() => expect(screen.queryByText(MIS_ALUMNOS.sinMateria.titulo)).toBeNull())
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('sin cambios, no vuelve a pedir', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(sinNada))
    vi.stubGlobal('fetch', fetchMock)
    const props = { agregarAbierto: false, onAgregarCambia: () => {}, onArmarTarea: () => {}, refrescarCon: 1 }
    const { rerender } = render(<MisAlumnos {...props} />)
    await screen.findByText(MIS_ALUMNOS.sinMateria.titulo)
    rerender(<MisAlumnos {...props} />)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('MisAlumnos — quitar a los que nunca respondieron (J1)', () => {
  const fila = (userId: string, nombre: string, intentos: number) => ({
    clave: `alumno-${userId}`,
    userId,
    pendiente: null,
    nombre,
    contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }],
    chips: [],
    temaMasFlojo: null,
    ultimaVez: intentos ? '2026-11-18T12:00:00Z' : null,
    intentos,
    tareasEntregadas: 0,
    correctas: 0,
    calificadas: 0,
  })
  const conAlumnos = {
    ...conMateria,
    alumnos: [fila('a', 'Ana Ruiz', 3), fila('b', 'Beto Gómez', 0), fila('c', 'Cami Sosa', 0)],
    quitados: [{ userId: 'q', nombre: 'Quique', materias: [{ id: 1, nombre: 'Matemática' }], quitadoEl: '2026-11-10T12:00:00Z' }],
  }

  it('lista a quiénes antes de confirmar, y manda sólo a ésos', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respuesta(conAlumnos))
      .mockResolvedValueOnce(respuesta({ quitados: 2 }))
      .mockResolvedValue(respuesta(conAlumnos))
    vi.stubGlobal('fetch', fetchMock)
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)

    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.sinRespuestas.boton(2) }))
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo.textContent).toContain('Beto Gómez')
    expect(dialogo.textContent).toContain('Cami Sosa')
    expect(dialogo.textContent).not.toContain('Ana Ruiz')

    fireEvent.click(screen.getByRole('button', { name: MIS_ALUMNOS.sinRespuestas.confirmar(2) }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe('/api/teacher/alumnos/quitar-sin-respuestas')
    expect(JSON.parse(init.body)).toEqual({ userIds: ['b', 'c'] })
  })

  it('los quitados quedan plegados abajo, con "Volver a sumar"', async () => {
    const { fireEvent } = await import('@testing-library/react')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(conAlumnos)))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)

    const plegado = await screen.findByRole('button', { name: MIS_ALUMNOS.quitados.mostrar(1) })
    expect(screen.queryByText('Quique')).toBeNull()
    fireEvent.click(plegado)
    expect(screen.getByText('Quique')).toBeTruthy()
    expect(screen.getByRole('button', { name: MIS_ALUMNOS.quitados.volverAria('Quique') })).toBeTruthy()
  })
})

describe('MisAlumnos — quitar a quien todavía no entró pregunta antes (AG5)', () => {
  const pendiente = {
    clave: 'pendiente-9',
    userId: null,
    pendiente: { invitacionId: 9, codigo: 'ABC123' },
    nombre: 'Lola Pendiente',
    contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }],
    chips: [],
    temaMasFlojo: null,
    ultimaVez: null,
    intentos: 0,
    tareasEntregadas: 0,
    correctas: 0,
    calificadas: 0,
    invitacionId: 9,
    fechaExamen: null,
  }
  const datos = { ...conMateria, alumnos: [pendiente], quitados: [] }

  function simular(borrado: boolean) {
    const f = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'DELETE' ? new Response('{}', { status: borrado ? 200 : 500 }) : respuesta(datos),
    )
    vi.stubGlobal('fetch', f)
    return f
  }
  const borrados = (f: ReturnType<typeof simular>) => f.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'DELETE')

  it('la X pregunta primero y no borra nada', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const f = simular(true)
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.quitar('Lola Pendiente') }))
    expect(await screen.findByText(CONFIRMAR.quitarInvitacion.titulo('Lola Pendiente'))).toBeTruthy()
    expect(borrados(f)).toHaveLength(0)
  })

  it('«No quitar» cierra sin borrar; «Sí, quitarlo» borra una vez', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const f = simular(true)
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.quitar('Lola Pendiente') }))
    fireEvent.click(await screen.findByRole('button', { name: CONFIRMAR.quitarInvitacion.no }))
    await waitFor(() => expect(screen.queryByText(CONFIRMAR.quitarInvitacion.titulo('Lola Pendiente'))).toBeNull())
    expect(borrados(f)).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: MIS_ALUMNOS.quitar('Lola Pendiente') }))
    fireEvent.click(await screen.findByRole('button', { name: CONFIRMAR.quitarInvitacion.si }))
    await waitFor(() => expect(borrados(f)).toHaveLength(1))
    expect(borrados(f)[0][0]).toBe('/api/teacher/alumnos/invitaciones/9')
  })

  it('si no se pudo quitar, lo dice y el diálogo sigue abierto', async () => {
    const { fireEvent } = await import('@testing-library/react')
    simular(false)
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.quitar('Lola Pendiente') }))
    fireEvent.click(await screen.findByRole('button', { name: CONFIRMAR.quitarInvitacion.si }))
    expect((await screen.findByRole('alert')).textContent).toBe(CONFIRMAR.quitarInvitacion.fallo)
  })

  it('LS359 · un doble clic en «Sí, quitarlo» manda un solo DELETE', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const f = simular(true)
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.quitar('Lola Pendiente') }))
    const si = await screen.findByRole('button', { name: CONFIRMAR.quitarInvitacion.si })
    fireEvent.click(si)
    fireEvent.click(si)
    await waitFor(() => expect(borrados(f)).toHaveLength(1))
    await dejarPasar(20)
    expect(borrados(f)).toHaveLength(1)
  })
})

describe('MisAlumnos — particulares, grupos y buscador (AN0)', () => {
  const base = (userId: string, nombre: string, pertenencias: { grupoId: number; grupo: string; materia: string; particular: boolean }[]) => ({
    clave: `alumno-${userId}`,
    userId,
    pendiente: null,
    nombre,
    contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }],
    chips: [],
    temaMasFlojo: null,
    ultimaVez: '2026-11-18T12:00:00Z',
    intentos: 2,
    tareasEntregadas: 0,
    correctas: 0,
    calificadas: 0,
    pertenencias,
  })
  const g3b = { grupoId: 1, grupo: '3.º B', materia: 'Matemática' }
  const g5a = { grupoId: 2, grupo: '5.º A', materia: 'Física' }
  const conGrupos = {
    ...conMateria,
    quitados: [],
    alumnos: [
      base('a', 'Ana Ruiz', [{ ...g3b, particular: false }]),
      base('m', 'Mónica Paz', [{ ...g3b, particular: true }]),
      base('c', 'Cami Sosa', [{ ...g5a, particular: false }]),
      // En un grupo y también particular: una sola vez, con las dos etiquetas.
      base('f', 'Fer Doble', [{ ...g3b, particular: true }, { ...g5a, particular: false }]),
    ],
  }
  const soloParticulares = {
    ...conMateria,
    quitados: [],
    alumnos: [base('m', 'Mónica Paz', [{ ...g3b, particular: true }]), base('n', 'Nico Gil', [{ ...g3b, particular: true }])],
  }
  const props = { agregarAbierto: false, onAgregarCambia: () => {}, onArmarTarea: () => {} }

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    push.mockClear()
  })

  it('con grupos: Todos, Particulares y un chip por grupo; las secciones, particulares primero', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(conGrupos)))
    render(<MisAlumnos {...props} />)
    await screen.findByRole('button', { name: 'Todos' })
    expect(screen.getByRole('button', { name: 'Particulares' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Matemática · 3.º B' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Física · 5.º A' })).toBeTruthy()
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titulos).toEqual(['Particulares', 'Física · 5.º A', 'Matemática · 3.º B'])
    expect(screen.getAllByText('Fer Doble')).toHaveLength(1)
  })

  it('sin grupos no hay filtros ni títulos', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(soloParticulares)))
    render(<MisAlumnos {...props} />)
    await screen.findByText('Nico Gil')
    expect(screen.queryByRole('button', { name: 'Todos' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Particulares' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 2, name: 'Particulares' })).toBeNull()
  })

  it('el filtro se aplica y se recuerda; sin localStorage anda igual', async () => {
    const { fireEvent } = await import('@testing-library/react')
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(conGrupos)))
    const { unmount } = render(<MisAlumnos {...props} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Física · 5.º A' }))
    expect(screen.queryByText('Ana Ruiz')).toBeNull()
    expect(screen.getByText('Cami Sosa')).toBeTruthy()
    expect(screen.getByText('Fer Doble')).toBeTruthy()
    expect(window.localStorage.getItem('maestria:alumnos:filtro')).toBe('grupo:2')
    unmount()

    render(<MisAlumnos {...props} />)
    await screen.findByText('Cami Sosa')
    await waitFor(() => expect(screen.queryByText('Ana Ruiz')).toBeNull())
    cleanup()

    // Storage bloqueado para el filtro (lo demás de la app tiene sus propios try/catch).
    const getItem = Storage.prototype.getItem
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, clave: string) {
      if (clave === 'maestria:alumnos:filtro') throw new Error('bloqueado')
      return getItem.call(this, clave)
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, clave: string, valor: string) {
      if (clave === 'maestria:alumnos:filtro') throw new Error('bloqueado')
      setItem.call(this, clave, valor)
    })
    render(<MisAlumnos {...props} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Particulares' }))
    expect(screen.queryByText('Cami Sosa')).toBeNull()
    expect(screen.getByText('Mónica Paz')).toBeTruthy()
  })

  it('el buscador: sin tildes ni mayúsculas, muestra el grupo, y Enter con un solo resultado abre la ficha', async () => {
    const { fireEvent } = await import('@testing-library/react')
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(conGrupos)))
    render(<MisAlumnos {...props} />)
    const campo = await screen.findByRole('combobox', { name: 'Buscar alumno' })
    fireEvent.change(campo, { target: { value: 'monica' } })
    const opcion = screen.getByRole('option')
    expect(opcion.textContent).toContain('Mónica Paz')
    expect(opcion.textContent).toContain('Particular')
    fireEvent.keyDown(campo, { key: 'Enter' })
    expect(push).toHaveBeenCalledWith('/teacher/alumnos/m')
  })

  it('el buscador busca en todos aunque haya un filtro; flechas y Enter; un toque abre', async () => {
    const { fireEvent } = await import('@testing-library/react')
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(conGrupos)))
    render(<MisAlumnos {...props} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Física · 5.º A' }))
    const campo = screen.getByRole('combobox', { name: 'Buscar alumno' })
    fireEvent.change(campo, { target: { value: 'a' } })
    const opciones = screen.getAllByRole('option')
    expect(opciones.map((o) => o.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Ana Ruiz')]))
    expect(campo.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(campo, { key: 'ArrowDown' })
    expect(campo.getAttribute('aria-activedescendant')).toBe(opciones[0].id)
    expect(opciones[0].getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(campo, { key: 'Enter' })
    expect(push).toHaveBeenCalledTimes(1)
    fireEvent.click(opciones[1])
    expect(push).toHaveBeenCalledTimes(2)
  })

  it('la invitación pendiente se abre en su propia ficha', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const pendiente = {
      ...base('x', 'Lola Pendiente', [{ ...g3b, particular: true }]),
      clave: 'invitacion-9',
      userId: null,
      pendiente: { invitacionId: 9, codigo: 'ABC123' },
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ ...conMateria, quitados: [], alumnos: [pendiente] })))
    render(<MisAlumnos {...props} />)
    const campo = await screen.findByRole('combobox', { name: 'Buscar alumno' })
    fireEvent.change(campo, { target: { value: 'lola' } })
    fireEvent.keyDown(campo, { key: 'Enter' })
    expect(push).toHaveBeenCalledWith('/teacher/alumnos/invitacion/9')
  })
})

describe('MisAlumnos · LS95b · sesión vencida', () => {
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.queryByText(MIS_ALUMNOS.vacio.titulo)).toBeNull()
    expect(screen.queryByText(/Todavía no agregaste/)).toBeNull()
  })
})

describe('MisAlumnos — LS163b: la columna de 72 px no recibe la frase larga', () => {
  const entroSinPracticar = {
    clave: 'alumno-7',
    userId: '7',
    pendiente: null,
    nombre: 'Nico Nuevo',
    contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }],
    chips: [],
    temaMasFlojo: null,
    ultimaVez: null,
    intentos: 0,
    tareasEntregadas: 0,
    correctas: 0,
    calificadas: 0,
    invitacionId: null,
    fechaExamen: null,
  }

  it('a la vista dice «Nunca» y la frase entera queda para lectores de pantalla', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuesta({ ...conMateria, alumnos: [entroSinPracticar], quitados: [] })))
    const { container } = render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    await screen.findByText('Nico Nuevo')
    const celda = container.querySelector('[data-ultima-vez]')!
    expect(celda.querySelector('[aria-hidden="true"]')!.textContent).toBe('Nunca')
    expect(celda.querySelector('.sr-only')!.textContent).toBe(FICHA_ALUMNO.nuncaPractico)
  })
})

describe('MisAlumnos — «Agregar otro alumno» a la vista (CA2)', () => {
  const alumno = {
    clave: 'alumno-a', userId: 'a', pendiente: null, nombre: 'Ana Ruiz', contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }], chips: [], temaMasFlojo: null, ultimaVez: null,
    intentos: 0, tareasEntregadas: 0, correctas: 0, calificadas: 0,
  }

  it('con alumnos en el listado, el botón se ve y abre el alta (el aviso del plan lo da el alta, como siempre)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ ...conMateria, alumnos: [alumno], quitados: [] })))
    const alCambiar = vi.fn()
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={alCambiar} onArmarTarea={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.agregarOtro }))
    expect(alCambiar).toHaveBeenCalledWith(true)
  })

  it('sin materias y sin la 051 no se puede agregar: el botón no se ve', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({ ...sinNada, alumnos: [alumno], quitados: [] })))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    await screen.findByText('Ana Ruiz')
    expect(screen.queryByRole('button', { name: MIS_ALUMNOS.agregarOtro })).toBeNull()
  })

  it('sin alumnos no aparece (está el vacío con su propio botón)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(conMateria)))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    await screen.findByText(MIS_ALUMNOS.vacio.titulo)
    expect(screen.queryByRole('button', { name: MIS_ALUMNOS.agregarOtro })).toBeNull()
  })
})

describe('CE6 · el botón de quitar de cada fila tiene texto y dice a quién', () => {
  it('texto visible «Quitar» y nombre accesible con el alumno (que empieza igual)', () => {
    expect(MIS_ALUMNOS.quitarAlumno.corto).toBe('Quitar')
    expect(MIS_ALUMNOS.quitarAlumno.aria('Bruno')).toContain('Bruno')
    expect(MIS_ALUMNOS.quitarAlumno.aria('Bruno').startsWith(MIS_ALUMNOS.quitarAlumno.corto)).toBe(true)
  })
})

describe('MisAlumnos — CV3: los temas van antes de «Quitar» en el DOM', () => {
  const conChips = {
    clave: 'alumno-9',
    userId: '9',
    pendiente: null,
    nombre: 'Cora Chips',
    contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }],
    chips: [
      { tema: 'Fracciones', estado: 'dominado' },
      { tema: 'Ecuaciones', estado: 'flojo' },
    ],
    temaMasFlojo: 'Ecuaciones',
    ultimaVez: null,
    intentos: 3,
    tareasEntregadas: 0,
    correctas: 4,
    calificadas: 8,
    invitacionId: null,
    fechaExamen: null,
  }

  it('los chips preceden al botón y ningún ancestro común entre los dos reordena con `order-`', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuesta({ ...conMateria, alumnos: [conChips], quitados: [] })))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    await screen.findByText('Cora Chips')
    const chip = screen.getByText('Bien: Fracciones')
    const quitar = screen.getByRole('button', { name: /Cora Chips/ })
    expect(chip.compareDocumentPosition(quitar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (let n: HTMLElement | null = chip; n; n = n.parentElement) {
      if (n.contains(quitar)) {
        // Del ancestro común hacia abajo no puede haber un `order-` en el camino.
        for (const rama of [chip, quitar]) {
          for (let m: HTMLElement | null = rama; m && m !== n; m = m.parentElement) {
            expect(m.className, 'order- en el camino').not.toMatch(/(^|\s)(sm:)?order-/)
          }
        }
        expect(n.className).not.toMatch(/(^|\s)(sm:)?order-/)
        break
      }
    }
  })
})

describe('EQB20.3b · el vocabulario no toca el nombre del alumno', () => {
  it('un alumno apellidado «Grupo» no pasa a llamarse «Curso»', () => {
    const v = vocabularioDe('curso')
    expect(MIS_ALUMNOS.quitarAlumno.aria('Ana Grupo', v)).toBe('Quitar a Ana Grupo de mis cursos')
    expect(MIS_ALUMNOS.quitarAlumno.titulo('Ana Grupo', v)).toBe('¿Quitar a Ana Grupo de tus cursos?')
  })
})

describe('MisAlumnos · EQB18.3, quitar un alumno según la modalidad', () => {
  const uno = {
    clave: 'alumno-7', userId: '7', pendiente: null, nombre: 'Dana Prueba', contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }], chips: [], temaMasFlojo: null, ultimaVez: null,
    intentos: 0, tareasEntregadas: 0, correctas: 0, calificadas: 0, invitacionId: null, fechaExamen: null,
  }
  for (const modalidad of ['particular', 'curso'] as const) {
    it(`${modalidad}: el botón de la fila y la confirmación`, async () => {
      vi.stubGlobal('fetch', vi.fn(async () => respuesta({ ...conMateria, alumnos: [uno], quitados: [] })))
      render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} modalidad={modalidad} />)
      const Q = MIS_ALUMNOS.quitarAlumno
      const esParticular = modalidad === 'particular'
      const boton = await screen.findByRole('button', { name: esParticular ? Q.ariaParticular('Dana Prueba') : 'Quitar a Dana Prueba de mis cursos' })
      expect(boton.getAttribute('title')).toBe(esParticular ? Q.botonParticular : 'Quitar de mis cursos')
      fireEvent.click(boton)
      expect(await screen.findByRole('heading', { name: esParticular ? Q.tituloParticular('Dana Prueba') : '¿Quitar a Dana Prueba de tus cursos?' })).toBeTruthy()
      expect(screen.getByRole('dialog').textContent).not.toMatch(/grupo/i)
      if (!esParticular) expect(screen.getByRole('dialog').textContent).toContain('Última actividad en tus cursos')
    })
  }
})

describe('MisAlumnos · L43 · C554 · el foco al cerrar «Agregar alumno»', () => {
  const alumno = {
    clave: 'alumno-a', userId: 'a', pendiente: null, nombre: 'Ana Ruiz', contexto: 'Matemática',
    materias: [{ id: 1, nombre: 'Matemática' }], chips: [], temaMasFlojo: null, ultimaVez: null,
    intentos: 0, tareasEntregadas: 0, correctas: 0, calificadas: 0,
  }
  function Pantalla({ abiertoDeEntrada = false }: { abiertoDeEntrada?: boolean }) {
    const [abierto, setAbierto] = useState(abiertoDeEntrada)
    return <MisAlumnos agregarAbierto={abierto} onAgregarCambia={setAbierto} onArmarTarea={() => {}} />
  }

  it('abierto desde Hoy (por la URL, sin botón que lo haya abierto): va a «Agregar otro alumno»', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => respuesta({ ...conMateria, alumnos: [alumno], quitados: [] })))
    const usuario = userEvent.setup({ delay: null })
    render(<Pantalla abiertoDeEntrada />)
    await screen.findByRole('dialog')
    await screen.findByText('Ana Ruiz')
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: MIS_ALUMNOS.agregarOtro })))
  })

  it('abierto desde el botón del vacío y cancelado: vuelve a ese botón', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => respuesta(conMateria)))
    const usuario = userEvent.setup({ delay: null })
    render(<Pantalla />)
    const boton = await screen.findByRole('button', { name: MIS_ALUMNOS.agregar })
    await usuario.click(boton)
    await screen.findByRole('dialog')
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })
})
