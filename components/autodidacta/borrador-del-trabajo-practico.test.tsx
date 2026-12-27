// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { act } from 'react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { BorradorDelTrabajoPractico } from './borrador-del-trabajo-practico'
import { TRABAJO_PRACTICO } from '@/lib/textos'
import { armarBorradorDelTP, claveDelTP, guardarBorradorDelTP } from '@/lib/borrador-del-trabajo-practico'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { MINIMO_RESPUESTA } from '@/lib/trabajo-practico'
import type { Answer, Question, QuizConfig } from '@/lib/types'

vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumna-1' }))

const T = TRABAJO_PRACTICO.empezado
const consigna = (id: string) => ({ id, tema: 'Tema', tipo: 'explicar' as const, enunciado: `Explicá ${id}.`, guia: 'g', criterios: ['a', 'b'] })
const largo = 'x'.repeat(MINIMO_RESPUESTA)

function guardarTP(programId: number, textos: Record<string, string>, emitidoEn = Date.now() - 60_000) {
  guardarBorradorDelTP(window.localStorage, 'alumna-1', armarBorradorDelTP({ programId, temas: ['Tema'], consignas: [consigna('c1'), consigna('c2'), consigna('c3')], firma: 'f', emitidoEn, textos }, { ahora: new Date() }))
}

/** Un cuestionario empezado de la materia 12 (CL1). */
function guardarCuestionario(programId: number) {
  const questions = [1, 2, 3].map((i) => ({ id: `q${i}`, type: 'multiple_choice', question: `P${i}`, options: ['a', 'b'], correctAnswer: 0, explanation: '', topic: 't', topicName: 'T' })) as unknown as Question[]
  const config = { subject: `autodidacta-${programId}`, subjectName: 'M', topics: [], mode: 'practico', questionCount: 3, autodidacta: { programId, tipo: 'practica' } } as unknown as QuizConfig
  const answers = [{ type: 'multiple_choice', questionId: 'q1', questionText: 'P1', isCorrect: true, topic: 't', topicName: 'T', explanation: '', options: ['a', 'b'], selectedAnswer: 0, correctAnswer: 0 }] as unknown as Answer[]
  const b = armarBorrador({ config, questions, answers, currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!
  guardarBorrador(window.localStorage, 'alumna-1', b)
}

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

function pagina(materiaId: number, alSeguir = vi.fn()) {
  const r = render(
    <div>
      <button type="button">Antes</button>
      <h1>Materia</h1>
      <BorradorDelTrabajoPractico materiaId={materiaId} materiaNombre="Didáctica" alSeguir={alSeguir} />
    </div>,
  )
  return { alSeguir, ...r }
}

describe('CM1 · la capa del trabajo práctico empezado', () => {
  it('aparece en la materia 12 con «2 de 3» y no en la 13', async () => {
    guardarTP(12, { c1: largo, c2: largo, c3: 'corta' })
    const { unmount } = pagina(12)
    const capa = await screen.findByRole('dialog', { name: T.titulo })
    expect(capa.textContent).toContain(T.progreso(2, 3))
    expect(capa.textContent).toContain('Didáctica')
    unmount()
    pagina(13)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('CQ3: con 25 h todavía se ofrece seguir (vale 7 días)', () => {
    guardarTP(12, { c1: largo }, Date.now() - 25 * 60 * 60 * 1000)
    pagina(12)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('no aparece con un borrador vencido (más de 7 días) y lo borra', () => {
    guardarTP(12, { c1: largo }, Date.now() - 8 * 24 * 60 * 60 * 1000)
    pagina(12)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).toBeNull()
  })

  it('no aparece si hay un cuestionario empezado vigente de la 12, y el trabajo queda guardado', () => {
    guardarTP(12, { c1: largo })
    guardarCuestionario(12)
    pagina(12)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).not.toBeNull()
  })

  it('«Seguir donde estaba» entrega el borrador y no borra nada', async () => {
    guardarTP(12, { c1: largo })
    const { alSeguir } = pagina(12)
    fireEvent.click(await screen.findByRole('button', { name: T.seguir }))
    expect(alSeguir).toHaveBeenCalledTimes(1)
    expect(alSeguir.mock.calls[0][0]).toMatchObject({ programId: 12, firma: 'f', textos: { c1: largo } })
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).not.toBeNull()
  })

  it('«Empezar de nuevo» pide confirmación y borra solo el trabajo de la 12', async () => {
    guardarTP(12, { c1: largo })
    guardarTP(13, { c1: largo })
    const { alSeguir } = pagina(12)
    fireEvent.click(await screen.findByRole('button', { name: T.empezarDeNuevo }))
    // La confirmación dice qué se pierde y no borra todavía.
    expect(await screen.findByText(T.confirmar.titulo('Didáctica'))).toBeTruthy()
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.confirmar.no }))
    await waitFor(() => expect(screen.queryByText(T.confirmar.titulo('Didáctica'))).toBeNull())
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.empezarDeNuevo }))
    fireEvent.click(await screen.findByRole('button', { name: T.confirmar.si }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).toBeNull()
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 13))).not.toBeNull()
    expect(alSeguir).not.toHaveBeenCalled()
  })

  it('CV2: después de «Seguir», la limpieza no lleva el foco a un h1 ni a #contenido si alSeguir enfocó un campo', async () => {
    guardarTP(12, { c1: largo })
    const alSeguir = vi.fn(() => document.getElementById('campo-del-tp')?.focus())
    render(
      <div>
        <main id="contenido" tabIndex={-1}>
          <h1>Materia</h1>
          <textarea id="campo-del-tp" aria-label="Campo" />
          <BorradorDelTrabajoPractico materiaId={12} materiaNombre="Didáctica" alSeguir={alSeguir} />
        </main>
      </div>,
    )
    fireEvent.click(await screen.findByRole('button', { name: T.seguir }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: T.titulo })).toBeNull())
    expect(alSeguir).toHaveBeenCalledTimes(1)
    await vaciarPromesas()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Campo')))
  })

  it('el foco entra en la capa, el fondo queda inerte y al cerrarla vuelve a la página', async () => {
    guardarTP(12, { c1: largo })
    pagina(12)
    const capa = await screen.findByRole('dialog', { name: T.titulo })
    await waitFor(() => expect(document.activeElement).toBe(capa))
    expect(capa.getAttribute('aria-modal')).toBe('true')
    // CM6b: la capa va en `document.body`; lo inerte es el contenedor de la página, que es su hermano.
    expect(screen.getByText('Antes').closest('[inert]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T.empezarDeNuevo }))
    fireEvent.click(await screen.findByRole('button', { name: T.confirmar.si }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: T.titulo })).toBeNull())
    expect(screen.getByText('Antes').closest('[inert]')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Materia' })))
  })
})

