// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { MIS_ALUMNOS } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

describe('EQB40.1b · «Nota de tareas» parcial en la tabla', () => {
  it('dice lo que falta corregir', async () => {
    const alumno = {
      clave: 'alumno-a', userId: 'a', pendiente: null, nombre: 'Ana Prueba', contexto: 'Lengua', materias: [{ id: 1, nombre: 'Lengua' }], chips: [], temaMasFlojo: null,
      ultimaVez: null, intentos: 1, tareasEntregadas: 1, correctas: 0, calificadas: 0, invitacionId: null, fechaExamen: null, notaDeTareas: 10, porCorregir: 2,
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [alumno], quitados: [], sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 }, materias: [{ id: 1, nombre: 'Lengua' }] }))))
    render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.vista.planilla }))
    expect((await screen.findByText('faltan 2 por corregir')).closest('td')!.textContent).toContain('10 de 10')
  })
})
