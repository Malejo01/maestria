// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { BorradorDePractica } from './quiz-borrador'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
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
afterEach(cleanup)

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
    expect(screen.getByTestId('barra').hasAttribute('inert')).toBe(true)
    expect(screen.getByRole('button', { name: 'Generar otra práctica' }).hasAttribute('inert')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByTestId('barra').hasAttribute('inert')).toBe(false)
    expect(screen.getByRole('button', { name: 'Generar otra práctica' }).hasAttribute('inert')).toBe(false)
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
