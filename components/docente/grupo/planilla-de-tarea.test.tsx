// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { MENSAJES_WHATSAPP, NOTA_PARCIAL, OTRO_INTENTO, PAGINA_DEL_GRUPO, vocabularioDe } from '@/lib/textos'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/1',
  useSearchParams: () => new URLSearchParams(consulta),
}))
let consulta = ''
let buscandoPedido = false
let soloSiHayPedido: boolean | undefined
vi.mock('./en-vivo', () => ({ EnVivo: (p: { buscandoAlumno?: boolean; soloSiHayAlguien?: boolean }) => { soloSiHayPedido = p.soloSiHayAlguien; buscandoPedido = Boolean(p.buscandoAlumno); return <span data-en-vivo-doble="" /> } }))

afterEach(() => {
  buscandoPedido = false
  consulta = ''
  cleanup()
  vi.unstubAllGlobals()
})

describe('PlanillaDeTarea · «Contarle cómo le fue» (BM2b)', () => {
  it('abre el diálogo editable con la nota y el nombre de la tarea, sin abrir WhatsApp', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            tarea: { id: 5, titulo: 'Matemática · tarea del 10/12', materia: 'Matemática' },
            alumnos: [
              { memberId: 1, userId: 'u1', nombre: 'Lucía Pérez', verificado: true, intentos: 1, mejor: 5, promedio: 5, ultimo: '2026-12-10T12:00:00.000Z' },
            ],
          }),
          { status: 200 },
        ),
      ),
    )
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Matemática · tarea del 10/12" mensaje={{ tarea: 'Matemática · tarea del 10/12', hasta: null, link: 'https://x/aula/ABC' }} />)
    const boton = await screen.findByRole('button', { name: new RegExp(MENSAJES_WHATSAPP.botones.contarComoLeFue) })
    expect(document.querySelector('a[href*="wa.me"]')).toBeNull()
    await userEvent.setup().click(boton)
    const campo = screen.getByLabelText(MENSAJES_WHATSAPP.dialogo.mensaje) as HTMLTextAreaElement
    expect(campo.value).toContain('hiciste la tarea «Matemática · tarea del 10/12»')
    expect(campo.value).not.toContain('acertaste')
    expect(campo.value).toContain('Hola Lucía')
  })
})

describe('PlanillaDeTarea · EQB8.1 · el mensaje nombra lo flojo', () => {
  const planilla = (alumno: Record<string, unknown>) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'Matemática · tarea del 10/12', materia: 'Matemática' }, alumnos: [{ memberId: 1, userId: 'u1', nombre: 'Lucía Pérez', verificado: true, intentos: 1, mejor: 5, promedio: 5, ultimo: '2026-12-10T12:00:00.000Z', ...alumno }] }), { status: 200 })))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Matemática · tarea del 10/12" mensaje={{ tarea: 'Matemática · tarea del 10/12', hasta: null, link: 'https://x/aula/ABC' }} />)
  }
  const abrir = async () => {
    await userEvent.setup().click(await screen.findByRole('button', { name: new RegExp(MENSAJES_WHATSAPP.botones.contarComoLeFue) }))
    return (screen.getByLabelText(MENSAJES_WHATSAPP.dialogo.mensaje) as HTMLTextAreaElement).value
  }

  it('un alumno flojo recibe un mensaje que nombra el tema y no dice «seguí así»', async () => {
    planilla({ mejor: 7, temasFlojos: ['Fracciones'] })
    const texto = await abrir()
    expect(texto).toContain('Fracciones')
    expect(texto).not.toContain('seguí así')
  })

  it('sin temas (ruta vieja o preguntas sin tema), el mensaje queda como antes', async () => {
    planilla({ mejor: 7 })
    const texto = await abrir()
    expect(texto).toContain('hiciste la tarea «Matemática · tarea del 10/12»: tu mejor nota fue 7,0 de 10.')
    // EQH5: por debajo de 8 no se felicita.
    expect(texto).toContain('Seguimos practicando.')
  })
})

describe('PlanillaDeTarea · LS95b · sesión vencida', () => {
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" mensaje={{ tarea: 'Tarea', hasta: null, link: 'https://x/aula/ABC' }} />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" mensaje={{ tarea: 'Tarea', hasta: null, link: 'https://x/aula/ABC' }} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
  })
})

describe('PlanillaDeTarea · CI4 · menú «…» por fila', () => {
  it('cada fila trae su menú; el nombre-enlace queda y el CSV no cambia de columnas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            tarea: { id: 5, titulo: 'T', materia: 'Historia' },
            alumnos: [
              { memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null },
              { memberId: 2, userId: 'u2', nombre: 'Bruno', verificado: false, intentos: 1, mejor: 8, promedio: 8, ultimo: '2026-12-10T12:00:00.000Z' },
            ],
          }),
          { status: 200 },
        ),
      ),
    )
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" materiaId={9} />)
    const usuario = userEvent.setup()
    await usuario.click(await screen.findByRole('button', { name: 'Más acciones para Bruno' }))
    expect(screen.getByRole('menuitem', { name: 'Armarle una tarea' }).getAttribute('href')).toBe('/teacher?seccion=tareas&armar=1&materia=9&alumno=u2')
    expect(screen.getByRole('link', { name: 'Ver las respuestas de Bruno' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Más acciones para Ana' })).toBeTruthy()
  })

  it('CI6c · la celda del nombre reserva el aire del botón a 390 sin ensanchar la tabla', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'Historia' }, alumnos: [{ memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null }, { memberId: 2, userId: 'u2', nombre: 'Bruno', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null }] }),
          { status: 200 },
        ),
      ),
    )
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" materiaId={9} />)
    const boton = await screen.findByRole('button', { name: 'Más acciones para Ana' })
    const celda = boton.closest('tr')?.querySelector('th')
    expect(celda?.className).toContain('pr-14')
    expect(celda?.className).toContain('xl:pr-3')
    expect(celda?.closest('table')?.className).toContain('xl:min-w-[520px]')
    expect(boton.className).toContain('size-11')
  })
})

