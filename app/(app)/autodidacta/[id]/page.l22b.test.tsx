// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'

/**
 * L22-b (C421) · Un solo primario con la sugerencia de la docente: «Practicar estos temas» es principal solo con diagnóstico y sin
 * primario del día; si lo es, «Generar» va secundario. La tarjeta del curso es la real (los dos lugares). Datos ficticios.
 */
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
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/guardar-progreso', () => ({ GuardarProgreso: () => null }))

import userEvent from '@testing-library/user-event'
import MateriaAutodidactaPage from './page'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { CURSOS_INSTITUTO } from '@/lib/textos'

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
  practicoHoy: false,
  manana: null,
}
const curso = (respondio: boolean) => ({ curso: { nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, compartir: false, respondio, sugerencia: { temas: ['A', 'B'], hasta: '2026-12-27T15:00:00.000Z' } })

async function montar(extra: Record<string, unknown> = {}, respondio = true) {
  const r = render(
    <MateriaInicialProvider materia={{ ...base, ...extra } as never} curso={curso(respondio) as never}>
      <MateriaAutodidactaPage />
    </MateriaInicialProvider>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r.container
}
const esPrimario = (b: Element) => /(^|\s)bg-accion(\s|$)/.test(b.className)
const sugerida = () => screen.getByRole('button', { name: CURSOS_INSTITUTO.sugerencia.practicar })
const generar = (c: Element) => c.querySelector('[data-practicar-a-medida] button[type="submit"]') as HTMLButtonElement
const principalesHabilitados = (c: Element) => [...c.querySelectorAll('button, a')].filter((b) => esPrimario(b) && !(b as HTMLButtonElement).disabled)
const unaSugerencia = (c: Element) => expect(c.querySelectorAll('[data-sugerencia-del-docente]')).toHaveLength(1)

beforeEach(() => {
  pedirJson.mockReset()
  pedirJson.mockResolvedValue({ error: 'sin red' })
  window.sessionStorage.clear()
})
afterEach(cleanup)

describe('C421 · bajo el título (la alumna que ya decidió)', () => {
  it('con el primario de «Para hoy», la sugerencia y «Generar» son secundarios', async () => {
    const c = await montar()
    unaSugerencia(c)
    expect(esPrimario(sugerida())).toBe(false)
    expect(esPrimario(generar(c))).toBe(false)
    expect(principalesHabilitados(c)).toHaveLength(1)
    expect(principalesHabilitados(c)[0].closest('[data-practica-de-hoy]')).not.toBeNull()
  })

  it('con la práctica de hoy hecha, fuera de la semana del final: la sugerencia es principal y «Generar» secundario', async () => {
    const c = await montar({ practicoHoy: true })
    unaSugerencia(c)
    expect(esPrimario(sugerida())).toBe(true)
    expect(esPrimario(generar(c))).toBe(false)
    expect(principalesHabilitados(c)).toEqual([sugerida()])
  })

  it('en la semana del final con el primario de la caja, la sugerencia es secundaria', async () => {
    const c = await montar({ fechaExamen: enDias(5), plan: [] })
    expect(esPrimario(sugerida())).toBe(false)
    expect(principalesHabilitados(c)).toHaveLength(1)
  })

  it('sin diagnóstico la sugerencia es secundaria (CI6b) y «Generar» queda como estaba', async () => {
    const c = await montar({ hizoDiagnostico: false, practicoHoy: true })
    unaSugerencia(c)
    expect(esPrimario(sugerida())).toBe(false)
    expect(esPrimario(generar(c))).toBe(true)
    expect(principalesHabilitados(c)).toHaveLength(1)
  })

  it('sin cupo la sugerencia queda apagada y no es la principal', async () => {
    await montar({ acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } } })
    expect((sugerida() as HTMLButtonElement).disabled).toBe(true)
    expect(esPrimario(sugerida())).toBe(false)
  })
})

describe('C421 · en la tarjeta del curso (todavía no decidió)', () => {
  const enLaTarjeta = () => expect(sugerida().closest('[data-compartir-con-el-docente]')).not.toBeNull()

  it('con el primario de «Para hoy», la sugerencia es secundaria', async () => {
    const c = await montar({}, false)
    unaSugerencia(c)
    enLaTarjeta()
    expect(esPrimario(sugerida())).toBe(false)
    expect(principalesHabilitados(c)).toHaveLength(1)
  })

  it('con la práctica de hoy hecha, la sugerencia es el único principal y «Generar» secundario', async () => {
    const c = await montar({ practicoHoy: true }, false)
    enLaTarjeta()
    expect(esPrimario(generar(c))).toBe(false)
    expect(principalesHabilitados(c)).toEqual([sugerida()])
  })

  it('ya en el HTML del servidor «Generar» es secundario (no cambia de color al hidratar)', () => {
    const c = document.createElement('div')
    c.innerHTML = renderToString(
      <MateriaInicialProvider materia={{ ...base, practicoHoy: true } as never} curso={curso(false) as never}>
        <MateriaAutodidactaPage />
      </MateriaInicialProvider>,
    )
    expect(generar(c)).not.toBeNull()
    expect(esPrimario(generar(c))).toBe(false)
  })

  it('leída por fetch (sin lectura del servidor), también queda un solo principal', async () => {
    pedirJson.mockImplementation(async (url: string) => (url.endsWith('/curso') ? { data: curso(false) } : { error: 'sin red' }))
    const { container: c } = render(
      <MateriaInicialProvider materia={{ ...base, practicoHoy: true } as never}>
        <MateriaAutodidactaPage />
      </MateriaInicialProvider>,
    )
    await screen.findByRole('button', { name: CURSOS_INSTITUTO.sugerencia.practicar })
    enLaTarjeta()
    await waitFor(() => expect(principalesHabilitados(c)).toEqual([sugerida()]))
    expect(esPrimario(generar(c))).toBe(false)
  })

  it('al salir del curso desde la tarjeta, «Generar» recupera el principal', async () => {
    pedirJson.mockImplementation(async (_url: string, init?: RequestInit) => (init?.method === 'DELETE' ? { data: { ok: true } } : { error: 'sin red' }))
    const c = await montar({ practicoHoy: true }, false)
    await userEvent.click(screen.getByRole('button', { name: CURSOS_INSTITUTO.consentimiento.salir }))
    await userEvent.click(await screen.findByRole('button', { name: CURSOS_INSTITUTO.consentimiento.salirConfirmar }))
    await waitFor(() => expect(esPrimario(generar(c))).toBe(true))
    expect(c.querySelector('[data-sugerencia-del-docente]')).toBeNull()
  })
})
