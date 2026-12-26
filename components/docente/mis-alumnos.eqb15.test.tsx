// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { CHIP_TEMA } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

/** EQB15.3 (N10, WCAG 1.4.1) · El nivel del tema va escrito, no solo en el color. */
afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const fila = {
  clave: 'u1', userId: 'u1', pendiente: null, nombre: 'Clara Prueba', contexto: 'Clases particulares',
  materias: [{ id: 31, nombre: 'Lengua' }], temaMasFlojo: null, ultimaVez: '2026-12-20T12:00:00Z', intentos: 2,
  tareasEntregadas: 1, correctas: 6, calificadas: 10, invitacionId: null, fechaExamen: null,
  chips: [
    { tema: 'Gramática básica', estado: 'dominado' },
    { tema: 'El cuento', estado: 'flojo' },
  ],
}
const datos = { alumnos: [fila], quitados: [], sugerencia: null, resumen: { temaFlojo: null, tareasEntregadas: 0 }, materias: [{ id: 31, nombre: 'Lengua', nivel: 'Secundario', grado: '2do Año' }] }

describe('MisAlumnos · nivel por tema (EQB15.3)', () => {
  it('se lee «Dominado: …» y «Flojo: …», una sola vez cada uno', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(datos), { status: 200 })))
    const { container } = render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    const dominado = await screen.findByText('Dominado: Gramática básica')
    const flojo = screen.getByText('Flojo: El cuento')
    for (const chip of [dominado, flojo]) expect(chip.closest('.sr-only')).toBeNull()
    // El estado no se repite en texto oculto.
    expect(container.textContent!.split(CHIP_TEMA.flojo)).toHaveLength(2)
    expect(container.textContent!.split(CHIP_TEMA.dominado)).toHaveLength(2)
  })
})
