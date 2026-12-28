// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L18-a · La semana del final, «Para hoy» siempre con una acción y los ajustes de la materia después. */
const { pedirJson, startQuiz } = vi.hoisted(() => ({ pedirJson: vi.fn(), startQuiz: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz, setActiveView: vi.fn() }) }))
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

const corto = (n: number) => ({ fecha: enDias(n), temas: ['A'], simulacro: true, corto: true })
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
  acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } },
  precioPase: 6000,
}
const sinCupo = { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } }
const sinResultados = { hizoDiagnostico: false, practicas: 0, resultados: 0, estados: [], acceso: { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } } }
const despues = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

async function montar(extra: Record<string, unknown> = {}) {
  pedirJson.mockResolvedValueOnce({ data: { ...base, ...extra } })
  const r = render(<MateriaAutodidactaPage />)
  await screen.findByRole('heading', { level: 1, name: 'Didáctica' })
  return r
}

function conGeneracion() {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  pedirJson.mockReset()
  startQuiz.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L18-a · la semana del final', () => {
  it('sin pase y sin temas a reforzar, «Practicar de todo el programa» arma la práctica con todos los temas', async () => {
    const fetchMock = conGeneracion()
    await montar({ estados: [] })
    fireEvent.click(screen.getByRole('button', { name: T.semanaDelFinal.practicarTodo }))
    await waitFor(() => expect(startQuiz).toHaveBeenCalled())
    const cuerpo = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(cuerpo.autodidactaTipo).toBe('practica')
    expect(cuerpo.topics.map((t: { name: string }) => t.name)).toEqual(['A', 'B'])
  })

  it('sin resultados no hay caja: «Faltan 5 días» va en «Para empezar», una sola vez', async () => {
    const { container } = await montar(sinResultados)
    expect(container.querySelector('[data-semana-del-final]')).toBeNull()
    expect(container.querySelector('[data-para-empezar]')?.textContent).toContain('Faltan 5 días')
    expect(screen.getAllByText(/Faltan 5 días/)).toHaveLength(1)
  })

  it('sin resultados y fuera de la semana del final, la fecha del encabezado sigue igual', async () => {
    const { container } = await montar({ ...sinResultados, fechaExamen: enDias(20), plan: [] })
    expect(container.querySelector('header')?.textContent).toContain('Faltan 20 días')
    expect(container.querySelector('[data-para-empezar]')?.textContent).not.toContain('Faltan')
  })
})

describe('L18-a · «Para hoy» siempre tiene una acción', () => {
  it('con cupo y fuera de la semana del final, el día de repaso ofrece «Hacer el repaso de hoy» con los temas del día', async () => {
    const fetchMock = conGeneracion()
    await montar({ fechaExamen: enDias(20) })
    fireEvent.click(screen.getByRole('button', { name: T.repasoDeHoy }))
    await waitFor(() => expect(startQuiz).toHaveBeenCalled())
    const cuerpo = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(cuerpo.autodidactaTipo).toBe('practica')
    expect(cuerpo.topics.map((t: { name: string }) => t.name)).toEqual(['A'])
  })

  it.each([
    ['con temas a reforzar', {}],
    ['sin temas a reforzar', { estados: [] }],
  ])('C398 · en la semana del final %s, «Para hoy» no suma «Hacer el repaso de hoy»', async (_caso, extra) => {
    const { container } = await montar(extra)
    expect(screen.queryByRole('button', { name: T.repasoDeHoy })).toBeNull()
    expect(container.querySelector('[data-semana-del-final] button')).not.toBeNull()
    expect(container.querySelector('[data-para-hoy] button')).toBeNull()
  })

  it.each([
    ['el día de repaso', {}],
    ['un día de práctica', { fechaExamen: enDias(20), plan: [{ fecha: enDias(0), temas: ['A'], simulacro: false }] }],
  ])('sin cupo, %s explica el motivo y manda a Mi progreso, sin botón ni pase', async (_caso, extra) => {
    const { container } = await montar({ ...extra, acceso: sinCupo })
    const linea = container.querySelector('[data-para-hoy] [data-sin-cupo-hoy]') as HTMLElement
    expect(linea.textContent).toBe(`${T.sinCupoHoy(false)}${T.sinCupoHoyEnlace}.`)
    expect(linea.querySelector('a')?.getAttribute('href')).toBe('/history?tab=materias')
    expect(linea.textContent).not.toMatch(/pase|\$/i)
    expect(container.querySelector('[data-para-hoy] button')).toBeNull()
  })

  it('C461 · con el tope mensual del básico el motivo lo dice el bloque del tope: «Para hoy» no lo repite', async () => {
    const { container } = await montar({ acceso: { ...sinCupo, basico: { cupo: { practica: 4, diagnostico: 1 }, renuevaEl: enDias(10) } } })
    expect(container.querySelector('[data-para-hoy]')).not.toBeNull()
    expect(container.querySelector('[data-sin-cupo-hoy]')).toBeNull()
    expect(container.textContent?.match(/de este mes/g)).toHaveLength(1)
  })
})

describe('L18-a · el encabezado y «Ajustes y calendario»', () => {
  it('arriba queda la fecha; lo demás va después de la acción del día, en un plegado cerrado', async () => {
    const { container } = await montar()
    const header = container.querySelector('header') as HTMLElement
    expect(header.textContent).toContain('Faltan 5 días')
    expect(header.textContent).toContain(T.cambiarFecha)
    expect(header.textContent).not.toContain(T.cambiarNombre)
    const ajustes = container.querySelector('details[data-ajustes-de-la-materia]') as HTMLDetailsElement
    expect(ajustes.open).toBe(false)
    expect(ajustes.querySelector('summary')?.textContent).toBe(T.ajustesYCalendario)
    for (const texto of [T.cambiarNombre, T.editarTemas.boton, T.sumarTemas.boton, T.calendario.boton]) expect(ajustes.textContent).toContain(texto)
    expect(despues(container.querySelector('[data-semana-del-final]') as Element, ajustes)).toBe(true)
  })

  it('el aviso de volver a agendar no sale si la fecha no cambió; la región ya está montada', async () => {
    const { container } = await montar()
    const region = container.querySelector('header [data-aviso-de-agendar]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
  })

  it('C398 · al cambiar la fecha, el aviso sale junto a la fecha y el plegado sigue cerrado', async () => {
    const { container } = await montar()
    const region = container.querySelector('header [data-aviso-de-agendar]') as HTMLElement
    pedirJson.mockResolvedValueOnce({ data: { fechaExamen: enDias(10), pase: null, resultado: 'sin-pase' } })
    pedirJson.mockResolvedValueOnce({ data: { ...base, fechaExamen: enDias(10) } })
    fireEvent.click(screen.getByRole('button', { name: T.cambiarFecha }))
    fireEvent.change(screen.getByLabelText(T.fechaNueva), { target: { value: enDias(10) } })
    fireEvent.click(screen.getByRole('button', { name: T.guardarFecha }))
    await waitFor(() => expect(region.textContent).toBe(T.calendario.agendarDeNuevo))
    expect(region.isConnected).toBe(true)
    expect((container.querySelector('[data-ajustes-de-la-materia]') as HTMLDetailsElement).open).toBe(false)
    expect(screen.getAllByText(T.calendario.agendarDeNuevo)).toHaveLength(1)
  })
})