describe('PlanillaDeTarea · EQB1.2 · el vacío no contradice a «quién falta»', () => {
  const T = PAGINA_DEL_GRUPO.tareas.planilla
  const responder = (cuerpo: object) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'Historia' }, alumnos: [], ...cuerpo }), { status: 200 })))
  const dibujar = (particular = false) => render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" particular={particular} />)

  it('con invitados que no entraron no dice «no hay alumnos»', async () => {
    responder({ invitados: [{ id: 1, nombre: 'Lucía' }, { id: 2, nombre: 'Tomás' }] })
    dibujar(true)
    expect(await screen.findByText(T.vacioSinEntrar)).toBeTruthy()
    expect(screen.queryByText(T.vacio)).toBeNull()
    expect(screen.queryByText(T.vacioParticular)).toBeNull()
  })

  it('sin nadie: curso dice «en el grupo»; el particular, no', async () => {
    responder({ invitados: [] })
    dibujar(false)
    expect(await screen.findByText(T.vacio)).toBeTruthy()
    cleanup()
    responder({ invitados: [] })
    dibujar(true)
    expect(await screen.findByText(T.vacioParticular)).toBeTruthy()
    expect(T.vacioParticular).not.toMatch(/grupo/i)
  })

  it('sin alumnos adentro no se dice «buscando al alumno que está rindiendo»', async () => {
    responder({ invitados: [{ id: 1, nombre: 'Lucía' }, { id: 2, nombre: 'Tomás' }] })
    dibujar()
    await screen.findByText(T.vacioSinEntrar)
    expect(buscandoPedido).toBe(false)
  })
})

describe('PlanillaDeTarea · EQB2.2 · tarjetas por debajo de sm', () => {
  it('cada alumno es una tarjeta en celular, con nombre, nota y etiquetas; «Recordarle» sale de la fila y va al menú', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            tarea: { id: 5, titulo: 'T', materia: 'Historia' },
            alumnos: [
              { memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null },
              { memberId: 2, userId: 'u2', nombre: 'Bruno', verificado: false, intentos: 1, mejor: 8, promedio: 8, ultimo: '2026-12-10T12:00:00.000Z' },
            ],
          }),
          { status: 200 },
        ),
      ),
    )
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" mensaje={{ tarea: 'T', hasta: null, link: 'https://x/aula/ABC' }} />)
    await screen.findByRole('button', { name: 'Más acciones para Ana' })
    const tabla = document.querySelector('[data-planilla-de-tarea-tabla]')!
    expect(tabla.className).toContain('not-print:max-xl:block')
    expect(tabla.className).not.toMatch(/(^|\s)min-w-\[520px\]/)
    const fila = document.querySelector('[data-fila-de-alumno]')!
    expect(fila.className).toContain('not-print:max-xl:rounded-md')
    expect(fila.getAttribute('role')).toBe('row')
    expect(fila.querySelector('td')!.textContent).toContain(PAGINA_DEL_GRUPO.tareas.planilla.estado.columna)
    expect(fila.querySelectorAll('td')[1].textContent).toContain(PAGINA_DEL_GRUPO.tareas.planilla.intentos)
    expect(document.querySelector('thead')!.className).toContain('not-print:max-xl:hidden')
    expect(screen.getByRole('combobox', { name: PAGINA_DEL_GRUPO.tareas.planilla.ordenarPor }).parentElement!.className).toContain('xl:hidden')
    expect(document.querySelector('[data-recordarle-en-fila]')!.className).toContain('not-print:max-xl:hidden')
    // EQB9.2 · Las acciones son la última celda; la fila mide h-14 desde `sm` y la región no tiene tope de alto.
    const celdas = fila.querySelectorAll('td')
    const ultima = celdas[celdas.length - 1]
    expect(ultima.hasAttribute('data-acciones-de-la-fila')).toBe(true)
    expect(ultima.className).toContain('xl:whitespace-nowrap')
    expect(ultima.className).toContain('xl:text-right')
    expect(ultima.querySelector('[data-acciones-de-fila]')).toBeTruthy()
    expect(ultima.querySelector('[data-recordarle-en-fila]')).toBeTruthy()
    expect(fila.querySelector('th')!.querySelector('[data-acciones-de-fila]')).toBeNull()
    expect(fila.className).toContain('xl:h-14')
    expect(fila.querySelector('th')!.className).toContain('xl:min-w-[14rem]')
    expect(document.querySelector('[data-desplazable]')!.className).not.toMatch(/max-h/)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Más acciones para Ana' }))
    expect(screen.getByRole('menuitem', { name: /^Recordarle/ })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Copiar el mensaje' })).toBeTruthy()
  })
})

