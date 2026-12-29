// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** C651 · «Generar» y «Empezar con N» no pisan el cuestionario a medias sin preguntar. Datos ficticios. */
const { pedirJson, pedirAlServidor } = vi.hoisted(() => ({ pedirJson: vi.fn(), pedirAlServidor: vi.fn() }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/viewer-cliente', () => ({ viewerIdConocido: () => 'u1', obtenerViewerId: async () => 'u1' }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn(), retomarQuiz: vi.fn(), finishQuiz: vi.fn(), currentQuiz: null }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'x', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/como-te-fue', () => ({ ComoTeFue: () => null }))

import MateriaAutodidactaPage from './page'
import { CUESTIONARIO_EMPEZADO as C } from '@/lib/textos'

const CLAVE = 'maestria:borrador:u1:materia-57'
const preguntas = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, type: 'multiple_choice' }))
function dejarBorrador() {
  const huella = (p: unknown) => {
    let h = 5381
    for (const c of JSON.stringify(p)) h = ((h << 5) + h + c.charCodeAt(0)) | 0
    return (h >>> 0).toString(36)
  }
  window.localStorage.setItem(CLAVE, JSON.stringify({ version: 1, id: 'materia-57', ordenDePreguntas: preguntas.map((p) => p.id), huellas: preguntas.map(huella), preguntas, config: { subject: 'autodidacta-57', subjectName: 'Didáctica', autodidacta: { programId: 57, tipo: 'practica' } }, answers: [{ questionId: 'q0' }, { questionId: 'q1' }, { questionId: 'q2' }], currentIndex: 3, startedAt: null, venceEl: null, actualizadoEl: new Date().toISOString() }))
}

const base = {
  id: 57, nombre: 'Didáctica', fechaExamen: null, area: null, nivel: 'Superior', temasEditables: true, precioPase: 6000,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  hizoDiagnostico: true, practicas: 1, resultados: 1,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }], plan: [],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } },
}

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
const generar = (c: Element) => fireEvent.submit(c.querySelector('[data-practicar-a-medida]') as HTMLFormElement)
const dialogos = () => screen.queryAllByRole('dialog', { name: C.titulo })

beforeEach(() => {
  pedirJson.mockReset()
  pedirAlServidor.mockReset().mockReturnValue(new Promise(() => {}))
  vi.stubGlobal('fetch', pedirAlServidor)
  window.localStorage.clear()
  window.history.replaceState(null, '', '/autodidacta/57')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const generaciones = () => pedirAlServidor.mock.calls.filter(([url]) => url === '/api/generate-quiz')

describe('L53 · C651', () => {
  it('sin nada a medias, «Generar» genera directo', async () => {
    const c = await montar()
    generar(c)
    await waitFor(() => expect(generaciones()).toHaveLength(1))
    expect(dialogos()).toHaveLength(0)
  })

  it('con uno a medias, pregunta antes y no pide nada; «Salir» lo deja como estaba', async () => {
    const c = await montar()
    dejarBorrador()
    generar(c)
    expect(await screen.findByText(C.progreso(3, 10))).toBeTruthy()
    expect(generaciones()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: C.salir }))
    expect(dialogos()).toHaveLength(0)
    expect(generaciones()).toHaveLength(0)
    expect(window.localStorage.getItem(CLAVE)).not.toBeNull()
  })

  it('«Empezar de nuevo» confirmado lo descarta y genera', async () => {
    const c = await montar()
    dejarBorrador()
    generar(c)
    fireEvent.click(await screen.findByRole('button', { name: C.empezarDeNuevo }))
    fireEvent.click(await screen.findByRole('button', { name: C.confirmar.si }))
    await waitFor(() => expect(generaciones()).toHaveLength(1))
    expect(window.localStorage.getItem(CLAVE)).toBeNull()
  })

  it('el diagnóstico tampoco lo pisa sin preguntar', async () => {
    const c = await montar({ hizoDiagnostico: false, resultados: 0, practicas: 0, estados: [] })
    dejarBorrador()
    fireEvent.click(c.querySelector('[data-para-empezar] button') as HTMLElement)
    expect(await screen.findByText(C.progreso(3, 10))).toBeTruthy()
    expect(generaciones()).toHaveLength(0)
  })

  it('?practicar= con uno a medias: un solo diálogo y nada pedido', async () => {
    dejarBorrador()
    window.history.replaceState(null, '', '/autodidacta/57?practicar=A')
    await montar()
    await waitFor(() => expect(dialogos().length).toBeGreaterThan(0))
    expect(dialogos()).toHaveLength(1)
    expect(generaciones()).toHaveLength(0)
  })
})
