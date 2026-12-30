// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Subject } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'
import { olvidarLecturas } from '@/lib/pedir-json'

const { revision, url, banco, temas } = vi.hoisted(() => ({ temas: { lista: [{ id: 't1', name: 'Tema 1' }] as { id: string; name: string }[] }, revision: vi.fn(), url: { busqueda: '' }, banco: { elegir: 5, conTope: [] as unknown[], delPrograma: [] as unknown[] } }))

vi.mock('@/lib/store', () => {
  const estado = {
    get selectedTopics() {
      return temas.lista
    },
    toggleTopic: vi.fn(),
    setActiveView: vi.fn(),
    startQuiz: vi.fn(),
    getUsedQuestionIds: () => [],
    addTeacherQuiz: vi.fn(),
    updateTeacherQuiz: vi.fn(),
    teacherQuizzes: [],
    setTeacherQuizzes: vi.fn(),
    setTareaParaAlumno: vi.fn(),
    userProfile: { role: 'DOCENTE' },
    currentQuiz: null,
    tareaParaAlumno: null,
  }
  return { useAppStore: Object.assign((elegir?: (e: typeof estado) => unknown) => (elegir ? elegir(estado) : estado), { getState: () => estado }) }
})
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => ({ generar: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('./quiz-mode-dialog-perezoso', () => ({
  QuizModeDialog: ({ open, onSelectMode }: { open: boolean; onSelectMode: (m: 'teorico') => void }) =>
    open ? <button onClick={() => onSelectMode('teorico')}>modo teórico</button> : null,
}))
vi.mock('@/components/docente/revision-en-vivo', () => ({
  RevisionEnVivo: (p: unknown) => {
    revision(p)
    return <p>revisión abierta</p>
  },
}))
vi.mock('@/components/docente/banco-de-preguntas', () => ({
  ElegirDelBanco: ({ onCambiar, conTope, conBancoDelPrograma }: { onCambiar: (m: Map<string, unknown>) => void; conTope?: boolean; conBancoDelPrograma?: boolean }) => (
    banco.conTope.push(conTope), banco.delPrograma.push(conBancoDelPrograma),
    <button onClick={() => onCambiar(new Map(Array.from({ length: banco.elegir }, (_, i) => [`b${i}`, { tema: 'Tema 1', pregunta: { id: `b${i}`, type: 'multiple_choice', question: `¿${i}?`, options: ['a', 'b'], correctAnswer: 0 } }])))}>elegir del banco</button>
  ),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.busqueda) }))
vi.mock('@/components/docente/pantalla-de-limite', () => ({ DialogoDeLimite: ({ bloqueo, onCerrar, conBanco, armarConElegidas }: { bloqueo: { plan: { motivo: string } } | null; onCerrar: () => void; conBanco?: boolean; armarConElegidas?: { n: number; onArmar: () => void } }) => (bloqueo ? <><p>límite {bloqueo.plan.motivo}</p>{conBanco && <p>ofrece su banco</p>}{armarConElegidas && <button onClick={armarConElegidas.onArmar}>armar con {armarConElegidas.n}</button>}<button onClick={onCerrar}>cerrar límite</button></> : null) }))

/** L52 (C624) · Con el plan vencido, «Generar» muestra el límite sin pedir cantidad ni enfoque. Datos ficticios. */
import { SubjectContent } from './subject-content'

afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const materia = { id: 'fisica', name: 'Física', source: 'teacher', programId: 5, units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }] } as unknown as Subject

const conPlan = async (estado: string, sinPlan?: { materias: number[]; grupos: number[] }) => {
  olvidarLecturas()
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(url === '/api/teacher/plan' ? { plan: { estado, nivel: 1, cupo: 5, alumnos: 6, cupoGratis: 2 }, renovar: null, sinPlan } : {}))))
  render(<SubjectContent subject={materia} />)
  await dejarPasar(30)
  fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
}

