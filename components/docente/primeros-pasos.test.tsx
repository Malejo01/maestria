// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PrimerosPasos } from './primeros-pasos'
import { EVENTO_PRIMEROS_PASOS, calcularOnboarding, guardarMarcas, leerMarcas, type DatosOnboarding } from '@/lib/onboarding-docente'
import { almacenDeSesion, leerRecorrido } from '@/lib/recorrido'
import { PRIMEROS_PASOS as T } from '@/lib/textos'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'
import { dejarPasar } from '@/tests/lib/turnos'

const empujar = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: empujar }) }))

const nada: DatosOnboarding = { materias: 0, temas: 0, alumnos: 0, tareasAprobadas: 0, tareasMandadas: 0, intentos: 0 }

function red(datos: Partial<DatosOnboarding>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/onboarding') return new Response(JSON.stringify({ onboarding: calcularOnboarding({ ...nada, ...datos }) }))
      if (url === '/api/teacher/ejemplo') return new Response(JSON.stringify({ disponible: true, ejemplos: [] }))
      return new Response('{}', { status: 404 })
    }),
  )
}

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  empujar.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** Deja correr los fetch simulados y los efectos con el reloj falso (sin esperar tiempo real). */
const asentar = () => act(async () => { await vi.advanceTimersByTimeAsync(100) })

const dibujar = (alMostrar?: (m: 'lista' | 'listo' | null) => void) => render(<PrimerosPasos refrescarCon={0} alMostrar={alMostrar} />)

/** El «N de 5» ya no se escribe en la tarjeta (lo dice el botón del Hoy): la barra es lo que se mira. */
const esperarHechos = (n: number) => waitFor(() => expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(String(n)))

