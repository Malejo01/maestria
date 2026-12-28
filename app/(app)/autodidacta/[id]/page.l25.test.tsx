// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L25 (C436) · La primera devolución del portal: qué cambió y un solo párrafo de advertencia. Datos ficticios. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null }))

import MateriaAutodidactaPage from './page'
import { guardarFoto } from '@/lib/autodidacta-progreso'
import { AUTODIDACTA as T, AUTODIDACTA_PROGRESO as P } from '@/lib/textos'

const temas = ['A', 'B']
const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: false,
  practicas: 1,
  resultados: 1,
  estados: [{ tema: 'A', estado: 'sin_datos', correctas: 1, total: 1 }],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } },
  precioPase: 6000,
}
const portal = { portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }
const conNivel = [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }]

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockResolvedValue({ error: 'sin red' })
  window.sessionStorage.clear()
})
afterEach(cleanup)

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { name: T.loQueReforzar })
  return r.container
}
const sinSubir = () => guardarFoto(window.sessionStorage, 57, { niveles: Object.fromEntries(temas.map((t) => [t, 'sin_datos'])), resultados: 0 })
const advertencias = (c: HTMLElement) => c.querySelectorAll('[data-sin-evaluar], [data-segun-lo-practicado], [data-sin-bien-aun]')

describe('C436 · la primera devolución', () => {
  it('ningún tema con nivel: «Quedó anotado», no «siguen igual»', async () => {
    sinSubir()
    await montar(portal)
    expect(await screen.findByText(P.sinNivelTodavia)).toBeTruthy()
    expect(screen.queryByText(P.sinCambios)).toBeNull()
  })

  it('con al menos un tema con nivel: «Tus temas siguen igual»', async () => {
    guardarFoto(window.sessionStorage, 57, { niveles: { A: 'flojo', B: 'sin_datos' }, resultados: 0 })
    await montar({ ...portal, estados: conNivel })
    expect(await screen.findByText(P.sinCambios)).toBeTruthy()
    expect(screen.queryByText(P.sinNivelTodavia)).toBeNull()
  })

  it.each([
    ['sin diagnóstico', {}],
    ['con diagnóstico', { hizoDiagnostico: true }],
  ])('portal %s: un solo párrafo de advertencia', async (_nombre, extra) => {
    const c = await montar({ ...portal, ...extra })
    expect(advertencias(c)).toHaveLength(1)
    expect(c.querySelector('[data-sin-evaluar]')).not.toBeNull()
  })

  it('fuera del portal la nota de «Bien» sigue', async () => {
    const c = await montar({ hizoDiagnostico: true })
    expect(c.querySelector('[data-sin-evaluar]')).not.toBeNull()
    expect(c.querySelector('[data-sin-bien-aun]')).not.toBeNull()
  })
})

describe('C435 · con el tope, «Qué cambió» no cuenta como «el botón de arriba»', () => {
  it('sus temas recuperan el botón en la lista', async () => {
    sinSubir()
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'tope', rateLimited: true, retryAfterSeconds: 600 }), { status: 429, headers: { 'Content-Type': 'application/json' } }),
    )
    vi.stubGlobal('fetch', fetchMock)
    await montar({ practicas: 0, estados: conNivel })
    const arriba = await screen.findByRole('button', { name: P.practicarTema })
    expect(screen.getByText(P.yaArriba)).toBeTruthy()
    expect(screen.queryByRole('button', { name: P.practicarTemaDe('A') })).toBeNull()
    fireEvent.click(arriba)
    await waitFor(() => expect(screen.getByRole('button', { name: P.practicarTemaDe('A') })).toBeTruthy())
    expect(screen.queryByText(P.yaArriba)).toBeNull()
    expect((arriba as HTMLButtonElement).disabled).toBe(true)
    vi.unstubAllGlobals()
  })
})
