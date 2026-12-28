// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** L23-b (C428) · «Agendar» dentro de la tarjeta de la fecha, el orden fecha/sugerencia, el motivo sin cupo y el día de simulacro. Datos ficticios. */
const { pedirJson } = vi.hoisted(() => ({ pedirJson: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => <div data-testid="repaso" /> }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => <div data-testid="curso" />, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null }))

import MateriaAutodidactaPage from './page'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { AUTODIDACTA as T, AUTODIDACTA_SIN_FECHA as SF } from '@/lib/textos'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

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
  plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }],
  acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } },
  precioPase: 6000,
}

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
const q = (c: Element, s: string) => c.querySelector(s) as HTMLElement
const agendar = (c: Element) => c.querySelectorAll('[data-agendar-examen]')
const despues = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const generar = (c: Element) => q(c, '[data-practicar-a-medida] button[type="submit"]')

async function ponerLaFecha() {
  const c = await montar({ fechaExamen: null, plan: [] })
  pedirJson.mockResolvedValueOnce({ data: { fechaExamen: enDias(20) } })
  pedirJson.mockResolvedValueOnce({ data: base })
  fireEvent.change(screen.getByLabelText(T.fechaExamen), { target: { value: enDias(20) } })
  fireEvent.click(screen.getByRole('button', { name: SF.boton }))
  // La materia releída ya llegó (hay «Para hoy»).
  await waitFor(() => expect(c.querySelector('[data-para-hoy]')).not.toBeNull())
  return c
}
async function cambiarLaFecha(c: Element, dias: number) {
  pedirJson.mockResolvedValueOnce({ data: { fechaExamen: enDias(dias), pase: null, resultado: 'sin-pase' } })
  pedirJson.mockResolvedValueOnce({ data: { ...base, fechaExamen: enDias(dias) } })
  fireEvent.click(screen.getByRole('button', { name: T.cambiarFecha }))
  fireEvent.change(screen.getByLabelText(T.fechaNueva), { target: { value: enDias(dias) } })
  fireEvent.click(screen.getByRole('button', { name: T.guardarFecha }))
  await waitFor(() => expect(q(c, 'header [data-aviso-de-agendar]').textContent).toBe(T.calendario.agendarDeNuevo))
}

beforeEach(() => {
  pedirJson.mockReset()
  window.sessionStorage.clear()
})
afterEach(cleanup)

describe('C428 · la fecha puesta por primera vez', () => {
  it('«Agendar» queda en la tarjeta, después de «Listo», con su texto; una sola vez y sin aviso en el encabezado', async () => {
    const c = await ponerLaFecha()
    expect(agendar(c)).toHaveLength(1)
    const tarjeta = q(c, '[data-poner-la-fecha]')
    expect(tarjeta.contains(agendar(c)[0])).toBe(true)
    const listo = screen.getByText(SF.listo(fechaCompletaDeDiaAR(enDias(20))))
    const aviso = screen.getByText(T.calendario.agendarPrimera)
    expect(tarjeta.contains(aviso)).toBe(true)
    expect(despues(listo, aviso)).toBe(true)
    expect(despues(aviso, agendar(c)[0])).toBe(true)
    expect(q(c, 'header [data-aviso-de-agendar]').textContent).toBe('')
  })

  it('con Tab desde «Listo», el siguiente foco es «Agendar»', async () => {
    await ponerLaFecha()
    expect(document.activeElement).toBe(screen.getByText(SF.listo(fechaCompletaDeDiaAR(enDias(20)))))
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: T.calendario.boton }))
  })

  it('si después la cambia, como en C412: aviso y botón en el encabezado, uno solo', async () => {
    const c = await ponerLaFecha()
    await cambiarLaFecha(c, 30)
    expect(agendar(c)).toHaveLength(1)
    expect(agendar(c)[0].closest('header')).not.toBeNull()
    expect(screen.queryByText(T.calendario.agendarPrimera)).toBeNull()
  })

  it('cambiarla al mismo día tampoco duplica', async () => {
    const c = await ponerLaFecha()
    await cambiarLaFecha(c, 20)
    expect(agendar(c)).toHaveLength(1)
    expect(agendar(c)[0].closest('header')).not.toBeNull()
  })
})

