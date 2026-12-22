// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { MIS_ALUMNOS, MIS_GRUPOS } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

/**
 * EQB1.4 · A 390 la tarjeta de quien todavía no entró quedaba partida: el avatar 150 px más abajo que el nombre.
 * Avatar y nombre van en una misma fila; el estado y las acciones, debajo. Y los dos links se distinguen por su rótulo.
 */
afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const pendiente = {
  clave: 'pendiente-9',
  userId: null,
  pendiente: { invitacionId: 9, codigo: 'ABC123' },
  nombre: 'Lucía Prueba',
  contexto: 'Historia 3.º año',
  materias: [{ id: 1, nombre: 'Historia' }],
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
const datos = {
  alumnos: [pendiente], quitados: [], sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 },
  materias: [{ id: 1, nombre: 'Historia', nivel: 'Secundario', grado: '3er Año' }],
}

describe('MisAlumnos · tarjeta de quien no entró (EQB1.4)', () => {
  it('el avatar y el nombre van en la misma fila; el estado y las acciones, debajo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    const { container } = render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    await screen.findByText('Lucía Prueba')
    const tarjeta = container.querySelector('[data-fila-pendiente]') as HTMLElement
    const fila = tarjeta.querySelector('[data-quien]') as HTMLElement
    // Avatar y nombre comparten la fila (un solo contenedor), y es el primer hijo de la tarjeta.
    expect(tarjeta.firstElementChild).toBe(fila)
    expect(fila.querySelector('[aria-hidden="true"]')?.textContent).toBe('L')
    expect(fila.textContent).toContain('Lucía Prueba')
    expect(fila.className).toContain('w-full')
    // El nombre ya no fuerza una altura de 10rem en columna (el hueco): no lleva `basis-40`.
    expect(fila.innerHTML).not.toContain('basis-40')
    // El estado y las acciones quedan fuera de esa fila, después.
    const estado = screen.getByText(MIS_ALUMNOS.todaviaNoEntro)
    expect(fila.contains(estado)).toBe(false)
    expect(fila.compareDocumentPosition(estado) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('el link personal dice de quién es y que es solo suyo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    const enlace = await screen.findByRole('link', { name: /Link de Lucía \(solo suyo\)/ })
    expect(enlace.textContent).toContain('Link de Lucía (solo suyo)')
    expect(MIS_ALUMNOS.verLink('Lucía')).toBe('Link de Lucía (solo suyo)')
  })
})

describe('rótulos del link de la materia (EQB1.4)', () => {
  it('dicen que es para todos', () => {
    expect(MIS_GRUPOS.copiarTuLink).toBe('Copiar link de la materia (para todos)')
    expect(MIS_GRUPOS.verLink).toBe('Ver link de la materia (para todos)')
    expect(MIS_GRUPOS.particular.rotuloTarjeta).toBe('Link de la materia (para todos)')
  })
})
