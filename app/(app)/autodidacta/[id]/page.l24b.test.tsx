// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

/** L24-b (C432) · «Practicar hoy» (#para-hoy) llega a algo aunque «Para hoy» no se dibuje. Datos ficticios. */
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
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null }))

import MateriaAutodidactaPage from './page'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: enDias(20),
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  practicas: 1,
  resultados: 2,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }],
  plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } },
  precioPase: 6000,
}

const destinos: Element[] = []

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  await waitFor(() => expect(destinos).toHaveLength(1))
  const ids = [...r.container.querySelectorAll('[id]')].map((e) => e.id)
  expect(new Set(ids).size).toBe(ids.length)
  return r.container
}

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockResolvedValue({ error: 'sin red' })
  window.sessionStorage.clear()
  destinos.length = 0
  Element.prototype.scrollIntoView = function (this: Element) {
    destinos.push(this)
  }
  window.history.replaceState(null, '', '/autodidacta/57#para-hoy')
})
afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/autodidacta/57')
})

describe('C432 · el destino queda a la vista bajo la barra pegada', () => {
  it.each([
    ['«Para hoy»', {}],
    ['la caja', { fechaExamen: enDias(5), plan: [] }],
    ['la caja del día del examen', { fechaExamen: enDias(0), plan: [] }],
    ['la caja del examen sin temas para reforzar', { fechaExamen: enDias(0), plan: [], estados: [] }],
    ['«Para empezar»', { hizoDiagnostico: false, resultados: 0, practicas: 0, estados: [], plan: [] }],
    ['«¿Cómo te fue?»', { fechaExamen: enDias(-3), plan: [] }],
    ['la práctica a medida', { fechaExamen: null, plan: [] }],
  ])('%s lleva scroll-mt-24', async (_nombre, extra) => {
    await montar(extra)
    expect(destinos[0].classList.contains('scroll-mt-24')).toBe(true)
  })
})

describe('C432 · el destino de #para-hoy', () => {
  it('con «Para hoy», a su título, como antes', async () => {
    const c = await montar()
    expect(destinos[0]).toBe(c.querySelector('h2#para-hoy'))
  })

  it('día de simulacro en la semana del final: a la caja', async () => {
    const c = await montar({ fechaExamen: enDias(5), plan: [{ fecha: enDias(0), temas: ['A', 'B'], simulacro: true }] })
    expect(c.querySelector('[data-para-hoy]')).toBeNull()
    expect(destinos[0]).toBe(c.querySelector('[data-semana-del-final]'))
  })

  it('día de simulacro sin temas flojos: «Para hoy» se dibuja sin botón, así que va a la caja', async () => {
    const c = await montar({ fechaExamen: enDias(5), estados: [], plan: [{ fecha: enDias(0), temas: ['A', 'B'], simulacro: true }] })
    expect(c.querySelector('[data-para-hoy]')).not.toBeNull()
    expect(c.querySelector('[data-practica-de-hoy] button')).toBeNull()
    expect(destinos[0]).toBe(c.querySelector('[data-semana-del-final]'))
  })

  it('el día del examen (sin plan): a la caja', async () => {
    const c = await montar({ fechaExamen: enDias(0), plan: [] })
    expect(destinos[0]).toBe(c.querySelector('[data-semana-del-final]'))
  })

  it('con el examen pasado: a «¿Cómo te fue?», antes que la práctica a medida', async () => {
    const c = await montar({ fechaExamen: enDias(-3), plan: [] })
    expect(c.querySelector('[data-semana-del-final]')).toBeNull()
    expect(destinos[0]).toBe(c.querySelector('[data-post-examen]'))
  })

  it('sin «Para hoy», caja ni «¿Cómo te fue?» (sin fecha): a la práctica a medida', async () => {
    const c = await montar({ fechaExamen: null, plan: [] })
    expect(destinos[0]).toBe(c.querySelector('[data-practicar-a-medida]'))
  })

  it('sin resultados: a «Para empezar»', async () => {
    const c = await montar({ hizoDiagnostico: false, resultados: 0, practicas: 0, estados: [], plan: [] })
    expect(destinos[0]).toBe(c.querySelector('[data-para-empezar]'))
  })

  it('sin #para-hoy no se desplaza', async () => {
    window.history.replaceState(null, '', '/autodidacta/57')
    pedirJson.mockResolvedValueOnce({ data: base })
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
    expect(destinos).toHaveLength(0)
  })
})
