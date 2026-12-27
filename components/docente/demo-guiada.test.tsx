// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AccionesDeLaDemo, arrancarLaDemo, DemoGuiada, olvidarLaDemo, CLAVE_DEMO, CLAVE_OFERTA, CLAVE_FALLO_DEMO } from './demo-guiada'
import { ItemVerLaDemo } from './item-ver-la-demo'
import { AvisoDeEjemplo } from './materia-de-ejemplo'
import { DropdownMenu, DropdownMenuContent } from '@/components/ui/dropdown-menu'
import { pasosDeLaDemo } from '@/lib/demo-pasos'
import { almacenDeSesion, avanzarRecorrido, cerrarRecorrido, iniciarRecorrido, leerRecorrido } from '@/lib/recorrido'
import { DEMO as T } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { dejarPasar } from '@/tests/lib/turnos'

const empujar = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: empujar }) }))

let ejemplos: { materiaId: number; materia: string; grupoId: number | null }[]
let llamadas: string[]

function red(opciones: { disponible?: boolean; falla?: boolean } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET'
      llamadas.push(`${metodo} ${url}`)
      if (url === '/api/teacher/ejemplo') {
        if (metodo === 'POST') {
          if (opciones.falla) return new Response('{}', { status: 500 })
          ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 7 }]
          return new Response(JSON.stringify(ejemplos[0]))
        }
        if (metodo === 'DELETE') {
          ejemplos = []
          return new Response(JSON.stringify({ borradas: 1 }))
        }
        return new Response(JSON.stringify({ disponible: opciones.disponible ?? true, ejemplos }))
      }
      return new Response('{}', { status: 404 })
    }),
  )
}

beforeEach(() => {
  olvidarLaDemo()
  olvidarLecturas()
  ejemplos = []
  llamadas = []
  window.localStorage.clear()
  window.sessionStorage.clear()
  empujar.mockClear()
})
afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

describe('DemoGuiada · LS103 · «Armando el ejemplo…» legible', () => {
  /** El POST del ejemplo queda en vuelo: la oferta se queda en el estado «creando». */
  function enVuelo() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/teacher/ejemplo' && init?.method === 'POST') return new Promise<Response>(() => {})
        return new Response(JSON.stringify({ disponible: true, ejemplos: [] }))
      }),
    )
  }

  it('mientras arma, el texto largo parte la línea y no se sale de la tarjeta (390 px)', async () => {
    enVuelo()
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ver }))
    const boton = await screen.findByRole('button', { name: T.oferta.armando })
    // LS103b: el primitivo trae shrink-0 y whitespace-nowrap; sin max-w-full el botón mide su texto entero y se sale de la tarjeta.
    for (const clase of ['whitespace-normal', 'h-auto', 'text-left', 'max-w-full', 'min-w-0', 'shrink']) expect(boton.className).toContain(clase)
  })

  it('deshabilitado no se baja la opacidad (queda blanco sobre azul pálido): usa el estilo tenue del sistema, con borde', async () => {
    enVuelo()
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ver }))
    const boton = (await screen.findByRole('button', { name: T.oferta.armando })) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(boton.getAttribute('aria-busy')).toBe('true')
    for (const clase of ['bg-accion-tenue', 'text-texto', 'border-accion-tenue-borde', 'disabled:bg-accion-tenue', 'disabled:text-texto']) expect(boton.className).toContain(clase)
    expect(boton.className).not.toContain('text-texto-sobre-accion')
    // El indicador de carga sigue estando.
    expect(boton.querySelector('svg')).toBeTruthy()
  })

  it('«Ahora no» deshabilitado también se lee (sin bajar la opacidad)', async () => {
    enVuelo()
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ver }))
    const ahoraNo = (await screen.findByRole('button', { name: T.oferta.ahoraNo })) as HTMLButtonElement
    expect(ahoraNo.disabled).toBe(true)
    expect(ahoraNo.className).toContain('disabled:text-texto-suave')
    expect(ahoraNo.className).toContain('text-texto-suave')
  })

  it('antes de apretar, «Ver la demo» sigue siendo el botón principal de siempre', async () => {
    enVuelo()
    render(<DemoGuiada />)
    const boton = await screen.findByRole('button', { name: T.oferta.ver })
    expect(boton.className).toContain('bg-accion')
    expect(boton.className).not.toContain('bg-accion-tenue')
  })
})

