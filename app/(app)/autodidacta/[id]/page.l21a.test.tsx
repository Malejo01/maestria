// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L21-a · «Agendar» a la vista cuando la fecha se pone o cambia (C412) y un solo botón primario (C413). Datos ficticios. */
const { pedirJson, refresh } = vi.hoisted(() => ({ pedirJson: vi.fn(), refresh: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null }))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T } from '@/lib/textos'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const dia = (simulacro: boolean) => ({ fecha: enDias(0), temas: ['A'], simulacro })
const base = {
  id: 57,
  nombre: 'Didáctica',
  fechaExamen: enDias(20) as string | null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  temasEditables: true,
  practicas: 1,
  resultados: 2,
  estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }],
  plan: [dia(false)],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } },
  precioPase: 6000,
}
const sinResultados = { hizoDiagnostico: false, practicas: 0, resultados: 0, estados: [] }
const portal = { portal: { slug: 'isft', nombre: 'ISFT' } }

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
const q = (c: Element, s: string) => c.querySelector(s) as HTMLElement
const esPrimario = (b: Element) => /(^|\s)bg-accion(\s|$)/.test(b.className)
const generar = (c: Element) => q(c, '[data-practicar-a-medida] button[type="submit"]')
const agendar = (c: Element) => c.querySelectorAll('[data-agendar-examen]')

beforeEach(() => {
  pedirJson.mockReset()
  refresh.mockReset()
  window.sessionStorage.clear()
})
afterEach(cleanup)

describe('C412 · «Agendar» a la vista', () => {
  it('sin cambiar nada en la visita, el botón está solo en el plegado', async () => {
    const c = await montar()
    expect(agendar(c)).toHaveLength(1)
    expect(agendar(c)[0].closest('[data-ajustes-de-la-materia]')).not.toBeNull()
  })

  function arriba(c: Element, aviso: string) {
    expect(agendar(c)).toHaveLength(1)
    const boton = agendar(c)[0]
    expect(boton.closest('[data-ajustes-de-la-materia]')).toBeNull()
    expect(boton.closest('header')).not.toBeNull()
    const region = q(c, 'header [data-aviso-de-agendar]')
    expect(region.textContent).toBe(aviso)
    expect(Boolean(region.compareDocumentPosition(boton) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  }

  it('al cambiar la fecha, sale en el encabezado con «agendarDeNuevo»', async () => {
    const c = await montar()
    pedirJson.mockResolvedValueOnce({ data: { fechaExamen: enDias(30), pase: null, resultado: 'sin-pase' } })
    pedirJson.mockResolvedValueOnce({ data: { ...base, fechaExamen: enDias(30) } })
    fireEvent.click(screen.getByRole('button', { name: T.cambiarFecha }))
    fireEvent.change(screen.getByLabelText(T.fechaNueva), { target: { value: enDias(30) } })
    fireEvent.click(screen.getByRole('button', { name: T.guardarFecha }))
    await waitFor(() => expect(q(c, 'header [data-aviso-de-agendar]').textContent).not.toBe(''))
    arriba(c, T.calendario.agendarDeNuevo)
  })
})

describe('C413 · un solo botón primario', () => {
  it('con el primario de «Para hoy», «Generar» es secundario', async () => {
    const c = await montar()
    expect(esPrimario(q(c, '[data-practica-de-hoy] button'))).toBe(true)
    expect(esPrimario(generar(c))).toBe(false)
    expect(generar(c).className).toContain('border-borde-control')
  })

  it('en un día de repaso fuera de la semana del final, «Generar» es secundario', async () => {
    const c = await montar({ plan: [dia(true)] })
    expect(esPrimario(screen.getByRole('button', { name: T.repasoDeHoy }))).toBe(true)
    expect(esPrimario(generar(c))).toBe(false)
  })

  it.each([
    ['la práctica de hoy hecha', { practicoHoy: true }],
    ['sin plan', { plan: [] }],
  ])('con %s, «Generar» es primario', async (_caso, extra) => {
    const c = await montar(extra)
    expect(generar(c).className).toMatch(/(^|\s)bg-accion(\s|$)/)
  })

  it('sin cupo no hay «Generar» (C461) ni botón en «Para hoy»', async () => {
    const c = await montar({ acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } } })
    expect(generar(c)).toBeNull()
    expect(c.querySelector('[data-para-hoy] button')).toBeNull()
  })

  it('sin resultados y con el diagnóstico disponible, «Generar» es secundario', async () => {
    const c = await montar(sinResultados)
    expect(esPrimario(screen.getByRole('button', { name: T.hacerDiagnostico }))).toBe(true)
    expect(esPrimario(generar(c))).toBe(false)
  })

  it('sin resultados y con el diagnóstico usado, «Generar» es primario', async () => {
    const c = await montar({ ...sinResultados, acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } } })
    expect(esPrimario(generar(c))).toBe(true)
  })

  it('en el portal con resultados, «Generar» es primario', async () => {
    const c = await montar(portal)
    expect(esPrimario(generar(c))).toBe(true)
  })

  // L34-a (C484): el primer día el principal es «Empezar con 5 preguntas», arriba.
  it('C656 · en el portal sin resultados no hay botón abajo: queda solo el de arriba', async () => {
    const c = await montar({ ...portal, ...sinResultados })
    expect(generar(c)).toBeNull()
  })
})

describe('C413 · el primario de la caja de la semana del final', () => {
  // Sin plan no hay «Para hoy»: el único primario posible es el de la caja.
  const semana = { fechaExamen: enDias(5), plan: [] }
  const acceso = (practica: number, simulacro: number) => ({ acceso: { pase: null, quedan: { diagnostico: 0, practica, simulacro } } })
  const botonDeLaCaja = (c: Element) => q(c, '[data-semana-del-final] button')

  it.each([
    ['«Hacer el simulacro»', acceso(2, 1)],
    ['«Repasar lo que hay que reforzar»', {}],
    ['«Practicar de todo el programa»', { estados: [] }],
    ['repasar el día del examen', { fechaExamen: enDias(0) }],
  ])('con %s, «Generar» es secundario', async (_caso, extra) => {
    const c = await montar({ ...semana, ...extra })
    expect(esPrimario(botonDeLaCaja(c))).toBe(true)
    expect(esPrimario(generar(c))).toBe(false)
  })

  it('repasar deshabilitado el día del examen (hay simulacro y no quedan prácticas): sigue primario y sin «Generar» (C461)', async () => {
    const c = await montar({ ...semana, fechaExamen: enDias(0), ...acceso(0, 1) })
    expect(esPrimario(botonDeLaCaja(c))).toBe(true)
    expect(generar(c)).toBeNull()
  })

  it('sin cupo, ni botón en la caja ni «Generar» (C461)', async () => {
    const c = await montar({ ...semana, ...acceso(0, 0) })
    expect(botonDeLaCaja(c)).toBeNull()
    expect(generar(c)).toBeNull()
  })

  it.each([
    ['con lo de hoy hecho (la caja va en secundario)', { practicoHoy: true }],
    ['el día del examen sin temas para reforzar (sin botón)', { fechaExamen: enDias(0), estados: [] }],
  ])('%s, «Generar» es primario', async (_caso, extra) => {
    const c = await montar({ ...semana, ...extra })
    const boton = botonDeLaCaja(c)
    expect(boton !== null && esPrimario(boton)).toBe(false)
    expect(generar(c).className).toMatch(/(^|\s)bg-accion(\s|$)/)
  })
})