describe('PlanillaDeTarea · EQB3.2 · empezó / sin empezar', () => {
  const T = PAGINA_DEL_GRUPO.tareas.planilla
  const base = { verificado: false, mejor: null, promedio: null, ultimo: null, intentos: 0 }
  const alumnos = [
    { ...base, memberId: 1, userId: 'u1', nombre: 'Ana', intentos: 1, mejor: 8, promedio: 8, ultimo: '2026-12-10T12:00:00.000Z', estado: 'hecha' },
    { ...base, memberId: 2, userId: 'u2', nombre: 'Beto', estado: 'empezo', respondidas: 3, total: 5 },
    { ...base, memberId: 3, userId: 'u3', nombre: 'Cora', estado: 'sin_empezar' },
    { ...base, memberId: 4, userId: 'u4', nombre: 'Dani', estado: 'sin_empezar' },
  ]
  const dibujar = (cuerpo: object = { alumnos }) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'Historia' }, ...cuerpo }), { status: 200 })))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" />)
  }

  it('cada fila dice «Hecha», «Empezó (3 de 5)» o «Sin empezar»', async () => {
    dibujar()
    await screen.findByText('Beto')
    const estados = Array.from(document.querySelectorAll('[data-estado-de-alumno]')).map((c) => c.textContent?.replace(T.estado.columna, '').trim())
    expect(estados).toEqual([T.estado.hecha, 'Empezó (3 de 5)', T.estado.sinEmpezar, T.estado.sinEmpezar])
  })

  it('los chips traen su cuenta y el título dice cuántos empezaron y cuántos no la abrieron', async () => {
    dibujar()
    expect(await screen.findByRole('button', { name: T.filtros.empezaron(1) })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.filtros.sinEmpezar(2) })).toBeTruthy()
    expect(screen.getByText('Quién falta (3): 1 empezó y 2 no la abrieron.')).toBeTruthy()
  })

  it('«Sin empezar» filtra la lista', async () => {
    // El estado vive en la URL: acá se simula con un `useSearchParams` que ya trae el filtro.
    vi.doMock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => '/x', useSearchParams: () => new URLSearchParams('t-filtro=sinEmpezar') }))
    vi.resetModules()
    const { PlanillaDeTarea: Otra } = await import('./planilla-de-tarea')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: null }, alumnos }), { status: 200 })))
    render(<Otra grupoId={1} tareaId={5} titulo="T" />)
    await screen.findByText('Cora')
    expect(screen.queryByText('Beto')).toBeNull()
    expect(screen.queryByText('Ana')).toBeNull()
    expect(screen.getByText('Dani')).toBeTruthy()
    vi.doUnmock('next/navigation')
  })

  it('EQB39.2 · los invitados que no entraron cuentan en el total y se dicen aparte', async () => {
    dibujar({ alumnos, invitados: [{ id: 1, nombre: 'Lucía' }] })
    expect(await screen.findByText('Quién falta (4): 1 empezó, 2 no la abrieron y 1 todavía no entró.')).toBeTruthy()
  })

  it('sin «En vivo» (estadoDisponible: false): sin chips nuevos, resumen de siempre y «Hecha» o «—»', async () => {
    dibujar({ alumnos: alumnos.map((a) => ({ ...a, estado: a.intentos > 0 ? 'hecha' : 'sin_empezar' })), estadoDisponible: false })
    await screen.findByText('Beto')
    expect(screen.queryByRole('button', { name: /^Empezaron/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Sin empezar/ })).toBeNull()
    expect(screen.getByText(PAGINA_DEL_GRUPO.tareas.quienFalta(3))).toBeTruthy()
    const estados = Array.from(document.querySelectorAll('[data-estado-de-alumno]')).map((c) => c.textContent?.replace(T.estado.columna, '').trim())
    expect(estados).toEqual([T.estado.hecha, T.estado.noSeSabe, T.estado.noSeSabe, T.estado.noSeSabe])
  })

  it('sin el dato de la ruta (ruta vieja) se deduce de los intentos', async () => {
    dibujar({ alumnos: [{ ...base, memberId: 1, userId: 'u1', nombre: 'Ana' }, { ...base, memberId: 2, userId: 'u2', nombre: 'Bruno' }] })
    expect(await screen.findByText(T.filtros.sinEmpezar(2))).toBeTruthy()
  })
})

describe('PlanillaDeTarea · EQB6.3b · H06 · título, «Saltar la lista»', () => {
  const respuesta = () =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            tarea: { id: 5, titulo: 'Tarea', materia: 'Matemática' },
            alumnos: [{ memberId: 1, userId: 'u1', nombre: 'Lucía Pérez', verificado: false, intentos: 1, mejor: 7, promedio: 7, ultimo: '2026-12-10T12:00:00.000Z' }],
          }),
          { status: 200 },
        ),
      ),
    )

  it('el h3 lleva el id que recibe', async () => {
    respuesta()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" idTitulo="titulo-x" />)
    const titulo = await screen.findByRole('heading', { name: PAGINA_DEL_GRUPO.tareas.planilla.titulo('Tarea') })
    expect(titulo.id).toBe('titulo-x')
  })

  it('«Saltar la lista» deja el foco en el contenedor de lo que sigue, que se anuncia por su título', async () => {
    respuesta()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" />)
    const enlace = await screen.findByRole('link', { name: PAGINA_DEL_GRUPO.tareas.planilla.saltarLaLista })
    await userEvent.setup().click(enlace)
    const fin = document.getElementById(enlace.getAttribute('href')!.slice(1)) as HTMLElement
    expect(document.activeElement).toBe(fin)
    expect(fin.getAttribute('role')).toBe('group')
    expect(fin.getAttribute('aria-labelledby')).toBe('mas-erradas-5')
    expect(fin.compareDocumentPosition(document.querySelector('table')!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
  })
})