describe('SubjectContent · «Generar» con el plan vencido', () => {
  it('abre el límite y no el diálogo de cantidad y enfoque', async () => {
    await conPlan('vencido')
    expect(screen.getByText('límite vencido')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'modo teórico' })).toBeNull()
  })
  it.each([
    ['con el plan al día', 'activo', undefined],
    ['en la materia de un curso del instituto', 'vencido', { materias: [5], grupos: [] }],
  ])('%s, el diálogo de siempre', async (_caso, estado, sinPlan) => {
    await conPlan(estado, sinPlan)
    expect(screen.getByRole('button', { name: 'modo teórico' })).toBeTruthy()
    expect(screen.queryByText(/^límite/)).toBeNull()
  })
})

/** L66 · Con el tope de tareas del gratis, el límite sale al entrar a armar, antes de elegir nada; el banco sigue a mano. */
describe('SubjectContent · el tope de tareas del gratis', () => {
  const entrar = async (cuestionarios: number, sinPlan?: { materias: number[]; grupos: number[] }) => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      new Response(JSON.stringify(url === '/api/teacher/plan' ? { plan: { estado: 'gratis', nivel: 0, cupo: 2, alumnos: 2, cupoGratis: 2, tipo: 'particular', cuestionarios, topeCuestionarios: 10 }, renovar: null, sinPlan } : {}))))
    render(<SubjectContent subject={materia} />)
    await dejarPasar(30)
  }

  it('sale sin tocar nada; «Generar» deja elegir la fuente y vuelve a salir si la tarea va a la IA', async () => {
    await entrar(10)
    expect(screen.getByText('límite tope_cuestionarios')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'cerrar límite' }))
    expect(screen.queryByText(/^límite/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    expect(screen.getByText('límite tope_cuestionarios')).toBeTruthy()
    expect(screen.queryByText('revisión abierta')).toBeNull()
  })

  it('con preguntas del banco elegidas, «Generar» abre el diálogo: armar con ellas no gasta el tope', async () => {
    await entrar(10)
    fireEvent.click(screen.getByRole('button', { name: 'cerrar límite' }))
    fireEvent.click(screen.getByRole('button', { name: 'elegir del banco' }))
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    expect(screen.getByRole('button', { name: 'modo teórico' })).toBeTruthy()
    expect(screen.queryByText(/^límite/)).toBeNull()
  })

  it('al llegar desde el Banco no sale de entrada: se puede armar con lo que trae', async () => {
    url.busqueda = 'banco=1'
    await entrar(10)
    expect(screen.queryByText(/^límite/)).toBeNull()
    url.busqueda = ''
  })

  it.each([
    ['con una tarea todavía disponible', 9, undefined],
    ['en la materia de un curso del instituto', 10, { materias: [5], grupos: [] }],
  ])('%s, no sale', async (_caso, cuestionarios, sinPlan) => {
    await entrar(cuestionarios, sinPlan)
    expect(screen.queryByText(/^límite/)).toBeNull()
  })
})