describe('C428 · la fecha antes de la sugerencia', () => {
  it('«Examen el …» va antes de la sugerencia bajo el título', async () => {
    const curso = { curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio: true, sugerencia: { temas: ['A'], hasta: '2026-12-27T15:00:00.000Z' } }
    const { container } = render(
      <MateriaInicialProvider materia={base as never} curso={curso as never}>
        <MateriaAutodidactaPage />
      </MateriaInicialProvider>,
    )
    await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
    const fecha = screen.getByText(new RegExp(T.examenEl(fechaCompletaDeDiaAR(base.fechaExamen as string))))
    expect(despues(fecha, q(container, '[data-sugerencia-del-docente]'))).toBe(true)
  })

  it('y antes de la tarjeta del curso (quien todavía no decidió)', async () => {
    await montar()
    const fecha = screen.getByText(new RegExp(T.examenEl(fechaCompletaDeDiaAR(base.fechaExamen as string))))
    expect(despues(fecha, screen.getByTestId('curso'))).toBe(true)
  })
})

describe('C428 · el bloque de la fecha va junto', () => {
  it('al cambiarla: fecha, «Cambiar la fecha», aviso y «Agendar», y después la tarjeta del curso', async () => {
    const c = await montar()
    await cambiarLaFecha(c, 30)
    const enOrden = [
      // La materia releída llega después del aviso.
      await screen.findByText(new RegExp(T.examenEl(fechaCompletaDeDiaAR(enDias(30))))),
      screen.getByRole('button', { name: T.cambiarFecha }),
      q(c, 'header [data-aviso-de-agendar]'),
      agendar(c)[0],
      screen.getByTestId('curso'),
    ]
    enOrden.slice(1).forEach((el, i) => expect(despues(enOrden[i], el)).toBe(true))
  })

  it('y la sugerencia bajo el título también va después del bloque', async () => {
    const curso = { curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio: true, sugerencia: { temas: ['A'], hasta: '2026-12-27T15:00:00.000Z' } }
    const { container } = render(
      <MateriaInicialProvider materia={base as never} curso={curso as never}>
        <MateriaAutodidactaPage />
      </MateriaInicialProvider>,
    )
    await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
    const sugerencia = q(container, '[data-sugerencia-del-docente]')
    expect(despues(screen.getByRole('button', { name: T.cambiarFecha }), sugerencia)).toBe(true)
    expect(despues(q(container, 'header [data-aviso-de-agendar]'), sugerencia)).toBe(true)
  })
})

describe('C428 · sin cupo, el motivo una sola vez', () => {
  const sinCupo = { acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } } }

  it('C461 · con «Para hoy», el motivo lo dice ella y la caja del pase no lo repite; no hay formulario', async () => {
    const c = await montar(sinCupo)
    expect(c.querySelectorAll('[data-sin-cupo-hoy]')).toHaveLength(1)
    expect(screen.queryByText(T.gratis(0))).toBeNull()
    expect(c.querySelector('[data-pase="gratis"]')).not.toBeNull()
    expect(c.querySelector('[data-practicar-a-medida]')).toBeNull()
  })

  it('sin «Para hoy», el motivo lo dice la caja, una sola vez', async () => {
    const c = await montar({ ...sinCupo, plan: [] })
    expect(screen.getAllByText(T.gratis(0))).toHaveLength(1)
    expect(screen.getByText(T.gratis(0)).closest('[data-pase]')).not.toBeNull()
    expect(c.querySelector('[data-practicar-a-medida]')).toBeNull()
  })

  it('con cupo, «Generar» no referencia la caja', async () => {
    const c = await montar()
    expect(generar(c).getAttribute('aria-describedby')).toBeNull()
  })
})

describe('C428 · día de simulacro en la semana del final', () => {
  const dia = { fecha: enDias(0), temas: ['A', 'B'], simulacro: true }

  it('si la caja ofrece repasar, «Para hoy» no se dibuja y el repaso espaciado sale', async () => {
    const c = await montar({ fechaExamen: enDias(5), plan: [dia] })
    expect(q(c, '[data-semana-del-final]')).not.toBeNull()
    expect(c.querySelector('[data-para-hoy]')).toBeNull()
    expect(screen.getAllByTestId('repaso')).toHaveLength(1)
  })

  it('si la caja no ofrece repasar (sin temas para reforzar), «Para hoy» sigue', async () => {
    const c = await montar({ fechaExamen: enDias(5), plan: [dia], estados: [] })
    expect(c.querySelector('[data-para-hoy]')).not.toBeNull()
  })

  it('sin cupo, «Para hoy» sigue: dice a dónde ir', async () => {
    const c = await montar({ fechaExamen: enDias(5), plan: [dia], acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } } })
    expect(c.querySelector('[data-para-hoy] [data-sin-cupo-hoy]')).not.toBeNull()
  })
})
