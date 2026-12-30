// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L33-a (C472, C473–C478) · El día del examen y el día después. Datos ficticios. */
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

describe('C472 · el día del examen sin cupo, el título no pide repasar', () => {
  const examen = { fechaExamen: enDias(0), plan: [] }

  it('sin cupo dice que abajo está lo que conviene mirar', async () => {
    const c = await montar({ ...examen, ...sinCupo })
    const caja = q(c, '[data-semana-del-final="examen"]')
    expect(caja.textContent).toContain('Hoy es el examen. Abajo tenés lo que conviene mirar antes de entrar. Mucha suerte.')
    expect(caja.textContent).not.toContain(T.semanaDelFinal.hoyEsElExamen)
  })

  it('con cupo sigue pidiendo repasar', async () => {
    const c = await montar(examen)
    expect(q(c, '[data-semana-del-final="examen"]').textContent).toContain(T.semanaDelFinal.hoyEsElExamen)
  })
})

describe('C473 · pasado el examen no se ofrece el diagnóstico', () => {
  const vencido = { fechaExamen: enDias(-1), plan: [] }

  it('sin resultados no hay «Para empezar»', async () => {
    const c = await montar({ ...vencido, ...sinResultados })
    expect(c.querySelector('[data-para-empezar]')).toBeNull()
    expect(screen.queryByRole('button', { name: T.hacerDiagnostico })).toBeNull()
  })

  it('el día del examen todavía se ofrece', async () => {
    const c = await montar({ ...sinResultados, fechaExamen: enDias(0) })
    expect(c.querySelector('[data-para-empezar]')).not.toBeNull()
  })
})

describe('C474 · pasado el examen, sin pase, no hay tarjeta de simulacro', () => {
  const vencido = { fechaExamen: enDias(-1), plan: [] }

  it.each([
    ['con cupo', {}],
    ['sin cupo', sinCupo],
    ['sin resultados', sinResultados],
  ])('%s, la sección no se dibuja', async (_caso, extra) => {
    const c = await montar({ ...vencido, ...extra })
    expect(c.querySelector('#simulacro')).toBeNull()
  })

  it('con pase sigue, con sus tres botones', async () => {
    const c = await montar({ ...vencido, ...conPase })
    expect(q(c, '#simulacro').closest('section')?.querySelectorAll('button')).toHaveLength(3)
  })
})

const MARCO_DE_ACCION = /(^|\s)(border-2|border-accion|bg-accion-tenue)(\s|$)/
const neutra = (el: Element) => {
  expect(el.className).not.toMatch(MARCO_DE_ACCION)
  for (const clase of ['border', 'border-borde', 'bg-superficie-tarjeta']) expect(el.className.split(' ')).toContain(clase)
}

describe('C475 · sin cupo, lo resaltado tiene acción', () => {
  it('«Para hoy» sin cupo va sin marco de acción y con el texto nuevo', async () => {
    const c = await montar(sinCupo)
    neutra(q(c, '[data-practica-de-hoy]'))
    expect(q(c, '[data-sin-cupo-hoy]').textContent).toBe('Ya usaste las prácticas gratis en esta materia. Podés mirar cómo vas en cada unidad.')
  })

  it('en la semana del final sin cupo no hay caja (C538)', async () => {
    const c = await montar({ ...sinCupo, fechaExamen: enDias(5) })
    expect(c.querySelector('[data-semana-del-final]')).toBeNull()
  })

  it('el día del examen sin cupo, la caja va sin marco de acción', async () => {
    const c = await montar({ ...sinCupo, fechaExamen: enDias(0) })
    neutra(q(c, '[data-semana-del-final]'))
  })

  it('con cupo las dos conservan el marco de acción', async () => {
    const c = await montar({ fechaExamen: enDias(5), plan: [{ fecha: enDias(0), temas: ['B'], simulacro: false }] })
    for (const s of ['[data-semana-del-final]', '[data-practica-de-hoy]']) {
      expect(q(c, s).className).toContain('border-2 border-accion bg-accion-tenue')
    }
  })
})

describe('C476 · el plegado abierto no es una caja dentro de otra', () => {
  const caja = /(^|\s)(border|rounded-lg|p-4|bg-superficie-tarjeta)(\s|$)/

  it.each([
    ['«Elegí qué practicar»', {}],
    ['«Prefiero practicar sin diagnóstico»', sinResultados],
  ])('dentro de %s el formulario no tiene borde ni relleno', async (_caso, extra) => {
    const c = await montar(extra)
    expect(plegado(c).contains(formulario(c))).toBe(true)
    expect(formulario(c).className).not.toMatch(caja)
  })

  it('en el portal mantiene su caja', async () => {
    const c = await montar(portal)
    expect(formulario(c).className).toContain('rounded-lg border border-borde bg-superficie-tarjeta p-4')
  })
})