describe('SubjectContent · el camino del banco con el tope', () => {
  const entrar = async (total: number | 'falla') => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async (u: string) =>
      u.startsWith('/api/teacher/banco?')
        ? total === 'falla' ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ total }))
        : new Response(JSON.stringify(u === '/api/teacher/plan' ? { plan: { estado: 'gratis', nivel: 0, cupo: 2, alumnos: 2, cupoGratis: 2, tipo: 'particular', cuestionarios: 10, topeCuestionarios: 10 }, renovar: null } : {}))))
    render(<SubjectContent subject={materia} />)
    await dejarPasar(30)
  }

  it.each([[5, true], [4, false], ['falla', false]] as const)('con %s en su banco, ¿se ofrece? %s', async (total, ofrece) => {
    await entrar(total)
    expect(screen.getByText('límite tope_cuestionarios')).toBeTruthy()
    expect(Boolean(screen.queryByText('ofrece su banco'))).toBe(ofrece)
  })

  it('sin temas elegidos no hay «Armar con las n»', async () => {
    await entrar(20)
    fireEvent.click(screen.getByRole('button', { name: 'cerrar límite' }))
    fireEvent.click(screen.getByRole('button', { name: 'elegir del banco' }))
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    expect(screen.getByRole('button', { name: 'armar con 5' })).toBeTruthy()
    temas.lista = []
    fireEvent.click(screen.getByRole('button', { name: 'elegir del banco', hidden: true }))
    expect(screen.queryByRole('button', { name: 'armar con 5' })).toBeNull()
    temas.lista = [{ id: 't1', name: 'Tema 1' }]
  })

  it.each([[5, true], [4, false]] as const)('con %i tildadas, el muro ofrece armar con ellas: %s', async (tildadas, ofrece) => {
    banco.elegir = tildadas
    await entrar(20)
    expect(banco.conTope.at(-1)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'cerrar límite' }))
    fireEvent.click(screen.getByRole('button', { name: 'elegir del banco' }))
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    expect(screen.getByText('límite tope_cuestionarios')).toBeTruthy()
    const armar = screen.queryByRole('button', { name: `armar con ${tildadas}` })
    expect(Boolean(armar)).toBe(ofrece)
    if (armar) {
      fireEvent.click(armar)
      expect(await screen.findByText('revisión abierta')).toBeTruthy()
      expect(screen.queryByText(/^límite/)).toBeNull()
    }
    banco.elegir = 5
  })
})

describe('SubjectContent · qué se promete con el tope, según haya banco del programa', () => {
  const delBancoDelPrograma = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, type: 'multiple_choice', question: `D${i}`, options: ['a', 'b'], correctAnswer: 0 }))
  const sinIa = 'Por ahora se arma sin IA: con las que elijas y las del banco del programa.'
  const conLoTuyo = 'Por ahora se arma solo con las que elijas: tildá 5 o más.'
  const entrar = async (delPrograma: object) => {
    olvidarLecturas()
    url.busqueda = 'banco=1&preguntas=1:0&preguntas=g:5'
    vi.stubGlobal('fetch', vi.fn(async (u: string) =>
      new Response(JSON.stringify(
        u === '/api/teacher/banco-del-programa' ? delPrograma
          : u.includes('claves=') ? { preguntas: [{ clave: '1:0', tema: 'Tema 1', pregunta: { type: 'multiple_choice', question: 'P', options: ['a', 'b'], correctAnswer: 0 } }] }
            : u === '/api/teacher/plan' ? { plan: { estado: 'gratis', nivel: 0, cupo: 2, alumnos: 2, cupoGratis: 2, tipo: 'particular', cuestionarios: 10, topeCuestionarios: 10 }, renovar: null }
              : { total: 8 },
      ))))
    render(<SubjectContent subject={materia} />)
    return await screen.findByText(/^Cargamos 1 de las 2/, {}, { timeout: 4000 })
  }
  afterEach(() => {
    url.busqueda = ''
  })

  it.each([
    ['con banco del programa que completa las 5', { disponible: true, preguntas: delBancoDelPrograma(4) }, true, sinIa],
    ['con banco del programa que no llega a 5', { disponible: true, preguntas: delBancoDelPrograma(3) }, false, conLoTuyo],
    ['sin banco del programa', { disponible: false }, false, conLoTuyo],
    ['con un banco sin preguntas de estos temas', { disponible: true, preguntas: [] }, false, conLoTuyo],
  ])('%s', async (_caso, delPrograma, hay, frase) => {
    const aviso = await entrar(delPrograma)
    await vi.waitFor(() => expect(aviso.textContent).toContain(frase), { timeout: 4000 })
    await dejarPasar(500)
    expect(aviso.textContent).toContain(frase)
    expect(aviso.textContent).not.toMatch(/arma las que faltan/)
    expect(banco.delPrograma.at(-1)).toBe(hay)
  })
})
