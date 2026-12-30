// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

/** L59 (K1) · El simulacro se confirma antes de generarlo. Datos ficticios. */
const { pedirJson, curso } = vi.hoisted(() => ({ pedirJson: vi.fn(), curso: { avisar: null as null | ((temas: string[]) => void), practicar: undefined as undefined | ((temas: string[]) => void), secundario: undefined as undefined | boolean } }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: ({ callado }: { callado?: boolean }) => <div data-borrador-de-entrada={callado ? 'callado' : 'a-la-vista'} />, hayPracticaAMedias: () => false }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => <div data-testid="repaso" /> }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => <p data-pase-con-codigo="">el pase</p> }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: (p: { alMostrarSugerencia: (t: string[]) => void; alPracticar?: (t: string[]) => void; secundario?: boolean }) => {
  curso.secundario = p.secundario
  curso.avisar = p.alMostrarSugerencia
  curso.practicar = p.alPracticar
  return <div data-testid="curso" />
}, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: ({ momento }: { momento: string }) => <div data-encuesta={momento} /> }))
vi.mock('@/components/autodidacta/como-te-fue', () => ({ ComoTeFue: () => <div data-testid="como-te-fue" /> }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T } from '@/lib/textos'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const quedan = (practica: number, simulacro = 0, diagnostico = 1) => ({ pase: null, quedan: { diagnostico, practica, simulacro } })

const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: enDias(20) as string | null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  temasEditables: true,
  practicas: 3,
  resultados: 3,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }],
  plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }],
  acceso: quedan(2),
  precioPase: 6000,
}

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
beforeEach(() => {
  pedirJson.mockReset()
  window.sessionStorage.clear()
  window.history.replaceState(null, '', '/autodidacta/57')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const fetchFalso = vi.fn(async () => new Response(JSON.stringify({ error: 'corte' }), { status: 500 }))
beforeEach(() => {
  fetchFalso.mockClear()
  vi.stubGlobal('fetch', fetchFalso)
})

async function tocarSimulacro() {
  await montar({ acceso: { pase: enDias(30), quedan: { diagnostico: null, practica: null, simulacro: null } } })
  const boton = screen.getByRole('button', { name: T.empezarSimulacro(10, 15) })
  boton.focus()
  fireEvent.click(boton)
  return { boton, dialogo: await screen.findByRole('alertdialog') }
}

describe('K1 · confirmar el simulacro', () => {
  it('pregunta con la cantidad y todavía no pide nada', async () => {
    const { dialogo } = await tocarSimulacro()
    expect(within(dialogo).getByText('¿Armamos un simulacro de 10 preguntas?')).toBeTruthy()
    expect(fetchFalso).not.toHaveBeenCalled()
  })

  it('al confirmar se genera', async () => {
    const { dialogo } = await tocarSimulacro()
    fireEvent.click(within(dialogo).getByRole('button', { name: T.confirmarSimulacro.si }))
    await waitFor(() => expect(fetchFalso).toHaveBeenCalledTimes(1))
  })

  it('al cancelar no se genera y el foco vuelve al botón', async () => {
    const { boton, dialogo } = await tocarSimulacro()
    fireEvent.click(within(dialogo).getByRole('button', { name: T.confirmarSimulacro.no }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(fetchFalso).not.toHaveBeenCalled()
  })
})
