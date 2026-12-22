// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, act, waitFor } from '@testing-library/react'
import { EsqueletoMisAlumnos, EsqueletoPanel } from './esqueletos'
import { MisAlumnos } from './mis-alumnos'

/**
 * A4 (16/11/2026): el panel del docente quedaba en blanco unos cinco segundos.
 * Para quien entra por primera vez, eso es la app rota.
 *
 * Lo que se fija acá es que "todavía no sé" siempre tenga algo dibujado, y que
 * ese algo se anuncie: un esqueleto que sólo se ve deja afuera a quien usa
 * lector de pantalla.
 */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EsqueletoPanel', () => {
  it.each([
    ['alumnos', 'Cargando tus alumnos…', 'Mis alumnos'],
    ['tareas', 'Cargando tus tareas…', 'Mis tareas'],
  ] as const)('%s: se anuncia y ya trae el título de verdad', (seccion, anuncio, titulo) => {
    render(<EsqueletoPanel seccion={seccion} />)

    const zonas = screen.getAllByRole('status')
    expect(zonas.length).toBeGreaterThan(0)
    for (const zona of zonas) {
      expect(zona.getAttribute('aria-busy')).toBe('true')
      expect(zona.textContent).toContain(anuncio)
    }
    // El título es el real: cuando llegan los datos no se mueve.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(titulo)
  })

  it('BD4 · hoy: reserva los cuatro accesos (56 px) y se anuncia', () => {
    const { container } = render(<EsqueletoPanel seccion="hoy" />)
    expect(screen.getByRole('status').textContent).toContain('Cargando tu inicio…')
    expect(container.querySelectorAll('.min-h-14')).toHaveLength(4)
  })

  it('materias: se anuncia', () => {
    render(<EsqueletoPanel seccion="materias" />)
    expect(screen.getAllByRole('status')[0].textContent).toContain('Cargando tus materias…')
  })

  it('CV · alumnos: la fila copia a la real (avatar y texto juntos, barra solo desde sm, «Quitar» al final)', () => {
    const { container } = render(<EsqueletoPanel seccion="alumnos" />)
    const identidades = container.querySelectorAll('[data-esqueleto-identidad]')
    expect(identidades).toHaveLength(3)
    for (const id of identidades) {
      expect(id.className).toContain('sm:flex-1')
      expect(id.querySelector('.size-\\[42px\\]')).not.toBeNull()
      expect(id.querySelector('.space-y-2')).not.toBeNull()
      const fila = id.parentElement!
      const barra = fila.querySelector('.w-\\[72px\\]')!
      expect(barra.className).toContain('hidden')
      expect(barra.className).toContain('sm:block')
      const ultimo = fila.lastElementChild!
      expect(ultimo.className).toContain('h-11')
      expect(ultimo.className).toContain('w-24')
    }
  })

  it('CW5 · alumnos: la barra, el buscador y tres líneas por fila, como la pantalla real', () => {
    const { container } = render(<EsqueletoPanel seccion="alumnos" />)
    const barra = container.querySelector('[data-esqueleto-barra]')!
    expect(barra.querySelector('h1')?.textContent).toBe('Mis alumnos')
    expect(barra.querySelectorAll('.h-11').length).toBeGreaterThanOrEqual(3)
    const buscador = container.querySelector('[data-esqueleto-buscador]')!
    expect(buscador.querySelector('.h-11.w-full')).not.toBeNull()
    // La barra y el buscador van antes de las filas.
    const filas = container.querySelectorAll('[data-esqueleto-identidad]')
    expect(buscador.compareDocumentPosition(filas[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const id of filas) expect(id.querySelectorAll('.space-y-2 > [aria-hidden], .space-y-2 > [data-esqueleto-tercera]')).toHaveLength(3)
    // Sin `order-` (CV3): el orden del DOM es el de lectura.
    expect(container.innerHTML).not.toMatch(/\border-(first|last|\d)/)
  })

  it('los bloques grises son decorativos: no le llegan al lector de pantalla', () => {
    const { container } = render(<EsqueletoPanel seccion="alumnos" />)
    const bloques = container.querySelectorAll('[role="status"] span:not(.sr-only)')
    expect(bloques.length).toBeGreaterThan(5)
    for (const bloque of bloques) {
      if (bloque.children.length === 0) expect(bloque.getAttribute('aria-hidden')).toBe('true')
    }
  })
})

describe('MisAlumnos mientras el servidor no respondió', () => {
  beforeEach(() => {
    // Un pedido que no termina nunca: el peor caso de "todavía no sé".
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
  })

  it('no hay ningún instante de pantalla vacía', () => {
    const { container } = render(
      <MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />,
    )

    expect(container.firstChild).not.toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Cargando tus alumnos…')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Mis alumnos')
  })

  it('EQB19.3b · los accesos se dibujan mientras carga, después del título, y no se vuelven a montar al llegar los datos', async () => {
    let llegar: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolver) => { llegar = resolver })))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} accesos={<a href="/x">Calendario</a>} />)
    const link = screen.getByRole('link', { name: 'Calendario' })
    expect(screen.getByRole('heading', { level: 1 }).compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await act(async () => {
      llegar(new Response(JSON.stringify({ alumnos: [], sugerencia: null, resumen: { tareasEstaSemana: 0, temaMasFlojo: null }, materias: [] }), { status: 200 }))
    })
    await waitFor(() => expect(document.querySelector('[data-esqueleto-barra]')).toBeNull())
    expect(screen.getByRole('link', { name: 'Calendario' })).toBe(link)
  })
})

describe('EQB20.3 · Alumnos a 390: el renglón de «Copiar link»', () => {
  const CLASE = 'max-sm:[&:not(:has([data-copiar-tu-link]))_[data-accesos-de-alumnos]>:first-child]:mb-14'
  const accesos = (
    <div data-accesos-de-alumnos>
      <a href="/x">Calendario</a>
      <a href="/y">Ver link</a>
    </div>
  )

  it('la particular lo reserva (solo a 390 y hasta que el botón llega)', () => {
    const { container } = render(<EsqueletoMisAlumnos accesos={accesos} reservarCopiarLink />)
    expect((container.firstElementChild as HTMLElement).className).toContain(CLASE)
  })

  it('quien no es particular no reserva nada', () => {
    const { container } = render(<EsqueletoMisAlumnos accesos={accesos} />)
    expect(container.innerHTML).not.toContain('mb-14')
  })
})