describe('PlanillaDeTarea · EQB14.1', () => {
  const base = { verificado: false, mejor: null, promedio: null, ultimo: null, intentos: 0 }
  const alumnos = [{ ...base, memberId: 1, userId: 'u1', nombre: 'Ana' }, { ...base, memberId: 2, userId: 'u2', nombre: 'Bruno' }]
  const dibujar = async (abreEl?: string) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'Historia' }, alumnos }), { status: 200 })))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" abreEl={abreEl} mensaje={{ tarea: 'T', hasta: null, link: 'https://x/aula/ABC' }} />)
    await screen.findByRole('rowheader', { name: /Ana/ })
  }

  it('N1 · por debajo de sm el nombre no se apila sobre el «…» de la fila', async () => {
    await dibujar()
    const celda = document.querySelector('[data-fila-de-alumno] th')!
    expect(celda.className).toContain('not-print:max-xl:z-auto')
    expect(celda.className).toContain('not-print:max-xl:bg-transparent')
    expect(celda.className).toContain('not-print:max-xl:static')
  })

  it('N6 · desde sm «Recordarle» y «Copiar el mensaje» van en una línea, con «Copiar» como ícono de 44 px', async () => {
    await dibujar()
    const enFila = document.querySelector('[data-recordarle-en-fila]')!
    expect(enFila.className).toContain('xl:[&>span]:flex-nowrap')
    const copiar = screen.getByRole('button', { name: MENSAJES_WHATSAPP.botones.de(MENSAJES_WHATSAPP.botones.copiar, 'Ana') })
    expect(copiar.className).toContain('size-11')
    expect(copiar.textContent).toBe('')
  })

  it('N4 · programada: dice cuándo abre, sin «Quién falta» ni «Recordarle» (tampoco en el menú)', async () => {
    await dibujar('25/12')
    const aviso = screen.getByText(PAGINA_DEL_GRUPO.tareas.planilla.programadaSinAbrir('25/12'))
    expect(aviso.className).toContain('bg-superficie-suave')
    expect(document.querySelector('[data-faltan-resumen]')).toBeNull()
    expect(document.querySelector('[data-recordarle-en-fila]')).toBeNull()
  })

  it('EQB18.3 · programada: la lista queda, sin «…» por fila ni «Ordenar por»', async () => {
    await dibujar('25/12')
    expect(screen.queryByRole('button', { name: 'Más acciones para Ana' })).toBeNull()
    expect(screen.queryByRole('combobox', { name: PAGINA_DEL_GRUPO.tareas.planilla.ordenarPor })).toBeNull()
    expect(document.querySelector('[data-acciones-de-la-fila]')).toBeNull()
    expect(screen.queryByRole('columnheader', { name: PAGINA_DEL_GRUPO.tareas.planilla.accionesColumna })).toBeNull()
  })

  it('EQB18.3 · abierta: con «…» y «Ordenar por»', async () => {
    await dibujar()
    expect(screen.getByRole('button', { name: 'Más acciones para Ana' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: PAGINA_DEL_GRUPO.tareas.planilla.ordenarPor })).toBeTruthy()
  })

  it('EQB17.4 · programada: sin «En vivo» ni filtros', async () => {
    await dibujar('25/12')
    expect(document.querySelector('[data-en-vivo-doble]')).toBeNull()
    expect(screen.queryByRole('group', { name: PAGINA_DEL_GRUPO.planilla.filtros.etiqueta })).toBeNull()
  })

  it('EQB17.4 · la tabla no se llama igual que la planilla (axe: landmark-unique)', async () => {
    await dibujar()
    expect(screen.getByRole('region', { name: PAGINA_DEL_GRUPO.tareas.planilla.tabla('T') })).toBeTruthy()
    expect(screen.queryByRole('region', { name: PAGINA_DEL_GRUPO.tareas.planilla.titulo('T') })).toBeNull()
  })

  it('N4 · abierta: sin el aviso, con «Quién falta» y «Recordarle»', async () => {
    await dibujar()
    expect(document.querySelector('[data-en-vivo-doble]')).toBeTruthy()
    expect(screen.getByRole('group', { name: PAGINA_DEL_GRUPO.planilla.filtros.etiqueta })).toBeTruthy()
    expect(screen.queryByText(/Desde ese día/)).toBeNull()
    expect(document.querySelector('[data-faltan-resumen]')).toBeTruthy()
    expect(document.querySelector('[data-recordarle-en-fila]')).toBeTruthy()
  })
})

describe('PlanillaDeTarea · EQB18.3b', () => {
  const responder = (alumnos: unknown[]) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'M' }, alumnos }), { status: 200 })))

  it('curso, sin alumnos: «en el curso»', async () => {
    responder([])
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" vocabulario={vocabularioDe('curso')} />)
    expect(await screen.findByText('Todavía no hay alumnos en el curso.')).toBeTruthy()
  })

  it('el lugar del «…» se reserva solo cuando la tarea ya abrió', async () => {
    const ana = { memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null }
    const bruno = { ...ana, memberId: 2, userId: 'u2', nombre: 'Bruno' }
    responder([ana, bruno])
    const { unmount } = render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" abreEl="25/12" />)
    expect((await screen.findByRole('rowheader', { name: /Ana/ })).className).not.toContain('pr-14')
    unmount()
    responder([ana, bruno])
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" />)
    expect((await screen.findByRole('rowheader', { name: /Ana/ })).className).toContain('pr-14')
  })
})

