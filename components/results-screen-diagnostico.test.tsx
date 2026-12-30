// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** AD1 · Al terminar un DIAGNÓSTICO el alumno no ve una nota: ve que se entregó y vuelve a sus tareas. */
const push = vi.fn()
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => <p>Practicar otra vez con preguntas nuevas</p> }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { AUTODIDACTA, DIAGNOSTICO_TERMINADO, RESULTADOS } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { dejarPasar } from '@/tests/lib/turnos'

const pregunta: Question = {
  id: 'q1',
  type: 'multiple_choice',
  topic: 't1',
  topicName: 'Fracciones',
  question: '¿Cuánto es 1/2 + 1/2?',
  explanation: 'Un entero.',
  options: ['0', '1', '2', '3'],
  correctAnswer: 1,
}
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones', explanation: 'x', options: pregunta.options } as unknown as Answer
const mal = { ...bien, selectedAnswer: 0, isCorrect: false } as unknown as Answer
const base: QuizConfig = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 }
const diagnostico = { ...base, assignmentId: 30, classroomId: 4, devolucion: 'al_final' } as QuizConfig

function mostrar(config: QuizConfig, respuesta: Answer = bien) {
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: null } })
  })
  return render(<ResultsScreen />)
}

afterEach(() => {
  cleanup()
  push.mockClear()
  confeti.mockClear()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · un diagnóstico (AD1)', () => {
  it('muestra «Listo, gracias», lo que sigue y «Volver a mis tareas»', () => {
    mostrar(diagnostico)
    expect(screen.getByRole('heading', { name: DIAGNOSTICO_TERMINADO.titulo })).toBeTruthy()
    expect(screen.getByText(DIAGNOSTICO_TERMINADO.detalle)).toBeTruthy()
    expect(screen.getByRole('button', { name: DIAGNOSTICO_TERMINADO.volver })).toBeTruthy()
  })

  it('NO muestra la nota: ni «/10», ni porcentajes, ni cuántas acertó', () => {
    for (const respuesta of [bien, mal]) {
      cleanup()
      mostrar(diagnostico, respuesta)
      const texto = document.body.textContent ?? ''
      expect(texto).not.toMatch(/\/\s*10/)
      expect(texto).not.toMatch(/%/)
      expect(texto).not.toMatch(/\b\d+\s*(de|\/)\s*\d+\b/)
      expect(texto).not.toMatch(/aprob|desaprob|revancha|racha/i)
    }
  })

  it('no ofrece practicar otra vez ni revancha: no es una tarea con nota', () => {
    mostrar(diagnostico, mal)
    expect(screen.queryByText('Practicar otra vez con preguntas nuevas')).toBeNull()
    expect(screen.queryByText(/revancha/i)).toBeNull()
  })

  it('«Volver a mis tareas» espera que se guarde y reinicia el cuestionario (vuelve a las tareas)', async () => {
    mostrar(diagnostico)
    fireEvent.click(screen.getByRole('button', { name: DIAGNOSTICO_TERMINADO.volver }))
    await waitFor(() => expect(useAppStore.getState().currentQuiz.answers).toEqual([]))
  })

  it('una tarea común (con nota) NO muestra la pantalla de diagnóstico', () => {
    mostrar({ ...base, assignmentId: 12, classroomId: 4 }, mal)
    expect(screen.queryByText(DIAGNOSTICO_TERMINADO.titulo)).toBeNull()
    expect(screen.queryByRole('button', { name: DIAGNOSTICO_TERMINADO.volver })).toBeNull()
  })

  it('la práctica libre tampoco', () => {
    mostrar(base)
    expect(screen.queryByText(DIAGNOSTICO_TERMINADO.titulo)).toBeNull()
  })

  it('la vista previa de la docente (previewOnly) ve el resultado de siempre, no el agradecimiento', () => {
    mostrar({ ...diagnostico, previewOnly: true } as QuizConfig)
    expect(screen.queryByText(DIAGNOSTICO_TERMINADO.titulo)).toBeNull()
  })

  // Aprobar un diagnóstico NO se festeja: el papel picado le diría al alumno que «le fue bien» (una nota
  // disfrazada) y sólo saldría si aprobó, o sea que mostraría el resultado que la pantalla promete no mostrar.
  it('un diagnóstico aprobado NO tira papel picado', () => {
    vi.useFakeTimers()
    mostrar(diagnostico, bien)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    vi.useRealTimers()
    expect(confeti).not.toHaveBeenCalled()
  })

  it('una tarea común aprobada sí lo tira (la animación sigue como siempre)', async () => {
    vi.useFakeTimers()
    mostrar({ ...base, assignmentId: 12, classroomId: 4 }, bien)
    vi.useRealTimers()
    await waitFor(() => expect(confeti).toHaveBeenCalled())
  })

  it('LS12 · la fila de botones hace wrap: ninguno queda pegado al borde a 390 px', () => {
    const { container } = mostrar({ ...base, assignmentId: 12, classroomId: 4 }, bien)
    const botones = [...container.querySelectorAll('button')].filter((b) => b.textContent === 'Continuar')
    const fila = botones[0]?.parentElement
    expect(fila?.className).toContain('flex-wrap')
    expect(botones[0].className).toContain('min-w-36')
  })

  it('LS12 · el papel picado va en un lienzo detrás del contenido, sin tocar clics, y respeta el movimiento reducido', () => {
    vi.useFakeTimers()
    const { container } = mostrar({ ...base, assignmentId: 12, classroomId: 4 }, bien)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    vi.useRealTimers()
    const lienzo = container.querySelector('canvas')
    expect(lienzo?.className).toContain('pointer-events-none')
    expect(lienzo?.className).toContain('z-0')
    expect(lienzo?.getAttribute('aria-hidden')).toBe('true')
    expect(confeti.mock.calls.every(([opciones]) => (opciones as { disableForReducedMotion?: boolean }).disableForReducedMotion === true)).toBe(true)
    // El contenido va encima del lienzo.
    expect(container.querySelector('header')?.className).toContain('z-10')
  })
})