describe('PrimerosPasos (AM7)', () => {
  it('muestra los cinco pasos y la barra «N de 5»', async () => {
    red({ materias: 1, temas: 4, alumnos: 1 })
    dibujar()
    await esperarHechos(2)
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    // BM2h: el rótulo «Tus primeros pasos» lo lleva el botón del Hoy; la tarjeta no lo repite.
    expect(screen.queryByText(T.etiqueta)).toBeNull()
    const barra = screen.getByRole('progressbar')
    expect(barra.getAttribute('aria-valuenow')).toBe('2')
    expect(barra.getAttribute('aria-valuemax')).toBe('5')
    // Lo hecho se dice con texto, no sólo con el ícono.
    expect(screen.getByText(T.pasos.temario.titulo).textContent).toContain(T.hecho)
    expect(screen.getByText(T.pasos.cuestionario.titulo).textContent).toContain(T.pendiente)
  })

  it('«Mostrame dónde» inicia el recorrido de ese paso y lleva a la pantalla', async () => {
    red({ materias: 1, temas: 4, alumnos: 1 })
    dibujar()
    const boton = await screen.findByRole('button', { name: `${T.mostrarDonde}: ${T.pasos.cuestionario.titulo}` })
    fireEvent.click(boton)
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=tareas&armar=1')
    const recorrido = leerRecorrido(almacenDeSesion())
    expect(recorrido?.pasos[0]).toMatchObject({
      ruta: '/teacher?seccion=tareas&armar=1',
      objetivo: 'cuestionario',
      texto: T.pasos.cuestionario.globo,
    })
    expect(recorrido?.pasos[0].sinObjetivo?.texto).toBe(T.pasos.cuestionario.sinObjetivo)
  })

  it('AT5 · cuando el paso se completa, su recorrido se cierra y el globo no vuelve', async () => {
    red({ materias: 1, temas: 4 })
    const { rerender } = render(<PrimerosPasos refrescarCon={0} />)
    fireEvent.click(await screen.findByRole('button', { name: `${T.mostrarDonde}: ${T.pasos.alumno.titulo}` }))
    expect(leerRecorrido(almacenDeSesion())?.pasos[0]).toMatchObject({ objetivo: 'alumno', completaCon: 'alumno' })
    // La docente carga el alumno y vuelve: la lista se relee.
    red({ materias: 1, temas: 4, alumnos: 1 })
    rerender(<PrimerosPasos refrescarCon={1} />)
    await esperarHechos(2)
    // LS478 · El recorrido se cierra en un efecto posterior a que se dibuje el «2 de 5»: con la máquina cargada, a veces todavía no corrió.
    await waitFor(() => expect(leerRecorrido(almacenDeSesion())).toBeNull())
  })

  it('LS103 · el «N de 5» no se repite en la tarjeta (el botón del Hoy ya lo dice); la barra lo cuenta para quien no ve', async () => {
    red({ materias: 1, temas: 4, alumnos: 1 })
    dibujar()
    await esperarHechos(2)
    expect(screen.queryByText(T.progreso(2, 5))).toBeNull()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe(T.progresoAria(2, 5))
  })

  it('LS103 · el círculo del número pendiente lleva borde para verse sobre la tarjeta blanca', async () => {
    red({ materias: 1, temas: 4, alumnos: 1 })
    dibujar()
    await esperarHechos(2)
    const pendiente = document.querySelector('[data-paso][data-hecho="no"]:not([aria-current]) [aria-hidden="true"]') as HTMLElement
    expect(pendiente.className).toContain('border')
    expect(pendiente.className).toContain('border-accion-tenue-borde')
    // El actual (azul) y el hecho (verde) no cambian.
    const actual = document.querySelector('[data-paso][aria-current="step"] [aria-hidden="true"]') as HTMLElement
    expect(actual.className).not.toContain('border-accion-tenue-borde')
    const hecho = document.querySelector('[data-paso][data-hecho="si"] [aria-hidden="true"]') as HTMLElement
    expect(hecho.className).not.toContain('border-accion-tenue-borde')
  })

  it('los pasos hechos no ofrecen «Mostrame dónde»', async () => {
    red({ materias: 1, temas: 4 })
    dibujar()
    await esperarHechos(1)
    expect(screen.queryByRole('button', { name: `${T.mostrarDonde}: ${T.pasos.temario.titulo}` })).toBeNull()
    expect(screen.getAllByRole('button', { name: new RegExp(T.mostrarDonde) })).toHaveLength(4)
  })

  it('en el paso 1 se mantiene «Probar con una materia de ejemplo»', async () => {
    red({})
    dibujar()
    expect(await screen.findByRole('button', { name: 'Probar con una materia de ejemplo' })).toBeTruthy()
  })

  it('avisa qué muestra: la lista', async () => {
    red({})
    const avisar = vi.fn()
    vi.useFakeTimers()
    try {
      dibujar(avisar)
      await asentar()
      expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0')
      expect(avisar).toHaveBeenLastCalledWith('lista')
    } finally {
      vi.useRealTimers()
    }
  })

  it('se puede cerrar: dice dónde retomarla, y el menú la vuelve a abrir', async () => {
    red({})
    const avisar = vi.fn()
    const { container } = dibujar(avisar)
    const cerrar = await screen.findByRole('button', { name: T.cerrarLista })
    // LS118c · La región viva ya está montada (vacía) con la lista a la vista; el cartel entra en ese mismo nodo.
    const region = container.querySelector('[data-aviso-cerrada]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // LS118c2 · Vacía, la región no ocupa lugar (sale del flujo) y no es el último hijo: en un `space-y` sumaría su margen.
    expect(region.className).toContain('empty:sr-only')
    expect(region.nextElementSibling).not.toBeNull()
    expect(screen.queryByText(T.cerrada)).toBeNull()
    fireEvent.click(cerrar)
    await waitFor(() => expect(region.textContent).toBe(T.cerrada))
    expect(container.querySelector('[data-aviso-cerrada]')).toBe(region)
    expect(leerMarcas(window.localStorage).cerrado).toBe(true)
    expect(avisar).toHaveBeenLastCalledWith(null)

    // Lo que hace el ítem «Tus primeros pasos» del menú de la cuenta.
    act(() => {
      guardarMarcas(window.localStorage, { cerrado: false })
      window.dispatchEvent(new Event(EVENTO_PRIMEROS_PASOS))
    })
    await esperarHechos(0)
  })

  it('una lista cerrada no vuelve sola en la próxima visita', async () => {
    guardarMarcas(window.localStorage, { cerrado: true })
    red({})
    const { container } = dibujar()
    // Espera fija a propósito: se afirma que una lista cerrada NO vuelve sola; no hay evento que esperar.
    await act(async () => { await dejarPasar(30) }) // LS136: dentro de act, el fetch simulado contesta mientras se espera
    expect(container.textContent).toBe('')
  })

  it('al completar los cinco felicita una sola vez y desaparece', async () => {
    // AQ6: reloj falso. Sin él, las esperas reales (findBy de 1 s, pausas de 30 ms) fallaban bajo carga.
    vi.useFakeTimers()
    try {
      // Primera visita, con pasos por hacer: queda anotado que la vio incompleta.
      red({ materias: 1, temas: 2, alumnos: 1 })
      const primera = dibujar()
      await asentar()
      expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('2')
      expect(leerMarcas(window.localStorage).vistaIncompleta).toBe(true)
      primera.unmount()

      // Después completa todo.
      red({ materias: 1, temas: 2, alumnos: 1, tareasAprobadas: 1, tareasMandadas: 1, intentos: 3 })
      const segunda = dibujar()
      await asentar()
      expect(screen.getByText(T.felicitacion.titulo)).toBeTruthy()
      expect(leerMarcas(window.localStorage).felicitado).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: T.felicitacion.boton }))
      expect(screen.queryByText(T.felicitacion.titulo)).toBeNull()
      segunda.unmount()

      // Otra visita: nada.
      const tercera = dibujar()
      await asentar()
      expect(tercera.container.textContent).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('quien ya había terminado antes de que existiera la lista no recibe felicitación', async () => {
    red({ materias: 1, temas: 2, alumnos: 1, tareasAprobadas: 1, tareasMandadas: 1, intentos: 3 })
    const { container } = dibujar()
    // Espera fija a propósito: se afirma que quien ya había terminado NO recibe la felicitación; no hay evento que esperar.
    await act(async () => { await dejarPasar(30) }) // LS136: dentro de act, el fetch simulado contesta mientras se espera
    expect(container.textContent).toBe('')
  })
})

describe('PrimerosPasos · LS95b · sesión vencida', () => {
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<PrimerosPasos refrescarCon={0} />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    const { container } = render(<PrimerosPasos refrescarCon={0} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(container.firstChild).toBeNull()
  })
})