describe('C477 · sin fecha, poner la fecha es la acción del día', () => {
  const sinFecha = { fechaExamen: null, plan: [] }

  it('el plegado llega cerrado y «Generar» queda adentro', async () => {
    const c = await montar(sinFecha)
    expect(c.querySelector('[data-poner-la-fecha]')).not.toBeNull()
    expect(plegado(c).open).toBe(false)
  })

  it('con «Todavía no sé» de esta sesión no hay otra acción: llega abierto', async () => {
    window.sessionStorage.setItem('maestria:sin-fecha:57', '1')
    const c = await montar(sinFecha)
    expect(c.querySelector('[data-poner-la-fecha]')).toBeNull()
    expect(plegado(c).open).toBe(true)
  })

  it('al guardar la fecha no se abre solo', async () => {
    const c = await montar(sinFecha)
    pedirJson.mockResolvedValueOnce({ data: { fechaExamen: enDias(20) } })
    pedirJson.mockResolvedValueOnce({ data: { ...base } })
    fireEvent.change(q(c, '[data-poner-la-fecha] input'), { target: { value: enDias(20) } })
    fireEvent.submit(q(c, '[data-poner-la-fecha] form'))
    await waitFor(() => expect(c.querySelector('[data-para-hoy]')).not.toBeNull())
    expect(plegado(c).open).toBe(false)
  })
})

describe('C478 · el foco de los plegados', () => {
  it.each([
    ['con resultados', {}],
    ['sin resultados', sinResultados],
  ])('%s, cada summary lleva rounded-lg', async (_caso, extra) => {
    const c = await montar(extra)
    const resumenes = Array.from(c.querySelectorAll('[data-practicar-plegado] > summary, [data-ajustes-de-la-materia] > summary'))
    expect(resumenes).toHaveLength(2)
    for (const s of resumenes) expect(s.className.split(' ')).toContain('rounded-lg')
  })
})

describe('C473 · ajustes: pasado el examen, ninguna tarjeta de diagnóstico', () => {
  const vencido = { fechaExamen: enDias(-1), plan: [] }

  it('con prácticas y sin diagnóstico tampoco', async () => {
    await montar({ ...vencido, hizoDiagnostico: false })
    expect(screen.queryByRole('heading', { name: T.diagnostico })).toBeNull()
    expect(screen.queryByRole('button', { name: T.hacerDiagnostico })).toBeNull()
  })

  it('sin resultados, el plegado se titula «Elegí qué practicar», una sola vez', async () => {
    const c = await montar({ ...vencido, ...sinResultados })
    expect(plegado(c).querySelector('summary')?.textContent).toBe(T.practicar.titulo)
    const titulos = screen.getAllByRole('heading', { name: T.practicar.titulo, hidden: true })
    expect(titulos).toHaveLength(1)
    // L70: el encabezado va antes del desplegable, no adentro de <summary>.
    expect(plegado(c).previousElementSibling).toBe(titulos[0])
    expect(formulario(c).getAttribute('aria-label')).toBe(T.practicar.titulo)
  })
})

describe('C477 · mientras se pide la fecha, un solo principal', () => {
  it('«Generar» va secundario aunque la alumna abra el plegado', async () => {
    const c = await montar({ fechaExamen: null, plan: [] })
    fireEvent.click(q(c, '[data-practicar-plegado] summary'))
    await waitFor(() => expect(plegado(c).open).toBe(true))
    expect(esPrimario(generar(c))).toBe(false)
    expect(Array.from(c.querySelectorAll('button')).filter(esPrimario)).toHaveLength(1)
    expect(esPrimario(q(c, '[data-poner-la-fecha] button[type="submit"]'))).toBe(true)
  })

  it('con «Todavía no sé», «Generar» vuelve a ser el principal', async () => {
    window.sessionStorage.setItem('maestria:sin-fecha:57', '1')
    const c = await montar({ fechaExamen: null, plan: [] })
    expect(esPrimario(generar(c))).toBe(true)
  })
})

describe('C475 · la etiqueta «Hoy»', () => {
  const etiqueta = (c: Element) => q(c, '[data-practica-de-hoy] p.etiqueta').className.split(' ')

  it('sin cupo es neutra', async () => {
    const c = await montar(sinCupo)
    expect(etiqueta(c)).toContain('text-texto-suave')
    expect(etiqueta(c)).not.toContain('text-accion')
  })

  it('con cupo sigue en el color de acción', async () => {
    const c = await montar()
    expect(etiqueta(c)).toContain('text-accion')
  })
})

