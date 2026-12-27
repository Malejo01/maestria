// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/** L20-a (C408) · El orden de la materia propia: la acción del día primero y una sola vez. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T } from '@/lib/textos'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const corto = (n: number, temas = ['A']) => ({ fecha: enDias(n), temas, simulacro: true, corto: true })
const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: enDias(5),
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  temasEditables: true,
  practicas: 1,
  resultados: 2,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }],
  plan: [corto(0), corto(1)],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } },
  precioPase: 6000,
}
const lejos = { fechaExamen: enDias(20), plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }] }
const despues = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
const q = (c: Element, s: string) => c.querySelector(s) as HTMLElement

beforeEach(() => pedirJson.mockReset())
afterEach(cleanup)

describe('L20-a · el orden', () => {
  it('«Para hoy» va antes de «Tu avance», y «Tu avance» antes de los ajustes', async () => {
    const c = await montar(lejos)
    expect(despues(q(c, '[data-para-hoy]'), q(c, '[data-resumen-de-avance]'))).toBe(true)
    expect(despues(q(c, '[data-resumen-de-avance]'), q(c, '[data-ajustes-de-la-materia]'))).toBe(true)
  })

  it('en la semana del final, la caja va antes de «Tu avance»', async () => {
    const c = await montar()
    expect(despues(q(c, '[data-semana-del-final]'), q(c, '[data-resumen-de-avance]'))).toBe(true)
  })

  it('con resultados y sin diagnóstico, el botón del diagnóstico es secundario', async () => {
    await montar({ ...lejos, hizoDiagnostico: false })
    const boton = screen.getByRole('button', { name: T.hacerDiagnostico })
    expect(boton.className).toContain('border-borde-control')
  })

  it('el plegado abierto no suma margen arriba', async () => {
    const c = await montar()
    const clases = q(c, '[data-cambiar-de-la-materia]').className.split(' ')
    expect(clases).toEqual(expect.arrayContaining(['px-4', 'pb-4', 'pt-1']))
    expect(clases).not.toContain('pt-3')
  })
})

describe('L20-a · la semana del final no se repite', () => {
  it('sin pase, la caja dice «repasá lo que tenés que reforzar» una sola vez', async () => {
    const c = await montar()
    const caja = q(c, '[data-semana-del-final]')
    expect(caja.textContent?.match(/(repasá|practicá) lo que tenés que reforzar/g)).toHaveLength(1)
    expect(caja.textContent).toContain('El simulacro viene con el pase.')
  })

  it('«Para hoy» no se dibuja si solo repite lo que la caja manda a repasar', async () => {
    const c = await montar()
    expect(c.querySelector('[data-para-hoy]')).toBeNull()
  })

  it('C428 · tampoco si trae un tema de más: la caja ya ofrece repasar', async () => {
    const c = await montar({ plan: [corto(0, ['A', 'B'])] })
    expect(c.querySelector('[data-para-hoy]')).toBeNull()
  })

  it.each([
    ['no hay temas a reforzar', { estados: [] }],
    ['no hay cupo (dice el motivo)', { acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } } }],
  ])('«Para hoy» sigue si %s', async (_caso, extra) => {
    const c = await montar(extra)
    expect(c.querySelector('[data-para-hoy]')).not.toBeNull()
  })
})
