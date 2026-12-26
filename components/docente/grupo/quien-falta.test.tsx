// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QuienFalta } from './quien-falta'
import type { AlumnoEnTarea } from './planilla-de-tarea'
import { CONTADORES, PAGINA_DEL_GRUPO } from '@/lib/textos'

/** Tanda AF · AF1. «Quién falta» lee la planilla de la tarea al abrirse. Datos ficticios. */
const T = PAGINA_DEL_GRUPO.tareas

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const alumno = (memberId: number, nombre: string, extra: Partial<AlumnoEnTarea> = {}): AlumnoEnTarea => ({
  memberId,
  userId: `u${memberId}`,
  nombre,
  verificado: true,
  intentos: 0,
  mejor: null,
  promedio: null,
  ultimo: null,
  ...extra,
})

function simular(respuesta: () => Response) {
  const fetchMock = vi.fn(async (..._args: unknown[]) => respuesta())
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const ok = (alumnos: AlumnoEnTarea[]) => () => new Response(JSON.stringify({ alumnos }), { status: 200 })

describe('QuienFalta (AF1)', () => {
  it('cerrado no lee nada: sólo muestra «Quién falta (N)»', () => {
    const f = simular(ok([]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} />)
    expect(screen.getByRole('button', { name: T.quienFalta(2) }).getAttribute('aria-expanded')).toBe('false')
    expect(f).not.toHaveBeenCalled()
  })

  it('sin pendientes no hay desplegable: dice que todos la entregaron y no lee nada', () => {
    const f = simular(ok([]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={0} />)
    expect(screen.getByText(T.nadieFalta)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('al abrir lee la planilla de ESA tarea y deja sólo a quienes tienen 0 intentos', async () => {
    const f = simular(
      ok([alumno(1, 'Ana Falta'), alumno(2, 'Beto Hizo', { intentos: 2, mejor: 8 }), alumno(3, 'Cami Falta')]),
    )
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(2) }))

    expect(await screen.findByText(/Ana Falta/)).toBeTruthy()
    expect(screen.getByText(/Cami Falta/)).toBeTruthy()
    expect(screen.queryByText(/Beto Hizo/)).toBeNull()
    expect(f).toHaveBeenCalledTimes(1)
    expect(f.mock.calls[0][0]).toBe('/api/teacher/classrooms/4/assignments/10')
  })

  it('AT6b · ya no repite «Entró con su nombre» en el alumno no verificado', async () => {
    simular(ok([alumno(1, 'Ana Con Cuenta'), alumno(2, 'Beto Invitado', { verificado: false })]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(2) }))
    const beto = (await screen.findByText(/Beto Invitado/)).closest('li')!
    const ana = screen.getByText(/Ana Con Cuenta/).closest('li')!
    expect(beto.textContent).not.toContain(T.sinCuenta)
    expect(ana.textContent).not.toContain(T.sinCuenta)
  })

  it('cerrar y volver a abrir no vuelve a leer', async () => {
    const f = simular(ok([alumno(1, 'Ana Falta')]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} />)
    const boton = screen.getByRole('button', { name: T.quienFalta(1) })
    await userEvent.click(boton)
    await screen.findByText(/Ana Falta/)
    await userEvent.click(boton)
    expect(screen.queryByText(/Ana Falta/)).toBeNull()
    await userEvent.click(boton)
    expect(await screen.findByText(/Ana Falta/)).toBeTruthy()
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('si todos ya tienen intentos, la lista dice «Todos la entregaron.»', async () => {
    simular(ok([alumno(1, 'Beto Hizo', { intentos: 1 })]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(1) }))
    expect(await screen.findByText(T.nadieFalta)).toBeTruthy()
  })

  it('un error del servidor muestra el aviso, no una lista vacía, y deja reintentar', async () => {
    let falla = true
    simular(() => (falla ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ alumnos: [alumno(1, 'Ana Falta')] }))))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} />)
    const boton = screen.getByRole('button', { name: T.quienFalta(1) })
    await userEvent.click(boton)
    expect(await screen.findByText(T.noSePudoQuienFalta)).toBeTruthy()
    expect(screen.queryByText(T.nadieFalta)).toBeNull()
    // Cerrar y abrir de nuevo vuelve a pedir (todavía no hay datos).
    falla = false
    await userEvent.click(boton)
    await userEvent.click(boton)
    expect(await screen.findByText(/Ana Falta/)).toBeTruthy()
  })

  it('mientras lee muestra «Buscando quién falta…»', async () => {
    let soltar: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((res) => (soltar = res))))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(1) }))
    expect(screen.getByText(T.buscandoQuienFalta)).toBeTruthy()
    soltar(new Response(JSON.stringify({ alumnos: [] })))
    await waitFor(() => expect(screen.queryByText(T.buscandoQuienFalta)).toBeNull())
  })
})

