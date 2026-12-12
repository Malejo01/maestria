// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CargarImpreso, ImprimirDiagnostico } from './diagnostico-impreso'
import { DIAGNOSTICO, NO_ENCONTRADA } from '@/lib/textos'
import { esperarQueSeAsiente, responderConError, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'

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
  it('un 500 muestra «Reintentar» (control)', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<ImprimirDiagnostico quizId={26} consulta="invitacion=5" />)
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('LS267b · un 404 muestra «No encontramos esta página», con su título y sin «Reintentar»', async () => {
    responderConError(404, { error: 'No encontrado' })
    render(<ImprimirDiagnostico quizId={26} consulta="invitacion=5" />)
    expect(await screen.findByRole('heading', { level: 1, name: NO_ENCONTRADA.titulo })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('un 401 sesion_vencida no pinta CargaFallida ni «Tu sesión venció»: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    const { container } = render(<ImprimirDiagnostico quizId={26} consulta="invitacion=5" />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(container.firstChild).toBeNull()
  })
})

describe('CargarImpreso · LS122 · «guardado» se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del texto y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST' ? new Response(JSON.stringify({ ok: true }), { status: 200 }) : new Response(JSON.stringify(datos), { status: 200 }),
      ),
    )
    render(<CargarImpreso quizId={26} consulta="invitacion=5" />)
    const guardar = await screen.findByRole('button', { name: DIAGNOSTICO.impreso.guardar })
    const region = document.querySelector('[role="status"]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // jsdom no aplica CSS: la clase es lo único que distingue «se oculta sin salir del árbol» de `empty:hidden`.
    expect(region.className).toContain('empty:sr-only')
    expect(region.className).not.toContain('empty:hidden')
    expect(region.textContent).toBe('')
    fireEvent.click(guardar)
    await waitFor(() => expect(region.textContent).toBe(DIAGNOSTICO.impreso.guardado))
    expect(document.querySelector('[role="status"]')).toBe(region)
  })
})
