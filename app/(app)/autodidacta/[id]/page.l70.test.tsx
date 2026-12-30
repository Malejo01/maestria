// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

/** L70-2 · Con #pase («Ver el pase de la materia»), la página baja a la caja del pase cuando termina de cargar. Datos ficticios. */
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
const sinResultados = { hizoDiagnostico: false, resultados: 0, practicas: 0, estados: [], plan: [] }
const basico = (practica: number) => ({ acceso: { ...quedan(practica), basico: { cupo: { practica: 4, diagnostico: 1 }, renuevaEl: enDias(10) } } })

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
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' }, { timeout: 5000 })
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

const bajo: string[] = []
beforeEach(() => {
  bajo.length = 0
  Element.prototype.scrollIntoView = function (this: Element) {
    bajo.push(this.id)
  }
})

const conOfertas = { ofertas: [{ id: 'mesa-febrero', nombre: 'Pase de febrero', tipo: 'fecha', alcance: 'materia', precioArs: 9000, hasta: '2027-03-01' }] }

describe('L70-2 · #pase', () => {
  it.each([
    ['con prácticas gratis', {}],
    ['sin cupo, con resultados', sinCupo],
    ['sin cupo, sin resultados', { ...sinCupo, ...sinResultados }],
    ['con el tope del básico', basico(0)],
    ['con pases del instituto a la venta', { ...sinCupo, ...conOfertas }],
  ])('%s: hay una sola caja con el ancla y la página baja a ella', async (_caso, extra) => {
    window.history.replaceState(null, '', '/autodidacta/57?ver=pase#pase')
    const c = await montar(extra)
    expect(c.querySelectorAll('#pase')).toHaveLength(1)
    // Con pases del instituto a la venta se ofrece esa lista en vez del código.
    expect(c.querySelector('#pase')?.textContent).toContain('ofertas' in extra ? 'Pases de tu instituto' : 'el pase')
    // El scroll va en un efecto: con la máquina cargada puede correr después de que aparece el título.
    await waitFor(() => expect(bajo).toEqual(['pase']))
    // La marca que fuerza la recarga se saca: el próximo «Ver el pase» vuelve a cargar la materia.
    expect(window.location.search + window.location.hash).toBe('#pase')
  })

  it('sin el ancla no baja', async () => {
    await montar(sinCupo)
    expect(bajo).toEqual([])
  })
})

describe('L70 · 10 de ux: sin encabezados adentro de <summary>', () => {
  it.each([
    ['sin resultados', sinResultados, 'practicarSinDiagnostico'],
    ['sin resultados y con el examen pasado', { ...sinResultados, fechaExamen: enDias(-1), plan: [] }, 'titulo'],
    ['con resultados', {}, 'titulo'],
  ])('%s: el título del plegado es un h2 oculto antes del desplegable', async (_caso, extra, cual) => {
    const c = await montar(extra)
    const titulo = cual === 'titulo' ? T.practicar.titulo : T.practicarSinDiagnostico
    expect(c.querySelector('summary :is(h1, h2, h3, h4, h5, h6)')).toBeNull()
    const plegado = c.querySelector('[data-practicar-plegado]') as HTMLElement
    expect(plegado.querySelector('summary')?.textContent).toBe(titulo)
    const h2 = plegado.previousElementSibling as HTMLElement
    expect(h2.tagName).toBe('H2')
    expect(h2.className).toBe('sr-only')
    expect(h2.textContent).toBe(titulo)
  })
})
