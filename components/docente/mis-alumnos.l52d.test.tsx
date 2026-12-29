// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { PLAN } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

/** L52 (C624) · «Sumar alumno» abierto desde el listado, la barra o `?agregar=1`: con el plan vencido, el límite. Datos ficticios. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

const datos = { alumnos: [], sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 }, materias: [{ id: 1, nombre: 'Matemática eqa' }] }

afterEach(async () => {
  olvidarLecturas()
  cleanup()
  await dejarPasar(0)
  vi.unstubAllGlobals()
})

describe('Mis alumnos · sumar con el plan vencido', () => {
  it('abre el límite', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      new Response(JSON.stringify(url === '/api/teacher/plan' ? { plan: { estado: 'vencido', nivel: 1, cupo: 5, alumnos: 6, cupoGratis: 2 }, renovar: null } : datos))))
    render(<MisAlumnos agregarAbierto onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
    expect(await screen.findByText(PLAN.vencimiento.tituloPlan)).toBeTruthy()
  })
})
