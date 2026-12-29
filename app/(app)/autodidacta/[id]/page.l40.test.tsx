// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L40-a (H1, H2) · Dónde se ofrece el pase antes, el día y después del examen. Datos ficticios. */
const { pedirJson, curso } = vi.hoisted(() => ({ pedirJson: vi.fn(), curso: { avisar: null as null | ((temas: string[]) => void), practicar: undefined as undefined | ((temas: string[]) => void), secundario: undefined as undefined | boolean } }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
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
const sinCupo = { acceso: quedan(0, 0, 0) }
const portal = { portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }
const sinResultados = { hizoDiagnostico: false, resultados: 0, practicas: 0, estados: [], plan: [] }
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

const pases = (c: Element) => c.querySelectorAll('[data-pase-con-codigo]')

describe.each([
  ['el día anterior', 1, 1],
  ['el día del examen', 0, 1],
  ['el día después', -1, 0],
])('L40-a · sin cupo, %s', (_momento, dias, cuantos) => {
  it.each([
    ['con resultados', {}],
    ['sin resultados', sinResultados],
    ['en el portal', portal],
  ])('%s', async (_caso, extra) => {
    const c = await montar({ ...sinCupo, ...extra, fechaExamen: enDias(dias), plan: [] })
    expect(pases(c)).toHaveLength(cuantos)
    expect(c.textContent).toContain(T.gratis(0))
  })

  it('con el tope del básico', async () => {
    const c = await montar({ ...basico(0), fechaExamen: enDias(dias), plan: [] })
    expect(pases(c)).toHaveLength(cuantos)
    const caja = c.querySelector('[data-tope-del-basico]') as HTMLElement
    expect(caja.textContent).toContain(cuantos ? 'seguí ahora con un pase' : 'tenés 4 más.')
    if (!cuantos) expect(caja.textContent).not.toMatch(/\bpase\b/i)
  })
})

describe('L40-a · sin fecha y con cupo pasado el examen', () => {
  it('sin fecha y sin cupo se ofrece', async () => {
    const c = await montar({ ...sinCupo, fechaExamen: null, plan: [] })
    expect(pases(c)).toHaveLength(1)
  })

  it('pasado el examen con cupo no se ofrece (L33)', async () => {
    const c = await montar({ fechaExamen: enDias(-1), plan: [] })
    expect(pases(c)).toHaveLength(0)
  })

  it('con el pase vigente no se ofrece', async () => {
    const c = await montar({ acceso: { pase: '2027-12-31', quedan: { diagnostico: null, practica: null, simulacro: null } } })
    expect(pases(c)).toHaveLength(0)
    expect(c.querySelector('[data-pase="vigente"]')).not.toBeNull()
  })
})
