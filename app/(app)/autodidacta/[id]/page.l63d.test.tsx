// @vitest-environment jsdom
/** ux76 · «Me preparo solo»: en el tope y con el pase sin venderse. Datos ficticios. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { pedirJson, pase, sinCobro } = vi.hoisted(() => ({ pedirJson: vi.fn(), pase: vi.fn(), sinCobro: vi.fn() }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: (p: { textoDelPase: string | null; sinCobro?: string }) => { pase(p.textoDelPase); sinCobro(p.sinCobro); return null } }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T } from '@/lib/textos'

const base = {
  id: 57, nombre: 'Didáctica', fechaExamen: null, area: null, nivel: 'Superior', hizoDiagnostico: true, practicas: 2, resultados: 2, estados: [],
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  plan: [{ fecha: '2026-12-31', temas: ['A'], simulacro: false }, { fecha: '2027-01-01', temas: ['B'], simulacro: false }],
  acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } },
  precioPase: 6000 as number | null,
  practicoHoy: true,
  manana: { tipo: 'temas', temas: ['B'] },
}
const PARA_SEGUIR = 'Para seguirlo hace falta el pase.'

beforeEach(() => {
  pedirJson.mockReset()
  pase.mockReset()
  sinCobro.mockReset()
})
afterEach(cleanup)

async function montar(extra: object = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { name: T.plan })
}

describe('sin prácticas', () => {
  it('no dice «Listo por hoy» ni promete lo de mañana; el plan pide el pase', async () => {
    await montar()
    expect(screen.queryByText(T.paraHoyListo)).toBeNull()
    expect(screen.queryByText(/^Mañana/)).toBeNull()
    expect(screen.getByText(PARA_SEGUIR)).toBeTruthy()
  })
  it('sin pase a la venta no se nombra el pase ni se ofrece', async () => {
    await montar({ precioPase: null })
    expect(screen.queryByText(PARA_SEGUIR)).toBeNull()
    expect(pase.mock.calls.every(([texto]) => texto === null)).toBe(true)
  })
  it('en el tope del básico, con lo de hoy hecho, dice «Listo por hoy» y no promete lo de mañana', async () => {
    const basico = { renuevaEl: '2027-02-01', cupo: { diagnostico: 1, practica: 4 } }
    await montar({ acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 }, basico } })
    expect(screen.getByText(T.paraHoyListo)).toBeTruthy()
    expect(screen.queryByText(/^Mañana/)).toBeNull()
  })
  it('con prácticas, como siempre', async () => {
    await montar({ acceso: { pase: null, quedan: { diagnostico: 0, practica: 1, simulacro: 0 } } })
    expect(screen.getByText(T.paraHoyListo)).toBeTruthy()
    expect(screen.queryByText(PARA_SEGUIR)).toBeNull()
  })
})

describe('las gratis que quedan', () => {
  it('con una usada', () => {
    expect(T.gratis(1, false)).toBe('Te queda 1 práctica gratis.')
    expect(T.gratis(1, true)).toBe('Te queda 1 práctica gratis y el diagnóstico. El diagnóstico se descuenta cuando respondés la primera pregunta.')
    expect(T.gratis(2, false)).toBe('Gratis: 2 prácticas.')
  })
})

describe('ux81 · en el tope del gratis', () => {
  const sinResultados = { hizoDiagnostico: false, practicas: 0, resultados: 0, plan: [], practicoHoy: false }
  const abrir = async (extra: object) => {
    pedirJson.mockResolvedValueOnce({ data: { ...base, ...sinResultados, ...extra } })
    const r = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { level: 1 })
    return r.container
  }
  const NO_SE_PUEDE = 'Con el pase de la materia ($ 6.000) tenés simulacros y seguís practicando por 7 días. Todavía no se puede pagar desde acá.'
  const normal = (t: string | null) => (t ?? '').replace(/\u00a0/g, ' ')

  it('con precio y sin forma de pagar, lo dice con el precio', async () => {
    await abrir({ precioPase: null, precioPaseSinCobro: 6000 })
    expect(pase.mock.calls.length).toBeGreaterThan(0)
    expect(pase.mock.calls.every(([texto]) => texto === null)).toBe(true)
    expect(normal(sinCobro.mock.calls.at(-1)?.[0] as string)).toBe(NO_SE_PUEDE)
  })
  it('si se puede pagar, va la oferta y no ese texto', async () => {
    const c = await abrir({})
    expect(normal(c.textContent)).not.toContain('Todavía no se puede pagar')
    expect(normal(pase.mock.calls.at(-1)?.[0] as string)).toContain('6.000')
  })
  it('sin diagnóstico ni prácticas: ni «acá abajo» ni el botón apagado, y los días siguen', async () => {
    const c = await abrir({ fechaExamen: '2027-01-05' })
    expect(c.textContent).not.toContain(T.diagnosticoUsadoPracticar)
    expect(screen.queryByRole('button', { name: T.hacerDiagnostico })).toBeNull()
    expect(c.querySelector('[data-para-empezar]')).toBeNull()
    expect(c.textContent).toMatch(/Faltan \d+ días/)
  })
  it('con prácticas sin el diagnóstico, tampoco el botón apagado', async () => {
    await abrir({ resultados: 2, practicas: 2, plan: base.plan })
    expect(screen.queryByRole('button', { name: T.hacerDiagnostico })).toBeNull()
  })
  it('con una práctica por usar, como antes', async () => {
    const c = await abrir({ acceso: { pase: null, quedan: { diagnostico: 0, practica: 1, simulacro: 0 } } })
    expect(c.textContent).toContain(T.diagnosticoUsadoPracticar)
  })
})

describe('BAJA 4 · el 402 del diagnóstico sin pase a la venta', () => {
  it('conserva su mensaje, sin hablar de prácticas', async () => {
    const basico = { renuevaEl: '2027-02-01', cupo: { diagnostico: 1, practica: 4 } }
    pedirJson.mockResolvedValueOnce({ data: { ...base, hizoDiagnostico: false, practicas: 0, resultados: 0, plan: [], practicoHoy: false, precioPase: null, acceso: { pase: null, quedan: { diagnostico: 1, practica: 3, simulacro: 0 }, basico } } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 402, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ questions: [], error: 'del servidor', pase: true, motivo: 'tope_basico', renuevaEl: '2027-02-01' }) }))
    const { container } = render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: T.hacerDiagnostico }))
    await screen.findByText(T.topeDelBasico.diagnosticoSinPase(1, '1 de febrero'))
    expect(container.textContent).not.toContain('prácticas gratis de este mes')
    vi.unstubAllGlobals()
  })
})