describe('CQ7a · después de «Volver a la materia»: tarjeta en lugar de capa', () => {
  const marca = () => window.sessionStorage.setItem('maestria:trabajo-practico:salio:alumna-1:12', String(Date.now()))
  // Los borradores de acá se guardan el 20/12/2026 y valen 7 días: la hora va fija o vencen solos el 27/12.
  beforeEach(() => {
    window.sessionStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-21T15:00:00Z'))
  })
  afterEach(() => void vi.useRealTimers())

  it('con la marca de salida no hay capa: hay una tarjeta region con los dos botones y la fecha hasta la que se guarda', async () => {
    guardarTP(12, { c1: largo }, Date.UTC(2026, 11, 20, 15, 0, 0))
    marca()
    pagina(12)
    const tarjeta = await screen.findByRole('region', { name: T.tarjetaTitulo })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tarjeta.textContent).toContain(T.guardadoHasta('27 de diciembre'))
    expect(tarjeta.textContent).toContain(T.progreso(1, 3))
    expect(screen.getByRole('button', { name: T.seguir })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.empezarDeNuevo })).toBeTruthy()
  })

  it('la marca se consume: al entrar desde cero (otra visita) aparece la capa, con la fecha', async () => {
    guardarTP(12, { c1: largo }, Date.UTC(2026, 11, 20, 15, 0, 0))
    marca()
    const primera = pagina(12)
    await screen.findByRole('region', { name: T.tarjetaTitulo })
    expect(window.sessionStorage.getItem('maestria:trabajo-practico:salio:alumna-1:12')).toBeNull()
    primera.unmount()
    pagina(12)
    const capa = await screen.findByRole('dialog', { name: T.titulo })
    expect(capa.textContent).toContain(T.guardadoHasta('27 de diciembre'))
    expect(screen.queryByRole('region', { name: T.tarjetaTitulo })).toBeNull()
  })

  it('«Seguir donde estaba» de la tarjeta entrega el borrador; «Empezar de nuevo» pide confirmación y borra', async () => {
    guardarTP(12, { c1: largo })
    marca()
    const { alSeguir } = pagina(12)
    fireEvent.click(await screen.findByRole('button', { name: T.seguir }))
    expect(alSeguir).toHaveBeenCalledTimes(1)
    cleanup()

    window.sessionStorage.clear()
    marca()
    const otra = pagina(12)
    fireEvent.click(await screen.findByRole('button', { name: T.empezarDeNuevo }))
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).not.toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: T.confirmar.si }))
    await waitFor(() => expect(screen.queryByRole('region', { name: T.tarjetaTitulo })).toBeNull())
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).toBeNull()
    expect(otra.alSeguir).not.toHaveBeenCalled()
  })

  it('P2-1 · un borrador vencido se avisa una vez, en una región viva (siempre montada)', async () => {
    guardarTP(12, { c1: largo }, Date.now() - 8 * 24 * 60 * 60 * 1000)
    const primera = pagina(12)
    const aviso = await screen.findByText(T.vencido)
    expect(aviso.closest('[role="status"]')).not.toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(window.localStorage.getItem(claveDelTP('alumna-1', 12))).toBeNull()
    primera.unmount()
    pagina(12)
    await waitFor(() => expect(screen.queryByText(T.vencido)).toBeNull())
  })

  it('sin borrador ni vencido, la región viva está vacía', () => {
    pagina(12)
    expect(document.querySelector('[data-aviso-tp-vencido]')?.textContent).toBe('')
  })
})

