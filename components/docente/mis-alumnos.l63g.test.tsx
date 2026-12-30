// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MURO } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

/** §36 de B · Con el gratis en su tope, «Agregar alumno» muestra el límite sin hacer escribir el nombre. Datos ficticios. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

const datos = { alumnos: [], sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 }, materias: [{ id: 1, nombre: 'Matemática eqa' }] }
const plan = (mas: object = {}) => ({ estado: 'gratis', nivel: 0, cupo: 2, alumnos: 2, cupoGratis: 2, tipo: 'particular', modalidad: 'particular', permiteIndividual: true, ...mas })

function abrir(resumen: object) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(url === '/api/teacher/plan' ? { plan: resumen, renovar: null } : url === '/api/teacher/evidencia' ? { evidencia: null } : datos))))
  render(<MisAlumnos agregarAbierto onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
}

afterEach(async () => {
  olvidarLecturas()
  cleanup()
  await dejarPasar(0)
  vi.unstubAllGlobals()
})

describe('Mis alumnos · sumar con el gratis en su tope', () => {
  it('abre el límite, sin el campo del nombre', async () => {
    abrir(plan())
    expect(await screen.findByText(MURO.titulo(2))).toBeTruthy()
    expect(screen.queryByLabelText('Nombre y apellido')).toBeNull()
  })

  it.each([
    ['con lugar todavía', plan({ alumnos: 1 })],
    ['quien da cursos (su curso entra por el link)', plan({ modalidad: 'curso' })],
    ['con el cupo en sus cursos y lugar entre los particulares', plan({ modalidad: null, lugares: { particulares: 1, curso: 30 } })],
    ['con un plan pago', plan({ estado: 'activo', nivel: 1, cupo: 5 })],
  ])('%s, el formulario', async (_caso, resumen) => {
    abrir(resumen)
    await dejarPasar(0)
    await dejarPasar(0)
    expect(screen.getByLabelText('Nombre y apellido')).toBeTruthy()
    expect(screen.queryByText(MURO.titulo(2))).toBeNull()
  })
})
