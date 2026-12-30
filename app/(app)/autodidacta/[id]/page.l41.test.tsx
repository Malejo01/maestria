// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L41 (C534, C536, C538, C539) · Lo que la pantalla de la materia promete y muestra. Datos ficticios. */
const { pedirJson, curso } = vi.hoisted(() => ({ pedirJson: vi.fn(), curso: { avisar: null as null | ((temas: string[]) => void), practicar: undefined as undefined | ((temas: string[]) => void), secundario: undefined as undefined | boolean } }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => <div data-testid="repaso" /> }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: ({ dias }: { dias: number | null }) => <p data-pase-con-codigo="" data-dias={String(dias)}>el pase</p> }))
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

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const quedan = (practica: number, simulacro = 0, diagnostico = 1) => ({ pase: null, quedan: { diagnostico, practica, simulacro } })
const sinCupo = { acceso: quedan(0, 0, 0) }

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

describe('C534 · el pase recibe los días hasta el examen', () => {
  it.each([
    ['con el examen por delante', enDias(20), '20'],
    ['sin fecha', null, 'null'],
    ['el día del examen', enDias(0), '0'],
  ])('%s', async (_caso, fechaExamen, dias) => {
    const c = await montar({ fechaExamen, plan: [] })
    expect(c.querySelector('[data-pase-con-codigo]')?.getAttribute('data-dias')).toBe(dias)
  })
})

describe('C538 · en la semana del final sin cupo', () => {
  it('no hay caja y «Para hoy» queda', async () => {
    const c = await montar({ ...sinCupo, fechaExamen: enDias(5) })
    expect(c.querySelector('[data-semana-del-final]')).toBeNull()
    expect(c.querySelector('[data-sin-cupo-hoy]')).not.toBeNull()
  })

  // ux76 (L63): sin prácticas no hay «listo por hoy».
  it('con la práctica de hoy hecha, «Para hoy» no dice que está listo ni promete lo de mañana', async () => {
    const c = await montar({ ...sinCupo, fechaExamen: enDias(5), practicoHoy: true, manana: { tipo: 'temas', temas: ['B'] } })
    expect(c.querySelector('[data-listo-por-hoy]')).toBeNull()
    expect(c.querySelector('[data-manana]')).toBeNull()
    expect(c.querySelector('[data-sin-cupo-hoy]')).not.toBeNull()
  })
})

describe('C539 · sin cupo, el enlace queda en la materia', () => {
  it('lleva a «Cómo vas en cada unidad»', async () => {
    const c = await montar(sinCupo)
    const linea = c.querySelector('[data-sin-cupo-hoy]') as HTMLElement
    expect(linea.textContent).toBe('Ya usaste las prácticas gratis en esta materia. Podés mirar cómo vas en cada unidad.')
    expect(linea.querySelector('a')?.getAttribute('href')).toBe('#progreso-unidades')
    expect(c.querySelector('#progreso-unidades')).not.toBeNull()
  })
})