describe('PlanillaDeTarea · EQB30.2 · sin destinatarios', () => {
  const responder = (cuerpo: object) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [], invitados: [], ...cuerpo }), { status: 200 })))

  it.each([
    ['en curso', 'Todavía no hay alumnos en este curso.'],
    ['particular', 'Todavía no hay alumnos.'],
  ])('%s: solo el texto, sin «Descargar» ni «En vivo»', async (_, texto) => {
    responder({})
    const { container } = render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" sinDestinatarios={texto} />)
    expect(await screen.findByText(texto)).toBeTruthy()
    expect(screen.queryByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.descargar })).toBeNull()
    expect(container.querySelector('[data-en-vivo-doble]')).toBeNull()
  })

  it('con invitados sin entrar hay destinatarios: queda «Descargar» y «En vivo»', async () => {
    responder({ invitados: [{ id: 1, nombre: 'Lucía' }, { id: 2, nombre: 'Tomás' }] })
    const { container } = render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" sinDestinatarios="nadie" />)
    expect(await screen.findByText(PAGINA_DEL_GRUPO.tareas.planilla.vacioSinEntrar)).toBeTruthy()
    expect(screen.queryByText('nadie')).toBeNull()
    expect(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.descargar })).toBeTruthy()
    expect(container.querySelector('[data-en-vivo-doble]')).toBeTruthy()
  })
})

describe('PlanillaDeTarea · EQB31.2 · la tabla dice a quiénes no lista', () => {
  const alumnos = [{ memberId: 1, userId: 'u1', nombre: 'Carla', verificado: true, intentos: 0, mejor: null, promedio: null, ultimo: null }]
  const responder = (invitados: { id: number; nombre: string }[]) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos, invitados }), { status: 200 })))

  it.each([
    [2, 'La tabla no lista a los 2 invitados que todavía no entraron.'],
    [1, 'La tabla no lista a 1 invitado que todavía no entró.'],
  ])('con %i sin entrar lo dice', async (n, texto) => {
    responder([{ id: 1, nombre: 'Ana' }, { id: 2, nombre: 'Bruno' }].slice(0, n))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" />)
    expect(await screen.findByText(texto)).toBeTruthy()
  })

  it('sin invitados no agrega nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [...alumnos, { ...alumnos[0], memberId: 2, userId: 'u2', nombre: 'Dani' }], invitados: [] }), { status: 200 })))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Tarea" />)
    await screen.findByRole('table')
    expect(screen.queryByText(/La tabla no lista/)).toBeNull()
  })
})

describe('PlanillaDeTarea · EQB36.1b · entregada sin nada calificado', () => {
  it('donde va la nota dice «Falta corregir»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'M' }, alumnos: [{ memberId: 1, userId: 'u1', nombre: 'Lucía Pérez', verificado: true, intentos: 1, mejor: null, promedio: null, ultimo: '2026-12-10T12:00:00.000Z' }] }), { status: 200 })))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" />)
    const enlace = await screen.findByRole('link', { name: 'Falta corregir: ir a las respuestas de Lucía Pérez' })
    expect(enlace.textContent).toBe('Falta corregir')
    expect(enlace.getAttribute('href')).toBe('/teacher/correcciones?alumno=u1&tarea=5')
  })
})

describe('PlanillaDeTarea · EQC8.2 · la cuenta de la fila', () => {
  it('«faltan» no cuenta a quien entró después del vencimiento, y lo dice en su fila', async () => {
    const fila = (memberId: number, nombre: string, extra = {}) => ({ memberId, userId: `u${memberId}`, nombre, verificado: true, intentos: 0, mejor: null, promedio: null, ultimo: null, estado: 'sin_empezar', ...extra })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [fila(1, 'Ana'), fila(2, 'Beto'), fila(3, 'Caro', { entroDespues: true })] }))))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Fracciones" cerrada />)
    await screen.findByText('Caro')
    const resumen = document.querySelector('[data-faltan-resumen]')!.textContent
    expect(resumen).toContain(PAGINA_DEL_GRUPO.tareas.planilla.faltanResumen(2, 0, 2))
    // EQC10.4 · Las dos frases, separadas por un punto y sin puntos dobles.
    expect(resumen).toBe('Quién falta (2): 2 no la abrieron. 1 entró después del vencimiento.')
    expect(screen.getByRole('rowheader', { name: /Caro/ }).textContent).toContain(PAGINA_DEL_GRUPO.tareas.entroDespues)
  })
})

describe('PlanillaDeTarea · EQC8.2 · resumen con sumados tarde', () => {
  it.each([
    [[{ nombre: 'Camila', entroDespues: true }], true, '2 se sumaron después del vencimiento.'],
    [[{ nombre: 'Camila', entroDespues: true }], false, '1 se sumó después del vencimiento.'],
  ])('mixto o solo sumados: «se sumaron»', async (invitados, conMiembro, frase) => {
    const fila = (memberId: number, nombre: string, extra = {}) => ({ memberId, userId: `u${memberId}`, nombre, verificado: true, intentos: 0, mejor: null, promedio: null, ultimo: null, estado: 'sin_empezar', ...extra })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [fila(1, 'Ana'), fila(3, 'Caro', conMiembro ? { entroDespues: true } : {})], invitados }))))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Fracciones" cerrada />)
    await screen.findByText('Caro')
    expect(document.querySelector('[data-faltan-resumen]')!.textContent).toContain(frase)
  })
})

