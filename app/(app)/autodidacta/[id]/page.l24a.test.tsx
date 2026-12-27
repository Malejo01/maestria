// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/**
 * L24-a (C431) · Con la sugerencia de la docente a la vista (bajo el título o en la tarjeta del curso), sus temas no tienen
 * «Practicar este tema» en «Lo que tenés que reforzar». La tarjeta del curso es la real. Datos ficticios.
 */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null }))

import MateriaAutodidactaPage from './page'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { olvidarCambiosDelCurso } from '@/components/autodidacta/compartir-con-el-docente'
import { CURSOS_INSTITUTO, AUTODIDACTA_PROGRESO as P } from '@/lib/textos'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: enDias(20),
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }, { id: 't3', name: 'C' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  practicas: 1,
  resultados: 2,
  estados: ['A', 'B', 'C'].map((tema) => ({ tema, estado: 'reforzar', correctas: 0, total: 3 })),
  plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } },
  precioPase: 6000,
  practicoHoy: false,
  manana: null,
}
const curso = (respondio: boolean, temas = ['A']) => ({ curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio, sugerencia: { temas, hasta: '2026-12-27T15:00:00.000Z' } })
const sinSugerencia = { curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio: true }

async function montar(leido: unknown, cambios?: unknown, extra: Record<string, unknown> = {}) {
  const r = render(
    <MateriaInicialProvider materia={{ ...base, ...extra } as never} curso={leido as never} cambios={cambios as never}>
      <MateriaAutodidactaPage />
    </MateriaInicialProvider>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
const boton = (tema: string) => screen.queryByRole('button', { name: P.practicarTemaDe(tema) })

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockResolvedValue({ error: 'sin red' })
  window.sessionStorage.clear()
  olvidarCambiosDelCurso()
})
afterEach(cleanup)

describe('C431 · un tema, un lugar', () => {
  it('sugerencia bajo el título: sus temas se nombran sin botón; el resto conserva el suyo', async () => {
    const c = await montar(curso(true))
    expect(c.querySelector('header [data-sugerencia-del-docente]')).not.toBeNull()
    expect(boton('A')).toBeNull()
    expect(boton('B')).not.toBeNull()
    expect(boton('C')).not.toBeNull()
    expect([...c.querySelectorAll('li p')].some((p) => p.textContent === 'A')).toBe(true)
  })

  it('sugerencia en la tarjeta del curso: igual', async () => {
    const c = await montar(curso(false))
    expect(c.querySelector('[data-compartir-con-el-docente] [data-sugerencia-del-docente]')).not.toBeNull()
    expect(boton('A')).toBeNull()
    expect(boton('B')).not.toBeNull()
  })

  it('sin sugerencia, todos con botón', async () => {
    await montar(sinSugerencia)
    for (const t of ['A', 'B', 'C']) expect(boton(t)).not.toBeNull()
  })

  it('los de «Qué cambió» siguen excluidos, además de los sugeridos', async () => {
    await montar(curso(true), [{ tema: 'B', de: 'sin_datos', a: 'flojo', mejoro: false }])
    expect(boton('A')).toBeNull()
    expect(boton('B')).toBeNull()
    expect(boton('C')).not.toBeNull()
  })

  it('sin lectura del servidor (la tarjeta pide por fetch): los temas que dibuja tampoco repiten botón', async () => {
    pedirJson.mockImplementation(async (url: string) => (url.endsWith('/curso') ? { data: curso(false) } : { error: 'sin red' }))
    await montar(undefined)
    await screen.findByRole('button', { name: CURSOS_INSTITUTO.sugerencia.practicar })
    await waitFor(() => expect(boton('A')).toBeNull())
    expect(boton('B')).not.toBeNull()
  })

  it('si el curso cambió en la pestaña, vale lo que dibuja la tarjeta y no la lectura vieja', async () => {
    pedirJson.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') return { data: { compartir: true } }
      return url.endsWith('/curso') ? { data: curso(false, ['B']) } : { error: 'sin red' }
    })
    await montar(curso(false, ['A']))
    await userEvent.click(screen.getByRole('checkbox', { name: CURSOS_INSTITUTO.consentimiento.casilla }))
    await screen.findByText(CURSOS_INSTITUTO.consentimiento.estaCompartiendo)
    cleanup()
    await montar(curso(false, ['A']))
    await waitFor(() => expect(boton('B')).toBeNull())
    expect(boton('A')).not.toBeNull()
  })

  it('con el tope de IA la sugerencia queda apagada y sus temas recuperan el botón; mientras genera, no', async () => {
    let responder: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => { responder = r })))
    // Sin diagnóstico ni prácticas guardadas (nada para repasar abajo) el 429 deja el botón en tope.
    await montar(curso(true), undefined, { hizoDiagnostico: false, practicas: 0 })
    expect(boton('A')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: CURSOS_INSTITUTO.sugerencia.practicar }))
    expect(boton('A')).toBeNull()
    responder(new Response(JSON.stringify({ error: 'tope', rateLimited: true, retryAfterSeconds: 600 }), { status: 429, headers: { 'Content-Type': 'application/json' } }))
    await waitFor(() => expect(boton('A')).not.toBeNull())
    expect((screen.getByRole('button', { name: CURSOS_INSTITUTO.sugerencia.practicar }) as HTMLButtonElement).disabled).toBe(true)
    vi.unstubAllGlobals()
  })

  it('al salir del curso desde la tarjeta, los botones vuelven', async () => {
    pedirJson.mockImplementation(async (_url: string, init?: RequestInit) => (init?.method === 'DELETE' ? { data: { ok: true } } : { error: 'sin red' }))
    await montar(curso(false))
    await userEvent.click(screen.getByRole('button', { name: CURSOS_INSTITUTO.consentimiento.salir }))
    await userEvent.click(await screen.findByRole('button', { name: CURSOS_INSTITUTO.consentimiento.salirConfirmar }))
    await waitFor(() => expect(boton('A')).not.toBeNull())
  })
})
