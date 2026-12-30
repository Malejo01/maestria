// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L30-b (C458–C461 y el plan de C463) · Un solo camino por vez en la materia. Datos ficticios. */
const { pedirJson, curso } = vi.hoisted(() => ({ pedirJson: vi.fn(), curso: { avisar: null as null | ((temas: string[]) => void), practicar: undefined as undefined | ((temas: string[]) => void) } }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => <div data-testid="repaso" /> }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => <p data-pase-con-codigo="">el pase</p> }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: (p: { alMostrarSugerencia: (t: string[]) => void; alPracticar?: (t: string[]) => void }) => {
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
const conPase = { acceso: { pase: '2027-12-31', quedan: { diagnostico: null, practica: null, simulacro: null } } }
const portal = { portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }
const sinResultados = { hizoDiagnostico: false, resultados: 0, practicas: 0, estados: [], plan: [] }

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
const q = (c: Element, s: string) => c.querySelector(s) as HTMLElement
const despues = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const esPrimario = (b: Element) => /(^|\s)bg-accion(\s|$)/.test(b.className)
const formulario = (c: Element) => q(c, '[data-practicar-a-medida]')
const generar = (c: Element) => q(c, '[data-practicar-a-medida] button[type="submit"]')
const plegado = (c: Element) => c.querySelector('[data-practicar-plegado]') as HTMLDetailsElement

beforeEach(() => {
  pedirJson.mockReset()
  window.sessionStorage.clear()
  window.history.replaceState(null, '', '/autodidacta/57')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('C458 · después del examen, ningún «Generar» primario', () => {
  const vencido = { fechaExamen: enDias(-1), plan: [] }

  it.each([
    ['con cupo', {}],
    ['con pase', conPase],
    // El portal no tiene «ya rindió» (C487): su caso está en page.l34.test.tsx.
    ['sin resultados y con el diagnóstico usado', { ...sinResultados, acceso: quedan(2, 0, 0) }],
  ])('%s, «Generar» es secundario', async (_caso, extra) => {
    const c = await montar({ ...vencido, ...extra })
    expect(esPrimario(generar(c))).toBe(false)
  })

  it('sin resultados, el diagnóstico ni se ofrece (C473) y no queda ningún primario', async () => {
    const c = await montar({ ...vencido, ...sinResultados })
    expect(screen.queryByRole('button', { name: T.hacerDiagnostico })).toBeNull()
    expect(Array.from(c.querySelectorAll('button')).filter(esPrimario)).toHaveLength(0)
  })
})

describe('C459 · la encuesta, al final y nunca en la semana del final', () => {
  const encuesta = (c: Element) => c.querySelector('[data-encuesta="segunda_practica"]')

  it.each([
    ['con resultados', {}],
    ['sin resultados', sinResultados],
    ['sin cupo', sinCupo],
  ])('%s, es el último bloque de la página', async (_caso, extra) => {
    const c = await montar({ ...extra, practicas: 3 })
    const pagina = q(c, '[data-materia-autodidacta]')
    expect(pagina.lastElementChild?.contains(encuesta(c) as Node)).toBe(true)
  })

  it.each([7, 1, 0])('con %i días para el examen no aparece', async (dias) => {
    const c = await montar({ fechaExamen: enDias(dias) })
    expect(encuesta(c)).toBeNull()
  })

  it('con 8 días sí', async () => {
    const c = await montar({ fechaExamen: enDias(8) })
    expect(encuesta(c)).not.toBeNull()
  })
})

describe('C460 · «Elegí qué practicar» plegado', () => {
  it('con otra acción del día, llega plegado y con un solo título a la vista', async () => {
    const c = await montar()
    expect(plegado(c).open).toBe(false)
    expect(plegado(c).querySelector('summary')?.textContent).toBe(T.practicar.titulo)
    expect(plegado(c).contains(formulario(c))).toBe(true)
    const titulos = screen.getAllByRole('heading', { name: T.practicar.titulo, hidden: true })
    expect(titulos).toHaveLength(1)
    // L70: el encabezado va antes del desplegable, no adentro de <summary>.
    expect(plegado(c).previousElementSibling).toBe(titulos[0])
    expect(formulario(c).getAttribute('aria-label')).toBe(T.practicar.titulo)
  })

  it('si la sugerencia del curso llega después del montaje, no se cierra', async () => {
    const c = await montar({ plan: [] })
    expect(plegado(c).open).toBe(true)
    act(() => curso.avisar?.(['A']))
    expect(plegado(c).open).toBe(true)
  })

  it('cuando otro pedido limpia el error, no se cierra', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, headers: new Headers(), json: async () => ({ error: 'No se pudo armar.' }) })))
    const c = await montar()
    fireEvent.submit(formulario(c))
    await waitFor(() => expect(c.querySelector('[data-practicar-a-medida] [data-error-de-generacion]')).not.toBeNull())
    fireEvent.click(q(c, '[data-para-hoy] button'))
    await waitFor(() => expect(c.querySelector('[data-practicar-a-medida] [data-error-de-generacion]')).toBeNull())
    expect(plegado(c).open).toBe(true)
  })

  it('el alumno lo cierra y queda cerrado; un pedido nuevo de ahí lo vuelve a abrir', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const c = await montar({ plan: [] })
    const tocar = () => fireEvent.click(q(c, '[data-practicar-plegado] summary'))
    tocar()
    await waitFor(() => expect(plegado(c).open).toBe(false))
    act(() => curso.avisar?.(['A']))
    expect(plegado(c).open).toBe(false)
    tocar()
    await waitFor(() => expect(plegado(c).open).toBe(true))
    tocar()
    await waitFor(() => expect(plegado(c).open).toBe(false))
    act(() => curso.practicar?.(['A']))
    await waitFor(() => expect(plegado(c).open).toBe(true))
  })

  it.each([
    ['con lo de hoy hecho (queda «Practicar otra vez»)', { practicoHoy: true }],
    ['en la semana del final', { fechaExamen: enDias(5), plan: [] }],
    ['con el examen pasado', { fechaExamen: enDias(-1), plan: [] }],
    ['sin fecha (la acción del día es ponerla, C477)', { fechaExamen: null, plan: [] }],
  ])('%s, también plegado', async (_caso, extra) => {
    const c = await montar(extra)
    expect(plegado(c).open).toBe(false)
  })

  it.each([
    ['sin plan (no hay otra acción del día)', { plan: [] }],
    ['el día del examen sin temas para reforzar (la caja no tiene botón)', { fechaExamen: enDias(0), plan: [], estados: [] }],
  ])('%s, llega abierto', async (_caso, extra) => {
    const c = await montar(extra)
    expect(plegado(c).open).toBe(true)
  })

  it('con ?practicar llega abierto', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar')
    const c = await montar()
    await waitFor(() => expect(plegado(c).open).toBe(true))
  })

  it('mientras genera y si hubo un error queda abierto', async () => {
    let responder: (r: unknown) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise((r) => { responder = r })))
    const c = await montar()
    fireEvent.submit(formulario(c))
    await waitFor(() => expect(plegado(c).open).toBe(true))
    responder({ ok: false, status: 500, headers: new Headers(), json: async () => ({ error: 'No se pudo armar.' }) })
    await waitFor(() => expect(c.querySelector('[data-practicar-a-medida] [data-error-de-generacion]')).not.toBeNull())
    expect(plegado(c).open).toBe(true)
  })

  it('en el portal el formulario no se pliega', async () => {
    const c = await montar(portal)
    expect(formulario(c).closest('details')).toBeNull()
  })
})