describe('PlanillaDeTarea · EQC10.4 · sin «En vivo»', () => {
  it('«Quién falta (1).» se separa de la frase de los que entraron tarde', async () => {
    const fila = (memberId: number, nombre: string, extra = {}) => ({ memberId, userId: `u${memberId}`, nombre, verificado: true, intentos: 0, mejor: null, promedio: null, ultimo: null, ...extra })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [fila(1, 'Ana'), fila(3, 'Caro', { entroDespues: true })], estadoDisponible: false }))))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Fracciones" cerrada />)
    await screen.findByText('Caro')
    expect(document.querySelector('[data-faltan-resumen]')!.textContent).toBe('Quién falta (1). 1 entró después del vencimiento.')
  })
})

describe('PlanillaDeTarea · EQC15.2 · de un diagnóstico, sin nota ni promedio', () => {
  const alumno = { memberId: 1, userId: 'u1', nombre: 'Lucía Pérez', verificado: false, intentos: 1, mejor: 5, promedio: 5, ultimo: '2026-12-10T12:00:00.000Z' }
  const planilla = (extra: Record<string, unknown> = {}) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'Diagnóstico', materia: 'Matemática' }, alumnos: [{ ...alumno, ...extra }] }), { status: 200 })))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="Diagnóstico" esDiagnostico mensaje={{ tarea: 'Diagnóstico', hasta: null, link: 'https://x/aula/ABC' }} />)
  }
  const T = PAGINA_DEL_GRUPO.tareas.planilla

  it('no hay columna, orden ni filtro de nota; quién la hizo y cuántas veces siguen', async () => {
    planilla()
    const tabla = await screen.findByRole('table')
    expect(tabla.textContent).not.toContain(T.nota)
    expect(tabla.textContent).not.toContain('5,0')
    expect(tabla.textContent).toContain('Hecha')
    expect(tabla.textContent).toContain(T.intentos)
    expect(screen.queryByRole('button', { name: /Debajo de/ })).toBeNull()
    expect([...document.querySelectorAll('option')].some((o) => o.textContent!.startsWith(T.nota))).toBe(false)
  })

  it('el mensaje para el alumno no lleva nota', async () => {
    planilla({ mejor: 7 })
    await userEvent.setup().click(await screen.findByRole('button', { name: new RegExp(MENSAJES_WHATSAPP.botones.contarComoLeFue) }))
    const texto = (screen.getByLabelText(MENSAJES_WHATSAPP.dialogo.mensaje) as HTMLTextAreaElement).value
    expect(texto).toContain('hiciste la tarea')
    expect(texto).not.toContain('nota')
  })

  it('lo que falta corregir se sigue viendo, con su enlace', async () => {
    planilla({ mejor: null, promedio: null, porCorregir: 2 })
    expect(await screen.findByRole('link', { name: /ir a las respuestas de Lucía Pérez/ })).toBeTruthy()
  })

  it('el CSV sale sin nota ni promedio', async () => {
    let csv: Blob | null = null
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => ((csv = b), 'blob:x'), revokeObjectURL: () => {} }))
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    planilla()
    await userEvent.setup().click(await screen.findByRole('button', { name: T.descargar }))
    const texto = await csv!.text()
    expect(texto).toContain('Alumno')
    expect(texto).toContain('Lucía Pérez')
    expect(texto).not.toMatch(/nota|Promedio|5,0/i)
    clic.mockRestore()
  })
})