describe('QuienFalta (AO7)', () => {
  const recordatorio = { tarea: 'Fracciones', hasta: null, link: 'https://x.example/aula/ABC' }
  it('por alumno, «Recordarle» y un ícono «Copiar» con nombre; arriba, la línea de qué hace WhatsApp; «Entró con su nombre»', async () => {
    simular(ok([alumno(1, 'Ana Falta'), alumno(2, 'Beto Invitado', { verificado: false })]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} recordatorio={recordatorio} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(2) }))
    expect(await screen.findByText(T.avisoWhatsApp(2))).toBeTruthy()
    expect(screen.getByRole('button', { name: T.copiarAria('Ana Falta') })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.copiarAria('Beto Invitado') })).toBeTruthy()
    // AT6b: «Entró con su nombre» ya no se repite en cada fila.
    expect(screen.queryByText(/Entró con su nombre/)).toBeNull()
  })
  it('cerrada: sin «Recordarle» ni «Recordarle a todos», con «Se cerró el 29/11»', async () => {
    simular(ok([alumno(1, 'Ana Falta')]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} recordatorio={recordatorio} cerradaEl="29/11" />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(1) }))
    expect(await screen.findByText(T.seCerroEl('29/11'))).toBeTruthy()
    expect(screen.queryByText(/Recordarle/)).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('QuienFalta (AT3) · invitados que no entraron', () => {
  const recordatorio = { tarea: 'Fracciones', hasta: null, link: 'https://x.example/aula/ABC' }
  const conInvitados = () =>
    new Response(JSON.stringify({ alumnos: [alumno(1, 'Ana Falta')], invitados: [{ id: 9, nombre: 'Camila Paz' }] }), { status: 200 })

  it('los lista como «invitado, todavía no entró», junto a quien falta', async () => {
    simular(conInvitados)
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(2) }))
    expect(await screen.findByText(/Camila Paz/)).toBeTruthy()
    expect(screen.getByText(new RegExp(CONTADORES.invitadoNoEntro))).toBeTruthy()
    expect(screen.getByText(/Ana Falta/)).toBeTruthy()
  })

  it('sin la clave `invitados` (servidor viejo), todo sigue como antes', async () => {
    simular(ok([alumno(1, 'Ana Falta')]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(1) }))
    expect(await screen.findByText(/Ana Falta/)).toBeTruthy()
    expect(screen.queryByText(new RegExp(CONTADORES.invitadoNoEntro))).toBeNull()
  })

  it('el recordatorio al grupo nombra también al invitado', async () => {
    simular(conInvitados)
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} recordatorio={recordatorio} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(2) }))
    await screen.findByText(/Camila Paz/)
    const links = screen.getAllByRole('link').map((a) => decodeURIComponent(a.getAttribute('href') ?? ''))
    expect(links.some((h) => h.includes('Ana') && h.includes('Camila'))).toBe(true)
  })
})