describe('DemoGuiada · EQB12.1 · el LCP de Hoy no depende de la carrera entre pedidos', () => {
  it('mientras «Tus primeros pasos» no dijo cuántos hay hechos, la oferta no aparece (aunque el ejemplo ya llegó)', async () => {
    red()
    const { rerender } = render(<DemoGuiada esperandoPasos />)
    await waitFor(() => expect(llamadas).toContain('GET /api/teacher/ejemplo'))
    await act(async () => {
      await dejarPasar(20)
    })
    expect(screen.queryByText(T.oferta.detalle)).toBeNull()
    // Con pasos conocidos y menos de 3: aparece, igual que antes.
    rerender(<DemoGuiada esperandoPasos={false} pasosHechos={1} />)
    expect(await screen.findByText(T.oferta.detalle)).toBeTruthy()
  })

  it('con 3 pasos hechos, la oferta nunca llegó a pintarse', async () => {
    red()
    const { rerender } = render(<DemoGuiada esperandoPasos />)
    await waitFor(() => expect(llamadas).toContain('GET /api/teacher/ejemplo'))
    rerender(<DemoGuiada esperandoPasos={false} pasosHechos={3} />)
    expect(screen.queryByText(T.oferta.detalle)).toBeNull()
  })
})

describe('DemoGuiada (AN2)', () => {
  it('AU6c · con 3 primeros pasos hechos no ofrece la demo (el menú sigue teniéndola)', async () => {
    red()
    render(<DemoGuiada pasosHechos={3} />)
    await waitFor(() => expect(llamadas).toContain('GET /api/teacher/ejemplo'))
    expect(screen.queryByRole('button', { name: T.oferta.ver })).toBeNull()
  })

  it('la primera vez ofrece la demo; «Ver la demo» crea el ejemplo, arranca el recorrido y navega', async () => {
    red()
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ver }))
    await waitFor(() => expect(empujar).toHaveBeenCalledWith('/teacher?seccion=materias'))
    expect(llamadas).toContain('POST /api/teacher/ejemplo')
    // Nada de IA: sólo el endpoint de ejemplo.
    expect(llamadas.every((l) => l.endsWith('/api/teacher/ejemplo'))).toBe(true)
    const recorrido = leerRecorrido(almacenDeSesion())
    expect(recorrido?.pasos).toHaveLength(8)
    expect(recorrido?.pasos.some((p) => p.ruta.includes('/teacher/grupos/7'))).toBe(true)
    expect(window.localStorage.getItem(CLAVE_DEMO)).toBe('iniciada')
  })

  it('«Ahora no» se recuerda', async () => {
    red()
    const { unmount } = render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ahoraNo }))
    expect(screen.queryByText(T.oferta.titulo)).toBeNull()
    expect(window.localStorage.getItem(CLAVE_OFERTA)).toBe('no')
    unmount()
    olvidarLecturas() // pasó más que la vigencia de lo guardado
    render(<DemoGuiada />)
    await waitFor(() => expect(llamadas.length).toBeGreaterThan(1))
    expect(screen.queryByText(T.oferta.titulo)).toBeNull()
  })

  it('sin la migración del ejemplo no ofrece nada', async () => {
    red({ disponible: false })
    render(<DemoGuiada />)
    await waitFor(() => expect(llamadas.length).toBe(1))
    expect(screen.queryByText(T.oferta.titulo)).toBeNull()
  })

  it('si no se puede armar, avisa y no navega', async () => {
    red({ falla: true })
    render(<DemoGuiada />)
    fireEvent.click(await screen.findByRole('button', { name: T.oferta.ver }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.oferta.noSePudo)
    expect(empujar).not.toHaveBeenCalled()
  })

  it('con la demo iniciada hay UN solo aviso: el de ejemplo, con un solo «borrar» y las acciones de la demo', async () => {
    ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 9 }]
    red()
    window.localStorage.setItem(CLAVE_DEMO, 'iniciada')
    render(
      <>
        <DemoGuiada />
        <AvisoDeEjemplo acciones={<AccionesDeLaDemo />} />
      </>,
    )
    fireEvent.click(await screen.findByRole('button', { name: T.fin.conTuMateria }))
    expect(empujar).toHaveBeenCalledWith('/teacher?seccion=materias')
    expect(leerRecorrido(almacenDeSesion())?.pasos[0].objetivo).toBe('crear-materia')
    expect(screen.getAllByRole('button', { name: /Borrar/ })).toHaveLength(1)
    expect(screen.getByText(T.fin.titulo)).toBeTruthy()
    // Una sola invitación: el aviso trae sólo «Ahora con tu materia» y «Borrar»; ver la demo de nuevo y el grupo están en el menú.
    expect(screen.queryByRole('button', { name: /Ver la demo/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /grupo/i })).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(2)
    expect(llamadas).not.toContain('POST /api/teacher/ejemplo')
  })

  it('AT4 · con la demo a medias el aviso no ofrece seguir ni borrar; al llegar al último paso, sí', async () => {
    ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 9 }]
    red()
    window.localStorage.setItem(CLAVE_DEMO, 'iniciada')
    render(<AvisoDeEjemplo acciones={<AccionesDeLaDemo />} />)
    // La demo arranca: el aviso sigue (dice qué es el ejemplo) pero sin «Ahora con tu materia» ni «Borrar el ejemplo».
    await screen.findByText(/materia de ejemplo/i)
    act(() => void iniciarRecorrido(pasosDeLaDemo(9)))
    await waitFor(() => expect(screen.queryByRole('button', { name: T.fin.conTuMateria })).toBeNull())
    expect(screen.queryByRole('button', { name: /Borrar/ })).toBeNull()
    // Avanza hasta el último paso («Ahora con tu materia»): recién ahí se ofrecen.
    act(() => {
      for (let i = 0; i < pasosDeLaDemo(9).length - 1; i++) avanzarRecorrido()
    })
    expect(await screen.findByRole('button', { name: T.fin.conTuMateria })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Borrar/ })).toBeTruthy()
  })

  it('AT4 · si se cierra la demo antes de terminar, el aviso vuelve a ofrecer borrar el ejemplo', async () => {
    ejemplos = [{ materiaId: 1, materia: 'Matemática', grupoId: 9 }]
    red()
    window.localStorage.setItem(CLAVE_DEMO, 'iniciada')
    render(<AvisoDeEjemplo acciones={<AccionesDeLaDemo />} />)
    await screen.findByText(/materia de ejemplo/i)
    act(() => void iniciarRecorrido(pasosDeLaDemo(9)))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Borrar/ })).toBeNull())
    act(() => cerrarRecorrido())
    expect(await screen.findByRole('button', { name: /Borrar/ })).toBeTruthy()
  })

  it('si el menú no puede armar la demo, lleva al inicio y ahí se ve el error', async () => {
    red({ falla: true })
    const { unmount } = render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <ItemVerLaDemo />
        </DropdownMenuContent>
      </DropdownMenu>,
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: new RegExp(T.menu) }))
    await waitFor(() => expect(empujar).toHaveBeenCalledWith('/teacher'))
    expect(window.sessionStorage.getItem(CLAVE_FALLO_DEMO)).toBe('1')
    unmount()
    window.localStorage.setItem(CLAVE_OFERTA, 'no')
    render(<DemoGuiada />)
    expect((await screen.findByRole('alert')).textContent).toBe(T.oferta.noSePudo)
  })
})

describe('EQC14.1 · elegirla dos veces', () => {
  it('crea un solo ejemplo', async () => {
    red()
    const ir = vi.fn()
    await Promise.all([arrancarLaDemo(ir), arrancarLaDemo(ir)])
    expect(llamadas.filter((l) => l === 'POST /api/teacher/ejemplo')).toHaveLength(1)
    expect(ir).toHaveBeenCalledTimes(1)
  })
})