describe('EQD6.1 · una tarea cerrada', () => {
  const alumnos = [
    { memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 1, mejor: 6, promedio: 6, ultimo: '2026-12-10T12:00:00.000Z', porCorregir: 1, estado: 'hecha' },
    { memberId: 2, userId: 'u2', nombre: 'Bruno', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null, estado: 'sin_empezar' },
    { memberId: 3, userId: 'u3', nombre: 'Carla', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null, estado: 'sin_empezar', entroDespues: true },
  ]
  const R = PAGINA_DEL_GRUPO.tareas.planilla.resumenCerrada
  const E = PAGINA_DEL_GRUPO.tareas.planilla.estado
  const responderTarea = () =>
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      new Response(JSON.stringify(String(url).includes('/preguntas')
        ? { preguntas: [{ indice: 0, consigna: 'x', tema: null, erraron: 3, de: 4, correcta: 'A) y', clave: '7:0' }], repaso: { materiaId: 9 } }
        : { tarea: { id: 5, titulo: 'T', materia: 'M' }, alumnos }), { status: 200 })))
  const fila = (nombre: string) => [...document.querySelectorAll('[data-fila-de-alumno]')].find((f) => f.textContent?.includes(nombre))!

  it('arriba dice cómo terminó, con el acceso a corregir y al repaso', async () => {
    responderTarea()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada />)
    const resumen = await screen.findByRole('list', { name: R.titulo })
    expect(resumen.textContent).toContain(PAGINA_DEL_GRUPO.tareas.entregaronDe(1, 2))
    // Los que faltan se dicen una sola vez, en «Quién falta».
    expect(resumen.textContent).not.toContain('no entreg')
    expect(resumen.textContent).toContain(NOTA_PARCIAL.porCorregir(1))
    expect(screen.getByRole('link', { name: R.corregir(1) }).getAttribute('href')).toBe('/teacher/correcciones?alumno=u1&tarea=5')
    expect(await screen.findByText(R.erradas(1))).toBeTruthy()
    expect(screen.getByRole('link', { name: R.repaso }).getAttribute('href')).toContain('grupo=1')
  })

  it('quien no entregó figura «No entregó»; quien llegó después, no; y no se ofrece filtrar por «Sin empezar»', async () => {
    responderTarea()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada />)
    await screen.findByRole('list', { name: R.titulo })
    expect(fila('Bruno').querySelector('[data-estado-de-alumno]')!.textContent).toContain(E.noEntrego)
    expect(fila('Carla').querySelector('[data-estado-de-alumno]')!.textContent).not.toContain(E.noEntrego)
    expect(screen.queryByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.filtros.sinEmpezar(2) })).toBeNull()
  })

  it('«En vivo» de una cerrada solo aparece si alguien está rindiendo', async () => {
    responderTarea()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada />)
    await screen.findByRole('list', { name: R.titulo })
    expect(soloSiHayPedido).toBe(true)
  })

  it('abierta: ni resumen ni «No entregó»', async () => {
    responderTarea()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" />)
    await screen.findByRole('button', { name: 'Más acciones para Bruno' })
    expect(screen.queryByRole('list', { name: R.titulo })).toBeNull()
    expect(fila('Bruno').querySelector('[data-estado-de-alumno]')!.textContent).toContain(E.sinEmpezar)
  })

  it('en la tableta el menú de la fila sigue arriba de la tarjeta', async () => {
    responderTarea()
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" />)
    await screen.findByRole('button', { name: 'Más acciones para Bruno' })
    expect(document.querySelector('[data-acciones-de-fila]')!.className).toContain('xl:static')
    expect(document.querySelector('[data-acciones-de-fila]')!.className).not.toMatch(/(^|\s)sm:static/)
  })
})

describe('EQD6.1 (revisión)', () => {
  const R = PAGINA_DEL_GRUPO.tareas.planilla.resumenCerrada
  const E = PAGINA_DEL_GRUPO.tareas.planilla.estado
  const uno = { memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null }
  const responder = (alumnos: unknown[], extra: Record<string, unknown> = {}) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      new Response(JSON.stringify(String(url).includes('/preguntas') ? { preguntas: [], repaso: null, porLaMitad: 0, ...extra } : { tarea: { id: 5, titulo: 'T', materia: 'M' }, alumnos }), { status: 200 })))
  const estadoDe = () => document.querySelector('[data-fila-de-alumno] [data-estado-de-alumno]')!.textContent

  it('cerrada con «Sin empezar» guardado en la URL: se ve y se baja todo', async () => {
    responder([{ ...uno, estado: 'sin_empezar' }, { ...uno, memberId: 2, userId: 'u2', nombre: 'Bruno', intentos: 1, mejor: 8, estado: 'hecha' }])
    consulta = 't-filtro=sinEmpezar'
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada />)
    await screen.findByRole('button', { name: 'Más acciones para Bruno' })
    expect(document.querySelectorAll('[data-fila-de-alumno]')).toHaveLength(2)
  })

  it('diagnóstico recién cerrado: a quien lo empezó todavía no se le dice «No entregó»', async () => {
    responder([{ ...uno, estado: 'empezo', respondidas: 2, total: 5 }])
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada esDiagnostico aunEntrega />)
    await screen.findByRole('button', { name: 'Más acciones para Ana' })
    expect(estadoDe()).toContain(E.empezo(2, 5))
    expect(estadoDe()).not.toContain('No entregó')
  })

  it('pasado el margen, sí', async () => {
    responder([{ ...uno, estado: 'empezo' }])
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada esDiagnostico />)
    await screen.findByRole('button', { name: 'Más acciones para Ana' })
    expect(estadoDe()).toContain(E.noEntregoEmpezada)
  })

  it('«Corregirlas» de varios alumnos abre Correcciones en esa tarea', async () => {
    responder([{ ...uno, intentos: 1, porCorregir: 1, estado: 'hecha' }, { ...uno, memberId: 2, userId: 'u2', nombre: 'Bruno', intentos: 1, porCorregir: 1, estado: 'hecha' }])
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada />)
    expect((await screen.findByRole('link', { name: R.corregir(2) })).getAttribute('href')).toBe('/teacher/correcciones?tarea=5')
  })

  it('las muy erradas salen de la cuenta del servidor, no de la lista cortada', async () => {
    responder([{ ...uno, intentos: 1, estado: 'hecha' }], { porLaMitad: 8, preguntas: [{ indice: 0, consigna: 'x', tema: null, erraron: 3, de: 4, correcta: 'y' }] })
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada />)
    expect(await screen.findByText(R.erradas(8))).toBeTruthy()
  })

  it('sin ningún dato no queda el recuadro', async () => {
    responder([{ ...uno, entroDespues: true, estado: 'sin_empezar' }])
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada />)
    await screen.findByRole('button', { name: 'Más acciones para Ana' })
    expect(document.querySelector('[data-resumen-de-cerrada]')).toBeNull()
  })

  it('en papel sale la tabla: las tarjetas no valen al imprimir y «Ordenar por» no se imprime', async () => {
    responder([uno, { ...uno, memberId: 2, userId: 'u2', nombre: 'Bruno' }])
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" />)
    await screen.findByRole('button', { name: 'Más acciones para Ana' })
    expect(screen.getByRole('combobox', { name: PAGINA_DEL_GRUPO.tareas.planilla.ordenarPor }).parentElement!.className).toContain('print:hidden')
    const clases = [...document.querySelectorAll('[data-planilla-de-tarea-tabla], [data-planilla-de-tarea-tabla] *')].flatMap((e) => (e.getAttribute('class') ?? '').split(' '))
    expect(clases.filter((c) => c.startsWith('max-xl:'))).toEqual([])
  })
})