describe('C480 · lo que encontró la revisión', () => {
  const vencido = { fechaExamen: enDias(-1), plan: [] }
  const parrafo = (c: Element) => c.querySelector('[data-sin-evaluar]')
  const sinDiagnostico = { hizoDiagnostico: false }

  it('pasado el examen, el párrafo de los temas sin datos no se dibuja si solo pedía el diagnóstico', async () => {
    const c = await montar({ ...vencido, ...sinDiagnostico, estados: [{ tema: 'A', estado: 'reforzar', correctas: 0, total: 3 }] })
    expect(parrafo(c)).toBeNull()
  })

  it('pasado el examen, con temas de pocas respuestas queda solo esa frase', async () => {
    const c = await montar({ ...vencido, ...sinDiagnostico, estados: [{ tema: 'A', estado: 'sin_datos', correctas: 1, total: 1 }] })
    expect(parrafo(c)?.textContent).toBe(T.sinDatosAviso(0, 1))
  })

  it('pasado el examen, en el portal tampoco lo pide', async () => {
    const c = await montar({ ...vencido, ...sinDiagnostico, ...portal })
    expect(parrafo(c)).toBeNull()
  })

  it('antes del examen el párrafo sigue pidiendo el diagnóstico', async () => {
    const c = await montar(sinDiagnostico)
    expect(parrafo(c)?.textContent).toContain(T.sinDatosSinDiagnostico(1, 2))
  })

  it.each([
    ['con la fecha pedida', null, true],
    ['con la fecha puesta y sin primario del día', enDias(20), false],
  ])('%s, la sugerencia de la docente va como corresponde', async (_caso, fechaExamen, secundaria) => {
    const c = await montar({ fechaExamen, plan: [] })
    await act(async () => curso.avisar?.(['A']))
    expect(curso.secundario).toBe(secundaria)
    if (secundaria) expect(esPrimario(q(c, '[data-poner-la-fecha] button[type="submit"]'))).toBe(true)
  })

  it.each([
    ['con el diagnóstico usado', { acceso: quedan(2, 0, 0) }],
    ['sin diagnóstico disponible y sin prácticas de simulacro', { acceso: quedan(1, 0, 0) }],
  ])('pasado el examen y sin resultados, %s el plegado llega cerrado', async (_caso, extra) => {
    const c = await montar({ ...vencido, ...sinResultados, ...extra })
    expect(plegado(c).open).toBe(false)
  })

  it('antes del examen, con el diagnóstico usado, el plegado sigue llegando abierto', async () => {
    const c = await montar({ ...sinResultados, acceso: quedan(2, 0, 0) })
    expect(plegado(c).open).toBe(true)
  })

  it('el día del examen sin temas a reforzar, la caja sin botón va sin marco de acción', async () => {
    const c = await montar({ fechaExamen: enDias(0), plan: [], estados: [] })
    const caja = q(c, '[data-semana-del-final="examen"]')
    expect(caja.querySelector('button')).toBeNull()
    neutra(caja)
  })

  const oferta = { ofertas: [{ id: 1, alcance: 'materia', precio: 1000, hasta: enDias(60), turno: 'Diciembre' }] }

  it.each([
    ['pasado el examen no menciona el diagnóstico', enDias(-1), false],
    ['antes del examen lo menciona', enDias(20), true],
  ])('lo gratis, %s', async (_caso, fechaExamen, conDiagnostico) => {
    const c = await montar({ ...oferta, fechaExamen, plan: [] })
    expect(q(c, '[data-pase="gratis"]').textContent).toContain(T.gratis(2, conDiagnostico))
  })
})

describe('C481 · el tope del básico después del examen', () => {
  // Pasado el examen la caja solo se dibuja con pases del instituto.
  const basico = {
    acceso: { ...quedan(2), basico: { cupo: { practica: 4, diagnostico: 1 }, renuevaEl: enDias(10) } },
    ofertas: [{ id: 1, alcance: 'materia', precio: 1000, hasta: enDias(60), turno: 'Diciembre' }],
    plan: [],
  }

  it.each([
    ['pasado el examen no nombra el diagnóstico', enDias(-1), false],
    ['antes del examen lo nombra', enDias(20), true],
  ])('%s', async (_caso, fechaExamen, conDiagnostico) => {
    const c = await montar({ ...basico, fechaExamen })
    const texto = q(c, '[data-pase="gratis"]').textContent
    expect(texto).toContain('Este mes te quedan 2 prácticas gratis')
    expect(texto?.includes('1 diagnóstico')).toBe(conDiagnostico)
  })
})