describe('CQ7a · hidratación: el primer render es el del servidor', () => {
  async function hidratar(arbol: React.ReactElement) {
    const html = renderToString(arbol)
    const contenedor = document.createElement('div')
    contenedor.innerHTML = html
    document.body.appendChild(contenedor)
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {})
    await act(async () => {
      hydrateRoot(contenedor, arbol)
    })
    const deHidratacion = errores.mock.calls.filter((c) => /hydrat|did not match|no coincide/i.test(String(c[0])))
    errores.mockRestore()
    return { html, contenedor, deHidratacion }
  }
  const arbol = <BorradorDelTrabajoPractico materiaId={12} materiaNombre="Didáctica" alSeguir={() => {}} />

  it('con borrador y marca, el servidor no dibuja tarjeta ni aviso; hidrata sin error y después de montar aparece la tarjeta', async () => {
    window.sessionStorage.clear()
    window.sessionStorage.setItem('maestria:trabajo-practico:salio:alumna-1:12', String(Date.now()))
    guardarTP(12, { c1: largo })
    const { html, contenedor, deHidratacion } = await hidratar(arbol)
    expect(html).not.toContain('tarjeta-trabajo-practico')
    expect(html).not.toContain(T.vencido)
    expect(deHidratacion).toEqual([])
    expect(contenedor.querySelector('[data-testid="tarjeta-trabajo-practico"]')).not.toBeNull()
    contenedor.remove()
  })

  it('con un borrador vencido, el servidor deja la región viva vacía y el aviso llega después de montar', async () => {
    window.sessionStorage.clear()
    guardarTP(12, { c1: largo }, Date.now() - 8 * 24 * 60 * 60 * 1000)
    const { html, contenedor, deHidratacion } = await hidratar(arbol)
    expect(html).toContain('data-aviso-tp-vencido')
    expect(html).not.toContain(T.vencido)
    expect(deHidratacion).toEqual([])
    expect(contenedor.querySelector('[data-aviso-tp-vencido]')?.textContent).toContain(T.vencido)
    contenedor.remove()
  })
})

describe('CS3 · el foco da la vuelta en la capa del trabajo práctico', () => {
  it('Tab en el último control va al primero, y Mayús+Tab en el primero al último', async () => {
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    guardarTP(12, { c1: largo })
    pagina(12)
    const capa = await screen.findByRole('dialog', { name: T.titulo })
    const botones = Array.from(capa.querySelectorAll<HTMLElement>('button'))
    const primero = botones[0]
    const ultimo = botones[botones.length - 1]
    ultimo.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(primero)
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(ultimo)
    vi.restoreAllMocks()
  })
})
