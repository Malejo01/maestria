// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useAppStore } from '@/lib/store'
import { BorradorDePractica } from './quiz-borrador'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { armarBorradorDelTP, guardarBorradorDelTP } from '@/lib/borrador-del-trabajo-practico'
import { CUESTIONARIO_EMPEZADO } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** LS400 · «Tenés un cuestionario empezado» tapa /practicar a pantalla completa: es una capa modal propia. */
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumno-1' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))

const config = { subject: 'mat', subjectName: 'Matemática', topics: [], mode: 'practico', questionCount: 2 } as unknown as QuizConfig
const preguntas = [1, 2].map((n) => ({ id: `q${n}`, type: 'multiple_choice', question: `Enunciado ${n}`, options: ['a', 'b', 'c', 'd'], correctAnswer: 0, explanation: '', topic: 't', topicName: 'Tema' })) as Question[]
const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: 'Enunciado 1', isCorrect: true, topic: 't', topicName: 'Tema', explanation: '', options: ['a', 'b', 'c', 'd'], selectedAnswer: 0, correctAnswer: 0 } as Answer

beforeEach(() => {
  window.localStorage.clear()
  const b = armarBorrador({ config, questions: preguntas, answers: [respuesta], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!
  guardarBorrador(window.localStorage, 'alumno-1', b)
})
afterEach(() => {
  cleanup()
  // «Seguir donde estaba» deja el store en el cuestionario, y ahí la oferta no se muestra.
  act(() => useAppStore.getState().resetQuiz())
  act(() => useAppStore.setState({ activeView: 'dashboard' }))
})

function Pagina() {
  return (
    <div>
      <nav data-testid="barra">
        <button>Menú</button>
      </nav>
      <main data-testid="pagina">
        <button>Generar otra práctica</button>
        <BorradorDePractica />
      </main>
    </div>
  )
}

describe('BorradorDePractica · LS400 · capa modal', () => {
  it('se anuncia como diálogo modal y el foco entra en ella', () => {
    render(<Pagina />)
    const capa = screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })
    expect(capa.getAttribute('aria-modal')).toBe('true')
    // LS451: tiene nombre y una descripción que apunta a un texto que existe.
    expect(document.getElementById(capa.getAttribute('aria-describedby')!)?.textContent).toBe(CUESTIONARIO_EMPEZADO.detalle)
    expect(document.activeElement).toBe(capa)
  })

  it('deja inerte lo que está detrás (barra y resto de la página) y lo devuelve al seguir', () => {
    render(<Pagina />)
    // CM6b: la capa está en `document.body`; lo inerte es el contenedor de la página (su hermano).
    expect(screen.getByTestId('barra').closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Generar otra práctica' }).closest('[inert]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByTestId('barra').closest('[inert]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Generar otra práctica' }).closest('[inert]')).toBeNull()
  })
})

describe('BorradorDePractica · LS407 · el botón «Reportar»', () => {
  it('queda fuera de alcance mientras la capa está abierta y vuelve a ser alcanzable al cerrarla', () => {
    // El botón de reportar vive aparte de la página (hermano de la raíz de la app).
    const reportar = document.createElement('div')
    const boton = document.createElement('button')
    boton.textContent = 'Reportar'
    reportar.appendChild(boton)
    document.body.appendChild(reportar)
    render(<Pagina />)
    expect(reportar.hasAttribute('inert')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }))
    expect(reportar.hasAttribute('inert')).toBe(false)
    reportar.remove()
  })

  it('LS451 · «Empezar de nuevo» abre un diálogo con nombre, descripción y una X que dice «Cerrar»', () => {
    render(<Pagina />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.empezarDeNuevo }))
    const dialogo = screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.confirmar.titulo })
    expect(document.getElementById(dialogo.getAttribute('aria-describedby')!)?.textContent).toBe(CUESTIONARIO_EMPEZADO.confirmar.detalle)
    expect(within(dialogo).getByRole('button', { name: 'Cerrar' })).toBeTruthy()
  })
})

describe('BorradorDePractica · CM6b · foco y capa', () => {
  it('la confirmación de «Empezar de nuevo» no queda dentro de un [inert]', () => {
    render(<Pagina />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.empezarDeNuevo }))
    const dialogo = screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.confirmar.titulo })
    expect(dialogo.closest('[inert]')).toBeNull()
  })

  it('al cerrar, el foco vuelve a lo que lo tenía; sin eso, al h1 de la página; y la capa va en z-40', () => {
    const { unmount } = render(<Pagina />)
    expect(screen.getByRole('dialog').className).toContain('z-40')
    unmount()
    const h1 = document.createElement('h1')
    h1.textContent = 'Practicar'
    document.body.appendChild(h1)
    const previo = document.createElement('button')
    previo.textContent = 'Antes'
    document.body.appendChild(previo)
    previo.focus()
    render(<BorradorDePractica />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }))
    expect(document.activeElement).toBe(previo)
    previo.remove()
    h1.remove()
  })

  it('si lo que tenía el foco ya no existe, el foco va al h1', () => {
    const h1 = document.createElement('h1')
    h1.textContent = 'Practicar'
    document.body.appendChild(h1)
    const previo = document.createElement('button')
    document.body.appendChild(previo)
    previo.focus()
    render(<BorradorDePractica />)
    previo.remove()
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }))
    expect(document.activeElement).toBe(h1)
    h1.remove()
  })
})