describe('QuienFalta (AT6b)', () => {
  const recordatorio = { tarea: 'Fracciones', hasta: null, link: 'https://x.example/aula/ABC' }

  it('de entrada abierto (viene de «Ver quién»): lee solo y lista', async () => {
    const f = simular(ok([alumno(1, 'Ana Falta')]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} abiertoDeEntrada />)
    expect(screen.getByRole('button', { name: T.quienFalta(1) }).getAttribute('aria-expanded')).toBe('true')
    expect(await screen.findByText('Ana Falta')).toBeTruthy()
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('un curso grande: una línea por alumno, en columnas, con la cuenta y sin «Entró con su nombre»', async () => {
    const muchos = Array.from({ length: 28 }, (_, i) => alumno(i + 1, `Alumno ${i + 1}`, { verificado: i % 2 === 0 }))
    simular(ok(muchos))
    const { container } = render(<QuienFalta grupoId={4} tareaId={10} cantidad={28} recordatorio={recordatorio} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(28) }))
    expect(await screen.findByText(T.avisoWhatsApp(28))).toBeTruthy()
    expect(container.querySelector('[data-quien-falta-lista]')?.className).toContain('grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]')
    expect(screen.queryByText(/Entró con su nombre/)).toBeNull()
    expect(screen.getAllByRole('button', { name: /Copiar el mensaje para/ }).length).toBe(28)
  })
})

describe('QuienFalta (CE5) · los nombres a la vista', () => {
  it('con los nombres ya leídos por la pestaña, los muestra sin desplegar y sin pedir nada', () => {
    const f = simular(ok([]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={5} nombresDeEntrada={['Ana', 'Beto', 'Cami', 'Dani', 'Eva']} />)
    expect(screen.getByText(T.faltanNombres(['Ana', 'Beto', 'Cami'], 2))).toBeTruthy()
    expect(screen.getByRole('button', { name: T.quienFalta(5) }).getAttribute('aria-expanded')).toBe('false')
    expect(f).not.toHaveBeenCalled()
  })

  it('sin nombres (el pedido falló o no llegó), no muestra el resumen', () => {
    simular(ok([]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} />)
    expect(document.querySelector('[data-quien-falta-nombres]')).toBeNull()
  })

  it('al desplegar no repite el resumen', async () => {
    simular(ok([alumno(1, 'Ana')]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={1} nombresDeEntrada={['Ana']} />)
    await userEvent.click(screen.getByRole('button', { name: T.quienFalta(1) }))
    expect(document.querySelector('[data-quien-falta-nombres]')).toBeNull()
  })
})

describe('QuienFalta · EQC8.2 · quien entró después del vencimiento', () => {
  it('no se esconde: va al final, con su línea', async () => {
    simular(() => new Response(JSON.stringify({ alumnos: [alumno(1, 'Ana tarde', { entroDespues: true }), alumno(2, 'Beto')], invitados: [{ id: 9, nombre: 'Camila' }] })))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={2} entraronDespues={1} cerradaEl="7/12" abiertoDeEntrada />)
    await waitFor(() => expect(screen.getByText('Beto')).toBeTruthy())
    const filas = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(filas).toHaveLength(3)
    expect(filas[0]).toBe('Beto')
    expect(filas[1]).toContain('Camila')
    expect(filas[2]).toBe(`Ana tarde${T.entroDespues}`)
    expect(screen.getByRole('button', { name: T.quienFalta(2) })).toBeTruthy()
  })

  it('si solo faltan los que llegaron tarde, se puede abrir igual', () => {
    simular(ok([]))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={0} entraronDespues={2} />)
    expect(screen.queryByText(T.nadieFalta)).toBeNull()
    expect(screen.getByRole('button', { name: T.entraronDespues(2) })).toBeTruthy()
  })
})

describe('QuienFalta · EQC8.2 · a quien se sumó por nombre tarde', () => {
  it('dice «Sumado después del vencimiento», y el botón «Se sumaron»', async () => {
    simular(() => new Response(JSON.stringify({ alumnos: [alumno(1, 'Ana', { entroDespues: true })], invitados: [{ id: 9, nombre: 'Camila', entroDespues: true }] })))
    render(<QuienFalta grupoId={4} tareaId={10} cantidad={0} entraronDespues={2} conSumados abiertoDeEntrada />)
    await waitFor(() => expect(screen.getByText('Camila')).toBeTruthy())
    const filas = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(filas[0]).toBe(`Ana${T.entroDespues}`)
    expect(filas[1]).toContain(T.sumadoDespues)
    expect(filas[1]).not.toContain(T.entroDespues)
    expect(screen.getByRole('button', { name: 'Se sumaron después del vencimiento (2)' })).toBeTruthy()
  })
})