describe('EQD6.1 (QA) · «Quién hizo» en A4 vertical y a 768', () => {
  const uno = { memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 1, mejor: 7, promedio: 7, ultimo: null }
  const dibujarla = async () => {
    const alumnos = [{ ...uno, porCorregir: 1 }, { ...uno, memberId: 2, userId: 'u2', nombre: 'Bruno' }]
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'M' }, alumnos }), { status: 200 })))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" />)
    await screen.findByRole('button', { name: 'Más acciones para Ana' })
    return document.querySelector('[data-planilla-de-tarea-tabla]')!
  }

  it('sin ancho mínimo ni recorte, sin la columna de acciones; el corte en cualquier letra es solo de los datos', async () => {
    const tabla = await dibujarla()
    expect(tabla.className).toContain('print:min-w-0')
    expect(tabla.className).toContain('print:[&_tbody_*]:[overflow-wrap:anywhere]')
    expect(tabla.className).not.toContain('print:[&_*]:[overflow-wrap:anywhere]')
    expect([...tabla.querySelectorAll('[class]')].flatMap((e) => e.getAttribute('class')!.split(' ')).filter((c) => c.startsWith('print:min-w-['))).toEqual([])
    expect(tabla.querySelector('thead th:last-child')!.className).toContain('print:hidden')
    expect(tabla.querySelector('[data-acciones-de-la-fila]')!.className).toContain('print:hidden')
    expect(tabla.closest('[data-desplazable]')!.className).toContain('print:overflow-visible')
  })

  it('el encabezado en papel es el nombre de la columna como texto, sin el botón ni la flecha', async () => {
    const tabla = await dibujarla()
    const th = tabla.querySelector('thead th[aria-sort]')!
    expect(th.getAttribute('data-etiqueta')).toBeTruthy()
    expect(th.className).toContain('print:before:content-[attr(data-etiqueta)]')
    expect(th.querySelector('button')!.className).toContain('print:hidden')
  })

  it('cada dato con algo más abajo queda junto, en la columna del valor', async () => {
    const tabla = await dibujarla()
    const enlace = [...tabla.querySelectorAll('tbody a')].find((a) => /por corregir/.test(a.textContent ?? ''))!
    expect(enlace.parentElement!.tagName).toBe('DIV')
    expect(enlace.closest('td')!.children).toHaveLength(2)
  })
})

describe('PlanillaDeTarea · EQE6.1 · quien tiene su propio plazo en una tarea cerrada', () => {
  it('no figura «No entregó», dice hasta cuándo, se le puede recordar y se le puede quitar', async () => {
    const pedidos: { url: string; init?: RequestInit }[] = []
    const fila = { memberId: 1, verificado: true, intentos: 0, mejor: null, promedio: null, ultimo: null, estado: 'sin_empezar' }
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      pedidos.push({ url: String(url), init })
      return Response.json({ vencida: true, alumnos: [{ ...fila, userId: 'u1', nombre: 'Ana', plazoPropio: '2099-12-31T02:59:00.000Z' }, { ...fila, memberId: 2, userId: 'u2', nombre: 'Beto', sePuedeDarOtro: true }] })
    }))
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" cerrada mensaje={{ tarea: 'T', hasta: null, link: 'https://x/aula/ABC' }} />)
    const estados = await waitFor(() => {
      const e = [...document.querySelectorAll('[data-estado-de-alumno]')].map((x) => x.textContent ?? '')
      expect(e).toHaveLength(2)
      return e
    })
    expect(estados[0]).toContain('Tiene hasta el 30/12')
    expect(estados[0]).not.toContain(PAGINA_DEL_GRUPO.tareas.planilla.estado.noEntrego)
    expect(estados[1]).toContain(PAGINA_DEL_GRUPO.tareas.planilla.estado.noEntrego)
    expect(document.querySelectorAll('[data-recordarle-en-fila]')).toHaveLength(1)
    const usuario = userEvent.setup()
    await usuario.click(screen.getByRole('button', { name: PAGINA_DEL_GRUPO.tareas.planilla.masAcciones('Ana') }))
    await usuario.click(await screen.findByRole('menuitem', { name: OTRO_INTENTO.quitar }))
    expect(await screen.findByText(OTRO_INTENTO.quitado('Ana'))).toBeTruthy()
    const borrado = pedidos.find((p) => p.init?.method === 'DELETE')!
    expect(borrado.url).toBe('/api/teacher/classrooms/1/assignments/5/otro-intento')
    expect(JSON.parse(String(borrado.init!.body))).toEqual({ userId: 'u1' })
  })
})