/**
 * El autodidacta (diagnóstico inicial, simulacro) también usa `devolucion: 'al_final'`, pero NO es el diagnóstico
 * de un docente: conserva su pantalla con la nota y el camino de vuelta a su plan.
 */
describe('ResultsScreen · el autodidacta con devolución al final (AD1)', () => {
  const autodidacta = (tipo: 'diagnostico' | 'practica' | 'simulacro') =>
    ({ ...base, devolucion: 'al_final', autodidacta: { programId: 7, tipo } }) as QuizConfig

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each(['diagnostico', 'simulacro', 'practica'] as const)('%s: NO muestra «Listo, gracias» ni «Volver a mis tareas»', (tipo) => {
    mostrar(autodidacta(tipo))
    expect(screen.queryByText(DIAGNOSTICO_TERMINADO.titulo)).toBeNull()
    expect(screen.queryByText(DIAGNOSTICO_TERMINADO.detalle)).toBeNull()
    expect(screen.queryByRole('button', { name: DIAGNOSTICO_TERMINADO.volver })).toBeNull()
  })

  it('LS18: el diagnóstico tiene un solo botón, «Ver mi plan», que lleva al plan de SU materia', () => {
    mostrar(autodidacta('diagnostico'), mal)
    const enlace = screen.getByRole('link', { name: AUTODIDACTA.verMiPlan })
    expect(enlace.getAttribute('href')).toBe('/autodidacta/7')
    const barra = document.querySelector('[data-quiz-action-bar]') as HTMLElement
    expect(barra.querySelectorAll('a, button')).toHaveLength(1)
    expect(screen.queryByText(/revancha/i)).toBeNull()
    expect(screen.queryByText('Continuar')).toBeNull()
    expect(screen.queryByText('Historial')).toBeNull()
  })

  it('LS18 + BK7: una práctica del mismo modo conserva «Volver a mi plan» y la revancha, sin «Continuar» ni «Historial» (duplican)', () => {
    mostrar(autodidacta('practica'), mal)
    const enlace = screen.getByRole('link', { name: AUTODIDACTA.volverAMiPlan })
    expect(enlace.getAttribute('href')).toBe('/autodidacta/7')
    expect(screen.getByText(/revancha/i)).toBeTruthy()
    expect(screen.queryByText('Continuar')).toBeNull()
    expect(screen.queryByText('Historial')).toBeNull()
  })

  it('BK5a: el diagnóstico dice «Diagnóstico terminado · Ya armamos tu plan», no «Práctica terminada»', async () => {
    mostrar(autodidacta('diagnostico'), bien)
    expect(document.body.textContent).toContain('Diagnóstico terminado')
    await waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('Ya armamos tu plan'))
    expect(document.body.textContent).not.toContain('Práctica terminada')
    expect(document.body.textContent).not.toMatch(/Seguí practicando/)
  })

  it('EQI1: sin ningún tema firme no promete temas firmes; con uno, sí', async () => {
    const { diagnostico: T } = RESULTADOS.autodidacta
    mostrar(autodidacta('diagnostico'), mal)
    await waitFor(() => expect(document.body.textContent).toContain(T.subtituloSinFirmes))
    cleanup()
    act(() => {
      useAppStore.setState({ currentQuiz: { config: autodidacta('diagnostico'), questions: [pregunta, { ...pregunta, id: 'q2' }], currentIndex: 1, answers: [bien, { ...bien, questionId: 'q2' }], startedAt: null } })
    })
    render(<ResultsScreen />)
    await waitFor(() => expect(document.body.textContent).toContain(T.subtitulo))
  })

  it('BK5a: el simulacro dice «Simulacro terminado · Así venís», sin revancha ni «Volver a intentar», y un solo botón', () => {
    mostrar(autodidacta('simulacro'), mal)
    expect(document.body.textContent).toContain('Simulacro terminado')
    expect(document.querySelector('h1')?.textContent).toBe('Así venís')
    expect(document.body.textContent).not.toContain('Práctica terminada')
    expect(screen.queryByText(/revancha/i)).toBeNull()
    expect(screen.queryByText('Volver a intentar')).toBeNull()
    const barra = document.querySelector('[data-quiz-action-bar]') as HTMLElement
    expect(barra.querySelectorAll('a, button')).toHaveLength(1)
    expect(screen.getByRole('link', { name: AUTODIDACTA.volverAMiPlan })).toBeTruthy()
  })

  it('BK5a: simulacro aprobado tampoco ofrece «Volver a intentar»', () => {
    mostrar(autodidacta('simulacro'), bien)
    expect(screen.queryByText('Volver a intentar')).toBeNull()
  })

  it('BK5a: la práctica queda como estaba (insignia «Práctica terminada»)', () => {
    mostrar(autodidacta('practica'), mal)
    expect(document.body.textContent).toContain('Práctica terminada')
    expect(document.body.textContent).not.toMatch(/Diagnóstico terminado|Simulacro terminado/)
  })

  it('BK5a: con la revancha de la práctica, «Volver a mi plan» es el único primario y la revancha es secundaria', () => {
    mostrar(autodidacta('practica'), mal)
    const plan = screen.getByRole('link', { name: AUTODIDACTA.volverAMiPlan })
    const revancha = screen.getByRole('button', { name: /revancha/i })
    expect(plan.className).toContain('bg-primary')
    expect(revancha.className).not.toContain('bg-primary')
    expect(revancha.className).not.toContain('bg-accion')
    expect(revancha.className).toContain('border')
  })

  it('BK5a: una tarea común no cambia: sigue con su nota, su revancha de siempre y «Continuar»', () => {
    mostrar({ ...base, assignmentId: 12, classroomId: 4 }, mal)
    expect(document.body.textContent).not.toMatch(/Diagnóstico terminado|Simulacro terminado|Práctica terminada/)
    expect(document.body.textContent).toMatch(/\/\s*10/)
    expect(screen.getByText('Continuar')).toBeTruthy()
  })

  it('BK5a: un cuestionario común de grupo (sin tarea) no cambia: conserva la revancha con el estilo de siempre', () => {
    mostrar({ ...base, classroomId: 4 }, mal)
    expect(document.body.textContent).not.toMatch(/Diagnóstico terminado|Simulacro terminado/)
    const revancha = screen.getByRole('button', { name: /revancha/i })
    expect(revancha.className).toContain('bg-accion')
  })

  it('BK7: con una práctica bien resuelta queda «Volver a intentar»; y la tarjeta no deja el hueco del porcentaje', () => {
    mostrar(autodidacta('practica'), bien)
    expect(screen.getByText('Volver a intentar')).toBeTruthy()
    expect(screen.queryByText('Continuar')).toBeNull()
    expect(document.querySelector('[data-resultado-practica]')?.parentElement?.querySelector('.mt-5')).toBeNull()
  })

  it('BK7: una tarea común sigue con «Historial» y «Continuar»', () => {
    mostrar({ ...base, assignmentId: 5 } as QuizConfig, bien)
    expect(screen.getByText('Continuar')).toBeTruthy()
  })

  it('BJ7: ni el diagnóstico, ni la práctica ni el simulacro de «Me preparo solo» muestran nota; sí «x de y bien»', () => {
    for (const tipo of ['diagnostico', 'practica', 'simulacro'] as const) {
      mostrar(autodidacta(tipo), bien)
      const texto = document.body.textContent ?? ''
      expect(texto).not.toMatch(/%|\/\s*10|de aciertos|Aprobad|Desaprobad/)
      expect(texto).toMatch(/\d+ de \d+ bien/)
      expect(document.querySelector('h1')?.textContent).not.toBe(DIAGNOSTICO_TERMINADO.titulo)
      cleanup()
    }
  })

  it('BJ7: una tarea común sigue mostrando su nota', () => {
    mostrar({ ...base, assignmentId: 5 } as QuizConfig, bien)
    expect(document.body.textContent).toMatch(/%|\/\s*10/)
  })

  it('BK4: la práctica y el simulacro piden el progreso de la materia; el diagnóstico no', async () => {
    const lecturas = () =>
      (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url, init]) => String(url) === '/api/autodidacta/7' && !init).length
    mostrar(autodidacta('diagnostico'), bien)
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled())
    await vaciarPromesas()
    expect(lecturas()).toBe(0)
    cleanup()
    mostrar(autodidacta('practica'), bien)
    await waitFor(() => expect(lecturas()).toBeGreaterThan(0))
  })

  it('BK4: el bloque «qué se movió» lee la materia DESPUÉS de que el resultado se guardó (ResultsScreen completo)', async () => {
    const orden: string[] = []
    let guardar: () => void = () => {}
    const guardado = new Promise<void>((r) => (guardar = r))
    window.sessionStorage.setItem('maestria-autodidacta-foto-7', JSON.stringify({ niveles: { Fracciones: 'flojo' }, resultados: 1 }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: { method?: string }) => {
        if (String(url) === '/api/autodidacta/7/resultados') {
          orden.push('POST')
          await guardado
          orden.push('POST-listo')
          return new Response('{}', { status: 200 })
        }
        if (String(url) === '/api/autodidacta/7' && !init) {
          orden.push('GET')
          return new Response(JSON.stringify({ id: 7, resultados: 2, fechaExamen: null, estados: [{ tema: 'Fracciones', estado: 'sabido', correctas: 4, total: 5 }] }), { status: 200 })
        }
        return new Response('{}', { status: 200 })
      }),
    )
    mostrar(autodidacta('practica'), bien)
    await waitFor(() => expect(orden).toContain('POST'))
    // LS114d · Espera de tiempo real a propósito: se afirma una ausencia (que mientras el POST sigue pendiente no se lee la materia) y no hay nada
    // observable que esperar. Hay que dejar pasar tiempo para que una lectura adelantada, con su `fetch` simulado y su `Response`, ya se hubiera hecho; 30 ms es un margen empírico.
    await dejarPasar(30)
    // Mientras el resultado no se guardó, la materia no se lee.
    expect(orden).not.toContain('GET')
    guardar()
    expect(await screen.findByText('Fracciones subió a Bien.')).toBeTruthy()
    expect(orden.indexOf('GET')).toBeGreaterThan(orden.indexOf('POST-listo'))
    window.sessionStorage.clear()
  })

  it('al aprobar, el papel picado funciona como antes', async () => {
    vi.useFakeTimers()
    mostrar(autodidacta('simulacro'), bien)
    vi.useRealTimers()
    await waitFor(() => expect(confeti).toHaveBeenCalled())
  })

  it('desaprobado no hay papel picado (como siempre)', () => {
    vi.useFakeTimers()
    mostrar(autodidacta('diagnostico'), mal)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    vi.useRealTimers()
    expect(confeti).not.toHaveBeenCalled()
  })

  it('el resultado del autodidacta se guarda tema por tema (el diagnóstico de un docente no pasa por acá)', async () => {
    mostrar(autodidacta('diagnostico'), bien)
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled())
    const urls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.map(([url]) => String(url))
    expect(urls.some((u) => u.includes('/api/autodidacta/7/resultados'))).toBe(true)
  })
})
