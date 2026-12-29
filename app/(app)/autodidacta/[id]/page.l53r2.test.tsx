// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L53-r2 · Con ?practicar=, al «Salir» del aviso se vuelve a ofrecer el cuestionario empezado. Datos ficticios. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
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

const preguntas = [{ id: 'q0' }, { id: 'q1' }]
const huella = (p: unknown) => {
  let h = 5381
  for (const c of JSON.stringify(p)) h = ((h << 5) + h + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

beforeEach(() => {
  window.localStorage.clear()
  window.localStorage.setItem('maestria:borrador:u1:materia-57', JSON.stringify({ version: 1, id: 'materia-57', ordenDePreguntas: ['q0', 'q1'], huellas: preguntas.map(huella), preguntas, config: { subject: 'autodidacta-57', autodidacta: { programId: 57, tipo: 'practica' } }, answers: [{ questionId: 'q0' }], currentIndex: 1, startedAt: null, venceEl: null, actualizadoEl: new Date().toISOString() }))
  window.history.replaceState(null, '', '/autodidacta/57?practicar=A')
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L53-r2 · «Salir» con ?practicar=', () => {
  it('queda «Seguir donde estaba» a la vista', async () => {
    pedirJson.mockResolvedValueOnce({ data: { id: 57, nombre: 'Didáctica', fechaExamen: null, area: null, nivel: 'Superior', temasEditables: true, unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }] }], hizoDiagnostico: true, practicas: 1, resultados: 1, estados: [], plan: [], acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } } } })
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: C.salir }))
    await waitFor(() => expect(screen.getByRole('button', { name: C.seguir })).toBeTruthy())
    expect(screen.getAllByRole('dialog', { name: C.titulo })).toHaveLength(1)
  })
})