describe('EQD7.2 · mandada y sin nadie en el curso', () => {
  it('dice que falta que entre alguien y no vuelve a pedir que la mande', async () => {
    red({ materias: 1, temas: 3, cursoCreado: true, tareasAprobadas: 1, tareasMandadas: 1 })
    dibujar()
    expect(await screen.findByText(T.esperandoAlumnos.titulo)).toBeTruthy()
    expect(screen.queryByText(new RegExp(T.pasos.asignar.titulo.slice(0, 9)))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.esperandoAlumnos.boton }))
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=alumnos&vista=grupos')
  })
})

describe('C495 · sin materia, «Mostrame dónde» no compite con el principal de «Hoy»', () => {
  const boton = () => screen.findByRole('button', { name: `${T.mostrarDonde}: ${T.pasos.temario.titulo}` })

  it('sin materia, el del paso 1 es secundario y sigue llevando a Mis materias', async () => {
    red({})
    render(<PrimerosPasos refrescarCon={0} sinMateria />)
    const b = await boton()
    expect(b.classList.contains('bg-accion')).toBe(false)
    fireEvent.click(b)
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=materias')
  })

  it('con materia, el del paso actual es el principal, como siempre', async () => {
    red({})
    dibujar()
    expect((await boton()).classList.contains('bg-accion')).toBe(true)
  })
})
