'use client'

import { esRespuestaDeSesionVencida } from '@/lib/sesion-vencida'
import { nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { Anuncio } from '@/components/sistema/anuncio'
import { Cargando } from '@/components/sistema/cargando'


import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useCargaInicial } from '@/lib/use-carga-inicial'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { LaTeXRenderer } from './latex-renderer'
import { RespuestaDibujada } from './respuesta-dibujada'
import { ExplicacionMarkdown } from './explicacion-markdown'
import { Sparkles, XCircle, CheckCircle2, Zap, Award } from 'lucide-react'
import type { MultipleChoiceQuestion } from '@/lib/types'
import { useToast } from '@/hooks/use-toast'
import { aiCutoffMessage } from '@/lib/ai-cutoff-message'
import { SESION_VENCIDA, ESPERANDO, EXPLICACION_Y_REVANCHA as ER, TEXTOS_SUELTOS, VENTANA_DE_EXPLICACION as VE } from '@/lib/textos'

interface ExplanationModalProps {
  open: boolean
  onClose: () => void
  question: string
  correctAnswer: string
  userAnswer: string
  /** EQD7.1: las mismas respuestas por piezas, para dibujar cada una sola. */
  userAnswerParts?: string[]
  correctAnswerParts?: string[]
  explanation: string
  /** LS396 · Estado explícito de carga: `true` mientras la explicación se arma, aunque ya haya un texto de reemplazo. Sin esta prop, carga quien no tiene explicación. */
  cargando?: boolean
  /** EQC1.4 · La explicación no llegó: se muestra el motivo en su lugar (nunca otro texto como si fuera ella). Sin `alReintentar`, sin botón. */
  falla?: { mensaje: string; alReintentar?: () => void } | null
  topic?: string
  topicName?: string
  subject?: string
  nivel?: string
  grado?: string
  initialMode?: 'explain' | 'revancha'
  onRevanchaSuccess?: () => void
  /** Revancha only makes sense for multiple_choice questions today — pass false to hide it. */
  allowRevancha?: boolean
  /**
   * AM2: la explicación llegó (o está llegando) en streaming. `escribiendo`: el texto crece y se
   * muestra tal cual, con un cursor; `terminado`: ya está entera y no se vuelve a animar.
   * Sin esta prop, el efecto máquina-de-escribir de siempre.
   */
  streaming?: 'escribiendo' | 'terminado' | null
}

/** El cursor de la explicación que se está escribiendo; quieto con movimiento reducido. */
function CursorDeEscritura() {
  const reducido = useReducedMotion()
  return (
    <motion.span
      aria-hidden="true"
      data-testid="cursor-de-escritura"
      className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 rounded-full bg-accion"
      animate={reducido ? undefined : { opacity: [1, 0.2, 1] }}
      transition={reducido ? undefined : { duration: 1, repeat: Infinity, ease: 'easeInOut' }}
    />
  )
}

/** Cuántos caracteres se muestran de entrada, antes del primer tick del intervalo. */
const TYPEWRITER_START = 60

const LOADING_MESSAGES = ESPERANDO.explicacion

