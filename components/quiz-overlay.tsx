'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { CUESTIONARIO_A_PANTALLA } from '@/lib/textos'
import { CONTROLES, useFocoDentro } from '@/hooks/use-foco-dentro'
import { useFondoInerte } from '@/hooks/use-fondo-inerte'
import { useAppStore } from '@/lib/store'
import { ReportarDesdeElCuestionario } from './reportar-desde-el-cuestionario'
import { LoadingScreen } from './loading-screen'
import { QuizEngine } from './quiz-engine'
import { NotacionDeLaMateria } from '@/components/notacion-decimal'
import { ResultsScreen } from './results-screen'
import { countsAsCorrect } from '@/lib/answer-grading'
import { cn } from '@/lib/utils'
import { useDevolverElFoco } from '@/hooks/use-devolver-el-foco'
import { useEntradaDeAtras } from '@/hooks/use-atras-de-la-capa'
import { anunciarCapa, ATRIBUTO_DE_LA_CAPA, REPORTE_FUERA_DEL_FONDO } from '@/lib/reserva-del-reporte'

/**
 * Global full-screen overlay for the quiz-taking flow (loading/quiz/results).
 * Mounted once per route group so it can be triggered from any page (Inicio,
 * Historial "Temas a Reforzar", Panel Docente) without needing its own route —
 * navigation into it is a Zustand state flip (`activeView`), not a URL change.
 */
export function QuizOverlay() {
  const activeView = useAppStore((state) => state.activeView)
  const currentQuiz = useAppStore((state) => state.currentQuiz)
  const removeWeakPoint = useAppStore((state) => state.removeWeakPoint)
  // Un ref y no estado: sólo recuerda qué intento ya se revisó, nada se dibuja con él (y no re-corre el efecto).
  const temasRevisadosDe = useRef<string | null>(null)
  // LS400 · Al cerrar el cuestionario (la app de atrás vuelve a ser accesible) el foco vuelve al botón que lo abrió.
  const abierto = activeView === 'loading' || activeView === 'quiz' || activeView === 'results'
  useDevolverElFoco(abierto)
  // EQC5.1: «atrás» actúa sobre la capa (cada pantalla dice qué hace) y no sobre la de abajo.
  useEntradaDeAtras(abierto)
  // EQC1.6: con la capa montada el botón flotante se oculta (ella trae el suyo en cada estado).
  useLayoutEffect(() => {
    if (!abierto) return
    anunciarCapa(true)
    return () => anunciarCapa(false)
  }, [abierto])
  // COM9b · La capa es un diálogo modal de verdad: el resto de la app queda inerte (menos el botón «Algo no anduvo», que sigue
  // usable: es justo acá, con una pregunta rota, que se lo necesita) y Tab da la vuelta dentro de la capa y de ese botón.
  const capa = useRef<HTMLDivElement>(null)
  useFondoInerte(capa, abierto, REPORTE_FUERA_DEL_FONDO)
  useFocoDentro(capa, abierto, REPORTE_FUERA_DEL_FONDO)
  // El foco inicial va al primer control de la capa (o a la capa misma si todavía no hay ninguno); si la pantalla ya lo llevó adentro, no se toca.
  useEffect(() => {
    const elemento = capa.current
    // EQC1.6: a quien está escribiendo un reporte (empezado mientras bajaba la capa) no se le saca el foco.
    if (!abierto || !elemento || elemento.contains(document.activeElement) || document.activeElement?.closest(REPORTE_FUERA_DEL_FONDO)) return
    const primero = Array.from(elemento.querySelectorAll<HTMLElement>(CONTROLES)).find((c) => !c.matches(':disabled'))
    ;(primero ?? elemento).focus({ preventScroll: true })
  }, [abierto])

  // EQC1.3 · La racha, el promedio y los errores los suma `finishQuiz` (lib/store.ts) antes de llegar acá: sumarlos otra vez los contaba
  // doble. Acá solo se sacan de «A reforzar» los temas con todo bien. Una respuesta sin corregir no cuenta como bien ni como mal.
  useEffect(() => {
    // A teacher preview must never move weak points.
    if (currentQuiz.config?.previewOnly) return
    if (activeView !== 'results' || !currentQuiz.config || currentQuiz.answers.length === 0) return
    const { answers, config } = currentQuiz
    const intento = `${config.subject}-${answers.length}-${currentQuiz.startedAt}`
    if (temasRevisadosDe.current === intento) return
    temasRevisadosDe.current = intento

    const temas = new Map<string, { todoBien: boolean; nombre?: string }>()
    for (const a of answers) {
      const clave = a.topic || a.topicName
      if (!clave) continue
      const previo = temas.get(clave)
      temas.set(clave, { todoBien: (previo?.todoBien ?? true) && countsAsCorrect(a), nombre: a.topicName || previo?.nombre })
    }
    // Con un solo tema elegido, sus preguntas pueden traer otro id: con todo bien sale también el elegido.
    const elegido = config.topics?.length === 1 ? config.topics[0] : null
    if (elegido && !temas.has(elegido.id) && answers.every(countsAsCorrect)) temas.set(elegido.id, { todoBien: true, nombre: elegido.name })

    // Dos ids pueden compartir nombre: si uno tuvo algo mal, el nombre no se saca (se llevaría su error recién sumado).
    const conAlgoMal = new Set([...temas].filter(([, t]) => !t.todoBien).flatMap(([clave, t]) => [clave, t.nombre]))
    temas.forEach(({ todoBien, nombre }, clave) => {
      if (!todoBien) return
      if (!conAlgoMal.has(clave)) removeWeakPoint(clave, config.duenio)
      if (nombre && !conAlgoMal.has(nombre)) removeWeakPoint(nombre, config.duenio)
    })
  }, [activeView, currentQuiz, removeWeakPoint])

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
    <div ref={capa} {...{ [ATRIBUTO_DE_LA_CAPA]: '' }} role="dialog" aria-modal="true" aria-label={CUESTIONARIO_A_PANTALLA.etiqueta} aria-describedby={undefined} tabIndex={-1} className={cn(
        'fixed inset-0 z-40 bg-background overflow-y-auto outline-none',
        // EQI4: en los resultados, lo que toma el foco con el teclado queda arriba de la barra fija y no debajo.
        activeView === 'results' && 'scroll-pb-[calc(var(--alto-barra-de-accion,0px)+1rem)]',
      )}>
      {activeView === 'loading' && <LoadingScreen />}
      {/* EQE5.5: la coma o el punto decimal, según la materia del cuestionario. */}
      <NotacionDeLaMateria materia={currentQuiz.config?.subjectName} area={currentQuiz.config?.area}>
        {activeView === 'quiz' && <QuizEngine />}
        {/* EQC15.4: desde unos resultados se puede retomar otra práctica ya respondida entera: esa pantalla arranca de cero. */}
        {activeView === 'results' && <ResultsScreen key={currentQuiz.startedAt ?? ''} />}
      </NotacionDeLaMateria>
      {/* COM9f: en la espera y en los resultados, arriba a la derecha de la capa; en el cuestionario lo pone `QuizEngine` en cada uno de sus estados. */}
      {/* EQD3.4: en los resultados va con el contenido (como en el cuestionario, en el encabezado): fijo, al bajar tapaba la tarjeta de la nota. */}
      {activeView !== 'quiz' && <ReportarDesdeElCuestionario className={cn(activeView === 'results' ? 'absolute' : 'fixed', 'right-3 top-3 z-30')} />}
    </div>
  )
}
