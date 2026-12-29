// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

/** L58 · C690 (abrir el diagnóstico pedido) y C693 (el plan sin cupo). Datos ficticios. */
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
import { pedirDiagnosticoAlAbrir } from '@/lib/abrir-diagnostico'
import { AUTODIDACTA as T } from '@/lib/textos'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const quedan = (practica: number, simulacro = 0, diagnostico = 1) => ({ pase: null, quedan: { diagnostico, practica, simulacro } })
const basico = (practica: number) => ({ acceso: { ...quedan(practica), basico: { cupo: { practica: 4, diagnostico: 1 }, renuevaEl: enDias(10) } } })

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

const nueva = { hizoDiagnostico: false, resultados: 0, practicas: 0, estados: [], plan: [] }
const fetchFalso = vi.fn(async () => new Response(JSON.stringify({ error: 'corte' }), { status: 500 }))
beforeEach(() => {
  fetchFalso.mockClear()
  vi.stubGlobal('fetch', fetchFalso)
})
const pedidos = () => fetchFalso.mock.calls.map((c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)).autodidactaTipo)

describe('C690 · el diagnóstico pedido desde afuera', () => {
  it('con el pedido, la materia nueva abre el diagnóstico sola y una sola vez', async () => {
    pedirDiagnosticoAlAbrir(57)
    await montar(nueva)
    await waitFor(() => expect(pedidos()).toEqual(['diagnostico']))
  })

  it('con un borrador a medias, el aviso de la entrada se calla: pregunta uno solo', async () => {
    pedirDiagnosticoAlAbrir(57)
    await montar(nueva)
    await waitFor(() => expect(document.querySelector('[data-borrador-de-entrada]')!.getAttribute('data-borrador-de-entrada')).toBe('callado'))
  })

  it.each([
    ['sin pedido', false, nueva],
    ['con el diagnóstico ya hecho', true, {}],
    ['sin diagnóstico gratis', true, { ...nueva, acceso: quedan(2, 0, 0) }],
    ['pasado el examen', true, { ...nueva, fechaExamen: enDias(-1) }],
  ])('%s no genera nada', async (_caso, conPedido, extra) => {
    if (conPedido) pedirDiagnosticoAlAbrir(57)
    await montar(extra)
    await new Promise((r) => setTimeout(r, 0))
    expect(fetchFalso).not.toHaveBeenCalled()
  })
})

describe('C693 · el plan sin cupo', () => {
  const plan = [{ fecha: enDias(0), temas: ['A'], simulacro: false }, { fecha: enDias(1), temas: ['B'], simulacro: false }]
  const aviso = () => document.querySelector('[data-plan-sin-cupo]')

  it('con «Para hoy» a la vista el motivo ya está dicho: el plan no lo repite', async () => {
    await montar({ plan, acceso: quedan(0, 0, 0) })
    expect(document.querySelector('[data-sin-cupo-hoy]')).toBeTruthy()
    expect(aviso()).toBeNull()
  })

  it('sin «Para hoy», remite al aviso de cupo y no ofrece practicar', async () => {
    // En los días finales, con lo de hoy hecho y simulacro, «Para hoy» no se dibuja.
    const finales = [{ fecha: enDias(0), temas: ['A'], simulacro: true }, plan[1]]
    await montar({ plan: finales, fechaExamen: enDias(3), practicoHoy: true, acceso: quedan(0, 1, 0) })
    expect(document.querySelector('[data-para-hoy]')).toBeNull()
    expect(aviso()!.textContent).toBe(T.lista.sinCupo)
    expect(aviso()!.closest('section')!.textContent).not.toContain('Practicar')
  })

  it('con el tope del básico lo dice su bloque: el plan no lo repite (C461)', async () => {
    await montar({ plan, ...basico(0) })
    expect(aviso()).toBeNull()
  })

  it('con cupo no dice nada', async () => {
    await montar({ plan })
    expect(screen.getByRole('heading', { name: T.plan })).toBeTruthy()
    expect(aviso()).toBeNull()
  })
})