export function ExplanationModal({
  open,
  onClose,
  question,
  correctAnswer,
  userAnswerParts,
  correctAnswerParts,
  userAnswer,
  explanation,
  cargando,
  falla = null,
  topic,
  topicName,
  subject,
  nivel,
  grado,
  initialMode = 'explain',
  onRevanchaSuccess,
  allowRevancha = true,
  streaming = null,
}: ExplanationModalProps) {
  const [revanchaState, setRevanchaState] = useState<'idle' | 'loading' | 'active' | 'success' | 'failed'>(
    initialMode === 'revancha' && allowRevancha ? 'loading' : 'idle'
  )
  const [revanchaQuestion, setRevanchaQuestion] = useState<MultipleChoiceQuestion | null>(null)
  const { toast } = useToast()
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null)
  /**
   * Progreso del efecto máquina-de-escribir. Guarda `source` junto al largo
   * porque el texto de la explicación cambia de una pregunta a otra: sin eso
   * hacía falta un `setDisplayedText` sincrónico dentro del efecto para
   * reiniciar la animación, que es estado derivado escrito a mano. Comparando
   * `source` con la prop actual, un texto nuevo arranca solo desde cero.
   */
  const [reveal, setReveal] = useState<{ source: string; length: number }>({ source: '', length: 0 })
  const [loadingMsgIndex, setLoadingMsgIndex] = useState<number>(0)

  // LS396 · Antes se adivinaba por el texto (`includes('Cargando')`): un texto de reemplazo con otra palabra se mostraba como si fuera la explicación.
  const isLoadingExplanation = cargando ?? !explanation

  // Cycling loading messages
  useEffect(() => {
    if (!isLoadingExplanation) return
    const interval = setInterval(() => {
      setLoadingMsgIndex((prev) => (prev + 1) % LOADING_MESSAGES.length)
    }, 2200)
    return () => clearInterval(interval)
  }, [isLoadingExplanation])

  // Progressive typewriter effect for AI explanation. Sólo avanza el contador;
  // qué se ve con ese contador se calcula abajo, en `displayedText`.
  useEffect(() => {
    // Un texto corto no se anima: aparece entero, y eso ya lo resuelve el
    // cálculo de `displayedText` sin necesidad de tocar el estado.
    if (!explanation || isLoadingExplanation || explanation.length < 100 || streaming) return

    const interval = setInterval(() => {
      setReveal((prev) => {
        const from = prev.source === explanation ? prev.length : TYPEWRITER_START
        const next = from + Math.floor(Math.random() * 30) + 20

        if (next >= explanation.length) clearInterval(interval)
        return { source: explanation, length: Math.min(next, explanation.length) }
      })
    }, 25)

    return () => clearInterval(interval)
  }, [explanation, isLoadingExplanation, streaming])

  const displayedText = useMemo(() => {
    if (!explanation || isLoadingExplanation) return ''
    // En streaming el texto ya llega de a poco: se muestra lo que hay.
    if (streaming || explanation.length < 100) return explanation

    const revealed = reveal.source === explanation ? reveal.length : TYPEWRITER_START
    return explanation.substring(0, revealed)
  }, [explanation, isLoadingExplanation, reveal, streaming])

  /**
   * Sólo el pedido en sí. Separado de `handleStartRevancha` porque el modal
   * puede abrirse ya en modo revancha, y en ese caso `revanchaState` arranca en
   * `'loading'` por inicializador: volver a ponerlo desde un efecto era un
   * `setState` sincrónico redundante. La función es `async` y su primera
   * instrucción con efecto es el `await fetch`, así que no escribe estado antes
   * de ceder el control.
   */
  // LS454: el pedido de la revancha gasta una llamada de IA; la traba va en una ref, en el mismo evento del clic.
  const pidiendoRevancha = useRef(false)
  const requestRevancha = useCallback(async () => {
    if (!allowRevancha || pidiendoRevancha.current) return
    pidiendoRevancha.current = true
    try {
      const res = await fetch('/api/quiz/revancha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          options: [userAnswer, correctAnswer],
          // La ruta toma de `options` la que eligió y la correcta por estos índices: sin ellos le llegan vacías a la IA.
          selectedAnswer: 0,
          correctAnswer: 1,
          topic,
          topicName,
          subject,
          nivel,
          grado,
          misconceptionText: explanation.substring(0, 300),
        }),
      })

      if (!res.ok) {
        const cutoff = (await esRespuestaDeSesionVencida(res)) ? SESION_VENCIDA.titulo : await aiCutoffMessage(res)
        throw new Error(cutoff ?? 'Error al solicitar revancha', { cause: cutoff ? 'cutoff' : undefined })
      }
      const data = await res.json()
      if (!data.question) throw new Error('Pregunta no recibida')

      setRevanchaQuestion(data.question as MultipleChoiceQuestion)
      setSelectedOpt(null)
      setRevanchaState('active')
    } catch (err) {
      console.error('Revancha error:', err)
      setRevanchaState('idle')
      // Volver a la explicación sin decir nada hacía parecer que el botón no
      // andaba. Si fue un corte del guard, su mensaje dice cómo seguir.
      const isCutoff = err instanceof Error && err.cause === 'cutoff'
      toast({
        title: VE.noSeArmoLaRevancha,
        description: isCutoff ? err.message : VE.probaEnUnRato,
      })
    } finally {
      pidiendoRevancha.current = false
    }
  }, [allowRevancha, question, userAnswer, correctAnswer, topic, topicName, subject, nivel, grado, explanation, toast])

  /** Lo que dispara el botón: marca el estado y pide. */
  const handleStartRevancha = () => {
    if (!allowRevancha) return
    setRevanchaState('loading')
    requestRevancha()
  }

  // Auto-start revancha if the modal was opened directly in that mode. El
  // estado ya arranca en 'loading' por inicializador, así que acá sólo falta
  // disparar el pedido — una vez, al montar.
  const yaArranco = useRef(false)
  // LS8: `useCargaInicial` lo deja en un solo pedido aun con StrictMode (monta, desmonta, monta).
  const arrancarRevancha = useCallback(() => {
    if (yaArranco.current) return
    yaArranco.current = true
    if (initialMode === 'revancha' && allowRevancha) {
      requestRevancha()
    }
  }, [initialMode, allowRevancha, requestRevancha])
  useCargaInicial(arrancarRevancha)

  const handleVerifyRevancha = () => {
    if (!revanchaQuestion || selectedOpt === null) return
    const isCorrect = selectedOpt === revanchaQuestion.correctAnswer
    if (isCorrect) {
      setRevanchaState('success')
      if (onRevanchaSuccess) onRevanchaSuccess()
    } else {
      setRevanchaState('failed')
    }
  }

  const handleCloseAll = () => {
    setRevanchaState('idle')
    setRevanchaQuestion(null)
    setSelectedOpt(null)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={handleCloseAll}>
      {/* Sin `max-w-lg mx-4`: pisaba el `max-w-[calc(100%-2rem)]` del primitivo y
          a 390 px el diálogo medía el ancho entero corrido 16 px, con el borde
          derecho y la X fuera de la pantalla. El primitivo ya limita a
          `sm:max-w-lg`. */}
      <DialogContent className="max-h-[88dvh] overflow-y-auto rounded-lg p-5 sm:p-6 border-2 border-accion-tenue-borde">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="flex items-center gap-2.5 text-xl font-bold text-texto">
            <div className="w-9 h-9 rounded-lg bg-accion-tenue flex items-center justify-center text-accion shrink-0">
              {revanchaState === 'active' || revanchaState === 'success' ? (
                <Zap className="w-5 h-5 text-flojo fill-flojo" />
              ) : (
                <Sparkles className="w-5 h-5 text-accion" />
              )}
            </div>
            {revanchaState === 'active' || revanchaState === 'success'
              ? VE.tituloRevancha
              : VE.titulo}
          </DialogTitle>
          <DialogDescription className="text-xs text-texto-suave">
            {revanchaState === 'active'
              ? VE.detalleRevancha
              : revanchaState === 'success'
                ? VE.revanchaSuperada
                : VE.detalle}
          </DialogDescription>
        </DialogHeader>

        {/* ── MODE: IDLE (EXPLICACIÓN PRINCIPAL) ────────────────────────────────── */}
        {revanchaState === 'idle' && (
          <div className="min-w-0 space-y-5 mt-3">
            {/* Question Recap */}
            <div className="p-4 bg-superficie-base rounded-lg border border-borde">
              <p className="etiqueta text-texto-suave uppercase mb-1.5">{ER.pregunta}</p>
              <div className="cuerpo-s font-semibold text-texto">
                <LaTeXRenderer content={question} />
              </div>
            </div>

            {/* Answers Comparison */}
            <div className="grid gap-3 sm:grid-cols-2">
              {/* User Answer */}
              <div className="p-3.5 bg-flojo-fondo rounded-lg border border-flojo space-y-1">
                <div className="flex items-center gap-1.5 etiqueta text-texto uppercase">
                  <XCircle className="w-4 h-4 shrink-0 text-flojo" />
                  <span>{TEXTOS_SUELTOS.tuRespuesta}</span>
                </div>
                <div className="cuerpo-s font-medium text-texto pt-0.5">
                  <RespuestaDibujada partes={userAnswerParts ?? [userAnswer]} />
                </div>
              </div>

              {/* Correct Answer */}
              <div className="p-3.5 bg-logrado-fondo rounded-lg border border-logrado space-y-1">
                <div className="flex items-center gap-1.5 etiqueta text-texto uppercase">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-logrado" />
                  <span>{TEXTOS_SUELTOS.respuestaCorrecta}</span>
                </div>
                <div className="cuerpo-s font-medium text-texto pt-0.5">
                  <RespuestaDibujada partes={correctAnswerParts ?? [correctAnswer]} />
                </div>
              </div>
            </div>

            {/* Step by Step Explanation */}
            {falla ? (
              <div role="alert" className="p-4 rounded-lg bg-superficie-tarjeta border-2 border-accion-tenue-borde space-y-3">
                <p className="cuerpo-s text-texto">{falla.mensaje}</p>
                {falla.alReintentar && (
                  <Button variant="outline" onClick={falla.alReintentar} className="min-h-11 h-auto whitespace-normal rounded-lg font-bold">
                    {VE.probarDeNuevo}
                  </Button>
                )}
              </div>
            ) : isLoadingExplanation ? (
              <div className="p-6 rounded-lg bg-superficie-tarjeta border-2 border-accion-tenue-borde flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-12 h-12 rounded-lg bg-accion-tenue flex items-center justify-center text-accion">
                  <Cargando className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="cuerpo-s font-bold text-texto transition-all duration-300">{LOADING_MESSAGES[loadingMsgIndex]}</p>
                  <p aria-hidden="true" className="nota text-texto-suave">
                    {ESPERANDO.tutoria}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-superficie-tarjeta border-2 border-accion-tenue-borde space-y-3">
                <div className="flex items-center gap-2 cuerpo-s font-bold text-accion">
                  <Sparkles className="w-4 h-4" />
                  <span>{ER.explicacionDe}</span>
                </div>
                <ExplicacionMarkdown content={displayedText || explanation} />
                {streaming === 'escribiendo' && <CursorDeEscritura />}
              </div>
            )}

            {/* Siempre montada: la espera se anuncia también cuando es un reintento. */}
            <Anuncio texto={isLoadingExplanation && !falla && ESPERANDO.tutoria} />

            {/* Action buttons */}
            <div className="pt-2 space-y-2.5">
              {allowRevancha && (
                <Button
                  onClick={handleStartRevancha}
                  className="w-full h-auto min-h-11 whitespace-normal py-3 rounded-lg bg-flojo text-texto-sobre-accion font-bold text-base transition-all gap-2"
                >
                  <Zap className="w-5 h-5 fill-texto-sobre-accion" />
                  {ER.tomarRevancha}
                </Button>
              )}

              <Button
                variant="ghost"
                onClick={handleCloseAll}
                className="w-full min-h-11 h-auto whitespace-normal rounded-lg text-xs font-semibold text-texto-suave hover:text-texto"
              >
                {ER.entendidoSeguir}
              </Button>
            </div>
          </div>
        )}

        {/* ── MODE: LOADING REVANCHA ───────────────────────────────────────────── */}
        {revanchaState === 'loading' && (
          <div className="py-12 text-center space-y-4">
            <Cargando className="w-10 h-10 text-flojo mx-auto" />
            <p className="font-bold text-texto cuerpo">{ESPERANDO.creandoRevancha}</p>
            <p className="nota text-texto-suave max-w-xs mx-auto">
              {ER.creandoDetalle}
            </p>
          </div>
        )}

        {/* ── MODE: ACTIVE REVANCHA ────────────────────────────────────────────── */}
        {revanchaState === 'active' && revanchaQuestion && (
          <div className="space-y-5 mt-3">
            <div className="p-4 bg-flojo-fondo border-2 border-flojo rounded-lg">
              <p className="nota font-bold text-flojo uppercase tracking-wider mb-1">
                {ER.desafio} {nombreDeTemaParaAlumno(revanchaQuestion.topicName)}
              </p>
              <div className="cuerpo font-bold text-texto pt-1">
                <LaTeXRenderer content={revanchaQuestion.question} />
              </div>
            </div>

            <div className="space-y-2.5">
              {revanchaQuestion.options.map((optionText, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedOpt(idx)}
                  className={`w-full p-4 rounded-lg border-2 text-left transition-all font-medium cuerpo-s flex items-center justify-between ${
                    selectedOpt === idx
                      ? 'border-flojo bg-flojo-fondo text-texto font-bold '
                      : 'border-borde bg-superficie-tarjeta hover:border-flojo text-texto'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center nota font-bold ${
                      selectedOpt === idx ? 'bg-flojo text-texto-sobre-accion' : 'bg-superficie-base text-texto-suave'
                    }`}>
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <LaTeXRenderer content={optionText} />
                  </div>
                </button>
              ))}
            </div>

            <Button
              onClick={handleVerifyRevancha}
              disabled={selectedOpt === null}
              className="w-full min-h-11 rounded-lg bg-flojo text-texto-sobre-accion font-bold text-base transition-all disabled:opacity-40"
            >
              {ER.verificar}
            </Button>
          </div>
        )}

        {/* ── MODE: SUCCESS ────────────────────────────────────────────────────── */}
        {revanchaState === 'success' && (
          <div className="py-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-lg bg-logrado-fondo text-logrado flex items-center justify-center mx-auto border-2 border-logrado">
              <Award className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h3 className="titulo-l text-logrado">
                {ER.superaste}
              </h3>
              <p className="cuerpo-s font-semibold text-texto max-w-sm mx-auto">
                {ER.superasteDetalle}
              </p>
            </div>

            {revanchaQuestion?.explanation && (
              <div className="p-4 bg-logrado-fondo border border-logrado rounded-lg nota text-texto text-left">
                <ExplicacionMarkdown content={revanchaQuestion.explanation} tamano="compacto" />
              </div>
            )}

            <Button
              onClick={handleCloseAll}
              className="w-full min-h-11 rounded-lg bg-logrado text-texto-sobre-accion font-bold text-base transition-all"
            >
              {ER.volverAlCuestionario}
            </Button>
          </div>
        )}

        {/* ── MODE: FAILED REVANCHA ────────────────────────────────────────────── */}
        {revanchaState === 'failed' && (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-lg bg-flojo-fondo flex items-center justify-center mx-auto">
              <XCircle className="w-7 h-7 text-flojo" />
            </div>
            <div className="space-y-1">
              <h3 className="titulo-m text-texto">{ER.cerca}</h3>
              <p className="nota text-texto-suave max-w-xs mx-auto">
                {ER.cercaDetalle}
              </p>
            </div>
            <Button
              onClick={handleCloseAll}
              className="w-full min-h-12 h-auto whitespace-normal rounded-lg bg-accion text-texto-sobre-accion font-bold text-sm hover:bg-accion-hover transition-all"
            >
              {ER.entendidoSeguir}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}


