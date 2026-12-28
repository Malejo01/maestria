// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L34-a (C483, C484, C486, C487) · La materia en el portal: empezar con un toque. Datos ficticios. */
const { pedirJson, signIn, queCambio } = vi.hoisted(() => ({ pedirJson: vi.fn(), signIn: vi.fn(), queCambio: { cuentaComoGratis: undefined as undefined | boolean } }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }), signIn, getProviders: async () => ({ google: {} }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), agregarPreguntas: vi.fn(), ajustarTotal: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: () => null, cursoCambiadoEnEstaPestana: () => false }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null, rutaDeVuelta: (v?: string) => v ?? '/aulas' }))
vi.mock('@/components/autodidacta/progreso-por-unidad', () => ({
  QueCambio: (p: { cuentaComoGratis?: boolean }) => {
    queCambio.cuentaComoGratis = p.cuentaComoGratis
    return null
  },
  ProgresoPorUnidad: () => null,
  TemasAReforzar: () => null,
}))

import MateriaAutodidactaPage from './page'
import { AUTODIDACTA as T } from '@/lib/textos'

function enDias(n: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + n * 86_400_000))
}

const BASICO = { renuevaEl: '2027-02-01', cupo: { diagnostico: 1, practica: 4 } }
const sinLimite = { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } }
const conTope = (practica: number) => ({ pase: null, quedan: { diagnostico: 1, practica, simulacro: 0 }, basico: BASICO })
const portal = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
const base = {
  id: 57, nombre: 'Didáctica', fechaExamen: null as string | null,
  unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }],
  area: null, nivel: 'Superior', hizoDiagnostico: false, practicas: 0, resultados: 0, estados: [], plan: [],
  acceso: sinLimite as object, precioPase: 6000, portal: portal as typeof portal | undefined,
}
const conResultados = { resultados: 1, practicas: 1 }

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValue({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
const esPrimario = (b: Element) => /(^|\s)bg-accion(\s|$)/.test(b.className)
const primarios = (c: Element) => Array.from(c.querySelectorAll('button')).filter(esPrimario).map((b) => b.textContent)
const empezarYa = () => screen.queryByRole('button', { name: 'Empezar con 5 preguntas' })
const rechazarPorTope = (error: string) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 402, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ questions: [], error, pase: true, motivo: 'tope_basico', renuevaEl: '2027-02-01' }) }))

beforeEach(() => {
  pedirJson.mockReset()
  queCambio.cuentaComoGratis = undefined
  window.sessionStorage.clear()
  window.history.replaceState(null, '', '/autodidacta/57')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('C483 · «Cuenta como una de tus prácticas gratis» solo con un límite real', () => {
  it('en el portal sin límite no se dice', async () => {
    await montar(conResultados)
    expect(queCambio.cuentaComoGratis).toBe(false)
  })

  it.each([
    ['en el portal con el tope del básico', { acceso: conTope(2) }],
    ['fuera del portal con lo gratis', { portal: undefined, acceso: conTope(2) }],
  ])('%s sigue', async (_caso, extra) => {
    await montar({ ...conResultados, ...extra })
    expect(queCambio.cuentaComoGratis).toBe(true)
  })
})

describe('C484 · el primer día en el portal', () => {
  it('un solo principal, «Empezar con 5 preguntas», y «Generar» va secundario', async () => {
    const c = await montar()
    expect(primarios(c)).toEqual(['Empezar con 5 preguntas'])
    expect(esPrimario(screen.getByRole('button', { name: 'Generar 5 preguntas' }))).toBe(false)
  })

  it('con resultados no está, y «Generar» sigue principal', async () => {
    const c = await montar(conResultados)
    expect(empezarYa()).toBeNull()
    expect(primarios(c)).toEqual(['Generar 5 preguntas'])
  })

  it('fuera del portal no está', async () => {
    await montar({ portal: undefined })
    expect(empezarYa()).toBeNull()
  })
})

describe('C486 · el tope del básico en el portal dice qué pasó', () => {
  const error = 'Usaste las 4 prácticas gratis de este mes (mensaje del servidor).'

  it.each([
    ['desde «Empezar con 5 preguntas»', 'Empezar con 5 preguntas'],
    ['desde «Generar»', 'Generar 5 preguntas'],
  ])('%s, el motivo va una vez, en la caja, y el foco va a la caja', async (_caso, boton) => {
    rechazarPorTope(error)
    const c = await montar({ acceso: conTope(2) })
    const b = screen.getByRole('button', { name: boton })
    b.focus()
    fireEvent.click(b)
    const caja = await waitFor(() => {
      const el = c.querySelector<HTMLElement>('[data-tope-del-basico]')
      expect(el).not.toBeNull()
      return el as HTMLElement
    })
    expect(screen.getAllByText(error)).toHaveLength(1)
    expect(caja.textContent).toContain(error)
    await waitFor(() => expect(document.activeElement).toBe(caja))
    expect(primarios(c)).toEqual([T.topeDelBasico.entrar])
  })

  it('desde el diagnóstico opcional tampoco se repite', async () => {
    rechazarPorTope(error)
    const c = await montar({ acceso: conTope(2) })
    fireEvent.click(screen.getByRole('button', { name: /diagnóstico/i }))
    await waitFor(() => expect(c.querySelector('[data-tope-del-basico]')?.textContent).toContain(error))
    expect(screen.getAllByText(error)).toHaveLength(1)
  })

  it('con el cupo ya agotado al entrar, la caja trae el motivo', async () => {
    const c = await montar({ acceso: conTope(0) })
    expect(c.querySelector('[data-tope-del-basico]')?.textContent).toContain(T.topeDelBasico.practica(4, '1 de febrero'))
  })

  it('fuera del portal el motivo sigue junto al botón y el foco queda en él', async () => {
    rechazarPorTope(error)
    const c = await montar({ portal: undefined, acceso: conTope(2), ...conResultados })
    const b = screen.getByRole('button', { name: 'Generar 10 preguntas', hidden: true })
    b.focus()
    fireEvent.click(b)
    await waitFor(() => expect(c.querySelector('[data-practicar-a-medida]')?.textContent).toContain(error))
    expect(c.querySelector('[data-tope-del-basico]')?.textContent).not.toContain(error)
    expect(c.querySelector('[data-tope-del-basico]')?.getAttribute('tabindex')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(b))
  })
})

describe('C487 · en el portal no hay «ya rindió»', () => {
  it('con una fecha pasada el primer día sigue habiendo un principal', async () => {
    const c = await montar({ fechaExamen: enDias(-3) })
    expect(primarios(c)).toEqual(['Empezar con 5 preguntas'])
  })

  it('con resultados, «Generar» sigue principal', async () => {
    const c = await montar({ fechaExamen: enDias(-3), ...conResultados })
    expect(primarios(c)).toEqual(['Generar 5 preguntas'])
  })
})
