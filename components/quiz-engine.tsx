'use client'

import { destinoParaVolverAEntrar, esRespuestaDeSesionVencida } from '@/lib/sesion-vencida'
import { useSession } from 'next-auth/react'
import { useViewerId } from '@/hooks/use-viewer-id'
import { ReportarDesdeElCuestionario } from '@/components/reportar-desde-el-cuestionario'
import { ExplicacionMarkdown } from '@/components/explicacion-markdown'
import { GraficoFuncion } from '@/components/grafico-funcion'
import { QuizPista } from '@/components/quiz-pista'
import { cargarBorrador, almacenDelNavegador, idDeBorrador, type Borrador } from '@/lib/borrador-cuestionario'
import { PantallaDeAntes } from '@/components/pantalla-de-antes'
import { ENSAYO, SIMULACRO, ATAJOS, CUESTIONARIO_ACCESIBLE, DIAGNOSTICO, CUESTIONARIO_EMPEZADO, OTRA_PESTANA, CORRECCION_FIJADA, ERRORES, ESPERANDO, VEREDICTO, MOTOR_DEL_CUESTIONARIO as ME, TITULOS, VENTANA_DE_EXPLICACION as VE, BOTONES_DEL_CUESTIONARIO as BC, SESION_VENCIDA } from '@/lib/textos'
import { corregirCalculada } from '@/lib/calculada'
import { cantidadDeHuecos, corregirEmparejamiento, corregirHuecos, corregirOrden, corregirVariasCorrectas, tipoParaAtajos } from '@/lib/tipos-moodle'
import { useCuentaRegresiva, formatearTiempo } from '@/hooks/use-cuenta-regresiva'
import { revanchaPermitida } from '@/lib/revancha'
import { Anuncio } from '@/components/sistema/anuncio'
import { Cargando } from '@/components/sistema/cargando'
import { useBarraDeAccion } from '@/hooks/use-barra-de-accion'
import { useExplicacionBajoLaBarra } from '@/hooks/use-explicacion-bajo-la-barra'
import { Aviso } from '@/components/sistema/aviso'
import { useReducedMotion } from 'framer-motion'

