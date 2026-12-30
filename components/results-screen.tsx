'use client'

import { destinoParaVolverAEntrar, esRespuestaDeSesionVencida } from '@/lib/sesion-vencida'
import { resultadosOfrecenInstalar } from '@/lib/pwa'
import { OfrecerInstalar } from '@/components/pwa/ofrecer-instalar'
import { puedeGenerar, resultadoPorTema, type Acceso } from '@/lib/autodidacta'
import Link from 'next/link'
import { SESION_VENCIDA, MI_PROGRESO, NOTA_PARCIAL, AUTODIDACTA, ENSAYO, ESPERANDO, GUARDADO_DEL_RESULTADO, PANTALLA_DE_RESULTADOS as PR, PORTAL_MATERIA, RESULTADOS, TEXTOS_SUELTOS, VENTANA_DE_EXPLICACION as VE } from '@/lib/textos'
import { ProgresoTrasPractica } from '@/components/autodidacta/mensaje-de-progreso'
import { esPracticaSinNota, esResultadoBajo, resumenDeAciertos } from '@/lib/resultado-practica'
import { temaCortoParaAlumno, nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { temasQueCostaron } from '@/lib/temas-que-costaron'
import { esPruebaDeLaDocente, revanchaPermitida } from '@/lib/revancha'
import { claveDelEnvio, enviarResultado, envioRecordado } from '@/lib/envio-autodidacta'
import { notaSola } from '@/lib/nota'
import { DiagnosticoTerminado } from '@/components/alumno/diagnostico-terminado'
import { Cargando } from '@/components/sistema/cargando'
import { Aviso } from '@/components/sistema/aviso'
import { AvisoDeAvanceEnElNavegador } from '@/components/autodidacta/guardar-progreso'
import { useBarraDeAccion } from '@/hooks/use-barra-de-accion'

import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Boton } from '@/components/sistema/boton'
import { Card } from '@/components/ui/card'
import { useAppStore } from '@/lib/store'
import { soltarLaEntrada, useAtras } from '@/hooks/use-atras-de-la-capa'
import { empezarAEsperar } from '@/lib/espera-del-cuestionario'
import { LaTeXRenderer } from './latex-renderer'
import { ExplicacionMarkdown } from './explicacion-markdown'
import { Home, RotateCcw, TrendingUp, TrendingDown, Sparkles, XCircle, CheckCircle, ChevronDown, ChevronUp, AlertCircle, Lightbulb, History } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Answer, Question } from '@/lib/types'
import { aprueba, countsAsCorrect, countsAsIncorrect, isGraded, scoreOutOfTen, tallyAnswers } from '@/lib/answer-grading'
import { QuizModeDialog } from './quiz-mode-dialog-perezoso'
import { ExplanationModal } from './explanation-modal'
import { answerRecapLine, answerRecapParts } from './answer-recap'
import { RespuestaDibujada } from './respuesta-dibujada'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useToast } from '@/hooks/use-toast'
import { aiCutoffMessage } from '@/lib/ai-cutoff-message'
import { usePendientesDeGuardado } from '@/hooks/use-pendientes-de-guardado'
import { useViewerId } from '@/hooks/use-viewer-id'
import { viewerIdConocido } from '@/lib/viewer-cliente'
import { yaCerro, CODIGO_TAREA_CAMBIADA, claveDePendiente, idDelIntentoDeLaCorrida } from '@/lib/guardado-pendiente'
import { almacenDelNavegador, descartarBorrador, idDeBorrador } from '@/lib/borrador-cuestionario'
import { marcarEntrega, olvidarEntrega } from '@/lib/dos-pestanas'
import { EstadoDelGuardado } from './estado-del-guardado'
import { PantallaDeAntes } from './pantalla-de-antes'
import { PracticaExtra } from '@/components/alumno/practica-extra'

/**
 * Los colores del papel picado, leídos de los tokens del modo activo. El
 * canvas no entiende variables CSS, así que se resuelven al momento.
 */
function coloresDelSistema(): string[] {
  const estilo = getComputedStyle(document.documentElement)
  return ['--accion', '--logrado', '--flojo'].map((token) => estilo.getPropertyValue(token).trim())
}

/** EQC1.10 · Los intentos cuyos errores del servidor ya se sumaron a «A reforzar»: la pantalla puede volver a montarse. */
const reforzados = new Set<string>()

/** Los números de la pantalla a partir de las respuestas. */
function resumir(answers: Answer[], questions: Question[]) {
  // Mismo criterio que `finishQuiz`: lo que no se pudo corregir no cuenta
  // como error. La nota sale sobre `tally.graded`, no sobre la cantidad de
  // preguntas — ver lib/answer-grading.ts.
  const correctAnswers = answers.filter(countsAsCorrect)
  const incorrectAnswers = answers.filter(countsAsIncorrect)
  const ungradedAnswers = answers.filter(a => !isGraded(a))
  const tally = tallyAnswers(answers)
  const correct = tally.correct
  const total = questions.length
  const score = scoreOutOfTen(tally) ?? 0
  const percentage = tally.graded === 0 ? 0 : (correct / tally.graded) * 100
  const passed = tally.graded > 0 && aprueba(score)

  return {
    correct,
    total,
    score,
    percentage,
    passed,
    correctAnswers,
    incorrectAnswers,
    ungradedAnswers,
    sinCalificar: ungradedAnswers.length,
    /** Denominador real de la nota. Distinto de `total` si algo quedó sin calificar. */
    graded: tally.graded,
  }
}

