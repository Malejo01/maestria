// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { ImprimirDiagnostico } from './diagnostico-impreso'
import { DIAGNOSTICO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { EVENTO_SESION_VENCIDA } from '@/lib/sesion-vencida'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const datos = {
  quizId: 26,
  titulo: 'Diagnóstico integral · Matemática',
  materia: 'Matemática',
  alumno: 'Sofía Ayarde',
  cargaPrevia: null,
  preguntas: [
    { indice: 0, enunciado: '¿Cuánto es 6 x 7?', tipo: 'numeric', opciones: [], correcta: '42', explicacion: '' },
    { indice: 1, enunciado: '¿Cuál es par?', tipo: 'multiple_choice', opciones: ['3', '8'], correcta: 'B. 8', explicacion: '' },
  ],
}

describe('ImprimirDiagnostico (J7)', () => {
  it('la hoja del alumno lleva nombre y espacio para fecha, y NO las respuestas; las correctas van en otra página', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(datos), { status: 200 })))
    render(<ImprimirDiagnostico quizId={26} consulta="invitacion=5" />)

    const hojaDocente = (await screen.findByText(DIAGNOSTICO.impreso.hojaDocente)).closest('article')!
    const hojas = [...document.querySelectorAll('article')]
    const hojaAlumno = hojas[0]

    expect(hojas).toHaveLength(2)
    expect(hojaAlumno).not.toBe(hojaDocente)
    expect(hojaAlumno.textContent).toContain('Sofía Ayarde')
    expect(hojaAlumno.textContent).toContain(DIAGNOSTICO.impreso.fecha)
    expect(hojaAlumno.textContent).not.toContain('42')
    expect(hojaAlumno.textContent).not.toContain(DIAGNOSTICO.impreso.hojaDocente)
    // La del docente arranca en una página nueva al imprimir.
    expect(hojaDocente.className).toContain('break-before-page')
    expect(hojaDocente.textContent).toContain('42')
    expect(hojaDocente.textContent).toContain('B. 8')
  })
})

describe('ImprimirDiagnostico · LS95b · sesión vencida', () => {
  const responder = (estado: number, cuerpo: unknown) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: estado })))

  it('un 500 muestra «Reintentar» (control)', async () => {
    olvidarLecturas()
    responder(500, { error: 'Se cayó' })
    render(<ImprimirDiagnostico quizId={26} consulta="invitacion=5" />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    olvidarLecturas()
    responder(401, { error: 'sesion_vencida' })
    const avisada = new Promise<void>((resolver) => window.addEventListener(EVENTO_SESION_VENCIDA, () => resolver(), { once: true }))
    const { container } = render(<ImprimirDiagnostico quizId={26} consulta="invitacion=5" />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    // El aviso global sale justo antes de que la lectura devuelva el error: se espera a que salga y se deja asentar el render.
    await avisada
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(container.firstChild).toBeNull()
  })
})