describe('C461 · sin pase, el simulacro no tiene botones apagados', () => {
  const seccion = (c: Element) => q(c, '#simulacro').closest('section') as HTMLElement

  it('quedan el título, la descripción y la línea del pase', async () => {
    const c = await montar()
    expect(seccion(c).querySelector('button')).toBeNull()
    expect(seccion(c).textContent).toContain(T.simulacroDetalle)
    expect(seccion(c).textContent).toContain(T.conPaseSimulacros)
  })

  it('con pase, los tres botones', async () => {
    const c = await montar(conPase)
    expect(seccion(c).querySelectorAll('button')).toHaveLength(3)
  })
})

describe('C461 · sin cupo', () => {
  const caja = (c: Element) => q(c, '[data-pase="gratis"]')
  const cuantasVeces = (c: Element) => (c.textContent?.match(/Ya usaste/g) ?? []).filter(Boolean).length

  it.each([
    ['con resultados', {}],
    ['sin resultados', sinResultados],
  ])('%s, no se dibuja el formulario de práctica', async (_caso, extra) => {
    const c = await montar({ ...extra, ...sinCupo })
    expect(formulario(c)).toBeNull()
    expect(plegado(c)).toBeNull()
  })

  it('la caja del pase va justo debajo de «Para hoy», con el pase y sin repetir el motivo', async () => {
    const c = await montar(sinCupo)
    const paraHoy = q(c, '[data-para-hoy]')
    expect(paraHoy.nextElementSibling?.contains(caja(c))).toBe(true)
    expect(caja(c).querySelector('[data-pase-con-codigo]')).not.toBeNull()
    expect(paraHoy.querySelector('[data-sin-cupo-hoy]')).not.toBeNull()
    expect(screen.queryByText(T.gratis(0))).toBeNull()
  })

  it('sin «Para hoy», el motivo lo dice la caja', async () => {
    const c = await montar({ ...sinCupo, fechaExamen: null, plan: [] })
    expect(caja(c).textContent).toContain(T.gratis(0))
    expect(despues(q(c, 'header'), caja(c))).toBe(true)
    expect(despues(caja(c), q(c, '[data-resumen-de-avance]'))).toBe(true)
  })

  it('con el tope del básico lo dice solo el bloque del tope', async () => {
    const c = await montar({ acceso: { ...quedan(0, 0, 0), basico: { cupo: { practica: 4, diagnostico: 1 }, renuevaEl: enDias(10) } } })
    expect(c.querySelector('[data-sin-cupo-hoy]')).toBeNull()
    expect(cuantasVeces(c)).toBe(0)
    expect(c.textContent?.match(/de este mes/g)).toHaveLength(1)
    expect(formulario(c)).toBeNull()
  })

  it('en el portal, el motivo y el pase siguen a la vista, una vez y sin formulario', async () => {
    const c = await montar({ ...sinCupo, ...portal })
    expect(formulario(c)).toBeNull()
    expect(screen.getAllByText(T.gratis(0))).toHaveLength(1)
    expect(c.querySelectorAll('[data-pase-con-codigo]')).toHaveLength(1)
  })

  it('con el examen pasado (sin caja), queda el motivo, sin formulario y sin ofrecer el pase (L40-a, H1)', async () => {
    const c = await montar({ ...sinCupo, fechaExamen: enDias(-1), plan: [] })
    expect(formulario(c)).toBeNull()
    expect(screen.getAllByText(T.gratis(0))).toHaveLength(1)
    expect(c.querySelector('[data-pase-con-codigo]')).toBeNull()
  })
})

describe('C463 · el plan dice de qué es el repaso', () => {
  const plan = [
    { fecha: enDias(0), temas: ['A'], simulacro: false },
    { fecha: enDias(18), temas: ['A', 'B'], simulacro: true },
    { fecha: enDias(19), temas: [], simulacro: true },
  ]
  const filas = (c: Element) => Array.from(c.querySelectorAll('#plan-filas li span:last-child'), (x) => x.textContent)

  it('sin pase: «Repaso · {temas}», y «Repaso» a secas sin temas', async () => {
    const c = await montar({ plan })
    expect(filas(c)).toEqual([T.diaDeRepasoDe('A · B'), T.diaDeRepaso])
    expect(T.diaDeRepasoDe('A · B')).toBe('Repaso · A · B')
  })

  it('con pase sigue diciendo «Simulacro»', async () => {
    const c = await montar({ plan, ...conPase })
    expect(filas(c)).toEqual([T.diaDeSimulacro, T.diaDeSimulacro])
  })
})