export function ResultsScreen() {
  // P6: la barra de abajo publica su alto para que "Reportar" se apoye encima.
  const refDeLaBarra = useBarraDeAccion()
  const { currentQuiz, resetQuiz, setActiveView, startQuiz } = useAppStore()
  const { answers, questions, config } = currentQuiz
  const [showCorrect, setShowCorrect] = useState(false)
  const [showIncorrect, setShowIncorrect] = useState(false)
  // AU6c: al expandir «Ver», la lista queda debajo del pliegue: se baja hasta ella (al instante con movimiento reducido).
  const reducirMovimiento = useReducedMotion()
  const listaCorrectasRef = useRef<HTMLDivElement | null>(null)
  const listaIncorrectasRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!showCorrect && !showIncorrect) return
    ;(showIncorrect ? listaIncorrectasRef : listaCorrectasRef).current?.scrollIntoView?.({ behavior: reducirMovimiento ? 'auto' : 'smooth', block: 'start' })
  }, [showCorrect, showIncorrect, reducirMovimiento])
  const [loadingExplanation, setLoadingExplanation] = useState<string | null>(null)
  const [explanations, setExplanations] = useState<Record<string, string>>({})
  const [isRetrying, setIsRetrying] = useState(false)
  const { toast } = useToast()
  const [showRetryModal, setShowRetryModal] = useState(false)
  const { data: session, status } = useSession()
  const isSignedIn = status === 'authenticated'
  const isAlumno = session?.user?.role === 'ALUMNO'
  /** Se marca recién con el 200 del servidor (M1). */
  const hasSavedRef = useRef(false)
  // LS400 · Al llegar a los resultados el foco queda en el título (la pregunta que lo tenía ya no está), no en <body>.
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const activo = document.activeElement
    if (!activo || activo === document.body) titulo.current?.focus({ preventScroll: true })
  }, [])
  /** El guardado del intento en curso, para esperarlo al salir (K4). */
  const guardadoRef = useRef<Promise<void> | null>(null)
  const router = useRouter()

  /** Lo que sabe el navegador: es lo que se manda a guardar y lo que decide el festejo. */
  const locales = useMemo(() => resumir(answers, questions), [answers, questions])

  // M1 · Guardar el resultado sin perderlo. Antes se marcaba como guardado
  // ANTES de mandar, y un fetch fallido terminaba en console.error: el alumno
  // veía su nota y el docente nunca veía el intento. Ahora el resultado va a
  // una cola (lib/guardado-pendiente.ts) que lo deja en localStorage hasta el
  // 200, reintenta con espera creciente y al volver la conexión, y manda
  // siempre el mismo `clientAttemptId` para que reintentar no cree dos intentos.
  // EQC6.2: el resultado de una tarea se guarda y se manda a nombre de quien la abrió (lo dijo el servidor).
  const { cola, viewerId } = usePendientesDeGuardado({ viewerId: config?.duenio })
  // Se genera una sola vez, antes del primer envío, y viaja en cada reintento.
  const [clientAttemptId] = useState(() => idDelIntentoDeLaCorrida(currentQuiz.startedAt))
  const encoladoRef = useRef(false)
  const estadoDeGuardado = cola ? cola.estado(clientAttemptId) : undefined
  // EQD3.1 · Si next-auth pierde la sesión (volver a la pestaña sin red), lo que empezó alguien con cuenta se guarda igual a
  // su nombre (EQC6: el dueño del cuestionario, o el que el navegador recuerda). Un visitante no tiene id, o es de invitado.
  // EQD4.3: la invitada de un portal nunca se encola a nombre de la cuenta que el navegador recuerda.
  const deUnaCuenta = Boolean(viewerId) && !viewerId!.startsWith('guest_') && !config?.autodidacta?.portal
  // EQC11.1: mientras esta pantalla está, un rechazo se ve acá y no se anota para Mis tareas. Va antes de encolar.
  useEffect(() => cola?.mirar(clientAttemptId), [cola, clientAttemptId])

  // EQC1.10 · Cuando el guardado devuelve cómo quedó la tarea, la pantalla muestra eso (puede haber corregido lo que
  // «Verificar» no pudo sin red). Mientras no llega, lo del navegador.
  const correccion = config?.assignmentId && estadoDeGuardado?.tipo === 'guardado' ? estadoDeGuardado.correccion : undefined
  const results = useMemo(() => {
    if (!correccion) return locales
    const corregidas = answers.flatMap((a): Answer[] => {
      const quedo = correccion.preguntas[a.questionId]
      // La que el docente sacó mientras se rendía no contó: no se lista ni como bien ni como mal. Lo mismo la que no cuenta (EQE5.2).
      if (quedo === 'quitada' || quedo === 'no-cuenta') return []
      return [quedo ? { ...a, isCorrect: quedo === 'bien', gradingStatus: quedo === 'sin-calificar' ? 'ungraded' : 'graded' } : a]
    })
    const graded = correccion.total - correccion.sinCalificar
    return {
      ...resumir(corregidas, questions),
      total: correccion.total,
      sinCalificar: correccion.sinCalificar,
      correct: correccion.correctas,
      score: correccion.nota,
      graded,
      percentage: graded === 0 ? 0 : (correccion.correctas / graded) * 100,
      passed: graded > 0 && aprueba(correccion.nota),
    }
  }, [correccion, locales, answers, questions])
  const noCuentan = correccion ? questions.filter((q) => correccion.preguntas[q.id] === 'no-cuenta') : []
  // EQE2.1: las que suman una parte (la IA las dio por parciales).
  const parciales = results.correctAnswers.concat(results.incorrectAnswers).filter((a) => a.puntaje !== undefined && a.puntaje > 0 && a.puntaje < 1).length
  // EQB39.2: en una tarea, con algo sin corregir la nota todavía puede cambiar.
  const notaParcialPendiente = Boolean(config?.assignmentId) && results.sinCalificar > 0
  /** La corrigió el servidor: el navegador no tiene la respuesta correcta, así que no se muestra ni se explica. */
  // La que el navegador ya había corregido sí la tiene (vino de «Verificar»), aunque haya cambiado.
  const sinClave = (a: Answer) => correccion?.preguntas[a.questionId] !== undefined && answers.some((o) => o.questionId === a.questionId && !isGraded(o))
  // EQC1.10: «faltaba» es que algo sin calificar quedó corregido; cualquier otra diferencia se dice sin motivo.
  const faltaba = answers.some((a) => !isGraded(a) && ['bien', 'mal'].includes(correccion?.preguntas[a.questionId] ?? ''))
  const cambioAlGuardar =
    Boolean(correccion) &&
    (faltaba || results.sinCalificar !== locales.sinCalificar || results.correct !== locales.correct || notaSola(results.score) !== notaSola(locales.score))

  const esPrueba = esPruebaDeLaDocente(config, session?.user?.role)
  useEffect(() => {
    // Guests have no NextAuth session but do carry a signed aula cookie, so a
    // quiz run inside an aula still saves — the API validates the identity.
    const isAulaQuiz = Boolean(config?.classroomId || config?.assignmentId)
    // A teacher trying out their own quiz is not an attempt worth recording.
    // EQF5: tampoco «Probarlo yo». Con la sesión sin resolver todavía no se sabe quién es: se espera.
    if (config?.previewOnly || esPrueba || (status === 'loading' && config?.teacherQuizId && !config.assignmentId)) return
    if ((!isSignedIn && !isAulaQuiz && !deUnaCuenta) || encoladoRef.current || !config || answers.length === 0) return
    if (!cola || !viewerId) return
    encoladoRef.current = true
    // LS377 · Pantalla montada de nuevo (volvió atrás) con un resultado que ya se mandó: no se manda otra vez.
    if (cola.estado(clientAttemptId)) return

    const quedoEscrito = cola.encolar(clientAttemptId, {
      subject: config.subjectName,
      mode: config.mode,
      topics: config.topics,
      totalQuestions: questions.length,
      correctAnswers: locales.correct,
      // El server necesita las tres cifras por separado: con sólo
      // `total - correct` volvería a contar las sin calificar como
      // errores, que es el bug que estamos sacando.
      ungradedAnswers: locales.sinCalificar,
      score: locales.score,
      classroomId: config.classroomId ?? null,
      assignmentId: config.assignmentId ?? null,
      ...(config.practicaExtraId ? { practicaExtraId: config.practicaExtraId } : {}),
      // BJ7: de qué materia de «Me preparo solo» es (el servidor verifica que sea personal y del alumno).
      ...(config.autodidacta ? { materiaPersonalId: config.autodidacta.programId } : {}),
      answers: answers.map(a => ({
        ...a,
        explanation: a.explanation || '',
        topicName: a.topicName || ''
      }))
    }, { titulo: config.quizTitle, cierra: Boolean(config.dueAt), ...(config.dueAt ? { cierraEl: config.dueAt } : {}) })

    // El borrador ya no hace falta: el trabajo quedó en el pendiente, que se
    // reintenta solo. Borrarlo evita que al volver a abrir la tarea se ofrezca
    // "seguir" un cuestionario terminado y salga un segundo intento. Si el
    // pendiente no se pudo escribir (almacén lleno o bloqueado), el borrador se
    // queda hasta el 200 (ver abajo).
    const idBorrador = idDeBorrador(config)
    // EQC15.1: la pestaña que tenga abierta esta tarea se entera de que ya se entregó.
    if (config.assignmentId && idBorrador) marcarEntrega(almacenDelNavegador(), viewerId, idBorrador, clientAttemptId)
    if (quedoEscrito && idBorrador) descartarBorrador(almacenDelNavegador(), viewerId, idBorrador)

    // K4: "Continuar" y "Ver historial" esperan (hasta 5 s) el primer desenlace.
    guardadoRef.current = new Promise<void>((resolve) => {
      const revisar = () => {
        const estado = cola.estado(clientAttemptId)
        if (estado && estado.tipo !== 'guardando') {
          desuscribir()
          resolve()
        }
      }
      const desuscribir = cola.suscribir(revisar)
      revisar()
    })
  }, [isSignedIn, status, esPrueba, deUnaCuenta, config, answers, questions.length, locales.correct, locales.score, locales.sinCalificar, cola, viewerId, clientAttemptId])

  // EQC1.10 · «A reforzar»: la que recién al guardar resulta mal se suma como las que `finishQuiz` ya sabía (lib/store.ts),
  // una sola vez por intento. Solo llega corrección de una tarea, nunca de un diagnóstico.
  // EQC1.13: y al revés, la que `finishQuiz` sumó y el docente sacó (o el intento entero, si sacó todo lo contestado) se resta.
  const tareaCambiada = estadoDeGuardado?.tipo === 'error' && estadoDeGuardado.codigo === CODIGO_TAREA_CAMBIADA
  useEffect(() => {
    if ((!correccion && !tareaCambiada) || !config || config.previewOnly || config.subject === 'repaso' || reforzados.has(clientAttemptId)) return
    reforzados.add(clientAttemptId)
    for (const a of answers) {
      const quedo = tareaCambiada ? 'quitada' : correccion?.preguntas[a.questionId]
      if (countsAsIncorrect(a)) {
        if (quedo === 'quitada' || quedo === 'no-cuenta') useAppStore.getState().restarWeakPoint(a.topic, config.duenio)
      } else if (quedo === 'mal') {
        useAppStore.getState().addWeakPoint(a.topic, a.topicName, config.subjectName || config.subject, config.nivel, config.grado, undefined, config.duenio)
      }
    }
  }, [correccion, tareaCambiada, config, answers, clientAttemptId])

  // CP6 · Un cuestionario terminado descarta su borrador siempre. Sin sesión ni aula (el invitado del portal) nada se encola,
  // así que el descarte de arriba no corre: el borrador que dejó la última respuesta tapaba la materia con «Tenés un
  // cuestionario empezado… 5 de 5». Si el resultado sí se encola, el descarte lo decide el efecto de arriba (queda hasta
  // que el pendiente se escribe o llega el 200).
  const idDelViewer = useViewerId()
  useEffect(() => {
    // Con la sesión sin resolver (`loading`) todavía no se sabe si se encola: no se decide nada. La vista previa no toca borradores.
    if (status === 'loading' || !idDelViewer || !config || config.previewOnly || answers.length === 0) return
    const seEncola = !esPrueba && (isSignedIn || Boolean(config.classroomId || config.assignmentId) || deUnaCuenta)
    if (seEncola) return
    const idBorrador = idDeBorrador(config)
    if (idBorrador) descartarBorrador(almacenDelNavegador(), idDelViewer, idBorrador)
  }, [idDelViewer, config, answers.length, isSignedIn, status, esPrueba, deUnaCuenta])

  // EQC15.1: si el servidor no la aceptó, no quedó entregada.
  useEffect(() => {
    const idBorrador = idDeBorrador(config)
    if (estadoDeGuardado?.tipo === 'error' && viewerId && idBorrador) olvidarEntrega(almacenDelNavegador(), viewerId, idBorrador, clientAttemptId)
  }, [estadoDeGuardado?.tipo, viewerId, config, clientAttemptId])

  // Con el 200, también se va el borrador (el caso en que no se pudo escribir el pendiente).
  useEffect(() => {
    if (estadoDeGuardado?.tipo !== 'guardado' || !viewerId) return
    hasSavedRef.current = true
    const idBorrador = idDeBorrador(config)
    if (idBorrador) descartarBorrador(almacenDelNavegador(), viewerId, idBorrador)
  }, [estadoDeGuardado?.tipo, viewerId, config])

  // El papel picado al aprobar: la única animación decorativa de la app y la
  // única que no es de Framer Motion, así que no puede usar useReducedMotion().
  // `disableForReducedMotion` hace que la librería consulte la preferencia y
  // no dibuje nada. Ver design-reference/sistema/accesibilidad.md, "Movimiento".
  // AD1: en un diagnóstico de un docente no se festeja ni se avisa nada: delataría el resultado. El autodidacta también usa 'al_final' (diagnóstico y simulacro) y conserva su pantalla.
  const esDiagnostico = config?.devolucion === 'al_final' && !esPrueba && !config.previewOnly && !config.autodidacta
  // LS12: el papel picado se dibuja en un lienzo propio DETRÁS del contenido (z-0, sin tocar clics), no en el de la
  // librería, que va encima de todo y tapaba el subtítulo.
  const lienzo = useRef<HTMLCanvasElement>(null)
  // EQC1.10: con lo del navegador, para que la corrección que llega después no vuelva a festejar.
  // EQC7.3: si el guardado dice que ahora está otra persona, no hay nada que mostrar ni que festejar.
  const deOtraPersona = estadoDeGuardado?.tipo === 'de-otra-cuenta'
  const festejar = !deOtraPersona && locales.passed && !(Boolean(config?.assignmentId) && locales.sinCalificar > 0)
  useEffect(() => {
    // Con movimiento reducido no se crea nada: ni el lienzo de la librería ni el global.
    if (reducirMovimiento) return
    if (festejar && !esDiagnostico) {
      const duration = 3000
      let vigente = true
      let cuadro = 0
      let limpiar: (() => void) | undefined

      // La librería se baja recién acá, al aprobar: no pesa en la carga inicial. Si falla, la pantalla sigue igual.
      import('canvas-confetti')
        .then(({ default: papelPicado }) => {
          if (!vigente) return
          const end = Date.now() + duration
          const confetti = (lienzo.current ? papelPicado.create(lienzo.current, { resize: true, useWorker: false, disableForReducedMotion: true }) : papelPicado) as ((opciones: Record<string, unknown>) => unknown) & { reset?: () => void }
          limpiar = () => confetti.reset?.()

          const frame = () => {
            if (!vigente) return
            confetti({
              particleCount: 3,
              angle: 60,
              spread: 55,
              origin: { x: 0 },
              colors: coloresDelSistema(),
              disableForReducedMotion: true,
            })
            confetti({
              particleCount: 3,
              angle: 120,
              spread: 55,
              origin: { x: 1 },
              colors: coloresDelSistema(),
              disableForReducedMotion: true,
            })

            if (Date.now() < end) {
              cuadro = requestAnimationFrame(frame)
            }
          }
          frame()
        })
        .catch(() => {})
      return () => {
        vigente = false
        cancelAnimationFrame(cuadro)
        limpiar?.()
      }
    }
  }, [festejar, esDiagnostico, reducirMovimiento])

  const [selectedModalAnswer, setSelectedModalAnswer] = useState<Answer | null>(null)
  const [selectedModalExplanation, setSelectedModalExplanation] = useState<string>('')
  const [isExplanationModalOpen, setIsExplanationModalOpen] = useState(false)

  const handleExplainError = useCallback(async (answer: Answer) => {
    // Mientras carga, el botón sigue enfocable: no vuelve a pedir.
    if (answer.type === 'short_answer' || loadingExplanation === answer.questionId) return
    setSelectedModalAnswer(answer)
    setIsExplanationModalOpen(true)

    if (explanations[answer.questionId]) {
      setSelectedModalExplanation(explanations[answer.questionId])
      return
    }

    setLoadingExplanation(answer.questionId)

    try {
      const response = await fetch('/api/explain-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: answer.questionText,
          questionType: answer.type,
          selectedText: answerRecapLine(answer, 'selected'),
          correctText: answerRecapLine(answer, 'correct'),
          topic: answer.topicName,
          subject: config?.subjectName,
          pedagogyContext: config?.pedagogyContext,
          nivel: config?.nivel,
          grado: config?.grado,
        })
      })

      // El corte no se guarda en `explanations`: cuando se libere el cupo,
      // volver a abrir la pregunta tiene que pedir la explicación de verdad.
      const cutoff = await aiCutoffMessage(response)
      if (cutoff) {
        setSelectedModalExplanation(cutoff)
        return
      }
      if (await esRespuestaDeSesionVencida(response)) {
        setSelectedModalExplanation(SESION_VENCIDA.titulo)
        return
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      const data = await response.json()
      setExplanations(prev => ({ ...prev, [answer.questionId]: data.explanation }))
      setSelectedModalExplanation(data.explanation)

      // AK: un diagnóstico no deja apuntes en «a reforzar».
      if (data.tipText && config?.subjectName && !esDiagnostico && !esPrueba) {
        fetch('/api/user/tips', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: config.subjectName,
            topicId: answer.topic,
            topicName: answer.topicName,
            misconceptionType: data.misconceptionType || VE.errorSinTipo,
            tip: data.tipText,
            // EQE5.2: si su docente la sacó de la cuenta, el servidor no lo anota.
            assignmentId: config.assignmentId ?? undefined,
            questionId: answer.questionId,
            // EQC6.6: si ahora está otra persona, el servidor no lo anota (409) y acá no cambia nada.
            duenio: config.duenio ?? viewerIdConocido() ?? undefined,
          }),
        }).catch((err) => console.warn('Could not auto-save tip:', err))
      }
    } catch {
      setSelectedModalExplanation(VE.noSeCargo)
    } finally {
      setLoadingExplanation(null)
    }
  }, [explanations, loadingExplanation, config, esDiagnostico, esPrueba])

  // EQC1.6: al cerrar, el foco vuelve a «Explicame el error»; si la explicación llegó, ese botón ya no está y va a ella.
  useEffect(() => {
    if (isExplanationModalOpen || !selectedModalAnswer) return
    Array.from(document.querySelectorAll<HTMLElement>('[data-explica]'))
      .find((el) => el.getAttribute('data-explica') === selectedModalAnswer.questionId)
      ?.focus()
  }, [isExplanationModalOpen, selectedModalAnswer])

  // Decisión 1 de la tanda P: sin Revancha en lo que tiene nota (lib/revancha.ts).
  // LS18: el diagnóstico del modo autodidacta no es para rehacerlo: sin revancha y con un solo botón («Ver mi plan»).
  const esDiagnosticoAutodidacta = config?.autodidacta?.tipo === 'diagnostico'
  // BK5a: el simulacro tampoco se rehace: mide cómo venís hoy. Sólo la práctica de «Me preparo solo» ofrece revancha.
  const esSimulacroAutodidacta = config?.autodidacta?.tipo === 'simulacro'
  const sinRevanchaAutodidacta = esDiagnosticoAutodidacta || esSimulacroAutodidacta
  // EQE5.11: sin prácticas en el cupo de la materia, la revancha no se ofrece. Sin el dato, sí: decide el servidor (402).
  const [sinCupo, setSinCupo] = useState(false)
  const mirarElCupo = useCallback((materia: { acceso?: Acceso }) => setSinCupo(Boolean(materia.acceso) && !puedeGenerar(materia.acceso!, 'practica')), [])
  const conRevancha = !esPrueba && revanchaPermitida(config) && !sinRevanchaAutodidacta && !(config?.autodidacta && sinCupo)
  /** BV5c: el invitado del portal vuelve a elegir materia en la portada de su instituto. */
  const enlaceElegirOtra = config?.autodidacta?.portal ? (
    <Button asChild variant="link" className="h-auto min-h-11 whitespace-normal py-2 font-semibold text-texto underline underline-offset-2">
      <Link
        href={`/i/${config.autodidacta.portal.slug}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          const destino = `/i/${config.autodidacta!.portal!.slug}`
          void soltarLaEntrada().then(() => router.push(destino))
        }}
      >
        {PORTAL_MATERIA.elegirOtra}
      </Link>
    </Button>
  ) : null
  // CD6: el invitado (sin cuenta) del portal: su avance vive en este navegador. CD5: para él «Volver a mi plan» no existe (no tiene plan): es «Volver a la materia».
  const esInvitadoAutodidacta = status === 'unauthenticated' && Boolean(config?.autodidacta?.portal)
  // CD5: el stream terminó con menos de las pedidas: el resultado es sobre las que llegaron.
  // Mismo criterio que el cuestionario: lo que guardó el store y solo en «Me preparo solo».
  const pedidasPorStream = config?.autodidacta ? (currentQuiz.pedidas ?? 0) : 0
  const avisoDeCorte = pedidasPorStream > questions.length && questions.length > 0 ? ESPERANDO.llegaronDeTotalResultado(questions.length, pedidasPorStream) : null

  // E1: el modo autodidacta guarda el resultado tema por tema (una sola vez)
  // para el plan hasta el examen. Lo que no se pudo corregir no cuenta.
  // Volver al plan espera a que se guarde: si no, la navegación corta el envío
  // y el plan se lee sin este resultado.
  const autodidactaGuardadoRef = useRef<Promise<unknown> | null>(null)
  const envioRef = useRef<ReturnType<typeof envioRecordado>>(undefined)
  // EQC1.2: el envío se recuerda fuera del componente (lib/envio-autodidacta.ts): montada de nuevo con el mismo cuestionario,
  // la pantalla arranca con ese envío y su estado, y no manda otro.
  const [envio, setEnvio] = useState(() => (config?.autodidacta ? envioRecordado(claveDelEnvio(config.autodidacta, currentQuiz.startedAt)) : undefined))
  const [estadoDelEnvio, setEstadoDelEnvio] = useState(envio?.estado)
  // BK4: la misma promesa, para el render: el bloque «qué se movió» tiene que esperarla y no leerla de la ref (el efecto del
  // hijo corre antes que los de acá y la ref todavía sería null).
  const autodidactaGuardado = envio?.promesa ?? null
  // LS336: si el resultado no llega al plan, se dice (antes se tragaba el error) y se puede reintentar.
  const falloAutodidacta = estadoDelEnvio === 'fallo' || estadoDelEnvio === 'fallo_definitivo'
  // CC2: un 400 es definitivo (el pedido no se va a aceptar nunca): se avisa, pero no se ofrece reintentar.
  const falloSinReintento = estadoDelEnvio === 'fallo_definitivo'
  const guardarAutodidacta = useCallback(() => {
    const ad = config?.autodidacta
    if (!ad) return
    const porTema = resultadoPorTema(answers.filter(isGraded).map((a) => ({ topicName: a.topicName, isCorrect: a.isCorrect })))
    const nuevo = enviarResultado(claveDelEnvio(ad, currentQuiz.startedAt), `/api/autodidacta/${ad.programId}/resultados`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // CQ1: el diagnóstico lleva su cobro firmado: el servidor lo cobra (una sola vez) antes de guardar.
      body: JSON.stringify({ tipo: ad.tipo, porTema, nota: results.graded > 0 ? results.score : null, ...(ad.tipo === 'diagnostico' && ad.cobro ? { cobro: ad.cobro } : {}) }),
      keepalive: true,
    })
    autodidactaGuardadoRef.current = nuevo.promesa
    envioRef.current = nuevo
    setEnvio(nuevo)
    setEstadoDelEnvio(nuevo.estado)
  }, [config?.autodidacta, answers, results.graded, results.score, currentQuiz.startedAt])
  useEffect(() => {
    if (!envio) return
    autodidactaGuardadoRef.current = envio.promesa
    envioRef.current = envio
    void envio.promesa.then(() => setEstadoDelEnvio(envio.estado))
  }, [envio])
  useEffect(() => {
    if (!config?.autodidacta || autodidactaGuardadoRef.current || answers.length === 0) return
    guardarAutodidacta()
  }, [config?.autodidacta, answers.length, guardarAutodidacta])

  const handleRetry = useCallback(async (mode: 'teorico' | 'practico' | 'mixto') => {
    if (!config) return
    
    setIsRetrying(true)
    setShowRetryModal(false)
    const sigue = empezarAEsperar()
    
    try {
      const response = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: config.subjectName,
          nivel: config.nivel,
          grado: config.grado,
          difficulty: config.difficulty,
          topics: config.topics,
          mode,
          questionCount: config.questionCount,
          // EQE5.11: en «Me preparo solo» (y en el portal) sale por la materia: cuenta en su cupo y usa su banco, como una práctica más.
          ...(config.autodidacta ? { teacherProgramId: config.autodidacta.programId, autodidactaTipo: config.autodidacta.tipo } : {}),
          previousQuestions: questions.map((question) => ({
            id: question.id,
            question: question.question,
            topic: question.topic,
            topicName: question.topicName
          }))
        })
      })
      
      const cutoff = await aiCutoffMessage(response)
      // El tope de la materia (402) trae su propio texto, con el día en que se renueva.
      const tope = config.autodidacta && response.status === 402 ? ((await response.clone().json().catch(() => null)) as { error?: unknown } | null) : null
      // LS144: un 4xx/5xx (con o sin JSON) es un cuestionario que no se armó, no datos: cae al aviso de abajo.
      const data = response.ok ? await response.json().catch(() => null) : null
      // EQC1.6: se salió mientras se armaba: la respuesta tardía no reabre nada.
      if (!sigue()) return
      
      if (data?.questions && data.questions.length === config.questionCount) {
        startQuiz({ ...config, mode }, data.questions)
      } else {
        // Antes volvía a resultados sin decir nada: el botón parecía no andar.
        setActiveView('results')
        toast({
          title: PR.noSeArmoElNuevo,
          description: cutoff ?? (typeof tope?.error === 'string' && tope.error ? tope.error : VE.probaEnUnRato),
        })
      }
    } catch {
      if (!sigue()) return
      setActiveView('results')
      toast({ title: PR.noSeArmoElNuevo, description: PR.revisaTuConexion })
    } finally {
      setIsRetrying(false)
    }
  }, [config, questions, setActiveView, startQuiz, toast])

  /**
   * K4: salir de los resultados espera a que el intento termine de guardarse
   * (a lo sumo unos segundos). Quien está detrás —Mis aulas, el historial—
   * vuelve a leer al cerrarse esto, y si leía antes de que se guardara seguía
   * mostrando "0 de 1 intento".
   */
  const esperarGuardado = async () => {
    const guardado = guardadoRef.current
    if (!guardado) return
    await Promise.race([guardado, new Promise((r) => setTimeout(r, 5000))])
  }

  const handleGoHome = async () => {
    await esperarGuardado()
    resetQuiz()
  }

  // EQC5.1: en «Me preparo solo» no hay «Continuar»: «atrás» es «Volver a mi plan», y si el resultado no llegó al plan se queda
  // en la pantalla, con «Reintentar» a la vista.
  const yendoAlPlan = useRef(false)
  const reintentarRef = useRef<HTMLButtonElement>(null)
  const enfocarReintentar = useRef(false)
  /**
   * EQH2 · ¿El avance llegó? Con el envío fallido, irse a la materia lo perdía: el diagnóstico se volvía a ofrecer.
   * Tocar «Ver mi plan» lo manda otra vez; si tampoco llega, se queda acá, con el foco en «Reintentar».
   */
  const llegoElAvance = async (): Promise<boolean> => {
    if (envioRef.current?.estado === 'fallo') guardarAutodidacta()
    await autodidactaGuardadoRef.current
    if (envioRef.current?.estado !== 'fallo') return true
    // Mientras se mandaba, el botón no estaba: si todavía no volvió a dibujarse, lo enfoca el efecto.
    if (reintentarRef.current) reintentarRef.current.focus()
    else enfocarReintentar.current = true
    return false
  }
  useEffect(() => {
    if (!falloAutodidacta || !enfocarReintentar.current) return
    enfocarReintentar.current = false
    reintentarRef.current?.focus()
  }, [falloAutodidacta])
  const volverAlPlanPorAtras = async (programId: number) => {
    if (yendoAlPlan.current) return
    yendoAlPlan.current = true
    try {
      // Con tope, como `esperarGuardado`: una red que no contesta no lo deja encerrado (el envío sigue y el guardado queda en la cola).
      await Promise.race([Promise.all([guardadoRef.current, autodidactaGuardadoRef.current]), new Promise((r) => setTimeout(r, 5000))])
      // Mientras tanto pudo haberse ido por otro lado (una revancha).
      if (useAppStore.getState().activeView !== 'results') return
      if (envioRef.current?.estado === 'fallo') {
        reintentarRef.current?.focus()
        return
      }
      await soltarLaEntrada()
      resetQuiz()
      window.location.assign(`/autodidacta/${programId}`)
    } finally {
      yendoAlPlan.current = false
    }
  }

  // EQC5.1: «atrás» cierra como «Continuar». Quien sale navegando suelta antes la entrada de la capa (`soltarLaEntrada`).
  // EQC6.5: si la pantalla ya es de otra persona, «atrás» lo decide ella (`PantallaDeAntes`), no esta.
  useAtras(() => void (config?.autodidacta ? volverAlPlanPorAtras(config.autodidacta.programId) : handleGoHome()), !deOtraPersona)

  const handleGoToHistory = async () => {
    await esperarGuardado()
    await soltarLaEntrada()
    resetQuiz()
    router.push('/history')
  }

  // EQB33.1: las cortas que nadie pudo corregir (las largas tienen su propio aviso). Solo en una tarea las revisa la docente.
  const cortasSinCalificar = results.ungradedAnswers.filter((a) => a.type === 'short_answer').length
  const avisoDeCortas = cortasSinCalificar === 0 ? null : config?.assignmentId ? PR.esperanATuDocente(cortasSinCalificar) : PR.quedaronSinCalificar(cortasSinCalificar)

  const isPrimario = config?.nivel === 'Primario'
  // BE2: la práctica sin nota no muestra porcentaje ni «x/10» ni rojo; sólo «7 de 10 bien».
  const sinNota = esPracticaSinNota(config)

  // EQB36.1 · Una tarea sin nada calificado no tiene nota todavía: ni «0/10» ni aprobado.
  // «Sin nada calificado» = todas pendientes, como en el servidor: lo no respondido cuenta como error y da nota.
  const sinCorregir = !sinNota && results.total > 0 && results.sinCalificar >= results.total

  // EQB39.2 · Algo corregido y algo pendiente: la nota es por ahora, sin festejo ni reto.
  const parcial = notaParcialPendiente && !sinNota && !sinCorregir

  // EQD3.1 · Sin mandar no es «entregada». La nota que el equipo ya corrigió (EQC1.10: lo que se ve hasta que llega la
  // corrección) se sigue mostrando: si el servidor da otra, se anuncia al guardar. Un diagnóstico no la muestra nunca.
  // «Me preparo solo» guarda su avance por otro lado y conserva sus títulos.
  const faltaMandar = !config?.autodidacta && (estadoDeGuardado?.tipo === 'sin-conexion' || estadoDeGuardado?.tipo === 'sesion-vencida')
  const rechazada = Boolean(config?.assignmentId) && !config?.autodidacta && estadoDeGuardado?.tipo === 'error' && !tareaCambiada
  const esDeInvitado = !isSignedIn && !(config?.duenio && !config.duenio.startsWith('guest_'))
  const textoSinMandar = () => {
    const tarea = Boolean(config?.assignmentId)
    const sinSesion = estadoDeGuardado?.tipo === 'sesion-vencida'
    const conCierre = tarea && Boolean(config?.dueAt)
    const enElEquipo = Boolean(viewerId && almacenDelNavegador()?.getItem(claveDePendiente(viewerId, clientAttemptId)))
    if (sinSesion && tarea && yaCerro(config?.dueAt)) return { title: esDeInvitado ? PR.sinMandar.invitado.titulo(tarea) : PR.sinMandar.tarea.titulo, subtitle: SESION_VENCIDA.tareaCerrada(1) }
    if (sinSesion && esDeInvitado) return { title: PR.sinMandar.invitado.titulo(tarea), subtitle: enElEquipo ? PR.sinMandar.invitado.detalle(tarea, conCierre) : PR.sinMandar.soloAbiertaSinSesion }
    const t = tarea ? PR.sinMandar.tarea : PR.sinMandar.practica
    if (!enElEquipo) return { title: t.titulo, subtitle: sinSesion ? PR.sinMandar.soloAbiertaSinSesion : PR.sinMandar.soloAbierta }
    if (sinSesion) return { title: t.titulo, subtitle: conCierre ? PR.sinMandar.tarea.detalleSinSesionConCierre : t.detalleSinSesion }
    // Lo de desarrollo lo corrige la docente: mandarla no trae la nota.
    const traeLaNota = tarea && sinCorregir && !esDiagnostico && !answers.some((a) => a.type === 'essay')
    return { title: t.titulo, subtitle: traeLaNota ? PR.sinMandar.tarea.detalleConNota : t.detalle }
  }
  const sinMandar = faltaMandar ? textoSinMandar() : undefined
  // Ya lo dice el subtítulo: la franja del guardado no lo repite.
  const yaCerroSinSesion = estadoDeGuardado?.tipo === 'sesion-vencida' && faltaMandar && yaCerro(config?.dueAt)
  // El primer envío en viaje: lo que diría «entregada» espera. (Sin estado todavía: se encola apenas se dibuja.)
  const enviando =
    Boolean(config?.assignmentId && cola && !config.previewOnly && !config.autodidacta && answers.length > 0) &&
    (estadoDeGuardado === undefined || estadoDeGuardado.tipo === 'guardando') &&
    (sinCorregir || parcial || esDiagnostico)
  const mandando = enviando ? { title: PR.mandando.titulo, subtitle: PR.mandando.subtitulo } : undefined
  const pendientes = results.sinCalificar
  const notaConColor = !parcial && results.passed

  // Header emotional feedback helper
  const getEmotionalHeader = (): { badgeText?: string; title: string; subtitle: string; badgeClass?: string } => {
    // BK5a: el diagnóstico y el simulacro de «Me preparo solo» dicen qué fueron, no «Práctica terminada».
    if (config?.autodidacta && (esDiagnosticoAutodidacta || esSimulacroAutodidacta)) {
      // EQG1 · El plan se arma con el avance: si no se guardó, no se dice que está armado.
      const t = !esDiagnosticoAutodidacta ? RESULTADOS.autodidacta.simulacro : falloAutodidacta ? RESULTADOS.autodidacta.diagnosticoSinGuardar : estadoDelEnvio === 'enviando' ? RESULTADOS.autodidacta.diagnosticoGuardando : RESULTADOS.autodidacta.diagnostico
      return { badgeText: t.insignia, title: t.titulo, subtitle: t.subtitulo, badgeClass: 'bg-superficie-tarjeta text-texto border border-borde-fuerte' }
    }
    if (esPrueba) return { title: RESULTADOS.prueba.titulo, subtitle: RESULTADOS.prueba.subtitulo }
    // BV10: el invitado del portal que acertó menos de la mitad lee un tono amable (la cuenta sigue con el de siempre).
    if (sinNota && config?.autodidacta?.portal && esResultadoBajo(results.correct, results.graded)) {
      return {
        badgeText: RESULTADOS.practica.insignia,
        title: PORTAL_MATERIA.resultadoBajoTitulo,
        subtitle: PORTAL_MATERIA.resultadoBajoDetalle,
        badgeClass: 'bg-superficie-tarjeta text-texto border border-borde-fuerte',
      }
    }
    if (sinNota) {
      return {
        badgeText: RESULTADOS.practica.insignia,
        title: RESULTADOS.practica.titulo(isPrimario, results.passed),
        subtitle: RESULTADOS.practica.subtitulo(isPrimario, results.passed),
        badgeClass: 'bg-superficie-tarjeta text-texto border border-borde-fuerte',
      }
    }
    if (tareaCambiada) return { title: PR.tareaCambiada.titulo, subtitle: PR.tareaCambiada.subtitulo }
    if (sinCorregir) {
      // EQC1.6: «Entregada» sobre «Tarea entregada» repetía: sin insignia.
      return { title: PR.sinCorregir.titulo, subtitle: PR.sinCorregir.subtitulo }
    }
    if (parcial) {
      const { titulo: t, subtitulo } = NOTA_PARCIAL.encabezado
      return { title: t, subtitle: subtitulo }
    }
    const costaron = temasQueCostaron(results.correctAnswers, results.incorrectAnswers).map((tema) => temaCortoParaAlumno(tema))
    if (!aprueba(results.score)) {
      return {
        title: PR.aSeguirPracticando.titulo(isPrimario),
        subtitle: costaron.length > 0 ? PR.teCosto(costaron) : PR.aSeguirPracticando.subtitulo(isPrimario),
      }
    }
    if (results.score < 9) {
      return {
        title: PR.buenTrabajo.titulo(isPrimario),
        subtitle: costaron.length > 0 ? PR.teCosto(costaron) : PR.buenTrabajo.subtitulo(isPrimario),
      }
    }
    return {
      title: PR.excelente.titulo(isPrimario),
      subtitle: PR.excelente.subtitulo(isPrimario),
    }
  }

  const emotionalInfo = sinMandar || mandando ? { ...(sinMandar ?? mandando)!, badgeText: undefined, badgeClass: '' } : rechazada ? { title: PR.noEntregada.titulo, subtitle: PR.noEntregada.subtitulo, badgeText: undefined, badgeClass: '' } : getEmotionalHeader()

  if (deOtraPersona) return <PantallaDeAntes />

  // EQD5.3 · La franja con el botón queda tapada por esta pantalla. Solo si lo terminado quedó en el equipo.
  const volverAEntrar =
    estadoDeGuardado?.tipo === 'sesion-vencida' && !esDeInvitado && Boolean(viewerId && almacenDelNavegador()?.getItem(claveDePendiente(viewerId, clientAttemptId)))
      ? () => window.location.assign(destinoParaVolverAEntrar(window.location.pathname + window.location.search))
      : undefined

  // AD1: un diagnóstico no es una nota. El intento ya se guardó arriba; acá sólo se agradece.
  // EQC1.14: si no quedó registrado, no se agradece: sigue a la pantalla que lo dice.
  if (esDiagnostico && !tareaCambiada) {
    return (
      <DiagnosticoTerminado
        alVolver={handleGoHome}
        volverAEntrar={volverAEntrar}
        pendiente={sinMandar ?? mandando}
        enViaje={enviando}
        rechazo={rechazada && estadoDeGuardado?.tipo === 'error' ? GUARDADO_DEL_RESULTADO.error(estadoDeGuardado.mensaje) : undefined}
      />
    )
  }

  // EQC14.3 · Fijas abajo quedan solo las salidas: practicar y rehacer van en el contenido, después de la nota (el pie fijo ocupaba casi
  // media pantalla a 320 px). En «Me preparo solo» siguen en el pie, junto a «Volver a mi plan».
  const practicaExtra = !config?.previewOnly && (config?.assignmentId || config?.practicaDeTarea) && (
    <PracticaExtra asignacionId={Number(config.assignmentId ?? config.practicaDeTarea)} />
  )
  const revancha = !results.passed && conRevancha && (
    <Button
      onClick={() => handleRetry('practico')}
      disabled={isRetrying}
      // BK5a: en «Me preparo solo» «Volver a mi plan» es el único primario: la revancha va como secundario.
      variant={config?.autodidacta ? 'link' : undefined}
      className={cn(
        'w-full h-auto min-h-13 whitespace-normal py-2 rounded-lg font-bold text-sm gap-2 active:scale-95 transition-all',
        config?.autodidacta ? 'min-h-11 font-semibold text-texto underline underline-offset-2' : cn('text-texto-sobre-accion', sinNota ? 'bg-accion hover:bg-accion-hover' : 'bg-flojo hover:bg-flojo/90'),
      )}
    >
      {isRetrying ? (
        <>
          <Cargando className={cn('w-5 h-5', !config?.autodidacta && 'fill-texto-sobre-accion')} />
          <span>{ESPERANDO.generandoRevancha}</span>
        </>
      ) : (
        <>
          <RotateCcw className={cn('w-5 h-5', !config?.autodidacta && 'text-texto-sobre-accion')} />
          <span>{config?.autodidacta?.portal ? PORTAL_MATERIA.rehacerCuestionario : PR.revanchaDeTodo}</span>
        </>
      )}
    </Button>
  )
  const volverAIntentar = results.passed && conRevancha && (
    <Button
      variant={config?.autodidacta ? 'link' : 'outline'}
      onClick={() => setShowRetryModal(true)}
      disabled={isRetrying}
      className={cn('gap-2 text-xs sm:text-sm', !config?.autodidacta ? 'w-full' : !config.autodidacta.portal && 'min-w-36 flex-1', config?.autodidacta ? 'min-h-11 font-semibold text-texto underline underline-offset-2' : 'h-13 rounded-lg border-2 font-bold')}
    >
      {isRetrying ? (
        <>
          <Cargando className="w-4 h-4" />
          <span>{ESPERANDO.generando}</span>
        </>
      ) : (
        <>
          <RotateCcw className="w-4 h-4" />
          <span>{PR.volverAIntentar}</span>
        </>
      )}
    </Button>
  )

  return (
    <div className="min-h-screen relative bg-superficie-base">
      <canvas ref={lienzo} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 h-full w-full" />
      {/* Header */}
      {/* EQD3.4: con la letra al 200 % el título llega al borde; el control de reporte de la capa queda arriba. */}
      <header className="px-4 py-8 text-center relative z-10 space-y-2 max-[20em]:pt-16">
        {/* EQC1.6: en una tarea no hay insignia: decía lo mismo que el título («Buen trabajo» · «Buen trabajo»). */}
        {emotionalInfo.badgeText && (
          <div className={cn('inline-flex items-center gap-2 px-4 py-2 rounded-full font-bold nota', emotionalInfo.badgeClass)}>
            <span>{emotionalInfo.badgeText}</span>
          </div>
        )}
        <h1 ref={titulo} tabIndex={-1} className="text-2xl sm:text-3xl font-black text-texto outline-none">
          {emotionalInfo.title}
        </h1>
        <p className="nota sm:text-sm text-texto-suave max-w-sm mx-auto font-medium leading-relaxed">
          {emotionalInfo.subtitle}
        </p>
      </header>

      {/* Main Content */}
      {/* Con ancho máximo: a 1280 px las tarjetas medían la ventana entera. */}
      <main data-foco-libre="" className="relative z-10 mx-auto w-full max-w-2xl space-y-5 px-4 pb-[calc(var(--alto-barra-de-accion,7rem)+2rem+env(safe-area-inset-bottom))]">
        <EstadoDelGuardado estado={yaCerroSinSesion || ((falloAutodidacta || estadoDelEnvio === 'enviando') && estadoDeGuardado?.tipo === 'guardado') ? undefined : estadoDeGuardado} onReintentar={() => cola?.reintentarTodos()} invitado={esDeInvitado} conCierre={Boolean(config?.dueAt)} />
        {/* EQD5.3 · La franja con el botón queda tapada por esta pantalla. Solo si lo terminado quedó en el equipo. */}
        {volverAEntrar && (
          <Boton className="w-full" onClick={volverAEntrar}>
            {SESION_VENCIDA.accion}
          </Boton>
        )}
        {avisoDeCorte && (
          <Aviso visible etiqueta={ESPERANDO.etiquetaPreguntasQueFaltan}>
            <p className="cuerpo-s font-semibold text-texto" data-llegaron-de="">{avisoDeCorte}</p>
          </Aviso>
        )}
        {falloAutodidacta && (
          <div className="cuerpo-s flex flex-wrap items-center justify-center gap-2 text-center text-flojo" role="alert">
            <span>{GUARDADO_DEL_RESULTADO.noSeGuardoElAvance}</span>
            {!falloSinReintento && (
              <button ref={reintentarRef} type="button" onClick={guardarAutodidacta} className="min-h-11 font-semibold text-accion underline underline-offset-2">
                {GUARDADO_DEL_RESULTADO.reintentar}
              </button>
            )}
          </div>
        )}

        {/* EQC1.10: se anuncia una sola vez, cuando la corrección cambia lo que se veía. Fuera de la tarjeta, que puede no estar:
            la región tiene que existir antes que el texto. */}
        <p role="status" data-resultado-actualizado className="cuerpo-s text-center font-medium text-texto empty:sr-only">
          {cambioAlGuardar && !sinCorregir ? (faltaba ? PR.actualizado : PR.cambioAlGuardar)(notaSola(results.score), parcial) : null}
        </p>

        {/* Score Card. EQC1.14: sin intento registrado no hay nota que mostrar. */}
        {!tareaCambiada && !((sinMandar || mandando || rechazada) && sinCorregir) && (<Card className={cn(
          // BK7: la práctica sin nota es una línea («3 de 5 bien»): tarjeta más baja, sin el hueco del porcentaje.
          sinNota ? 'p-4' : 'p-6',
          'text-center border-2 overflow-hidden relative rounded-[var(--radio-xl)]',
          sinNota || sinCorregir || parcial
            ? 'border-borde bg-superficie-tarjeta'
            : results.passed 
              ? 'border-logrado/30 bg-logrado-fondo' 
              : 'border-flojo bg-flojo-fondo '
        )}>
          {/* EQC7.2: con el aviso de arriba, los adornos lo pisaban. */}
          {notaConColor && !cambioAlGuardar && (
            <>
              <Sparkles className="absolute top-4 left-4 w-6 h-6 text-logrado/40" />
              <Sparkles className="absolute top-8 right-6 w-4 h-4 text-logrado/30" />
            </>
          )}
          
          {/* `w-fit`: la insignia de tendencia se ancla a la esquina del
              recuadro, no a un cuarto del ancho de la tarjeta. */}
          {sinCorregir ? (
            <p className="titulo-l text-texto" data-espera-correccion>{MI_PROGRESO.esperaATuDocente}</p>
          ) : sinNota ? (
            <p className="titulo-l text-texto" data-resultado-practica>
              {resumenDeAciertos(results.correct, results.graded) || RESULTADOS.practica.enRevision}
            </p>
          ) : (
          <div className="relative mx-auto w-fit max-w-full">
            {parcial && <p className="cuerpo-s mb-2 font-bold text-texto">{NOTA_PARCIAL.porAhora}</p>}
            {/* Ancho mínimo y no fijo: "10.00/10" a 48 px no entra en 144 px y
                pisaba el "/10". El recuadro crece con la nota. */}
            <div className={cn(
              'mx-auto flex min-h-36 w-fit min-w-[min(9rem,100%)] max-w-full items-center justify-center rounded-[var(--radio-xl)] px-2 sm:px-5',
              'border-4',
              parcial
                ? 'border-borde-fuerte bg-superficie-tarjeta'
                : results.passed 
                  ? 'border-logrado bg-superficie-tarjeta' 
                  : 'border-flojo bg-superficie-tarjeta '
            )}>
              <div className="flex flex-wrap items-baseline justify-center">
                <span className={cn(
                  'text-5xl font-black',
                  parcial ? 'text-texto' : results.passed ? 'text-logrado' : 'text-flojo'
                )}>
                  {notaSola(results.score)}
                </span>
                <span className="text-lg text-texto-suave font-bold">/10</span>
              </div>
            </div>

            {!parcial && (
              <div className={cn(
                'absolute -right-[min(1rem,16px)] -top-3 size-[min(3rem,48px)] rounded-lg flex items-center justify-center',
                results.passed 
                  ?' bg-logrado' 
                  :' bg-flojo '
              )}>
                {results.passed ? (
                  <TrendingUp className="w-6 h-6 text-texto-sobre-accion" />
                ) : (
                  <TrendingDown className="w-6 h-6 text-texto-sobre-accion" />
                )}
              </div>
            )}
          </div>
          )}

          {((!sinNota && !sinCorregir) || (sinNota && avisoDeCortas) || results.ungradedAnswers.some((a) => a.type === 'essay')) && (
          <div className="mt-5 space-y-1">
            {parcial && <p className="text-xl font-bold text-texto">{NOTA_PARCIAL.resumen(results.correct, results.total - pendientes, pendientes)}</p>}
            {!sinNota && !sinCorregir && !parcial && (
              <>
                <p className="text-xl font-bold text-texto">
                  {[PR.correctasDeTotal(results.correct, results.total), avisoDeCortas].filter(Boolean).join(' · ')}
                </p>
                {/* O17: sobre el fondo de "flojo" el gris apagado no llegaba al contraste AA. */}
                {results.graded > 0 && (
                  <p className="cuerpo-s text-texto font-medium">
                    {results.graded < results.total
                      ? PR.porcentajeSobreCalificadas(Math.round(results.percentage), results.graded)
                      : PR.porcentajeDeAciertos(Math.round(results.percentage))}
                  </p>
                )}
              </>
            )}
            {!sinNota && parciales > 0 && <p className="cuerpo-s text-texto" data-parciales-en-la-nota="">{PR.parcialesEnLaNota(parciales)}</p>}
            {sinNota && avisoDeCortas && <p className="cuerpo-s text-texto">{avisoDeCortas}</p>}
            {/* W5: las respuestas largas las corrige el docente; no cuentan hasta entonces. */}
            {results.ungradedAnswers.some((a) => a.type === 'essay') && (
              <p className="cuerpo-s text-texto" data-en-correccion-resultados>
                {ENSAYO.enCorreccionResultados(results.ungradedAnswers.filter((a) => a.type === 'essay').length)}
              </p>
            )}
          </div>
          )}
        </Card>)}

        {/* EQG8 · Primero cómo le fue; después, el pedido de guardar con Google. */}
        {/* Mientras la sesión carga no se sabe si es invitado: se reserva el lugar para que nada salte. */}
        {config?.autodidacta?.portal && status === 'loading' && <div aria-hidden="true" className="min-h-24" data-reserva-del-aviso="" />}
        {/* Con el avance sin guardar no se dice que «queda en este navegador»: primero, reintentar. */}
        {esInvitadoAutodidacta && !falloAutodidacta && (
          // EQC5.1: entrar con Google sale de la app: antes se saca la entrada de la capa, así a la vuelta no queda un «atrás» muerto.
          <div onClickCapture={(e) => void ((e.target as Element).closest('button') && soltarLaEntrada())}>
            {/* EQD2.5: con la cuenta vuelve a la portada de su instituto, no a Mis tareas. */}
            <AvisoDeAvanceEnElNavegador volverA={`/i/${config!.autodidacta!.portal!.slug}`} />
          </div>
        )}

        {/* BK4: «Me preparo solo»: qué se movió, qué sigue costando y un solo botón con lo que conviene. El diagnóstico no lo lleva. */}
        {config?.autodidacta && config.autodidacta.tipo !== 'diagnostico' && (
          <ProgresoTrasPractica
            materiaId={config.autodidacta.programId}
            esperar={autodidactaGuardado}
            alLeer={mirarElCupo}
            irA={async (destino) => {
              if (!(await llegoElAvance())) return
              await soltarLaEntrada()
              resetQuiz()
              window.location.assign(destino)
            }}
          />
        )}

        {/* AZ3: «Agregala a tu pantalla de inicio», una vez, al terminar el primer cuestionario (tarea o práctica). */}
        {resultadosOfrecenInstalar(config) && <OfrecerInstalar intento={clientAttemptId} invitadoDelPortal={esInvitadoAutodidacta} />}

        {/* EQC14.3: después de la nota y antes de abrir las respuestas; al final quedaba lejos y bajo el botón de reportar. */}
        {/* EQF5: las mismas preguntas, sin pedirle nada a la IA. */}
        {esPrueba && config && (
          <div className="mx-auto w-full max-w-md" data-probar-de-nuevo="">
            <Button variant="outline" className="h-13 w-full gap-2 rounded-lg border-2 text-sm font-bold" onClick={() => startQuiz(config, questions)}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {RESULTADOS.prueba.otraVez}
            </Button>
          </div>
        )}
        {!config?.autodidacta && (practicaExtra || revancha || volverAIntentar) && (
          <div className="mx-auto flex w-full max-w-md flex-col gap-2.5" data-mas-practica>
            {practicaExtra}
            {revancha}
            {volverAIntentar}
          </div>
        )}

        {/* EQE5.2: las que la docente marcó «No contar» no están en ninguna de las dos listas. */}
        {noCuentan.length > 0 && (
          <Card className="space-y-2 border-borde bg-superficie-tarjeta p-4" data-no-cuentan="">
            <p className="cuerpo-s font-semibold text-texto">{MI_PROGRESO.noCuentanEnLaNota(noCuentan.length)}</p>
            <ul role="list" className="space-y-1">
              {noCuentan.map((q) => (
                <li key={q.id} className="cuerpo-s text-texto">
                  <LaTeXRenderer content={q.question} />
                </li>
              ))}
            </ul>
          </Card>
        )}

        {/* Stats Summary: cada tarjeta es un botón (teclado y lector de pantalla) que despliega su lista. */}
        {/* EQB37.1: sin nada corregido no hay «0 correctas · 0 incorrectas». */}
        {!sinCorregir && !tareaCambiada && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            aria-expanded={showCorrect}
            onClick={() => { setShowCorrect(!showCorrect); setShowIncorrect(false) }}
            className={cn(
              'cursor-pointer rounded-lg border p-4 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco',
              showCorrect ? 'border-logrado bg-logrado-fondo' : 'border-borde bg-superficie-tarjeta hover:border-logrado'
            )}
          >
            <span className="flex flex-col items-center">
              <span className="mb-2 flex size-12 items-center justify-center rounded-md bg-logrado">
                <CheckCircle aria-hidden="true" className="size-6 text-texto-sobre-accion" />
              </span>
              <span className="titulo-l text-logrado">{results.correct}</span>
              <span className="nota mt-1 font-bold uppercase tracking-wide text-texto">{PR.correctas}</span>
              <span className="mt-2 flex items-center gap-1 text-logrado">
                <span className="nota font-semibold">{PR.ver}</span>
                {showCorrect ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-expanded={showIncorrect}
            onClick={() => { setShowIncorrect(!showIncorrect); setShowCorrect(false) }}
            className={cn(
              'cursor-pointer rounded-lg border p-4 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco',
              showIncorrect
                ? (sinNota ? 'border-accion bg-accion-tenue' : 'border-flojo bg-flojo-fondo')
                : (sinNota ? 'border-borde bg-superficie-tarjeta hover:border-accion' : 'border-borde bg-superficie-tarjeta hover:border-flojo')
            )}
          >
            <span className="flex flex-col items-center">
              <span className={cn('mb-2 flex size-12 items-center justify-center rounded-md', sinNota ? 'bg-accion' : 'bg-flojo')}>
                <XCircle aria-hidden="true" className="size-6 text-texto-sobre-accion" />
              </span>
              <span className={cn('titulo-l', sinNota ? 'text-texto' : 'text-flojo')}>{results.incorrectAnswers.length}</span>
              {/* P8: gris suave sobre el tinte de error no llegaba a 4,5:1. */}
              <span className="nota mt-1 font-bold uppercase tracking-wide text-texto">{PR.incorrectas}</span>
              <span className={cn('mt-2 flex items-center gap-1', sinNota ? 'text-accion' : 'text-flojo')}>
                <span className="nota font-semibold">{PR.ver}</span>
                {showIncorrect ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
              </span>
            </span>
          </button>
        </div>
        )}

        {/* Correct Answers List */}
        {showCorrect && results.correctAnswers.length > 0 && (
          <div ref={listaCorrectasRef} className="scroll-mt-4 space-y-3">
            <h2 className="font-bold text-texto flex items-center gap-2 px-1">
              <CheckCircle className="w-5 h-5 text-logrado" />
              {PR.respuestasCorrectas}
            </h2>
            {results.correctAnswers.map((answer, i) => (
              <Card key={answer.questionId} className="p-4 border-2 border-logrado/30 bg-logrado-fondo">
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="w-6 h-6 rounded-lg bg-logrado text-texto-sobre-accion nota font-bold flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <div className="flex-1">
                      <p className="cuerpo-s font-medium text-texto">
                        <LaTeXRenderer content={answer.questionText} />
                      </p>
                      <p className="nota text-texto mt-1" title={nombreDeTemaParaAlumno(answer.topicName)}>
                        {PR.tema(temaCortoParaAlumno(answer.topicName))}
                      </p>
                    </div>
                  </div>
                  <div className="ml-8 p-2 bg-superficie-tarjeta rounded-lg border border-logrado/20">
                    <p className="cuerpo-s text-logrado font-semibold">
                      <RespuestaDibujada partes={answerRecapParts(answer, sinClave(answer) ? 'selected' : 'correct')} />
                    </p>
                    {!sinNota && answer.puntaje !== undefined && answer.puntaje < 1 && <p className="nota text-texto">{PR.parcialEnLaNota(answer.puntaje)}</p>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Incorrect Answers List */}
        {showIncorrect && results.incorrectAnswers.length > 0 && (
          <div ref={listaIncorrectasRef} className="scroll-mt-4 space-y-3">
            <h2 className="font-bold text-texto flex items-center gap-2 px-1">
              <XCircle className={cn('w-5 h-5', sinNota ? 'text-accion' : 'text-flojo')} />
              {sinNota ? RESULTADOS.tituloParaRepasar : RESULTADOS.tituloIncorrectas}
            </h2>
            {results.incorrectAnswers.map((answer, i) => (
              <Card key={answer.questionId} className={cn('p-4 border-2', sinNota ? 'border-borde bg-accion-tenue' : 'border-flojo/30 bg-flojo/5')}>
                <div className="space-y-3">
                  <div className="flex items-start gap-2">
                    <span className={cn('w-6 h-6 rounded-lg', sinNota ? 'bg-accion' : 'bg-flojo', 'text-texto-sobre-accion nota font-bold flex items-center justify-center shrink-0')}>
                      {i + 1}
                    </span>
                    <div className="flex-1">
                      <p className="cuerpo-s font-medium text-texto">
                        <LaTeXRenderer content={answer.questionText} />
                      </p>
                      <p className="nota text-texto mt-1" title={nombreDeTemaParaAlumno(answer.topicName)}>
                        {PR.tema(temaCortoParaAlumno(answer.topicName))}
                      </p>
                    </div>
                  </div>
                  
                  <div className="ml-8 space-y-2">
                    <div className={cn('p-2 rounded-lg border', sinNota ? 'bg-accion-tenue text-texto border-borde' : 'bg-flojo/10 border-flojo/20')}>
                      <p className={cn('cuerpo-s font-semibold', sinNota ? 'text-texto' : 'text-texto')}>
                        {PR.tuRespuestaDos} <RespuestaDibujada partes={answerRecapParts(answer, 'selected')} />
                      </p>
                    </div>
                    {!sinClave(answer) && (
                    <div className="p-2 bg-logrado-fondo rounded-lg border border-logrado/20">
                      <p className="cuerpo-s text-logrado font-semibold">
                        {PR.correcta} <RespuestaDibujada partes={answerRecapParts(answer, 'correct')} />
                      </p>
                    </div>
                    )}
                  </div>

                  {/* Explanation */}
                  {explanations[answer.questionId] && (
                    <Card data-explica={answer.questionId} tabIndex={-1} className="ml-8 p-4 border-2 border-[var(--algebra)]/30 bg-[var(--algebra-light)]">
                      <div className="flex items-start gap-2">
                        <Lightbulb className="w-5 h-5 text-[var(--algebra)] shrink-0 mt-0.5" />
                        <ExplicacionMarkdown content={explanations[answer.questionId]} className="flex-1" />
                      </div>
                    </Card>
                  )}

                  {/* Explain Error Button */}
                  {!explanations[answer.questionId] && answer.type !== 'short_answer' && !sinClave(answer) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleExplainError(answer)}
                      data-explica={answer.questionId}
                      // `aria-disabled` y no `disabled`: deshabilitado pierde el foco.
                      aria-disabled={loadingExplanation === answer.questionId || undefined}
                      className="ml-8 gap-2 border-2 aria-disabled:opacity-50"
                    >
                      {loadingExplanation === answer.questionId ? (
                        <>
                          <Cargando className="w-4 h-4" />
                          {RESULTADOS.cargando}
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4" />
                          {RESULTADOS.explicarError}
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Fixed Action Buttons */}
      {/* `data-quiz-action-bar`: el botón de "Reportar un problema" mide esta
          barra para ponerse arriba y no encima (components/feedback-button.tsx). */}
      <div
        data-quiz-action-bar=""
        ref={refDeLaBarra}
        // P8: es una región con nombre (axe, region): "Practicar otra vez" y su texto no quedan sueltos.
        role="region"
        aria-label={RESULTADOS.acciones}
        className="fixed bottom-0 left-0 right-0 z-20 border-t-2 border-borde bg-superficie-tarjeta px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        {/* LS118a3: `flex flex-col gap-2.5` y no `space-y-2.5`: ese margen va a todo hijo menos el último, y la región viva de PracticaExtra (sr-only, absoluta) puede quedar última sin mostrar nada. Con `gap` solo cuentan los hijos que ocupan lugar. Mismo espacio de 10 px, mismo orden. */}
        <div className="max-w-md mx-auto flex flex-col gap-2.5">
          {/* E1: del modo autodidacta se vuelve al plan de la materia. */}
          {config?.autodidacta && (
            <Button asChild className="h-auto min-h-13 w-full whitespace-normal rounded-lg py-2 font-bold">
              <a
                href={`/autodidacta/${config.autodidacta.programId}`}
                onClick={async (e) => {
                  e.preventDefault()
                  const destino = e.currentTarget.href
                  if (!(await llegoElAvance())) return
                  await soltarLaEntrada()
                  resetQuiz()
                  window.location.assign(destino)
                }}
              >
                {config.autodidacta.portal ? PORTAL_MATERIA.volverALaMateria : esDiagnosticoAutodidacta ? AUTODIDACTA.verMiPlan : AUTODIDACTA.volverAMiPlan}
              </a>
            </Button>
          )}
          {/* BV5c: el invitado del portal vuelve a elegir materia en la portada de su instituto. */}
          {/* DD5 (DC3.4): si «Volver a intentar» también sale, los dos van en el mismo contenedor (abajo) para que `gap-x-6` actúe. */}
          {config?.autodidacta?.portal && !(results.passed && conRevancha) && (
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1" data-pie-elegir-otra>
              {enlaceElegirOtra}
            </div>
          )}
          {/* P4: otra práctica igual a la tarea, con preguntas nuevas (no cuenta como intento). */}
          {config?.autodidacta && practicaExtra}
          {config?.autodidacta && revancha}

          {!sinRevanchaAutodidacta && (
          <div className={cn('relative z-10 flex flex-wrap', config?.autodidacta ? (config.autodidacta.portal ? 'items-center justify-center gap-x-6 gap-y-1' : 'justify-center gap-x-6 gap-y-2.5') : 'gap-2.5')} data-pie-resultados>
            {config?.autodidacta?.portal && results.passed && conRevancha && enlaceElegirOtra}
            {config?.autodidacta && volverAIntentar}

            {/* BK7: en «Me preparo solo» las salidas son «Volver a mi plan» y «Volver a intentar»: «Historial» y «Continuar» duplican. */}
            {isAlumno && !config?.autodidacta && (
              <Button
                variant="outline"
                onClick={handleGoToHistory}
                // P8: sin hover:text-accion ni dark:bg-transparent, el outline de shadcn
                // dejaba el texto sin contraste en oscuro (fondo input/30 o accent-foreground).
                className="min-w-36 flex-1 h-13 gap-2 rounded-lg border-2 font-bold text-texto border-accion/30 text-xs sm:text-sm hover:bg-accion-tenue hover:text-texto dark:bg-transparent dark:hover:bg-accion-tenue"
              >
                <History className="w-4 h-4" />
                <span>{PR.historial}</span>
              </Button>
            )}

            {!config?.autodidacta && (
            <Button
              onClick={handleGoHome}
              className={cn(
                'min-w-36 flex-1 h-13 gap-2 rounded-lg font-bold text-sm text-texto-sobre-accion',
                // P8: mismo fondo en hover (el /90 de shadcn no llegaba a 4,5:1).
                ' bg-[var(--algebra)] hover:bg-[var(--algebra)]',
                ' hover:scale-[1.02] active:scale-[0.98] transition-all'
              )}
            >
              <Home className="w-4 h-4" />
              <span>{PR.continuar}</span>
            </Button>
            )}
          </div>
          )}
        </div>
      </div>

      <QuizModeDialog
        open={showRetryModal}
        onOpenChange={setShowRetryModal}
        onSelectMode={handleRetry}
        rol={session?.user?.role === 'DOCENTE' ? 'docente' : 'alumno'}
        isLoading={isRetrying}
        title={TEXTOS_SUELTOS.reintentarCuestionario}
        description={PR.elegiDeQuePracticar}
        showQuestionCountSelector={false}
      />

      {isExplanationModalOpen && selectedModalAnswer && (
        <ExplanationModal
          open={isExplanationModalOpen}
          onClose={() => setIsExplanationModalOpen(false)}
          question={selectedModalAnswer.questionText}
          userAnswer={answerRecapLine(selectedModalAnswer, 'selected')}
          correctAnswer={answerRecapLine(selectedModalAnswer, 'correct')}
          userAnswerParts={answerRecapParts(selectedModalAnswer, 'selected')}
          correctAnswerParts={answerRecapParts(selectedModalAnswer, 'correct')}
          explanation={selectedModalExplanation}
          cargando={!selectedModalExplanation}
          topic={selectedModalAnswer.topic}
          topicName={selectedModalAnswer.topicName}
          subject={config?.subjectName}
          nivel={config?.nivel}
          grado={config?.grado}
          allowRevancha={conRevancha && selectedModalAnswer.type === 'multiple_choice'}
        />
      )}
    </div>
  )
}