describe('BorradorDePractica · LS477 · Escape', () => {
  it('Escape no descarta el borrador ni elige por la persona: la capa sigue y el borrador queda guardado', () => {
    render(<Pagina />)
    const capa = screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })
    fireEvent.keyDown(capa, { key: 'Escape' })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })).toBeTruthy()
    expect(Object.keys(window.localStorage).some((k) => k.startsWith('maestria:borrador:'))).toBe(true)
  })
})

describe('BorradorDePractica · CL1 · un borrador por materia', () => {
  const deMateria = (n: number, tipo: 'practica' | 'diagnostico' = 'practica') => ({ ...config, autodidacta: { programId: n, tipo } }) as unknown as QuizConfig
  const guardarDe = (cfg: QuizConfig) => {
    const b = armarBorrador({ config: cfg, questions: preguntas, answers: [respuesta], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!
    guardarBorrador(window.localStorage, 'alumno-1', b)
    return b
  }
  const claves = () => Object.keys(window.localStorage)

  it('la capa aparece en la materia 12 y no en la 13, con el título de la práctica o del diagnóstico', () => {
    window.localStorage.clear()
    guardarDe(deMateria(12))
    const a = render(<BorradorDePractica id="materia-13" />)
    expect(screen.queryByRole('dialog')).toBeNull()
    a.unmount()
    render(<BorradorDePractica id="materia-12" />)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText(CUESTIONARIO_EMPEZADO.practica('Matemática'))).toBeTruthy()
    cleanup()
    window.localStorage.clear()
    guardarDe(deMateria(12, 'diagnostico'))
    render(<BorradorDePractica id="materia-12" />)
    expect(screen.getByText(CUESTIONARIO_EMPEZADO.diagnostico('Matemática'))).toBeTruthy()
  })

  it('«Empezar de nuevo» pide confirmación y borra solo materia-12', () => {
    window.localStorage.clear()
    guardarDe(deMateria(12))
    guardarDe(deMateria(13))
    render(<BorradorDePractica id="materia-12" />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.empezarDeNuevo }))
    expect(claves().some((k) => k.endsWith(':materia-12'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.confirmar.si }))
    expect(claves().some((k) => k.endsWith(':materia-12'))).toBe(false)
    expect(claves().some((k) => k.endsWith(':materia-13'))).toBe(true)
  })

  it('/practicar no ofrece uno viejo de «Me preparo solo» en la ranura practica', () => {
    window.localStorage.clear()
    const b = guardarDe(deMateria(12))
    guardarBorrador(window.localStorage, 'alumno-1', { ...b, id: 'practica' })
    render(<BorradorDePractica />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('BorradorDePractica · CM6b · portal y aviso del trabajo práctico', () => {
  it('la capa cuelga de document.body, no del bloque de la página', () => {
    render(<Pagina />)
    const capa = screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })
    expect(capa.parentElement).toBe(document.body)
    expect(screen.getByTestId('pagina').contains(capa)).toBe(false)
    expect(screen.getByTestId('pagina').closest('[inert]')).not.toBeNull()
  })

  it('en «Me preparo solo», avisa del trabajo práctico guardado de la misma materia, y sólo de esa', () => {
    window.localStorage.clear()
    const cfg = { ...config, autodidacta: { programId: 12, tipo: 'practica' } } as unknown as QuizConfig
    guardarBorrador(window.localStorage, 'alumno-1', armarBorrador({ config: cfg, questions: preguntas, answers: [respuesta], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!)
    const consigna = { id: 'c1', tema: 'T', tipo: 'explicar' as const, enunciado: 'Explicá.', guia: 'g', criterios: ['a', 'b'] }
    guardarBorradorDelTP(window.localStorage, 'alumno-1', armarBorradorDelTP({ programId: 12, temas: ['T'], consignas: [consigna, { ...consigna, id: 'c2' }], firma: 'f', emitidoEn: Date.now() - 60_000, textos: {} }, { ahora: new Date() }))
    render(<BorradorDePractica id="materia-12" />)
    expect(screen.getByText(CUESTIONARIO_EMPEZADO.ademasTP)).toBeTruthy()
    cleanup()
    window.localStorage.removeItem(Object.keys(window.localStorage).find((k) => k.includes('trabajo'))!)
    render(<BorradorDePractica id="materia-12" />)
    expect(screen.queryByText(CUESTIONARIO_EMPEZADO.ademasTP)).toBeNull()
  })
})

describe('BorradorDePractica · CS3 · el foco da la vuelta', () => {
  it('Tab en el último control de la capa va al primero, y Mayús+Tab en el primero al último', () => {
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    render(<Pagina />)
    const capa = screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })
    const botones = within(capa).getAllByRole('button')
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

describe('BorradorDePractica · EQC1.4 · al salir de la práctica sin recargar la página', () => {
  afterEach(() => act(() => useAppStore.setState({ activeView: 'dashboard' })))

  it('ofrece seguir lo que se acaba de dejar', () => {
    const guardado = window.localStorage.getItem('maestria:borrador:alumno-1:practica')!
    window.localStorage.clear()
    render(<Pagina />)
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => useAppStore.setState({ activeView: 'quiz' }))
    window.localStorage.setItem('maestria:borrador:alumno-1:practica', guardado)
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => useAppStore.setState({ activeView: 'dashboard' }))
    expect(screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })).toBeTruthy()
  })

  it('también después de haber tocado «Seguir donde estaba»', () => {
    render(<Pagina />)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }))
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => useAppStore.setState({ activeView: 'dashboard' }))
    expect(screen.getByRole('dialog', { name: CUESTIONARIO_EMPEZADO.titulo })).toBeTruthy()
  })
})