import { useState, useCallback, useRef, useEffect, useId } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { X, ChevronDown, ChevronRight, ChevronLeft, Check, Pencil, Sparkles, Eye, Zap, AlertCircle, RotateCcw } from 'lucide-react'
import { useAppStore } from '@/lib/store'
import { LaTeXRenderer } from './latex-renderer'
import { ExplanationModal } from './explanation-modal'
import { AyudaDeAtajos, PistaDeAtajos, useAtajosDeCuestionario, useEsEscritorio } from './quiz-atajos'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { AnswerInput, CorreccionDeNumero, emptySelectionFor, type AnswerSelection } from './quiz-answer-inputs'
import { AnswerRecap, answerRecapLine, answerRecapParts } from './answer-recap'
import { isCorrectMultipleChoice, isCorrectNumeric, isCorrectTrueFalse, PUNTAJE_PARCIAL } from '@/lib/answer-grading'
import { construirRespuesta } from '@/lib/construir-respuesta'
import { seleccionAlEspacioCompleto } from '@/lib/seleccion-alumno'
import { gradeShortAnswerLocally, devolucionLocal } from '@/lib/short-answer-autograde'
import { temaCortoParaAlumno, nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { cn } from '@/lib/utils'
import type { Answer, Question, ShortAnswerQuestion } from '@/lib/types'
import { esFactorizacion, textoDeFactorizacion } from '@/lib/factorizacion'
import { aiCutoffMessage } from '@/lib/ai-cutoff-message'
import { enviarLatido } from '@/lib/latido-en-vivo'
import { viewerIdConocido } from '@/lib/viewer-cliente'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { datosDeLaDevolucion, leerTextoEnVivo } from '@/app/api/explain-error/devolucion'
import { RetomarCuestionario, useBorradorParaRetomar, useDescartarBorrador, useGuardarBorrador, useOtraPestana, useQuedaGuardado, useRetomar, valeLaPrimeraRespuesta, escritoAntes } from './quiz-borrador'
import { useAtras } from '@/hooks/use-atras-de-la-capa'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type AnswerState = {
  selection: AnswerSelection
  submitted: boolean
  /**
   * `true`/`false` cuando se corrigió; `null` mientras no se envió **o** cuando
   * la corrección no pudo correr. Para distinguir esos dos `null` está
   * `submitted`: enviada y `isCorrect === null` es "sin calificar".
   */
  isCorrect: boolean | null
}

/** ¿Lo elegido alcanza para responder? (lo mismo que decide si «Verificar» se habilita). */
function respuestaLista(selection: AnswerSelection): boolean {
  switch (selection.type) {
    case 'multiple_choice':
    case 'true_false':
    case 'numeric':
    case 'missing_word':
    case 'calculated':
      return selection.value !== null
    case 'short_answer':
    case 'essay':
      return selection.value.trim().length > 0
    case 'multiple_response':
      return selection.value.length > 0
    case 'matching':
    case 'gapselect':
    case 'ddwtos':
      return selection.value.every((v) => v !== null)
    case 'ordering':
      return true
  }
}

/** BX4 y EQD3.2 · Qué decir junto a «Verificar» apagado. */
function loQueFalta(selection: AnswerSelection, pregunta: Question): string {
  // Escrito pero ilegible: lo mismo que dice el campo, y no «Escribí tu respuesta».
  if (selection.type === 'numeric' && selection.value === null && selection.texto?.trim()) {
    return pregunta.type === 'numeric' && esFactorizacion(pregunta) ? textoDeFactorizacion('ilegible', pregunta.correctAnswer) : ME.noEntendimosEseNumero
  }
  switch (selection.type) {
    case 'multiple_choice':
    case 'true_false':
    case 'missing_word':
      return ME.elegiUnaOpcion
    case 'multiple_response':
      return ME.elegiAlMenosUna
    case 'matching':
      return ME.uniTodo
    case 'gapselect':
    case 'ddwtos':
      return ME.completaTodo
    default:
      return ME.escribiTuRespuesta
  }
}

/**
 * CQ1 (D2) · El diagnóstico de «Me preparo solo» se cobra al responder la PRIMERA pregunta. Un solo `POST /uso` por cobro
 * (la ref guarda la hora firmada): responder la segunda o la décima no manda otro. Si falla, la ref se libera y la respuesta
 * siguiente lo reintenta; `resultados` lo vuelve a cobrar de todos modos (el servidor cobra una sola vez). Nunca bloquea
 * la pantalla ni muestra un error. El navegador no decide ningún monto: solo devuelve el cobro firmado por el servidor.
 */
function useCobrarAlResponder() {
  const { currentQuiz } = useAppStore()
  const auto = currentQuiz.config?.autodidacta
  const cobro = auto?.tipo === 'diagnostico' ? auto.cobro : undefined
  const programId = auto?.programId
  const hayRespuesta = currentQuiz.answers.length > 0
  const enviado = useRef<number | null>(null)
  const emitidoEn = cobro?.emitidoEn
  const firma = cobro?.firma
  useEffect(() => {
    if (!hayRespuesta || emitidoEn === undefined || firma === undefined || programId === undefined) return
    if (enviado.current === emitidoEn) return
    enviado.current = emitidoEn
    fetch(`/api/autodidacta/${programId}/uso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emitidoEn, firma }),
    })
      .then((res) => {
        if (!res.ok && enviado.current === emitidoEn) enviado.current = null
      })
      .catch(() => {
        if (enviado.current === emitidoEn) enviado.current = null
      })
  }, [hayRespuesta, emitidoEn, firma, programId, currentQuiz.answers.length])
}

/** EQC15.1 · El guardado más nuevo de este mismo borrador (o el que se ofreció, si ya no está). */
const ultimoBorrador = (ofrecido: Borrador) => {
  const duenio = ofrecido.config.duenio
  return (duenio ? cargarBorrador(almacenDelNavegador(), duenio, ofrecido.id) : null) ?? ofrecido
}

export function QuizEngine() {
  const { currentQuiz } = useAppStore()
  const { questions, currentIndex } = currentQuiz
  const currentQuestion = questions[currentIndex]
  // J5: el aviso de "esto es un diagnóstico" va antes de la primera pregunta.
  const [empezo, setEmpezo] = useState(false)
  // M1: el borrador local se escribe después de cada respuesta, y si al abrir
  // hay uno que sirve, se ofrece seguir donde estaba.
  useGuardarBorrador()
  useCobrarAlResponder()
  const { borrador, cambiada, retomando } = useBorradorParaRetomar()
  const retomar = useRetomar()
  const descartar = useDescartarBorrador()
  const [borradorDescartado, setBorradorDescartado] = useState<string | null>(null)
  // EQC7.3 · De qué corrida se supo que en el aparato ahora está otra persona.
  const [corridaDeAntes, setCorridaDeAntes] = useState<string | null>(null)
  const porRetomar = borrador && borradorDescartado !== borrador.actualizadoEl ? borrador : null
  const otraPestana = useOtraPestana(porRetomar !== null)
  const alFinal = currentQuiz.config?.devolucion === 'al_final' && !currentQuiz.config?.previewOnly
  const conAviso = alFinal && !empezo && currentIndex === 0 && currentQuiz.answers.length === 0
  // EQC5.1: en «retomar» y en el aviso, «atrás» sale (lo guardado queda). En las preguntas lo atiende `QuizQuestionRunner`.
  // EQC7.2: los botones de salida de esas dos pantallas hacen exactamente lo mismo.
  const salirDeLaCapa = () => useAppStore.getState().setActiveView('dashboard')
  const textoSalir = currentQuiz.config?.assignmentId ? CUESTIONARIO_EMPEZADO.volverAMisTareas : CUESTIONARIO_EMPEZADO.salir
  useAtras(salirDeLaCapa, Boolean(currentQuestion) && (porRetomar !== null || conAviso))

  if (!currentQuestion) {
    return null
  }

  const corrida = currentQuiz.startedAt ?? ''
  if (corridaDeAntes === corrida) return <PantallaDeAntes />
  if (otraPestana.entregada) return <PantallaDeLaOtraPestana titulo={OTRA_PESTANA.entregada.titulo} texto={OTRA_PESTANA.entregada.texto} boton={CUESTIONARIO_EMPEZADO.volverAMisTareas} alTocar={salirDeLaCapa} />
  if (otraPestana.todas) return <PantallaDeLaOtraPestana titulo={OTRA_PESTANA.todas.titulo} texto={OTRA_PESTANA.todas.texto} boton={OTRA_PESTANA.todas.ver} alTocar={otraPestana.verResultados} />

  // EQD6.2: retomando sin preguntar; la pregunta se monta después, con lo que había escrito.
  if (retomando) return null

  if (porRetomar) {
    return (
      <RetomarCuestionario
        borrador={porRetomar}
        conReporte
        textoSalir={textoSalir}
        onSalir={salirDeLaCapa}
        // EQC15.1: lo guardado puede haber crecido en otra pestaña desde que se ofreció.
        onSeguir={() => retomar(ultimoBorrador(porRetomar), questions)}
        onEmpezarDeNuevo={() => {
          descartar(porRetomar)
          setBorradorDescartado(porRetomar.actualizadoEl)
        }}
      />
    )
  }

  if (conAviso) {
    const limite = currentQuiz.config?.limiteMinutos
    return (
      <AvisoDeDiagnostico
        // EQC7.2: en el de un docente el resultado espera al cierre; el de «Me preparo solo» lo muestra al final.
        {...(currentQuiz.config?.autodidacta ? {} : { aviso: DIAGNOSTICO.alumno.avisoAlCierre })}
        {...(limite ? { titulo: SIMULACRO.titulo, aviso: SIMULACRO.aviso(currentQuiz.totalEsperado ?? questions.length, limite) } : {})}
        textoSalir={textoSalir}
        // El simulacro ya se contó al armarlo y sin respuestas no hay borrador: un botón de salir invitaría a perderlo.
        onSalir={limite ? undefined : salirDeLaCapa}
        onEmpezar={() => {
          // E1: en el simulacro, el reloj arranca al tocar Empezar.
          if (limite) useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, startedAt: new Date().toISOString() } }))
          setEmpezo(true)
        }}
      />
    )
  }

  /**
   * Every piece of per-question state (the selection, whether it was already
   * submitted, the AI feedback, the teacher's edit drafts) is seeded from the
   * question it belongs to, so it must not outlive that question. Remounting
   * on each change is what enforces that: `key` resets the state during the
   * same render that first sees the new question.
   *
   * This used to be a `useEffect` keyed on `currentIndex`, which cannot work —
   * effects run *after* their render, so the render that first saw question
   * N+1 still held question N's selection and reached `buildAnswer` with a
   * mismatched pair, throwing "Selection type does not match question type"
   * during render, straight past every handler and into the error boundary.
   * It fired on any type transition, which is why no non-multiple_choice
   * answer ever made it into `quiz_answers`. Both `nextQuestion` and the
   * teacher preview's `previousQuestion` went through it; the remount covers
   * the two by construction. See components/quiz-engine.test.tsx.
   */
  // EQC15.1: la clave sigue a la pregunta aunque se reordenen (EQC15.5: los ids llegan únicos del store).
  return <QuizQuestionRunner key={currentQuestion.id} question={currentQuestion} tareaCambiada={cambiada && currentIndex === 0} sumadas={otraPestana.sumadasEn === currentQuestion.id} alSerOtraPersona={() => setCorridaDeAntes(corrida)} />
}

/** EQC12.3 · La región se monta vacía y el texto entra después: así el lector de pantalla lo anuncia, sin mover el foco. */
/** EQC15.1 · En la otra pestaña ya se entregó (o ya se respondió todo): acá queda una sola cosa para hacer. */
function PantallaDeLaOtraPestana({ titulo, texto, boton, alTocar }: { titulo: string; texto: string; boton: string; alTocar: () => void }) {
  useAtras(alTocar)
  const encabezado = useRef<HTMLHeadingElement>(null)
  useEffect(() => encabezado.current?.focus({ preventScroll: true }), [])
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-4 px-4">
      <h1 ref={encabezado} tabIndex={-1} className="titulo-l text-texto outline-none">
        {titulo}
      </h1>
      <p className="cuerpo text-texto-suave">{texto}</p>
      <Boton onClick={alTocar} className="min-h-14 h-auto whitespace-normal text-base">
        {boton}
      </Boton>
    </div>
  )
}

function AvisoQueLlega({ aviso }: { aviso: string }) {
  const [texto, setTexto] = useState('')
  useEffect(() => {
    const espera = setTimeout(() => setTexto(aviso), 100)
    return () => clearTimeout(espera)
  }, [aviso])
  return (
    <p role="status" className={texto ? 'cuerpo rounded-lg border border-borde bg-superficie-tarjeta p-4 font-semibold text-texto' : 'sr-only'}>
      {texto}
    </p>
  )
}

function escritoDeAntes(pregunta: Question): AnswerSelection | undefined {
  const escrito = escritoAntes(useAppStore.getState().currentQuiz.startedAt, pregunta.id) as AnswerSelection | undefined
  return escrito?.type === pregunta.type && (escrito.type === 'short_answer' || escrito.type === 'numeric') ? escrito : undefined
}

function QuizQuestionRunner({ question: preguntaDelAlumno, tareaCambiada, sumadas, alSerOtraPersona }: { question: Question; tareaCambiada: boolean; sumadas: boolean; alSerOtraPersona: () => void }) {
  // P6: la barra de abajo publica su alto para que "Reportar" se apoye encima.
  // Este componente se monta de nuevo con cada pregunta: el ref sigue a la barra.
  const refDeLaBarra = useBarraDeAccion()
  const { currentQuiz, answerQuestion, nextQuestion, previousQuestion, setActiveView, finishQuiz, updateQuestions } = useAppStore()
  const { questions, currentIndex, config } = currentQuiz
  // CC1: con las preguntas llegando por stream, el total es el que anunció el servidor; hasta que llegan todas no se sabe cuál es la última.
  const totalDeLaTarea = Math.max(currentQuiz.totalEsperado ?? 0, questions.length)

  // AL0: en una tarea la pregunta llega SIN la respuesta correcta. Al corregir,
  // el servidor devuelve la completa y se muestra esa (con la explicación).
  const [revelada, setRevelada] = useState<Question | null>(null)
  const currentQuestion = revelada ?? preguntaDelAlumno

  // EQD6.2: lo que escribió y no se llegó a corregir vuelve al campo. Lo elegido no: las opciones pueden venir en otro orden.
  const [answerState, setAnswerState] = useState<AnswerState>(() => ({
    selection: escritoDeAntes(preguntaDelAlumno) ?? emptySelectionFor(preguntaDelAlumno),
    submitted: false,
    isCorrect: null
  }))
  const [isGradingShortAnswer, setIsGradingShortAnswer] = useState(false)
  const [shortAnswerFeedback, setShortAnswerFeedback] = useState<string | null>(null)
  // LS12: el servidor ya tenía una primera respuesta a esta pregunta y vale esa, no la que se acaba de enviar.
  const [valeLaPrimera, setValeLaPrimera] = useState(false)
  const [detailedExplanation, setDetailedExplanation] = useState<string | null>(null)
  const [showExplanationModal, setShowExplanationModal] = useState(false)
  const [isLoadingExplanation, setIsLoadingExplanation] = useState(false)
  // EQC1.4: el fallo (o el corte de cupo) va aparte: guardado como explicación, no se volvía a pedir.
  const [falloDeExplicacion, setFalloDeExplicacion] = useState<{ mensaje: string; reintentable: boolean } | null>(null)
  // EQC1.4: si el alumno cerró la ventana mientras se escribía, un fallo posterior no la vuelve a abrir.
  const cerroLaExplicacion = useRef(false)
  /** AM2: la devolución llega a medida que se escribe (ver app/api/explain-error). */
  const [explanationStreaming, setExplanationStreaming] = useState<'escribiendo' | 'terminado' | null>(null)
  const [isEditingQuestion, setIsEditingQuestion] = useState(false)
  const [questionDraft, setQuestionDraft] = useState('')
  const [optionsDraft, setOptionsDraft] = useState<string[]>([])
  const [correctAnswerDraft, setCorrectAnswerDraft] = useState(0)
  const [explanationDraft, setExplanationDraft] = useState('')
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false)
  /** L2: la confirmación de salir, con el Dialog del sistema. */
  const [confirmandoSalida, setConfirmandoSalida] = useState(false)
  const seguirRespondiendoRef = useRef<HTMLButtonElement>(null)
  /** LS72: el contenedor de la pregunta: adonde vuelve el foco al seguir respondiendo si nada lo tenía al abrir la salida (Esc). */
  const preguntaRef = useRef<HTMLElement>(null)
  /** LS388: «Siguiente» (o «Volver al editor»): adonde va el foco si «Verificar» desaparece y el foco se perdió. */
  const siguienteRef = useRef<HTMLButtonElement>(null)
  /** LS72: el contenedor de la respuesta (opciones, campos, botones de ordenar): ahí se busca adónde vuelve el foco, sin tocar «Editar» ni el encabezado. */
  const respuestaRef = useRef<HTMLDivElement>(null)
  /** LS72: ¿había un elemento con foco al abrir la salida? Si lo había, `Dialog` se lo devuelve (la X). */
  const salidaAbiertaConFoco = useRef(false)
  /** L2: la ayuda de atajos que abre `?`. */
  const [ayudaAbierta, setAyudaAbierta] = useState(false)
  const [pendingAction, setPendingAction] = useState<'exit' | 'next' | 'prev' | 'cancel-edit' | null>(null)

  const isPreviewMode = Boolean(config?.previewOnly)
  // CC1: es la última que llegó pero la IA todavía arma la que sigue: no se puede pasar ni terminar.
  const esperandoLaSiguiente = !isPreviewMode && currentIndex === questions.length - 1 && questions.length < totalDeLaTarea
  // Decisión 1 de la tanda P: sin Revancha en lo que tiene nota (lib/revancha.ts).
  const conRevancha = revanchaPermitida(config)
  // J5: sin devolución hasta el final. Responder guarda la respuesta y pasa a
  // la siguiente; lo que acertó o erró, y la explicación, recién en resultados.
  const alFinal = config?.devolucion === 'al_final' && !isPreviewMode
  // AL0: la corrección la hace el servidor (sin la respuesta correcta en el navegador).
  const enServidor = Boolean(config?.correccionEnServidor) && !isPreviewMode && Boolean(config?.assignmentId)
  // AO1: su docente ve en vivo qué pregunta tiene abierta (este componente se monta de nuevo con cada pregunta).
  const latidoEnviado = useRef(false)
  useEffect(() => {
    if (latidoEnviado.current) return
    latidoEnviado.current = true
    if (enServidor) enviarLatido(config?.assignmentId, preguntaDelAlumno.id, 'abre', undefined, config?.duenio)
  }, [enServidor, config?.assignmentId, config?.duenio, preguntaDelAlumno.id])
  // LS157: al abrir el cuestionario (y en cada pregunta, que monta de nuevo este componente) el foco queda en la
  // pregunta, no en el <body>: quien llega con teclado o lector de pantalla empieza ahí. Si el foco ya está en un
  // control de la pantalla (por ejemplo, uno que se enfocó a propósito), no se lo roba.
  useEffect(() => {
    const activo = document.activeElement
    if (activo && activo !== document.body && activo !== document.documentElement) return
    preguntaRef.current?.focus({ preventScroll: true })
  }, [])
  // LS388: tras «Verificar», si el foco quedó en el <body> (el botón desapareció o se deshabilitó), va a «Siguiente». Si la persona
  // ya se movió a otro control, no se lo roba.
  useEffect(() => {
    if (!answerState.submitted || alFinal) return
    const activo = document.activeElement
    if (activo && activo !== document.body && activo !== document.documentElement && activo.isConnected) return
    siguienteRef.current?.focus({ preventScroll: true })
  }, [answerState.submitted, alFinal, esperandoLaSiguiente])
  const veredictoAnunciado =
    !answerState.submitted || alFinal
      ? null
      : answerState.isCorrect === true
        ? VEREDICTO.correcto
        : answerState.isCorrect === false
          ? VEREDICTO.incorrecto
          : currentQuestion.type === 'essay'
            ? VEREDICTO.enCorreccion
            : VEREDICTO.sinCalificar
  const progress = isPreviewMode
    ? ((currentIndex + 1) / totalDeLaTarea) * 100
    : ((currentIndex + (answerState.submitted ? 1 : 0)) / totalDeLaTarea) * 100
  const isLastQuestion = currentIndex === totalDeLaTarea - 1

  // E1: el simulacro cronometrado. Cuenta desde que empieza y, en 0, termina
  // el cuestionario con lo respondido hasta ahí.
  const isAnswerReady = respuestaLista(answerState.selection)
  // CC1: el aviso sólo se ve cuando el alumno ya está para pasar y la IA todavía no entregó la siguiente.
  const mostrarLaEspera = esperandoLaSiguiente && (answerState.submitted || (alFinal && isAnswerReady))
  const segundosRestantes = useCuentaRegresiva(config?.limiteMinutos, currentQuiz.startedAt, () => {
    finishQuiz()
    setActiveView('results')
  }, mostrarLaEspera)
  // CC1: la espera de la IA no le resta tiempo al simulacro, pero sólo cuenta cuando el alumno ya está para pasar (respondió o tiene
  // lista la respuesta): con la pregunta sin contestar, el reloj corre. Al llegar la pregunta se corre el inicio lo que duró;
  // mientras dura, `pausadoDesde` le dice al borrador cuánto correr (ver lib/borrador-cuestionario.ts).
  const esperaDesde = useRef<number | null>(null)
  const hayLimite = Boolean(config?.limiteMinutos)
  useEffect(() => {
    if (!hayLimite) return
    if (mostrarLaEspera) {
      if (esperaDesde.current === null) {
        esperaDesde.current = Date.now()
        const desde = esperaDesde.current
        useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, pausadoDesde: desde } }))
      }
      return
    }
    if (esperaDesde.current === null) return
    const espera = Date.now() - esperaDesde.current
    esperaDesde.current = null
    useAppStore.setState((s) => {
      const { pausadoDesde: _pausa, ...resto } = s.currentQuiz
      void _pausa
      const inicio = resto.startedAt
      return { currentQuiz: inicio && espera > 0 ? { ...resto, startedAt: new Date(Date.parse(inicio) + espera).toISOString() } : resto }
    })
  }, [mostrarLaEspera, hayLimite])
  const isFirstQuestion = currentIndex === 0

  const requestOrRunAction = useCallback((
    action: 'exit' | 'next' | 'prev' | 'cancel-edit',
    runAction: () => void
  ) => {
    if (isEditingQuestion) {
      setPendingAction(action)
      setShowUnsavedDialog(true)
      return
    }
    runAction()
  }, [isEditingQuestion])

  const applyPendingAction = useCallback((action: 'exit' | 'next' | 'prev' | 'cancel-edit' | null) => {
    setIsEditingQuestion(false)
    if (action === 'exit') {
      setActiveView('dashboard')
    } else if (action === 'next' && !isLastQuestion) {
      nextQuestion()
    } else if (action === 'prev' && !isFirstQuestion) {
      previousQuestion()
    }
  }, [isFirstQuestion, isLastQuestion, nextQuestion, previousQuestion, setActiveView])

  /**
   * AM2: la lectura en curso de la devolución. Al pasar de pregunta se corta, para que el texto que llega
   * tarde no pise la pregunta nueva (ni quede el cursor prendido).
   */
  const lecturaDeExplicacion = useRef<AbortController | null>(null)
  const cortarLecturaDeExplicacion = useCallback(() => {
    lecturaDeExplicacion.current?.abort()
    lecturaDeExplicacion.current = null
    setExplanationStreaming(null)
    setIsLoadingExplanation(false)
  }, [])
  useEffect(() => () => lecturaDeExplicacion.current?.abort(), [])

  /**
   * Editing invalidates whatever the teacher had already answered here. The
   * question keeps its id through an edit, so this is not covered by the
   * remount in QuizEngine and still has to be done by hand.
   */
  const resetAnswerState = useCallback(() => {
    setAnswerState({ selection: emptySelectionFor(currentQuestion), submitted: false, isCorrect: null })
    setShortAnswerFeedback(null)
    setValeLaPrimera(false)
    cortarLecturaDeExplicacion()
    setDetailedExplanation(null)
    setFalloDeExplicacion(null)
  }, [currentQuestion, cortarLecturaDeExplicacion])

  const handleStartEditQuestion = useCallback(() => {
    if (!isPreviewMode || currentQuestion.type !== 'multiple_choice') return
    setQuestionDraft(currentQuestion.question)
    setOptionsDraft([...currentQuestion.options])
    setCorrectAnswerDraft(currentQuestion.correctAnswer)
    setExplanationDraft(currentQuestion.explanation ?? '')
    resetAnswerState()
    setIsEditingQuestion(true)
  }, [isPreviewMode, currentQuestion, resetAnswerState])

  const handleSaveEditedQuestion = useCallback(() => {
    if (!isPreviewMode || currentQuestion.type !== 'multiple_choice') return

    const nextQuestions = questions.map((question, index) => (
      index === currentIndex && question.type === 'multiple_choice'
        ? {
            ...question,
            question: questionDraft,
            options: [...optionsDraft],
            correctAnswer: correctAnswerDraft,
            explanation: explanationDraft,
          }
        : question
    ))

    updateQuestions(nextQuestions)
    resetAnswerState()
    setIsEditingQuestion(false)
  }, [
    isPreviewMode, currentQuestion, questions, currentIndex, questionDraft,
    optionsDraft, correctAnswerDraft, explanationDraft, updateQuestions, resetAnswerState,
  ])

  const handleCancelEditQuestion = useCallback(() => {
    requestOrRunAction('cancel-edit', () => setIsEditingQuestion(false))
  }, [requestOrRunAction])

  const handleAnswerChange = useCallback((selection: AnswerSelection) => {
    // EQC7.1: la que se está corrigiendo ya se mandó; cambiarla mostraría como «tu respuesta» otra que no es.
    if (isGradingShortAnswer) return
    if (isEditingQuestion) return
    if (answerState.submitted) return
    setAnswerState(prev => ({ ...prev, selection }))
  }, [answerState.submitted, isEditingQuestion, isGradingShortAnswer])

  /**
   * Builds the typed Answer that gets persisted/recapped, given the current
   * question + selection.
   *
   * `gradingStatus` sólo lo manda `short_answer` cuando la corrección no pudo
   * correr. En ese caso `isCorrect` va en `false` porque el tipo lo exige, pero
   * el que manda es `gradingStatus` — ver el comentario en `BaseAnswer`.
   */
  const buildAnswer = useCallback((
    question: Question,
    selection: AnswerSelection,
    isCorrect: boolean,
    gradingStatus?: 'graded' | 'ungraded',
  ): Answer => construirRespuesta(question, selection, isCorrect, gradingStatus), [])

  /**
   * Corrección de una respuesta corta, en dos etapas.
   *
   * **Etapa 1, determinista y local.** Si `gradeShortAnswerLocally` resuelve, se
   * termina acá: no se llama a Gemini. Es lo que hace que un "13" idéntico al
   * esperado se corrija bien aunque la API esté caída — el escenario exacto del
   * 2026-08-10, donde el endpoint falló ~224 veces y 15 respuestas correctas
   * quedaron marcadas mal. Como efecto secundario, cada resolución local es una
   * fila menos en `ai_usage_log` y una llamada menos facturada.
   *
   * **Etapa 2, la IA.** Sólo para lo que el determinista no puede afirmar. Y
   * acá está el otro arreglo: un 500 **no lanza** —`fetch` sólo rechaza por
   * fallo de red— así que sin mirar `response.ok` la respuesta de error entraba
   * por el camino feliz, `data.isCorrect` daba `undefined`, `Boolean(undefined)`
   * daba `false` y el alumno quedaba con una respuesta marcada incorrecta y sin
   * un solo aviso de que nadie la había corregido.
   *
   * Lo que no se pudo corregir queda `ungraded`: ni acierto ni error.
   */
  const gradeShortAnswer = useCallback(async (
    question: ShortAnswerQuestion,
    selection: Extract<AnswerSelection, { type: 'short_answer' }>,
  ) => {
    const markUngraded = (mensaje: string, sinSesion = false) => {
      setShortAnswerFeedback(mensaje)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect: null }))
      answerQuestion({ ...buildAnswer(question, selection, false, 'ungraded'), ...(sinSesion ? { sinSesion: selection } : {}) })
    }

    // ─── Etapa 1: determinista ───────────────────────────────────────────────
    const local = gradeShortAnswerLocally(selection.value, question.acceptedAnswers, question.question)
    if (local.resolved) {
      setShortAnswerFeedback(devolucionLocal(local.via))
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect: local.isCorrect }))
      answerQuestion(buildAnswer(question, selection, local.isCorrect))
      return
    }

    // ─── Etapa 2: IA ─────────────────────────────────────────────────────────
    setIsGradingShortAnswer(true)
    try {
      const response = await fetch('/api/quiz/grade-short-answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.question,
          acceptedAnswers: question.acceptedAnswers,
          studentAnswer: selection.value,
          // Sin la materia, el modelo corrige como «la materia»: pierde la mirada propia de la asignatura.
          materia: config?.subjectName,
          nivel: config?.nivel,
          grado: config?.grado,
        }),
      })

      // Los mensajes dicen sólo la CAUSA: la consecuencia ("no cuenta como
      // error") la agrega el panel, para no repetirla dos veces en pantalla.
      if (!response.ok) {
        // Si fue un corte del guard (límite, presupuesto de invitados), su
        // mensaje dice qué pasó y cómo seguir; el genérico no.
        const vencida = await esRespuestaDeSesionVencida(response)
        markUngraded(vencida ? SESION_VENCIDA.respuestaAnotada : ((await aiCutoffMessage(response)) ?? ERRORES.corregir), vencida)
        return
      }

      const data = await response.json()

      // Un 200 con un cuerpo que no trae un booleano es tan poco una
      // corrección como un 500. Se exige el tipo en vez de coercionar.
      if (typeof data?.isCorrect !== 'boolean') {
        markUngraded(ERRORES.corregir)
        return
      }

      setShortAnswerFeedback(typeof data.feedback === 'string' ? data.feedback : null)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect: data.isCorrect }))
      // EQE2.1: la que la IA da por parcial suma la mitad.
      answerQuestion({ ...buildAnswer(question, selection, data.isCorrect), ...(data.category === 'Parcial' ? { puntaje: PUNTAJE_PARCIAL } : {}) })
    } catch {
      markUngraded(ERRORES.corregirSinConexion)
    } finally {
      setIsGradingShortAnswer(false)
    }
  }, [answerQuestion, buildAnswer, config])

  /** J5, `al_final`: la respuesta ya quedó guardada; se pasa a la siguiente sin mostrar nada. */
  const avanzarSinDevolucion = useCallback(() => {
    if (!alFinal || esperandoLaSiguiente) return
    if (isLastQuestion) {
      finishQuiz()
      setActiveView('results')
    } else {
      nextQuestion()
    }
  }, [alFinal, esperandoLaSiguiente, isLastQuestion, finishQuiz, nextQuestion, setActiveView])

  /**
   * AL0 · Corrección de una tarea en el servidor. El navegador no tiene la
   * respuesta correcta: manda lo que eligió y recibe, después, si acertó y la
   * pregunta completa (con la respuesta y la explicación) para mostrarla.
   *
   * Sin devolución (`al_final`) y en el ensayo no hay nada que preguntar ahora:
   * se guarda lo elegido y save-result corrige el intento entero.
   */
  const corregirEnElServidor = useCallback(async (selection: AnswerSelection) => {
    if (!respuestaLista(selection)) return
    const pregunta = preguntaDelAlumno
    // AO1: lo que respondió, para el seguimiento en vivo del docente (se manda y se olvida).
    enviarLatido(config?.assignmentId, pregunta.id, 'responde', selection, config?.duenio)
    const conSeleccion = (answer: Answer, veredicto?: string): Answer => ({
      ...answer,
      seleccionServidor: selection,
      ...(veredicto ? { veredicto } : {}),
    })

    if (alFinal || pregunta.type === 'essay') {
      setAnswerState(prev => ({ ...prev, selection, submitted: true, isCorrect: null }))
      answerQuestion(conSeleccion(buildAnswer(pregunta, selection, false, 'ungraded')))
      avanzarSinDevolucion()
      return
    }

    const sinCalificar = (mensaje: string, sinSesion = false) => {
      setShortAnswerFeedback(mensaje)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect: null }))
      answerQuestion({ ...conSeleccion(buildAnswer(pregunta, selection, false, 'ungraded')), ...(sinSesion ? { sinSesion: selection } : {}) })
    }

    setIsGradingShortAnswer(true)
    try {
      const response = await fetch(`/api/student/assignments/${config?.assignmentId}/corregir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // EQC6.1 · `duenio`: de quién es este cuestionario, para que no se fije en el intento de quien entró después.
        body: JSON.stringify({ questionId: pregunta.id, seleccion: selection, nivel: config?.nivel, grado: config?.grado, duenio: config?.duenio ?? viewerIdConocido() ?? undefined }),
      })
      if (!response.ok) {
        const otra = response.status === 409 ? await response.clone().json().catch(() => null) : null
        // EQC7.3: no hay nada que reintentar ni que entregar desde esta pantalla.
        if (otra?.codigo === CODIGO_DE_OTRA_CUENTA) return alSerOtraPersona()
        const vencida = await esRespuestaDeSesionVencida(response)
        sinCalificar(vencida ? SESION_VENCIDA.respuestaAnotada : ((await aiCutoffMessage(response)) ?? ERRORES.corregir), vencida)
        return
      }
      const data = await response.json()
      const completa = data?.pregunta as Question | undefined
      if (!completa || typeof data?.isCorrect !== 'boolean') {
        sinCalificar(ERRORES.corregir)
        return
      }
      // El servidor fija la primera selección de cada pregunta: si ya había una
      // (otra pestaña, un intento abandonado), vale esa, no la de ahora.
      const efectiva = (data.seleccionFijada && typeof data.seleccionFijada === 'object' ? data.seleccionFijada : selection) as AnswerSelection
      // Con la pregunta completa, el orden de los elementos es el de la base.
      const enLaCompleta = seleccionAlEspacioCompleto(pregunta, completa, efectiva)
      setValeLaPrimera(JSON.stringify((efectiva as { value?: unknown }).value) !== JSON.stringify((selection as { value?: unknown }).value))
      setRevelada(completa)
      setShortAnswerFeedback(typeof data.feedback === 'string' ? data.feedback : null)
      setAnswerState({ selection: enLaCompleta, submitted: true, isCorrect: data.isCorrect })
      const corregida = conSeleccion(buildAnswer(completa, enLaCompleta, data.isCorrect), typeof data.veredicto === 'string' ? data.veredicto : undefined)
      answerQuestion({ ...corregida, ...(typeof data.puntaje === 'number' ? { puntaje: data.puntaje } : {}), seleccionServidor: efectiva })
    } catch {
      sinCalificar(ERRORES.corregirSinConexion)
    } finally {
      setIsGradingShortAnswer(false)
    }
  }, [alFinal, alSerOtraPersona, answerQuestion, avanzarSinDevolucion, buildAnswer, config, preguntaDelAlumno])

  /** Reintento manual de la corrección, desde el aviso de "sin calificar". */
  const retryShortAnswerGrading = useCallback(async () => {
    if (enServidor) {
      setAnswerState(prev => ({ ...prev, submitted: false, isCorrect: null }))
      setShortAnswerFeedback(null)
      await corregirEnElServidor(answerState.selection)
      return
    }
    if (currentQuestion.type !== 'short_answer') return
    const selection = answerState.selection
    if (selection.type !== 'short_answer') return

    // Volver a "sin enviar" para que el reintento pase por el mismo camino y
    // pueda terminar en cualquiera de los tres estados, no sólo en el actual.
    setAnswerState(prev => ({ ...prev, submitted: false, isCorrect: null }))
    setShortAnswerFeedback(null)
    await gradeShortAnswer(currentQuestion, selection)
  }, [currentQuestion, answerState.selection, gradeShortAnswer, enServidor, corregirEnElServidor])

  const handleSubmit = useCallback(async () => {
    if (isEditingQuestion) return
    // CC1: sin devolución, responder es pasar a la siguiente; si todavía no llegó, se espera antes de contestar.
    if (alFinal && esperandoLaSiguiente) return
    const selection = answerState.selection
    if (enServidor) {
      await corregirEnElServidor(selection)
      return
    }

    if (currentQuestion.type === 'multiple_choice' && selection.type === 'multiple_choice') {
      if (selection.value === null) return
      const isCorrect = isCorrectMultipleChoice(currentQuestion, selection.value)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    if (currentQuestion.type === 'true_false' && selection.type === 'true_false') {
      if (selection.value === null) return
      const isCorrect = isCorrectTrueFalse(currentQuestion, selection.value)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    if (currentQuestion.type === 'numeric' && selection.type === 'numeric') {
      if (selection.value === null) return
      const isCorrect = isCorrectNumeric(currentQuestion, selection.value, selection.texto)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    // F2: varias correctas, todo o nada.
    if (currentQuestion.type === 'multiple_response' && selection.type === 'multiple_response') {
      if (selection.value.length === 0) return
      const isCorrect = corregirVariasCorrectas(currentQuestion.correctAnswers, selection.value)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    // F3: emparejamiento, todo o nada.
    if (currentQuestion.type === 'matching' && selection.type === 'matching') {
      if (selection.value.some((v) => v === null)) return
      const isCorrect = corregirEmparejamiento(currentQuestion.pairs, selection.value)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    // F7: la calculada, con tolerancia relativa.
    if (currentQuestion.type === 'calculated' && selection.type === 'calculated') {
      if (selection.value === null) return
      const isCorrect = corregirCalculada(currentQuestion.correctAnswer, currentQuestion.tolerance, selection.value)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    // F6: la palabra faltante, como una opción múltiple.
    if (currentQuestion.type === 'missing_word' && selection.type === 'missing_word') {
      if (selection.value === null) return
      const isCorrect = selection.value === currentQuestion.correctAnswer
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    // F5: huecos, todo o nada.
    if ((currentQuestion.type === 'gapselect' || currentQuestion.type === 'ddwtos') && (selection.type === 'gapselect' || selection.type === 'ddwtos')) {
      if (selection.value.some((v) => v === null)) return
      const isCorrect = corregirHuecos(selection.value, cantidadDeHuecos(currentQuestion.text))
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    // F4: ordenamiento, el orden exacto.
    if (currentQuestion.type === 'ordering' && selection.type === 'ordering') {
      const isCorrect = corregirOrden(selection.value)
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect }))
      answerQuestion(buildAnswer(currentQuestion, selection, isCorrect))
      avanzarSinDevolucion()
      return
    }

    if (currentQuestion.type === 'short_answer' && selection.type === 'short_answer') {
      if (selection.value.trim().length === 0) return
      await gradeShortAnswer(currentQuestion, selection)
      avanzarSinDevolucion()
      return
    }

    // W5: el ensayo queda "En corrección": lo corrige el docente.
    if (currentQuestion.type === 'essay' && selection.type === 'essay') {
      if (selection.value.trim().length === 0) return
      setAnswerState(prev => ({ ...prev, submitted: true, isCorrect: null }))
      answerQuestion(buildAnswer(currentQuestion, selection, false, 'ungraded'))
      avanzarSinDevolucion()
    }
  }, [answerState.selection, currentQuestion, answerQuestion, isEditingQuestion, buildAnswer, gradeShortAnswer, avanzarSinDevolucion, enServidor, corregirEnElServidor, alFinal, esperandoLaSiguiente])

  const handleNext = useCallback(() => {
    if (esperandoLaSiguiente) return
    if (isPreviewMode) {
      requestOrRunAction('next', () => {
        setIsEditingQuestion(false)
        if (!isLastQuestion) {
          nextQuestion()
        }
      })
      return
    }

    cortarLecturaDeExplicacion()
    setDetailedExplanation(null)
    setShowExplanationModal(false)

    if (isLastQuestion) {
      finishQuiz()
      setActiveView('results')
    } else {
      nextQuestion()
      // answerState resets via the useEffect keyed on currentIndex once the store updates.
    }
  }, [esperandoLaSiguiente, isPreviewMode, isLastQuestion, finishQuiz, nextQuestion, requestOrRunAction, setActiveView, cortarLecturaDeExplicacion])

  const handlePrevious = useCallback(() => {
    if (!isPreviewMode || isFirstQuestion) return
    requestOrRunAction('prev', () => {
      setIsEditingQuestion(false)
      previousQuestion()
    })
  }, [isPreviewMode, isFirstQuestion, previousQuestion, requestOrRunAction])

  const [modalInitialMode, setModalInitialMode] = useState<'explain' | 'revancha'>('explain')

  // Revancha and "Explicar mi error" both need a fully-formed Answer to recap —
  // short_answer is excluded from both in this phase (gated at render time).
  const currentAnswer = answerState.submitted
    ? buildAnswer(currentQuestion, answerState.selection, answerState.isCorrect ?? false)
    : null

  // BX4: el aviso de «qué falta» del botón deshabilitado (id propio por cuestionario).
  const idFaltaRespuesta = useId()
  const idEsperaDeLaSiguiente = useId()
  // CC1: «Ya podés seguir»: la región ya había dicho «Armando la siguiente…» y la pregunta llegó. (Estado propio ajustado durante el dibujo.)
  const [vioLaEspera, setVioLaEspera] = useState(false)
  if (mostrarLaEspera && !vioLaEspera) setVioLaEspera(true)
  const yaPodesSeguir = vioLaEspera && !esperandoLaSiguiente
  // CD5: un solo criterio de «pedidas» con el resultado: lo que guardó el store, y solo en «Me preparo solo» (una tarea de /aula no lo muestra).
  const pedidas = config?.autodidacta ? (currentQuiz.pedidas ?? 0) : 0
  const avisoDePreguntasQueFaltan =
    isPreviewMode || questions.length < totalDeLaTarea || !(currentQuiz.vinoPorStream || currentQuiz.retomadoDe)
      ? null
      : currentQuiz.retomadoDe
        ? ESPERANDO.seGuardaronDeTotal(questions.length, currentQuiz.retomadoDe)
        : pedidas > questions.length
          ? ESPERANDO.llegaronDeTotal(questions.length, pedidas)
          : null

  // CD5: al responder, si la explicación queda tapada por la barra de acción, se baja lo justo para verla (sin animar con movimiento reducido).
  const sinMovimiento = useReducedMotion()
  // Solo en «Me preparo solo»: el docente, /aula y la vista previa quedan como estaban.
  const explicacionVisible = answerState.submitted && Boolean(config?.autodidacta) && !isPreviewMode
  useEffect(() => {
    if (!explicacionVisible) return
    let cancelado = false
    let cuadro = 0
    let intentos = 0
    // CD8: se espera a que la explicación esté montada; con `scroll-margin-bottom` igual al alto de la barra, «nearest» la deja sobre la barra.
    const mostrar = () => {
      if (cancelado) return
      const caja = document.querySelector<HTMLElement>('[data-retroalimentacion]')
      const barra = document.querySelector<HTMLElement>('[data-quiz-action-bar]')
      if (!caja || !barra) {
        if (intentos++ < 20 && typeof requestAnimationFrame === 'function') cuadro = requestAnimationFrame(mostrar)
        return
      }
      const alto = Math.ceil(barra.getBoundingClientRect().height)
      caja.style.scrollMarginBottom = `${alto + 16}px`
      // COM9b: si para ver la explicación entera hay que bajar tanto que el enunciado sale por arriba (bajo el encabezado fijo), gana el
      // enunciado: se alinea al inicio y la explicación se sigue con el scroll. Con las dos a la vista, como siempre.
      const enunciado = document.querySelector<HTMLElement>('[data-enunciado]')
      const encabezado = document.querySelector<HTMLElement>('[data-quiz-header]')
      if (enunciado) {
        const bajar = Math.max(0, caja.getBoundingClientRect().bottom - (barra.getBoundingClientRect().top - 16))
        const techo = encabezado?.getBoundingClientRect().bottom ?? 0
        if (bajar > 0 && enunciado.getBoundingClientRect().top - bajar < techo) {
          enunciado.style.scrollMarginTop = `${Math.ceil(techo) + 16}px`
          enunciado.scrollIntoView({ block: 'start', behavior: sinMovimiento ? 'auto' : 'smooth' })
          return
        }
      }
      caja.scrollIntoView({ block: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
    }
    mostrar()
    return () => {
      cancelado = true
      if (cuadro && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(cuadro)
    }
  }, [explicacionVisible, currentIndex, sinMovimiento])

  // L63: en práctica y en tareas, si la devolución quedó debajo de la barra, la barra ofrece bajar hasta ella (no cambia COM9b).
  // La tarjeta tiene qué leer: la explicación o, en una corta que no salió bien, la devolución de la IA (la de «Correcto» no la muestra).
  const hayQueLeer =
    Boolean(currentQuestion?.explanation?.trim()) || (currentQuestion?.type === 'short_answer' && answerState.isCorrect !== true && Boolean(shortAnswerFeedback?.trim()))
  const { tapada: explicacionTapada, bloque: bloqueDeLaExplicacion, bajar: bajarALaExplicacion } = useExplicacionBajoLaBarra(
    answerState.submitted && !isPreviewMode && hayQueLeer,
    currentIndex,
    String(answerState.isCorrect),
    sinMovimiento,
  )

  // EQC7.1: si la corrección no pudo correr, «Reintentar la corrección» queda a la vista (a 390 px nacía debajo de la barra).
  const botonDeReintento = useRef<HTMLButtonElement>(null)
  const quedoSinCorregir = answerState.submitted && answerState.isCorrect === null && !alFinal && !isPreviewMode
  useEffect(() => {
    const boton = botonDeReintento.current
    if (!quedoSinCorregir || !boton) return
    const barra = document.querySelector<HTMLElement>('[data-quiz-action-bar]')
    boton.style.scrollMarginBottom = `${Math.ceil(barra?.getBoundingClientRect().height ?? 0) + 16}px`
    boton.scrollIntoView?.({ block: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [quedoSinCorregir, sinMovimiento])

  const handleExplainError = useCallback(async () => {
    // Mientras carga, el botón sigue enfocable: no vuelve a pedir.
    if (isLoadingExplanation) return
    if (!currentAnswer || currentQuestion.type === 'short_answer' || currentQuestion.type === 'essay') return
    setModalInitialMode('explain')

    if (detailedExplanation) {
      setShowExplanationModal(true)
      return
    }

    setFalloDeExplicacion(null)
    cerroLaExplicacion.current = false
    setIsLoadingExplanation(true)
    lecturaDeExplicacion.current?.abort()
    const lectura = new AbortController()
    lecturaDeExplicacion.current = lectura

    try {
      const response = await fetch('/api/explain-error', {
        signal: lectura.signal,
        method: 'POST',
        // `Accept: text/plain` pide la devolución en streaming; los cortes y errores siguen viniendo en JSON.
        headers: { 'Content-Type': 'application/json', Accept: 'text/plain, application/json;q=0.5' },
        body: JSON.stringify({
          question: currentQuestion.question,
          questionType: currentQuestion.type,
          selectedText: answerRecapLine(currentAnswer, 'selected'),
          correctText: answerRecapLine(currentAnswer, 'correct'),
          topic: currentQuestion.topicName,
          subject: config?.subjectName,
          pedagogyContext: config?.pedagogyContext,
          nivel: config?.nivel,
          grado: config?.grado,
        })
      })

      // Sin esto, un 429/503 abría el modal con `data.explanation` indefinido:
      // en blanco, sin decir que hubo un corte ni qué hacer.
      const cutoff = await aiCutoffMessage(response)
      if (cutoff) {
        setFalloDeExplicacion({ mensaje: cutoff, reintentable: false })
        setShowExplanationModal(true)
        return
      }
      // La franja queda tapada por el cuestionario: se dice acá.
      if (await esRespuestaDeSesionVencida(response)) {
        setFalloDeExplicacion({ mensaje: SESION_VENCIDA.titulo, reintentable: false })
        setShowExplanationModal(true)
        return
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      let data: { explanation: string; misconceptionType?: string; tipText?: string }
      if ((response.headers.get('content-type') ?? '').includes('text/plain')) {
        // AM2: el modal se abre con el primer pedazo y el texto se pinta a medida que llega.
        let abierto = false
        const texto = await leerTextoEnVivo(response, (acumulado) => {
          if (!acumulado || lectura.signal.aborted) return
          setDetailedExplanation(acumulado)
          if (!abierto) {
            abierto = true
            setExplanationStreaming('escribiendo')
            setShowExplanationModal(true)
          }
        })
        if (lectura.signal.aborted) return
        if (!texto.trim()) throw new Error('Devolución vacía')
        setExplanationStreaming('terminado')
        data = { explanation: texto, ...datosDeLaDevolucion(texto) }
      } else {
        data = await response.json()
        if (!data.explanation?.trim()) throw new Error('Devolución vacía')
        setExplanationStreaming(null)
        setDetailedExplanation(data.explanation)
        setShowExplanationModal(true)
      }

      // Auto-save tip to student's tips chest / misconceptions.
      // Never from the teacher preview — it would file the tip under the
      // teacher's own account as if they had got the question wrong.
      // AK: un diagnóstico (devolución al final) no deja apuntes en «a reforzar».
      if (!isPreviewMode && !alFinal && data.tipText && config?.subjectName && currentQuestion.topicName) {
        fetch('/api/user/tips', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: config.subjectName,
            topicId: currentQuestion.topic,
            topicName: currentQuestion.topicName,
            misconceptionType: data.misconceptionType || VE.errorSinTipo,
            tip: data.tipText,
            // EQC6.6: si ahora está otra persona, el servidor no lo anota (409) y acá no cambia nada.
            duenio: config.duenio ?? viewerIdConocido() ?? undefined,
          }),
        }).catch((err) => console.warn('Could not auto-save tip:', err))
      }
    } catch {
      // Cortada a propósito (cambió la pregunta): no es un error ni hay nada que mostrar.
      if (lectura.signal.aborted) return
      setExplanationStreaming(null)
      // Lo que haya llegado a medias no queda como explicación: el próximo pedido la trae entera.
      setDetailedExplanation(null)
      setFalloDeExplicacion({ mensaje: VE.noSeCargo, reintentable: true })
      if (!cerroLaExplicacion.current) setShowExplanationModal(true)
    } finally {
      if (!lectura.signal.aborted) setIsLoadingExplanation(false)
    }
  }, [currentQuestion, currentAnswer, config, detailedExplanation, isLoadingExplanation, isPreviewMode, alFinal])

  const handleExit = useCallback(() => {
    if (isPreviewMode) {
      requestOrRunAction('exit', () => {
        setIsEditingQuestion(false)
        setActiveView('dashboard')
      })
      return
    }

    // L2: el Dialog del sistema, no el confirm() nativo.
    salidaAbiertaConFoco.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body && document.activeElement !== preguntaRef.current
    setConfirmandoSalida(true)
  }, [isPreviewMode, requestOrRunAction, setActiveView])

  // EQC5.1: «atrás» pregunta lo mismo que la X. Mientras se guarda (`al_final`) no hay dónde preguntarlo: no hace nada.
  useAtras(handleExit, !(alFinal && answerState.submitted))

  // EQC1.4: el diálogo de salida dice lo que de verdad pasa con lo respondido.
  const conCuenta = useSession().status === 'authenticated'
  const viewerIdDeAhora = useViewerId()
  // EQD6.2 · Con la sesión vencida, reintentar no puede andar: hay que volver a entrar, y solo si lo respondido queda acá.
  const sesionVencida = answerState.submitted && answerState.isCorrect === null && shortAnswerFeedback === SESION_VENCIDA.respuestaAnotada
  const quedaGuardado = useQuedaGuardado(confirmandoSalida || sesionVencida)
  const duenioDeEsto = config?.duenio ?? viewerIdDeAhora
  const esDeInvitado = !conCuenta && (!duenioDeEsto || duenioDeEsto.startsWith('guest_'))
  // EQD6.2: con «Volver a entrar» a la vista, esa es la acción principal.
  const volverOfrecido = sesionVencida && quedaGuardado && !esDeInvitado
  // La práctica a medias solo se ofrece en /practicar: ahí se vuelve.
  const volverAEntrar = () => window.location.assign(destinoParaVolverAEntrar(idDeBorrador(config) === 'practica' ? '/practicar' : window.location.pathname + window.location.search))
  // Con la corrección en camino, la respuesta todavía no está en `answers`, y en una tarea el servidor ya la está fijando.
  const detalleDeLaSalida = isGradingShortAnswer
    ? [ATAJOS.salir.corrigiendo, ...(enServidor && !alFinal ? [ATAJOS.salir.valeLaPrimera] : [])].join(' ')
    : currentQuiz.answers.length === 0
      ? ATAJOS.salir.sinRespuestas
      : [quedaGuardado ? ATAJOS.salir.quedaGuardado : ATAJOS.salir.detalle, ...(valeLaPrimeraRespuesta(config, currentQuiz.answers) ? [ATAJOS.salir.valeLaPrimera] : [])].join(' ')

  // L2: atajos de teclado, sólo en escritorio (puntero fino, 768 px o más).
  const esEscritorio = useEsEscritorio()
  useAtajosDeCuestionario({
    activo: esEscritorio,
    estado: {
      tipoDePregunta: tipoParaAtajos(currentQuestion.type),
      cantidadDeOpciones: currentQuestion.type === 'multiple_choice' ? currentQuestion.options.length : 2,
      hayRespuesta: isAnswerReady && !isGradingShortAnswer,
      enviada: answerState.submitted,
      // Editar la pregunta (vista previa) o cualquier diálogo: sin atajos.
      dialogoAbierto: confirmandoSalida || showUnsavedDialog || showExplanationModal || isEditingQuestion,
      puedeIrAtras: isPreviewMode && !isFirstQuestion,
      puedeIrAdelante: true,
    },
    acciones: {
      elegir: (accion) => {
        if (accion.tipo === 'elegir') handleAnswerChange({ type: 'multiple_choice', value: accion.indice })
      },
      verdaderoFalso: (accion) => {
        if (accion.tipo === 'verdaderoFalso') handleAnswerChange({ type: 'true_false', value: accion.valor })
      },
      // J5: con `al_final`, confirmar guarda y pasa sin mostrar si estuvo bien.
      confirmar: () => void handleSubmit(),
      siguiente: () => handleNext(),
      anterior: () => handlePrevious(),
      ayuda: () => setAyudaAbierta((abierta) => !abierta),
      salir: () => handleExit(),
    },
  })

  // J5: con la respuesta ya enviada no se dibuja la pregunta corregida (ni
  // colores, ni explicación) mientras se pasa a la siguiente.
  if (alFinal && answerState.submitted) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" role="status">
        <Cargando className="w-6 h-6" />
        <span className="sr-only">{DIAGNOSTICO.alumno.guardando}</span>
      </div>
    )
  }

  return (
    <div className="min-h-screen relative flex flex-col bg-superficie-base">

      {/* Teacher Preview Banner */}
      {isPreviewMode && (
        <div className="bg-flojo/15 border-b border-flojo/30 text-texto px-4 py-2.5 poca-altura:py-1 flex items-center justify-between gap-3 nota sm:text-sm font-semibold z-30">
          <div className="flex items-center gap-2 min-w-0">
            <Eye className="w-4 h-4 text-flojo dark:text-flojo shrink-0" />
            <span className="break-words">{ME.vistaPrevia}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExit}
            className="min-h-11 px-3 rounded-lg border-flojo/40 bg-flojo/20 hover:bg-flojo/30 text-texto text-xs font-bold shrink-0"
          >
            {ME.volverAlEditorTitulo}
          </Button>
        </div>
      )}

      {/* Header with Progress */}
      <header data-quiz-header="" className="sticky top-0 z-20 bg-superficie-tarjeta border-b-2 border-borde">
        <div className="px-4 py-3 poca-altura:py-1 flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleExit}
            aria-label={CUESTIONARIO_ACCESIBLE.salir}
            className="min-h-11 min-w-11 shrink-0 rounded-lg hover:bg-flojo/10 hover:text-flojo"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </Button>
          <div className="flex-1">
            {/* O17: la barra de avance y el botón de salir no tenían nombre accesible. */}
            <Progress
              value={progress}
              aria-label={CUESTIONARIO_ACCESIBLE.avance}
              className="h-3 bg-superficie-base [&>div]:bg-[var(--algebra)]"
            />
          </div>
          {segundosRestantes !== null && (
            <div
              role="timer"
              aria-label={SIMULACRO.tiempoRestante(formatearTiempo(segundosRestantes))}
              className={`shrink-0 rounded-full border px-3 py-1 cuerpo-s font-bold tabular-nums ${segundosRestantes <= 60 ? 'border-flojo bg-flojo-fondo text-flojo' : 'border-borde bg-superficie-suave text-texto'}`}
            >
              {formatearTiempo(segundosRestantes)}
            </div>
          )}
          {/* P8: en oscuro, el azul sobre su tinte no llegaba a 4,5:1 (axe). Texto del sistema. */}
          <div className="shrink-0 rounded-full border border-borde bg-superficie-suave px-3 py-1 cuerpo-s font-bold text-texto">
            {currentIndex + 1}/{totalDeLaTarea}
          </div>
          {/* COM9f: el reporte alcanzable con lector de pantalla (el flotante queda fuera del diálogo modal). */}
          <ReportarDesdeElCuestionario />
        </div>
        <div className="px-4 pb-3 poca-altura:pb-1">
          <span title={nombreDeTemaParaAlumno(currentQuestion.topicName)} className="nota font-semibold text-texto-suave tracking-wider">
            {isPreviewMode
              ? BC.previsualizacion(temaCortoParaAlumno(currentQuestion.topicName))
              : alFinal
                ? `${config?.limiteMinutos ? SIMULACRO.etiqueta : DIAGNOSTICO.alumno.etiqueta} - ${temaCortoParaAlumno(currentQuestion.topicName)}`
                : temaCortoParaAlumno(currentQuestion.topicName)}
          </span>
        </div>
      </header>

      {/* Question Content */}
      {/* QuizOverlay se monta como hermano del caparazón (que queda inert): este <main> es el landmark del cuestionario. El padding inferior reserva la barra de acción (su alto medido, o
          7rem mientras no se midió) con 1rem de aire y el safe-area: si no, la última opción de la pregunta termina abajo de la barra
          cuando el contenido llega al final del scroll. */}
      {/* LS72: `focus:outline-none` es seguro porque el foco es programático (al seguir respondiendo) y el contenedor no es interactivo: nadie "está" en él con el teclado. */}
      <main ref={preguntaRef} tabIndex={-1} className="flex-1 focus:outline-none px-4 py-6 poca-altura:py-3 pb-[max(7rem,calc(var(--alto-barra-de-accion,0px)_+_1rem_+_env(safe-area-inset-bottom)))] overflow-y-auto">
        {/* COM9b: con ancho máximo y centrado: a 1280 px el contenido medía la ventana entera. */}
        <div className="mx-auto w-full max-w-2xl space-y-5 poca-altura:space-y-3">
          {/* DD1: el h1 del cuestionario, solo para lector de pantalla (la capa fija deja inert la página con el h1 de la materia). Es el primer hijo y sale del flujo: no cambia nada de lo que se ve. */}
          <h1 className="sr-only">{config?.subjectName || TITULOS.practicar}</h1>
          {/* LS124b: región viva siempre montada y PRIMER hijo (fuera del flujo, no cambia el espaciado del space-y): el aviso de «vale tu primera respuesta» entra en ella. */}
          <Anuncio texto={answerState.submitted && valeLaPrimera ? CORRECCION_FIJADA.valeLaPrimera : null} />
          {/* LS388: el veredicto, en una región viva siempre montada. Cambia una sola vez por verificación (el motor se monta de nuevo en
              cada pregunta, así que al pasar de pregunta arranca vacío). Con la devolución al final no se dice nada: no hay veredicto. */}
          <Anuncio data-veredicto="" texto={veredictoAnunciado} />
          {tareaCambiada && <AvisoQueLlega aviso={CUESTIONARIO_EMPEZADO.tareaCambiada} />}
          {sumadas && <AvisoQueLlega aviso={OTRA_PESTANA.sumadas} />}
          {/* Question */}
          <Card data-enunciado="" className="p-6 poca-altura:p-4 border-2 border-borde bg-superficie-tarjeta">
            <div className="space-y-4">
              {isPreviewMode && currentQuestion.type === 'multiple_choice' && (
                <div className="flex flex-wrap gap-2">
                  {!isEditingQuestion ? (
                    <Button type="button" variant="outline" onClick={handleStartEditQuestion}>
                      {ME.editarPregunta}
                    </Button>
                  ) : (
                    <>
                      <Button type="button" onClick={handleSaveEditedQuestion}>{ME.guardar}</Button>
                      <Button type="button" variant="outline" onClick={handleCancelEditQuestion}>{ME.salirSinGuardar}</Button>
                    </>
                  )}
                </div>
              )}

              {!isEditingQuestion ? (
                <>
                  <h2 className="text-xl font-bold text-texto leading-relaxed">
                    <LaTeXRenderer content={currentQuestion.question} />
                  </h2>
                  {/* X3: el gráfico de la función, si la pregunta lo trae. */}
                  {currentQuestion.grafico && <GraficoFuncion grafico={currentQuestion.grafico} className="mx-auto mt-4 [@media(max-height:860px)]:max-w-[max(16rem,40dvh)]" />}
                </>
              ) : (
                <div className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="nota font-semibold text-texto-suave">{ME.preguntaEnunciado}</span>
                    <textarea autoComplete="off"
                      className="w-full min-h-28 border rounded-lg p-3 bg-superficie-tarjeta cuerpo-s"
                      value={questionDraft}
                      onChange={(event) => setQuestionDraft(event.target.value)}
                    />
                  </label>
                  <p className="nota text-texto-suave">
                    {ME.editaOpciones}
                  </p>
                  <label className="block space-y-1.5">
                    <span className="nota font-semibold text-texto-suave">{ME.explicacion}</span>
                    <textarea autoComplete="off"
                      className="w-full min-h-20 border rounded-lg p-3 bg-superficie-tarjeta cuerpo-s"
                      value={explanationDraft}
                      onChange={(event) => setExplanationDraft(event.target.value)}
                      placeholder={ME.explicacionEjemplo}
                    />
                  </label>
                </div>
              )}
            </div>
          </Card>

          {/* X1: la pista antes de responder, sólo en la práctica. */}
          {!isEditingQuestion && (
            <QuizPista
              question={currentQuestion}
              contexto={config}
              respondida={answerState.submitted}
              nivel={config?.nivel}
              grado={config?.grado}
              materia={config?.subjectName}
              alSerOtraPersona={alSerOtraPersona}
            />
          )}

          {/* Answer input */}
          <div ref={respuestaRef}>
          <AnswerInput
            correccionAparte
            materia={config?.subjectName}
            question={currentQuestion}
            selection={answerState.selection}
            submitted={answerState.submitted}
            onChange={handleAnswerChange}
            isCorrect={answerState.submitted ? answerState.isCorrect : undefined}
            editing={isEditingQuestion && currentQuestion.type === 'multiple_choice'}
            editedOptions={optionsDraft}
            editedCorrectAnswer={correctAnswerDraft}
            onEditCorrectAnswer={setCorrectAnswerDraft}
            onEditOption={(index, value) => {
              setOptionsDraft((prev) => {
                const next = [...prev]
                next[index] = value
                return next
              })
            }}
          />
          </div>

          {/* L2: la pista de atajos (ocultable) y la ayuda que abre `?`, sólo en escritorio. */}
          {esEscritorio && !answerState.submitted && !isEditingQuestion &&
            (currentQuestion.type === 'multiple_choice' || currentQuestion.type === 'true_false') && <PistaDeAtajos />}
          {esEscritorio && ayudaAbierta && <AyudaDeAtajos alCerrar={() => setAyudaAbierta(false)} />}

          {isGradingShortAnswer && (
            <div className="flex items-center gap-2 cuerpo-s text-texto-suave px-1">
              <Cargando className="w-4 h-4" />
              {ESPERANDO.corrigiendoRespuesta}
            </div>
          )}

          {/* Feedback after answer - correct */}
          {answerState.submitted && answerState.isCorrect && (
            <Card data-retroalimentacion="" className="p-5 border-2 border-logrado bg-logrado-fondo">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-logrado flex items-center justify-center shrink-0">
                  <Check className="w-5 h-5 text-texto-sobre-accion" strokeWidth={3} />
                </div>
                <div>
                  <h3 className="font-bold text-logrado mb-1">{ME.correcto}</h3>
                  <div className="cuerpo-s text-texto leading-relaxed">
                    <ExplicacionMarkdown content={currentQuestion.explanation} />
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Feedback after answer - sin calificar.
              Va ANTES del panel de incorrecta y es un estado propio: ni verde ni
              rojo. `isCorrect === null` con `submitted` en true significa que la
              corrección no pudo correr, no que el alumno se haya equivocado. */}
          {answerState.submitted && answerState.isCorrect === null && currentQuestion.type === 'essay' && (
            <Card className="p-4 sm:p-5 border-2 border-borde bg-superficie-suave space-y-2 max-w-full min-w-0" data-en-correccion>
              <h3 className="font-bold text-texto text-lg">{ENSAYO.enCorreccion}</h3>
              <p className="cuerpo-s text-texto leading-relaxed">{ENSAYO.enCorreccionDetalle}</p>
            </Card>
          )}

          {answerState.submitted && answerState.isCorrect === null && currentQuestion.type !== 'essay' && (
            <Card data-retroalimentacion="" className="p-4 sm:p-5 border-2 border-borde-fuerte bg-superficie-suave space-y-4 max-w-full overflow-hidden min-w-0">
              <div className="flex items-start gap-3 min-w-0 max-w-full overflow-hidden">
                <div className="w-10 h-10 rounded-lg bg-accion flex items-center justify-center shrink-0">
                  <AlertCircle className="w-5 h-5 text-texto-sobre-accion" strokeWidth={3} />
                </div>
                <div className="flex-1 min-w-0 space-y-3 max-w-full overflow-hidden">
                  <h3 className="font-bold text-texto text-lg">{ME.sinCalificar}</h3>

                  <p className="cuerpo-s text-texto leading-relaxed">
                    {(!sesionVencida ? shortAnswerFeedback : quedaGuardado ? (esDeInvitado ? SESION_VENCIDA.vasAResponderDeNuevo : SESION_VENCIDA.volvesAEstaPregunta) : esDeInvitado ? `${SESION_VENCIDA.titulo}.` : shortAnswerFeedback) ?? ERRORES.corregir}{' '}
                    <strong>{ME.noCuentaComoError}</strong>
                  </p>

                  {/* La explicación de la pregunta, si vino con ella. En una tarea la pregunta
                      llega sin la clave (AL0) y acá no hay nada que mostrar: se reintenta. */}
                  {/* EQD6.2: si la va a volver a responder, la explicación se la daría. */}
                  {!(sesionVencida && quedaGuardado) && (
                    <div className="cuerpo-s text-texto leading-relaxed pt-1 break-words min-w-0 max-w-full overflow-hidden">
                      <ExplicacionMarkdown content={currentQuestion.explanation} />
                    </div>
                  )}

                  {sesionVencida && esDeInvitado ? (
                    <p className="nota text-texto">
                      {!quedaGuardado
                        ? config?.assignmentId
                          ? SESION_VENCIDA.tareaSinGuardarInvitado
                          : SESION_VENCIDA.practicaSinGuardarInvitado
                        : config?.autodidacta
                          ? SESION_VENCIDA.detalleInvitadoDelPortalEnLaPregunta
                          : SESION_VENCIDA.detalleInvitadoEnLaPregunta}
                    </p>
                  ) : sesionVencida && quedaGuardado ? (
                    <Button ref={botonDeReintento} type="button" onClick={volverAEntrar} className="min-h-11 h-auto whitespace-normal rounded-lg font-bold">
                      {SESION_VENCIDA.accion}
                    </Button>
                  ) : (
                  <Button
                    ref={botonDeReintento}
                    type="button"
                    variant="outline"
                    onClick={retryShortAnswerGrading}
                    disabled={isGradingShortAnswer}
                    className="min-h-11 h-auto whitespace-normal rounded-lg border-accion text-accion hover:bg-accion-tenue hover:text-accion dark:border-accion dark:bg-transparent dark:hover:bg-accion-tenue font-bold gap-2"
                  >
                    {isGradingShortAnswer
                      ? <Cargando className="w-4 h-4" />
                      : <RotateCcw className="w-4 h-4" />}
                    {ME.reintentarCorreccion}
                  </Button>
                  )}
                </div>
              </div>
            </Card>
          )}

          {answerState.submitted && valeLaPrimera && (
            <p className="nota text-center text-texto-suave" aria-hidden="true">
              {CORRECCION_FIJADA.valeLaPrimera}
            </p>
          )}

          {/* Feedback after answer - incorrect */}
          {answerState.submitted && answerState.isCorrect === false && (
            <Card data-retroalimentacion="" className="p-4 sm:p-5 border-2 border-flojo/30 bg-flojo/5 space-y-4 max-w-full overflow-hidden min-w-0">
              <div className="flex items-start gap-3 min-w-0 max-w-full overflow-hidden">
                <div className="w-10 h-10 rounded-lg bg-flojo flex items-center justify-center shrink-0">
                  <X className="w-5 h-5 text-texto-sobre-accion" strokeWidth={3} />
                </div>
                <div className="flex-1 min-w-0 space-y-3 max-w-full overflow-hidden">
                  <h3 className="font-bold text-flojo text-lg">{ME.respuestaIncorrecta}</h3>

                  {/* EQC7.3 y EQD7.1: en una numérica la correcta va acá, una sola vez, con su margen y su motivo. */}
                  <CorreccionDeNumero question={currentQuestion} selection={answerState.selection} />
                  {currentAnswer && currentQuestion.type !== 'numeric' && currentQuestion.type !== 'calculated' && <AnswerRecap answer={currentAnswer} />}

                  {currentQuestion.type === 'short_answer' && shortAnswerFeedback && (
                    <div className="cuerpo-s text-texto leading-relaxed pt-1 break-words min-w-0 max-w-full overflow-hidden">
                      <ExplicacionMarkdown content={shortAnswerFeedback} />
                    </div>
                  )}

                  {/* CH8c · pb-16: el botón flotante de reportar (h-12 + aire) no tapa el final de la explicación. */}
                  <div className="cuerpo-s text-texto leading-relaxed pt-1 pb-16 break-words min-w-0 max-w-full overflow-hidden">
                    <ExplicacionMarkdown content={currentQuestion.explanation} />
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      </main>

      {/* Fixed Action Button */}
      {/* `data-quiz-action-bar` es el enganche que usa
          components/feedback-button.tsx para medir esta barra y apoyarse
          encima en vez de flotar sobre "Siguiente" — no lo saques sin leer el
          comentario de cabecera de ese archivo.

          El padding inferior lleva env(safe-area-inset-bottom) porque un `p-4`
          seco no sabe nada de la barra de gestos: en un teléfono moderno los
          botones quedaban pegados a la barrita de "home", que se come el
          toque. */}
      <div
        data-quiz-action-bar=""
        ref={refDeLaBarra}
        className="fixed bottom-0 left-0 right-0 p-4 pb-[calc(1rem_+_env(safe-area-inset-bottom))] poca-altura:py-1.5 poca-altura:pb-[calc(0.375rem_+_env(safe-area-inset-bottom))] bg-superficie-tarjeta border-t-2 border-borde z-20"
      >
        {/* CC1: la IA todavía arma la siguiente. La región está siempre montada (se anuncia cuando se llena) y el botón la apunta con aria-describedby. */}
        {sesionVencida && currentQuestion.type === 'short_answer' && <p className="nota mb-2 text-center text-texto">{SESION_VENCIDA.siSeguisSinCalificar}</p>}
        <p id={idEsperaDeLaSiguiente} role="status" className={mostrarLaEspera || yaPodesSeguir ? 'mb-2 poca-altura:mb-1 cuerpo-s text-texto-suave' : 'sr-only'}>
          {mostrarLaEspera ? ESPERANDO.siguientePregunta : yaPodesSeguir ? ESPERANDO.yaPodesSeguir : null}
        </p>
        {/* CC1: si el total terminó siendo menor que el pedido (el stream se cortó o falló a mitad), se dice. El Aviso es role=status: se anuncia al aparecer. Sin aviso no se monta nada (un contenedor vacío movería la barra). */}
        {/* CD5: con más peso que una nota gris: el aviso del sistema. */}
        {avisoDePreguntasQueFaltan && (
          <div className="mb-2 poca-altura:mb-1 overflow-hidden rounded-md border border-accion-tenue-borde" data-aviso-de-la-barra="">
            <Aviso visible etiqueta={ESPERANDO.etiquetaPreguntasQueFaltan}>
              <p className="cuerpo-s font-semibold text-texto" data-preguntas-que-faltan="">{avisoDePreguntasQueFaltan}</p>
            </Aviso>
          </div>
        )}
        {/* BX4 y EQD3.2: el botón deshabilitado dice qué falta. */}
        {!isPreviewMode && !answerState.submitted && !isAnswerReady && (
          <p id={idFaltaRespuesta} className="mb-2 poca-altura:mb-1 cuerpo-s text-texto-suave">
            {loQueFalta(answerState.selection, currentQuestion)}
          </p>
        )}
        {explicacionTapada && (
          <div ref={bloqueDeLaExplicacion} className="mb-2 poca-altura:mb-1 space-y-2 poca-altura:space-y-1">
            {/* ux84: con un gráfico, a 390 la opción marcada también queda tapada. Solo el veredicto, nunca la respuesta (hay revancha); el
                lector ya lo oyó por la región viva de arriba. */}
            {!alFinal && answerState.isCorrect !== null && (
              <p aria-hidden="true" data-resultado-en-la-barra="" className={cn('cuerpo-s font-bold text-center', answerState.isCorrect ? 'text-logrado' : 'text-flojo')}>
                {answerState.isCorrect ? VEREDICTO.correcto : VEREDICTO.incorrecto}
                {/* La letra es la de la opción en pantalla. Nunca se nombra la correcta. */}
                {!answerState.isCorrect && answerState.selection.type === 'multiple_choice' && answerState.selection.value !== null && `. ${ME.marcaste(String.fromCharCode(65 + answerState.selection.value))}`}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={bajarALaExplicacion}
              className="w-full min-h-11 h-auto whitespace-normal rounded-lg border-2 font-bold gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
            >
              <ChevronDown className="w-4 h-4 shrink-0" />
              {ME.verLaExplicacion}
            </Button>
          </div>
        )}
        <div className={cn(isPreviewMode ? 'flex flex-col gap-2.5' : 'flex gap-2.5')}>
          {isPreviewMode ? (
            <>
              {/* The teacher answers for real here, but can also just skim:
                  "Verificar" only shows while the question is unanswered, and
                  Anterior/Siguiente stay available either way. */}
              {!answerState.submitted && (
                <Button
                  onClick={handleSubmit}
                  disabled={!isAnswerReady || isGradingShortAnswer || isEditingQuestion}
                  className={cn(
                    'min-h-14 poca-altura:min-h-11 h-auto whitespace-normal w-full text-base font-bold rounded-lg transition-all',
                    ' bg-[var(--algebra)]',
                    ' hover:scale-[1.02] active:scale-[0.98]',
                    'disabled:opacity-50 disabled:shadow-none disabled:scale-100'
                  )}
                >
                  {isGradingShortAnswer ? (
                    <span className="flex items-center gap-2"><Cargando className="w-4 h-4" /> {ESPERANDO.corrigiendo}</span>
                  ) : (
                    BC.verificar
                  )}
                </Button>
              )}
              {/* CH5: sin la tarjeta, la vista previa también explica el error desde la barra. */}
              {answerState.submitted && answerState.isCorrect === false && currentQuestion.type !== 'short_answer' && currentQuestion.type !== 'essay' && (
                <Button
                  variant="outline"
                  onClick={handleExplainError}
                  // EQC1.4: `aria-disabled` y no `disabled`: deshabilitado perdía el foco antes de abrirse la ventana, y al cerrarla quedaba en <body>.
                  aria-disabled={isLoadingExplanation || undefined}
                  className="w-full min-h-14 poca-altura:min-h-11 h-auto whitespace-normal rounded-lg border-2 border-accion/30 font-bold text-texto text-sm gap-1.5 hover:bg-accion-tenue transition-all aria-disabled:opacity-50"
                >
                  {isLoadingExplanation ? (
                    <>
                      <Cargando className="w-4 h-4 text-accion shrink-0" />
                      <span className="break-words">{ESPERANDO.analizando}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-accion shrink-0" />
                      <span className="break-words">{ME.explicarConIa}</span>
                    </>
                  )}
                </Button>
              )}
              <div className="flex gap-2.5">
                <Button
                  variant="outline"
                  onClick={handlePrevious}
                  disabled={isFirstQuestion}
                  className="flex-1 min-h-14 poca-altura:min-h-11 h-auto whitespace-normal rounded-lg border-2 font-bold gap-2"
                >
                  <ChevronLeft className="w-5 h-5" />
                  {ME.anterior}
                </Button>
                {isLastQuestion ? (
                  <Button
                    ref={siguienteRef}
                    onClick={handleExit}
                    className="flex-1 min-h-14 poca-altura:min-h-11 h-auto whitespace-normal text-base font-bold gap-2 rounded-lg bg-flojo text-texto-sobre-accion hover:bg-flojo "
                  >
                    <Pencil className="w-5 h-5 shrink-0" />
                    <span className="break-words">{ME.volverAlEditor}</span>
                  </Button>
                ) : (
                  <Button
                    ref={siguienteRef}
                    onClick={handleNext}
                    className="flex-1 min-h-14 poca-altura:min-h-11 h-auto whitespace-normal text-lg font-bold gap-2 rounded-lg"
                  >
                    {ME.siguiente}
                    <ChevronRight className="w-5 h-5" />
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
          {answerState.submitted && answerState.isCorrect === false && (
            <>
              {currentQuestion.type === 'multiple_choice' && conRevancha && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setModalInitialMode('revancha')
                    setFalloDeExplicacion(null)
                    cerroLaExplicacion.current = false
                    setShowExplanationModal(true)
                  }}
                  className="min-w-0 flex-1 min-h-14 poca-altura:min-h-11 h-auto whitespace-normal rounded-lg border-2 border-flojo/40 bg-flojo/10 text-texto font-bold text-xs sm:text-sm gap-1.5 hover:bg-flojo/20 transition-all"
                >
                  <Zap className="w-4 h-4 fill-flojo text-flojo shrink-0" />
                  <span className="break-words">{ME.revancha}</span>
                </Button>
              )}

              {currentQuestion.type !== 'short_answer' && currentQuestion.type !== 'essay' && (
                <Button
                  variant="outline"
                  onClick={handleExplainError}
                  // EQC1.4: `aria-disabled` y no `disabled`: deshabilitado perdía el foco antes de abrirse la ventana, y al cerrarla quedaba en <body>.
                  aria-disabled={isLoadingExplanation || undefined}
                  className="min-w-0 flex-1 min-h-14 poca-altura:min-h-11 h-auto whitespace-normal rounded-lg border-2 border-accion/30 font-bold text-texto text-xs sm:text-sm gap-1.5 hover:bg-accion-tenue transition-all aria-disabled:opacity-50"
                >
                  {isLoadingExplanation ? (
                    <>
                      <Cargando className="w-4 h-4 text-accion shrink-0" />
                      <span className="break-words">{ESPERANDO.analizando}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-accion shrink-0" />
                      <span className="break-words">{ME.explicarConIa}</span>
                    </>
                  )}
                </Button>
              )}
            </>
          )}

          {!answerState.submitted ? (
            <Button
              onClick={handleSubmit}
              disabled={!isAnswerReady || isGradingShortAnswer}
              // CC1: esperando la siguiente no se usa `disabled` (el botón tiene que poder tener foco y leer su motivo): el clic se bloquea en handleSubmit.
              aria-disabled={alFinal && esperandoLaSiguiente ? true : undefined}
              aria-describedby={
                alFinal && esperandoLaSiguiente && isAnswerReady
                  ? idEsperaDeLaSiguiente
                  : !isAnswerReady
                    ? idFaltaRespuesta
                    : undefined
              }
              className={cn(
                'flex-1 min-h-14 poca-altura:min-h-11 h-auto whitespace-normal text-base font-bold rounded-lg transition-all',
                // P8: el hover de shadcn baja el fondo al 90 % y el texto blanco
                // queda debajo de 4,5:1 (axe, color-contrast). El hover es la escala.
                ' bg-[var(--algebra)] hover:bg-[var(--algebra)]',
                ' hover:scale-[1.02] active:scale-[0.98]',
                'disabled:opacity-50 disabled:shadow-none disabled:scale-100',
                alFinal && esperandoLaSiguiente && 'opacity-50 cursor-not-allowed'
              )}
            >
              {isGradingShortAnswer ? (
                <span className="flex items-center gap-2"><Cargando className="w-4 h-4" /> {ESPERANDO.corrigiendo}</span>
              ) : alFinal ? (
                isLastQuestion ? DIAGNOSTICO.alumno.terminar : DIAGNOSTICO.alumno.siguiente
              ) : (
                BC.verificar
              )}
            </Button>
          ) : (
            <Button
              ref={siguienteRef}
              variant={volverOfrecido ? 'outline' : 'default'}
              onClick={handleNext}
              aria-disabled={esperandoLaSiguiente ? true : undefined}
              aria-describedby={esperandoLaSiguiente ? idEsperaDeLaSiguiente : undefined}
              className={cn(
                esperandoLaSiguiente && 'opacity-50 cursor-not-allowed',
                'min-w-0 flex-1 min-h-14 poca-altura:min-h-11 h-auto whitespace-normal text-xs sm:text-sm font-bold gap-1.5 rounded-lg transition-all',
                ' hover:scale-[1.02] active:scale-[0.98]',
                // P8: mismo fondo en hover (el /90 de shadcn no llegaba a 4,5:1 con texto blanco).
                volverOfrecido
                  ? 'border-2'
                  : answerState.isCorrect
                    ? ' bg-logrado hover:bg-logrado'
                    : ' bg-[var(--algebra)] hover:bg-[var(--algebra)]'
              )}
            >
              <span className="break-words">{isLastQuestion ? BC.verResultados : ME.siguiente}</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </Button>
          )}
            </>
          )}
        </div>
      </div>

      {/* L2: salir del cuestionario. Antes era un confirm() nativo; Esc lo abre. */}
      <Dialog open={confirmandoSalida} onOpenChange={setConfirmandoSalida}>
        <DialogContent
          className="rounded-lg border-borde sm:max-w-[420px]"
          // LS46: lo seguro primero: el foco abre en «Seguir respondiendo», no en el botón que pierde lo respondido.
          onOpenAutoFocus={(evento) => {
            evento.preventDefault()
            seguirRespondiendoRef.current?.focus()
          }}
          // LS72: si se abrió con Esc, el foco no estaba en ningún elemento y `Dialog` no tiene a quién devolverlo (caía en <body>):
          // vuelve a la pregunta (la opción activa, el primer campo o el propio contenedor). Con la X, `Dialog` la devuelve a la X.
          onCloseAutoFocus={(evento) => {
            if (salidaAbiertaConFoco.current) return
            const main = preguntaRef.current
            if (!main) return
            // La opción activa y habilitada; si no hay (ya se respondió y quedaron deshabilitadas), el primer campo, opción o botón
            // habilitado de la RESPUESTA (ordenar, completar, respuesta múltiple usan botones sin `role="radio"`); si tampoco, el contenedor.
            const respuesta = respuestaRef.current ?? main
            const objetivo =
              respuesta.querySelector<HTMLElement>('[role="radio"][tabindex="0"]:not([disabled])') ??
              respuesta.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), [role="radio"]:not([disabled]), [role="checkbox"]:not([disabled]), button:not([disabled])') ??
              main
            evento.preventDefault()
            objetivo.focus()
          }}
        >
          <DialogTitle className="text-texto">{ATAJOS.salir.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{detalleDeLaSalida}</DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {/* LS46: «Seguir respondiendo» es el principal; «Salir», el secundario (qué pasa con lo respondido lo dice el detalle). */}
            <Boton
              variante="secundario"
              data-salir
              onClick={() => {
                setConfirmandoSalida(false)
                setActiveView('dashboard')
              }}
            >
              {ATAJOS.salir.confirmar}
            </Boton>
            <Boton ref={seguirRespondiendoRef} data-seguir-respondiendo onClick={() => setConfirmandoSalida(false)}>
              {ATAJOS.salir.quedarme}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showUnsavedDialog} onOpenChange={setShowUnsavedDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ME.cambiosSinGuardar}</AlertDialogTitle>
            <AlertDialogDescription>
              {ME.cambiosNoGuardados}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setPendingAction(null)
                setShowUnsavedDialog(false)
              }}
            >
              {ME.no}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const action = pendingAction
                setPendingAction(null)
                setShowUnsavedDialog(false)
                applyPendingAction(action)
              }}
            >
              {ME.si}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {showExplanationModal && currentAnswer && (
        <ExplanationModal
          open={showExplanationModal}
          onClose={() => {
            cerroLaExplicacion.current = true
            setShowExplanationModal(false)
            setFalloDeExplicacion(null)
            // Cerrada mientras se reintenta: se corta el pedido, para que al llegar no la vuelva a abrir.
            if (isLoadingExplanation && !detailedExplanation) cortarLecturaDeExplicacion()
          }}
          question={currentQuestion.question}
          userAnswer={answerRecapLine(currentAnswer, 'selected')}
          correctAnswer={answerRecapLine(currentAnswer, 'correct')}
          userAnswerParts={answerRecapParts(currentAnswer, 'selected')}
          correctAnswerParts={answerRecapParts(currentAnswer, 'correct')}
          explanation={detailedExplanation || currentQuestion.explanation}
          cargando={isLoadingExplanation && !detailedExplanation ? true : undefined}
          falla={falloDeExplicacion ? { mensaje: falloDeExplicacion.mensaje, ...(falloDeExplicacion.reintentable ? { alReintentar: () => void handleExplainError() } : {}) } : null}
          streaming={explanationStreaming}
          topic={currentQuestion.topic}
          topicName={currentQuestion.topicName}
          subject={config?.subjectName}
          nivel={config?.nivel}
          grado={config?.grado}
          initialMode={modalInitialMode}
          allowRevancha={conRevancha && currentQuestion.type === 'multiple_choice'}
        />
      )}
    </div>
  )
}

/** J5: antes de la primera pregunta de un diagnóstico. */
function AvisoDeDiagnostico({
  onEmpezar,
  onSalir,
  textoSalir,
  titulo = DIAGNOSTICO.alumno.titulo,
  aviso = DIAGNOSTICO.alumno.aviso,
}: {
  onEmpezar: () => void
  /** Sin esto no hay botón de salir (el simulacro). */
  onSalir?: () => void
  textoSalir: string
  titulo?: string
  aviso?: string
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-4 px-4">
      <h1 className="titulo-l text-texto">{titulo}</h1>
      <p className="cuerpo text-texto-suave">{aviso}</p>
      <Button onClick={onEmpezar} className="min-h-14 h-auto whitespace-normal rounded-lg text-base font-bold">
        {DIAGNOSTICO.alumno.empezar}
      </Button>
      {onSalir && (
        <Boton variante="secundario" onClick={onSalir} className="min-h-12 h-auto whitespace-normal">
          {textoSalir}
        </Boton>
      )}
      <ReportarDesdeElCuestionario className="fixed right-3 top-3 z-30" />
    </div>
  )
}
