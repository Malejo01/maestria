// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L18-c · El avance sin repetirse, en la pantalla de la materia (propia y del portal). Datos ficticios. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), agregarPreguntas: vi.fn(), ajustarTotal: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'
import { guardarFoto } from '@/lib/autodidacta-progreso'
import { AUTODIDACTA as A, AUTODIDACTA_PROGRESO as P } from '@/lib/textos'

const temas = ['Fracciones', 'Decimales', 'Geometría']
const materia = (extra: Record<string, unknown> = {}) => ({
  id: 57, nombre: 'Materia de prueba', fechaExamen: null as string | null,
  unidades: [{ id: 'u1', name: 'Unidad 1', topics: temas.map((name, i) => ({ id: `t${i}`, name })) }],
  area: null, nivel: 'Superior', hizoDiagnostico: true, practicas: 1, resultados: 1, plan: [] as unknown[],
  estados: temas.map((tema) => ({ tema, estado: 'reforzar', correctas: 0, total: 2 })),
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 4, simulacro: 0 } }, precioPase: 6000,
  ...extra,
})
const portal = { portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }

beforeEach(() => {
  pedirJson.mockReset()
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const abrir = async (datos: ReturnType<typeof materia>) => {
  pedirJson.mockResolvedValue({ data: datos })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: datos.nombre })
  return r
}

describe('L18-c · la materia', () => {
  it('«Practicar estos temas» arma la práctica con los temas que quedaron a reforzar', async () => {
    guardarFoto(window.sessionStorage, 57, { niveles: Object.fromEntries(temas.map((t) => [t, 'sin_datos'])), resultados: 0 })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    await abrir(materia())
    expect(await screen.findByText('Con tu práctica, para reforzar: Fracciones, Decimales y Geometría.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: P.practicarEstos }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const pedido = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(pedido.topics.map((t: { name: string }) => t.name)).toEqual(temas)
    expect(pedido.autodidactaTipo).toBe('practica')
  })

  it('«Lo que ya sabés» no se dibuja vacío; la nota de «Bien» se conserva', async () => {
    const { container } = await abrir(materia())
    expect(screen.queryByRole('heading', { name: A.loQueSabes })).toBeNull()
    expect(screen.getByRole('heading', { name: A.loQueReforzar })).toBeTruthy()
    expect(container.querySelector('[data-sin-bien-aun]')).toBeTruthy()
  })

  it('en el portal, «Guardá tu progreso» va debajo de «Cómo vas en cada unidad»', async () => {
    const { container } = await abrir(materia(portal))
    const grilla = container.querySelector('[data-progreso-unidades]')!
    const guardar = container.querySelector('[data-guardar-progreso]')!
    expect(grilla.compareDocumentPosition(guardar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
