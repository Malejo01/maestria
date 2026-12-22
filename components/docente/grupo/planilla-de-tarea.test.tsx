// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { MENSAJES_WHATSAPP, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/1',
  useSearchParams: () => new URLSearchParams(),
}))
let buscandoPedido = false
vi.mock('./en-vivo', () => ({ EnVivo: (p: { buscandoAlumno?: boolean }) => { buscandoPedido = Boolean(p.buscandoAlumno); return null } }))

afterEach(() => {
  buscandoPedido = false
  cleanup()
  vi.unstubAllGlobals()
})

describe('PlanillaDeTarea · «Contarle cómo le fue» (BM2b)', () => {
  it('abre el diálogo editable con los aciertos y la materia de la tarea, sin abrir WhatsApp', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            tarea: { id: 5, titulo: 'Matemática · tarea del 10/12', materia: 'Matemática' },
            alumnos: [
              { memberId: 1, userId: 'u1', nombre: 'Lucía Pérez', verificado: true, intentos: 1, mejor: 5, promedio: 5, ultimo: '2026-12-10T12:00:00.000Z', aciertos: { correctas: 5, total: 10 } },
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
    expect(campo.value).toContain('acertaste 5 de 10')
    expect(campo.value).toContain('Matemática')
    expect(campo.value).toContain('Hola Lucía')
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
          JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'Historia' }, alumnos: [{ memberId: 1, userId: 'u1', nombre: 'Ana', verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null }] }),
          { status: 200 },
        ),
      ),
    )
    render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" materiaId={9} />)
    const boton = await screen.findByRole('button', { name: 'Más acciones para Ana' })
    const celda = boton.closest('th')
    expect(celda?.className).toContain('pr-14')
    expect(celda?.className).toContain('sm:pr-3')
    expect(celda?.closest('table')?.className).toContain('sm:min-w-[520px]')
    expect(boton.className).toContain('size-11')
  })
})

describe('PlanillaDeTarea · EQB1.2 · el vacío no contradice a «quién falta»', () => {
  const T = PAGINA_DEL_GRUPO.tareas.planilla
  const responder = (cuerpo: object) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tarea: { id: 5, titulo: 'T', materia: 'Historia' }, alumnos: [], ...cuerpo }), { status: 200 })))
  const dibujar = (particular = false) => render(<PlanillaDeTarea grupoId={1} tareaId={5} titulo="T" particular={particular} />)

  it('con invitados que no entraron no dice «no hay alumnos»', async () => {
    responder({ invitados: [{ id: 1, nombre: 'Lucía' }] })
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
    responder({ invitados: [{ id: 1, nombre: 'Lucía' }] })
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
    expect(tabla.className).toContain('max-sm:block')
    expect(tabla.className).not.toMatch(/(^|\s)min-w-\[520px\]/)
    const fila = document.querySelector('[data-fila-de-alumno]')!
    expect(fila.className).toContain('max-sm:rounded-md')
    expect(fila.getAttribute('role')).toBe('row')
    expect(fila.querySelector('td')!.textContent).toContain(PAGINA_DEL_GRUPO.tareas.planilla.intentos)
    expect(document.querySelector('thead')!.className).toContain('max-sm:hidden')
    expect(screen.getByRole('combobox', { name: PAGINA_DEL_GRUPO.tareas.planilla.ordenarPor }).parentElement!.className).toContain('sm:hidden')
    expect(document.querySelector('[data-recordarle-en-fila]')!.className).toContain('max-sm:hidden')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Más acciones para Ana' }))
    expect(screen.getByRole('menuitem', { name: /^Recordarle/ })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Copiar el mensaje' })).toBeTruthy()
  })
})
