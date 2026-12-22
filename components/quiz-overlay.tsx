'use client'

import { useEffect, useRef } from 'react'
import { CUESTIONARIO_A_PANTALLA } from '@/lib/textos'
import { CONTROLES, useFocoDentro } from '@/hooks/use-foco-dentro'
import { useFondoInerte } from '@/hooks/use-fondo-inerte'
import { useAppStore } from '@/lib/store'
import { ReportarDesdeElCuestionario } from './reportar-desde-el-cuestionario'
import { LoadingScreen } from './loading-screen'
import { QuizEngine } from './quiz-engine'
import { ResultsScreen } from './results-screen'
import { aprueba } from '@/lib/answer-grading'
import { useDevolverElFoco } from '@/hooks/use-devolver-el-foco'
import { ATRIBUTO_DE_LA_CAPA, REPORTE_FUERA_DEL_FONDO } from '@/lib/reserva-del-reporte'

/**
 * Global full-screen overlay for the quiz-taking flow (loading/quiz/results).
 * Mounted once per route group so it can be triggered from any page (Inicio,
 * Historial "Temas a Reforzar", Panel Docente) without needing its own route —
 * navigation into it is a Zustand state flip (`activeView`), not a URL change.
 */
export function QuizOverlay() {
  const activeView = useAppStore((state) => state.activeView)
  const currentQuiz = useAppStore((state) => state.currentQuiz)
  const updateStreak = useAppStore((state) => state.updateStreak)
  const updateSubjectAverage = useAppStore((state) => state.updateSubjectAverage)
  const addWeakPoint = useAppStore((state) => state.addWeakPoint)
  const removeWeakPoint = useAppStore((state) => state.removeWeakPoint)
  // Un ref y no estado: sólo recuerda qué intento ya sumó a las estadísticas, nada se dibuja con él (y no re-corre el efecto).
  const statsUpdatedForQuizId = useRef<string | null>(null)
  // LS400 · Al cerrar el cuestionario (la app de atrás vuelve a ser accesible) el foco vuelve al botón que lo abrió.
  const abierto = activeView === 'loading' || activeView === 'quiz' || activeView === 'results'
  useDevolverElFoco(abierto)
  // COM9b · La capa es un diálogo modal de verdad: el resto de la app queda inerte (menos el botón «Algo no anduvo», que sigue
  // usable: es justo acá, con una pregunta rota, que se lo necesita) y Tab da la vuelta dentro de la capa y de ese botón.
  const capa = useRef<HTMLDivElement>(null)
  useFondoInerte(capa, abierto, REPORTE_FUERA_DEL_FONDO)
  useFocoDentro(capa, abierto, REPORTE_FUERA_DEL_FONDO)
  // El foco inicial va al primer control de la capa (o a la capa misma si todavía no hay ninguno); si la pantalla ya lo llevó adentro, no se toca.
  useEffect(() => {
    const elemento = capa.current
    if (!abierto || !elemento || elemento.contains(document.activeElement)) return
    const primero = Array.from(elemento.querySelectorAll<HTMLElement>(CONTROLES)).find((c) => !c.matches(':disabled'))
    ;(primero ?? elemento).focus({ preventScroll: true })
  }, [abierto])

  useEffect(() => {
    // A teacher preview must never move streaks, averages or weak points.
    if (currentQuiz.config?.previewOnly) return
    if (activeView === 'results' && currentQuiz.config && currentQuiz.answers.length > 0) {
      const attemptId = `${currentQuiz.config.subject}-${currentQuiz.answers.length}-${currentQuiz.startedAt}`
      if (statsUpdatedForQuizId.current !== attemptId) {
        statsUpdatedForQuizId.current = attemptId

        const { answers, config, questions } = currentQuiz
        const incorrectAnswers = answers.filter((a) => !a.isCorrect)
        const correct = answers.filter((a) => a.isCorrect).length
        const total = questions.length
        const score = Number(((correct / total) * 10).toFixed(2))

        const passed = aprueba(score)
        updateStreak(passed)
        updateSubjectAverage(config.subject, score)

        const topicStatsMap = new Map<string, { correct: number; total: number; topicName?: string }>()

        answers.forEach((a) => {
          const topicKey = a.topic || a.topicName
          if (!topicKey) return
          const current = topicStatsMap.get(topicKey) || { correct: 0, total: 0, topicName: a.topicName }
          topicStatsMap.set(topicKey, {
            correct: current.correct + (a.isCorrect ? 1 : 0),
            total: current.total + 1,
            topicName: a.topicName || current.topicName,
          })
        })

        if (config.topics && config.topics.length === 1 && incorrectAnswers.length === 0) {
          const singleTopic = config.topics[0]
          removeWeakPoint(singleTopic.id)
          if (singleTopic.name) removeWeakPoint(singleTopic.name)
        }

        topicStatsMap.forEach((stats, topicKey) => {
          if (stats.correct === stats.total && stats.total > 0) {
            removeWeakPoint(topicKey)
            if (stats.topicName) removeWeakPoint(stats.topicName)
          } else if (stats.correct < stats.total) {
            addWeakPoint(topicKey, stats.topicName || topicKey, config.subjectName || config.subject, config.nivel, config.grado)
          }
        })
      }
    }
  }, [activeView, currentQuiz, updateStreak, updateSubjectAverage, addWeakPoint, removeWeakPoint])

  if (activeView !== 'loading' && activeView !== 'quiz' && activeView !== 'results') return null

  // Layering contract for the whole app — keep these in sync:
  //   z-10/z-20/z-30  page content, sticky navbar, fixed page action bars
  //   z-40            this overlay (must cover the navbar)
  //   z-[45]          floating "Reportar problema" button (components/feedback-button.tsx)
  //   z-50            portaled Radix layers (Dialog, AlertDialog, Popover…)
  //   z-[100]         toasts
  // The report button sits in the gap between this overlay and the Radix layer
  // on purpose, and the gap is the whole reason it's z-[45] and not z-40+1 by
  // accident: below z-40 it disappears exactly when a student hits a broken
  // question, and at z-50 or above it would float over modal dialogs.
  // The overlay MUST stay below z-50: it used to be z-[100], which painted it
  // over every portaled dialog. Those dialogs still grabbed the body scroll
  // lock and pointer-events, so opening one from inside the quiz (the unsaved
  // changes prompt, "Explicar con IA", "Revancha") froze the page with no
  // visible way out.
  // COM9b: `aria-describedby={undefined}` va explícito: la capa es la pantalla entera, no hay un texto que la describa, y tests/dialogos-con-nombre.test.ts lo exige.
  return (
    <div ref={capa} {...{ [ATRIBUTO_DE_LA_CAPA]: '' }} role="dialog" aria-modal="true" aria-label={CUESTIONARIO_A_PANTALLA.etiqueta} aria-describedby={undefined} tabIndex={-1} className="fixed inset-0 z-40 bg-background overflow-y-auto outline-none">
      {activeView === 'loading' && <LoadingScreen />}
      {activeView === 'quiz' && <QuizEngine />}
      {activeView === 'results' && <ResultsScreen />}
      {/* COM9f: en el cuestionario el control va en su encabezado; en la espera y en los resultados, arriba a la derecha de la capa. */}
      {activeView !== 'quiz' && <ReportarDesdeElCuestionario className="fixed right-3 top-3 z-30" />}
    </div>
  )
}
