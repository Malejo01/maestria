'use client'

import { Cargando } from '@/components/sistema/cargando'


import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { usePathname } from 'next/navigation'
import { CheckCircle2, MessageSquareWarning, X } from 'lucide-react'
import { Textarea } from '@/components/ui/textarea'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { QuestionType } from '@/lib/types'
import { ETIQUETAS_ACCESIBLES, REPORTAR, REPORTAR_PANEL, ERRORES, ESPERANDO } from '@/lib/textos'
import { EVENTO_ABRIR_REPORTE, MS_DE_LA_PILDORA, MS_DE_LA_PILDORA_REDUCIDA, esPrimeraVez, marcarComoVisto } from '@/lib/algo-no-anduvo'
import { useFocoDentro } from '@/hooks/use-foco-dentro'
import { ATRIBUTO_DE_LA_CAPA, DERECHA_DEL_REPORTE, hayCapaMontada, hayControlDeReporte, POSICION_DEL_REPORTE, suscribirCapa } from '@/lib/reserva-del-reporte'
import { textoDelError } from '@/lib/mensaje-de-error'
import { idDelError, propsDeError } from '@/lib/campo-con-error'

/**
 * Lo que se adjunta al reporte, congelado en el momento de abrir el panel.
 * Que sea el estado que define "abierto" no es un atajo: hace imposible tener
 * el formulario visible sin haber capturado el contexto.
 */
interface ReportContext {
  pathname: string
  questionId?: string
  questionType?: QuestionType
  /**
   * M6: de qué cuestionario, asignación y grupo es la pregunta, y su número
   * (base 0). Antes el reporte guardaba sólo "q3" y para encontrar la pregunta
   * de una alumna hubo que cruzar sus intentos a mano.
   */
  teacherQuizId?: number
  assignmentId?: number
  classroomId?: number
  questionIndex?: number
  quizTitle?: string
}

/**
 * Alto que le suponemos a la barra de acción del quiz mientras no la medimos:
 * 88px = `p-4` arriba y abajo + un botón `h-14`. Es el caso del alumno, el más
 * común, y funciona como piso para que el botón no aparezca encima de
 * "Siguiente" ni siquiera en el primer frame, antes de que la barra publique
 * su alto (`--alto-barra-de-accion`, hooks/use-barra-de-accion.ts).
 */
const QUIZ_ACTION_BAR_FALLBACK_PX = 88

/**
 * Botón flotante para reportar un problema, montado una sola vez en
 * `components/app-guards.tsx` — que envuelve tanto el grupo `(app)` como
 * `(focus)`, así que con un montaje queda disponible para docente, alumno e
 * invitado.
 *
 * EQC1.6: con la capa del cuestionario montada el botón no se dibuja (tapaba
 * opciones y «Siguiente»): la capa trae su propio control, que abre este mismo
 * formulario. Acá quedan el formulario y el botón para el resto de la app, y
 * para mientras la capa todavía no bajó o si no llegó.
 *
 * Vive en z-[45] a propósito: por encima del QuizOverlay (z-40, así el panel y
 * el botón se ven sobre la capa y sobre su pantalla de espera) y por debajo de
 * los portales de Radix (z-50, si no taparía los diálogos que sí son modales).
 * El contrato de capas completo está documentado en
 * `components/quiz-overlay.tsx`.
 *
 * No hay notificación de ningún tipo: los reportes se leen a mano desde la
 * tabla `feedback_reports` (migración 019).
 */
export function FeedbackButton() {
  const pathname = usePathname()
  const reduceMotion = useReducedMotion()
  const panelId = useId()
  const idDelCampo = `${panelId}-descripcion`

  const activeView = useAppStore((state) => state.activeView)
  const currentQuiz = useAppStore((state) => state.currentQuiz)

  // El contexto se congela al abrir el panel, no al enviar. Esa es la
  // diferencia entre reportar "la pantalla donde vi el problema" y "la pantalla
  // donde terminé de escribir": si el quiz avanza de pregunta mientras el
  // formulario está abierto, o si la persona navega a otra página, el reporte
  // tiene que seguir apuntando a lo que la hizo apretar el botón.
  const [context, setContext] = useState<ReportContext | null>(null)
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const cerrarGraciasRef = useRef<HTMLButtonElement>(null)

  const open = context !== null

  // COM9g: con la capa del cuestionario abierta, el panel es el diálogo de arriba: aria-modal, el foco da la vuelta dentro y la capa
  // queda inerte mientras tanto. Fuera del cuestionario no hay capa y el panel sigue como acompañante (no modal, sin atrapar el foco).
  const panelRef = useRef<HTMLDivElement>(null)
  const capaInerte = useRef<Element | null>(null)
  const [sobreCapa, setSobreCapa] = useState(false)
  const soltarCapa = useCallback(() => {
    capaInerte.current?.removeAttribute('inert')
    capaInerte.current = null
  }, [])
  useEffect(() => {
    if (!open || !sobreCapa) return
    const capa = document.querySelector(`[${ATRIBUTO_DE_LA_CAPA}]`)
    if (!capa || capa.hasAttribute('inert')) return
    capa.setAttribute('inert', '')
    capaInerte.current = capa
    return soltarCapa
  }, [open, sobreCapa, soltarCapa])
  useFocoDentro(panelRef, open && sobreCapa)

  // AM6: la primera vez entra como píldora con texto y a los ~3 s se achica a
  // círculo. Arranca en false (el servidor y el primer render no la muestran) y
  // se decide al montar, leyendo el almacenamiento del navegador.
  const [pildora, setPildora] = useState(false)
  // Hover o foco de teclado: despliegan el texto sobre el círculo.
  const [sobre, setSobre] = useState(false)

  // El ref sobrevive al doble montaje de StrictMode: sin él, la segunda pasada
  // ya vería «visto» y la píldora quedaría sin su temporizador.
  const primeraVez = useRef<boolean | null>(null)
  const reducidoAlMontar = useRef(false)
  useEffect(() => {
    reducidoAlMontar.current = Boolean(reduceMotion)
  })

  useEffect(() => {
    if (primeraVez.current === null) {
      primeraVez.current = esPrimeraVez()
      if (primeraVez.current) marcarComoVisto()
    }
    if (!primeraVez.current) return
    setPildora(true)
    // Con movimiento reducido no hay animación, pero la píldora no se queda
    // para siempre tapando la pantalla: pasa al círculo (sin transición) a los
    // 6 s o al primer toque, tecla o scroll.
    if (reducidoAlMontar.current) {
      const achicar = () => setPildora(false)
      const id = window.setTimeout(achicar, MS_DE_LA_PILDORA_REDUCIDA)
      const eventos = ['pointerdown', 'keydown', 'scroll'] as const
      for (const e of eventos) window.addEventListener(e, achicar, { once: true, passive: true, capture: true })
      return () => {
        window.clearTimeout(id)
        for (const e of eventos) window.removeEventListener(e, achicar, { capture: true })
      }
    }
    const id = window.setTimeout(() => setPildora(false), MS_DE_LA_PILDORA)
    return () => window.clearTimeout(id)
    // Solo el montaje: `useReducedMotion()` pasa de null a true un instante
    // después, y eso no tiene que reiniciar los 3 s.
  }, [])

  // Con el formulario abierto el botón es «cerrar» y no muestra texto: así el
  // nombre accesible siempre contiene lo que se ve (WCAG 2.5.3).
  const verTexto = (pildora || sobre) && !open
  // El cuestionario y la pantalla de resultados tienen una barra de acciones
  // fija abajo. En resultados no se medía, y el botón quedaba encima de
  // "Tomar revancha".
  const tieneBarraDeAcciones = activeView === 'quiz' || activeView === 'results'
  // EQC1.6: la capa del cuestionario trae su propio control (COM9f), que abre este mismo formulario. El flotante era un segundo botón y
  // a 390 px tapaba opciones y tarjetas: con la capa montada no se dibuja.
  const conCapa = useSyncExternalStore(suscribirCapa, hayCapaMontada, () => false)
  // EQC8.5: también se esconde si la pantalla trae su control, sin que el panel pase a ser modal.
  const conControlPropio = useSyncExternalStore(suscribirCapa, hayControlDeReporte, () => false)
  // La capa puede llegar con el formulario ya abierto (se empezó mientras bajaba su código): pasa a ser el diálogo de arriba.
  if (conCapa && open && !sobreCapa) setSobreCapa(true)
  // El botón que desaparece no recibe `pointerleave` ni `blur`: el rótulo se suelta acá.
  if (conControlPropio && sobre) setSobre(false)

  // Alto real de la barra de acción del quiz, para poder apoyarnos encima.
  //
  // Por qué medirla en lugar de subir el botón un número fijo: la barra no
  // tiene un solo alto. Para el alumno es una fila (~88px), en la vista previa
  // del docente son dos (Verificar arriba, Anterior/Siguiente abajo) y además
  // crece cuando aparecen "Revancha" / "Explicar con IA". Un offset elegido a
  // ojo acierta en la pantalla donde lo probamos y vuelve a tapar "Siguiente"
  // en la que no — que es literalmente cómo este bug llegó a los alumnos.
  // Derivarlo del alto medido hace que el botón no pueda volver a quedar
  // encima de un control de navegación aunque la barra cambie de forma.
  //
  // La alternativa era mover el trigger adentro del header sticky del quiz. Se
  // descartó por dos motivos concretos: el header es una fila flex (X +
  // progreso + contador) y el label que se despliega en hover le empujaría la
  // barra de progreso en cada pasada del mouse; y el panel tendría que abrirse
  // hacia abajo, perdiendo el `origin-bottom-right` con el que está animado.
  // P6: el alto lo publica la barra misma (hooks/use-barra-de-accion.ts) en
  // `--alto-barra-de-accion`. Antes se buscaba con querySelector al cambiar de
  // vista, y en la última pregunta (la barra se vuelve a montar) quedaba
  // midiendo un elemento viejo: el botón tapaba "Ver resultados".

  // `--feedback-bottom` es la distancia del botón al borde inferior. Es una
  // variable y no un `bottom` suelto porque la leen dos cosas: la posición del
  // contenedor y el techo del panel, que tiene que descontarla para no
  // escaparse por arriba de la pantalla. Fuera del quiz la definen las clases
  // (con su breakpoint sm:); acá sólo la pisamos mientras dura el quiz.
  const quizOffsetStyle = tieneBarraDeAcciones
    ? ({ '--feedback-bottom': `calc(var(--alto-barra-de-accion, ${QUIZ_ACTION_BAR_FALLBACK_PX}px) + 0.75rem)` } as React.CSSProperties)
    : undefined

  // COM9f: el control del cuestionario (dentro de la capa) pide abrir el reporte y se anota acá para recibir el foco al cerrar.
  const volverARef = useRef<HTMLElement | null>(null)

  const close = useCallback(() => {
    // La capa vuelve a ser accesible antes de devolver el foco: un control inerte no lo recibe.
    soltarCapa()
    setContext(null)
    setSobreCapa(false)
    const origen = volverARef.current
    volverARef.current = null
    // EQC1.6: si quien lo abrió ya no está (la capa cambió de estado), el control que haya ahora en la capa; si no, la capa.
    const capa = document.querySelector<HTMLElement>(`[${ATRIBUTO_DE_LA_CAPA}]`)
    const destino = [origen, triggerRef.current, capa?.querySelector<HTMLElement>('[data-reportar-en-el-cuestionario]'), capa]
      .find((el) => el && el.isConnected && !el.closest('[inert]'))
    destino?.focus()
  }, [soltarCapa])

  const openWithContext = () => {
    // El caso de uso principal del botón es "esta pregunta está mal", así que
    // el reporte se lleva la pregunta que la persona está mirando. Va el id y
    // el tipo, NO el enunciado: el texto se reconstruye desde el quiz, y
    // guardarlo duplicaría contenido generado por IA en una tabla que no es
    // para eso.
    const question = activeView === 'quiz' ? currentQuiz.questions[currentQuiz.currentIndex] : undefined

    // Reabrir después de un envío tiene que dar un formulario limpio, no la
    // pantalla de "gracias" que quedó de la vez anterior.
    setStatus('idle')
    setErrorMessage(null)
    setSobreCapa(document.querySelector(`[${ATRIBUTO_DE_LA_CAPA}]`) !== null)
    const config = question ? currentQuiz.config : null
    setContext({
      pathname,
      questionId: question?.id,
      questionType: question?.type,
      ...(question && config
        ? {
            teacherQuizId: config.teacherQuizId,
            assignmentId: config.assignmentId,
            classroomId: config.classroomId,
            questionIndex: currentQuiz.currentIndex,
            quizTitle: config.quizTitle,
          }
        : {}),
    })
  }

  // AN5: «¿Cómo hago…?» abre este formulario cuando no supo qué responder.
  const abrirRef = useRef(openWithContext)
  useEffect(() => {
    abrirRef.current = openWithContext
  })
  useEffect(() => {
    const alPedir = (e: Event) => {
      const origen = (e as CustomEvent<{ volverA?: HTMLElement | null } | undefined>).detail?.volverA
      volverARef.current = origen instanceof HTMLElement ? origen : null
      abrirRef.current()
    }
    window.addEventListener(EVENTO_ABRIR_REPORTE, alPedir)
    return () => window.removeEventListener(EVENTO_ABRIR_REPORTE, alPedir)
  }, [])

  // Escape cierra el panel. Se registra sólo mientras está abierto para no
  // competir con el Escape de los diálogos de Radix, que son modales.
  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // LS477 · Si hay un diálogo modal de Radix encima, ese Escape es suyo: el panel no es modal y se queda.
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return
      event.stopPropagation()
      close()
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, close])

  // LS477 · WCAG 1.4.13: el rótulo que se despliega al pasar el puntero o al enfocar (y la píldora de la primera vez) se descarta
  // con Escape sin mover el mouse. Sigue ahí mientras el puntero esté encima: sólo Escape o salir lo achican. Un Escape que descartó
  // algo se consume (el cuestionario no abre «¿Salís?»); sin nada que descartar, no se toca.
  const hayRotulo = (pildora || sobre) && !open && !conControlPropio
  useEffect(() => {
    if (!hayRotulo) return
    const alEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setPildora(false)
      setSobre(false)
    }
    document.addEventListener('keydown', alEscape)
    return () => document.removeEventListener('keydown', alEscape)
  }, [hayRotulo])

  useEffect(() => {
    if (open) textareaRef.current?.focus()
  }, [open])

  // LS400 · Al enviar, el formulario (con el foco adentro) se reemplaza por el «Gracias»: el foco pasa a su botón, no a <body>.
  useEffect(() => {
    if (open && status === 'sent') cerrarGraciasRef.current?.focus()
  }, [open, status])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (status === 'sending' || !context) return

    const text = description.trim()
    if (!text) {
      setStatus('error')
      setErrorMessage('Contanos qué pasó antes de enviar.')
      // LS412 · El error es del campo: el foco va a él.
      textareaRef.current?.focus()
      return
    }

    setStatus('sending')
    setErrorMessage(null)

    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: text,
          pathname: context.pathname,
          questionId: context.questionId,
          questionType: context.questionType,
          teacherQuizId: context.teacherQuizId,
          assignmentId: context.assignmentId,
          classroomId: context.classroomId,
          questionIndex: context.questionIndex,
        }),
      })

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(data?.error || ERRORES.guardarReporte)
      }

      setStatus('sent')
      setDescription('')
    } catch (error) {
      setStatus('error')
      setErrorMessage(textoDelError(error, ERRORES.guardarReporte))
      // EQC14.3: el botón estaba apagado mientras enviaba y el foco quedaba en <body>.
      textareaRef.current?.focus()
    }
  }

  const panelMotion = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 12, scale: 0.96 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: 8, scale: 0.98 },
      }

  return (
    <div
      data-reporte-de-problema=""
      style={quizOffsetStyle}
      className={cn(
        'fixed', DERECHA_DEL_REPORTE.celular, DERECHA_DEL_REPORTE.escritorio, 'z-[45] flex flex-col items-end gap-3 print:hidden',
        // Los guiones bajos son espacios: dentro de calc(), el `+` necesita
        // espacio a los lados o el valor entero es inválido.
        POSICION_DEL_REPORTE.celular,
        POSICION_DEL_REPORTE.escritorio,
        // env(safe-area-inset-bottom) es 0px en un monitor y ~34px en un
        // teléfono con barra de gestos: sin esto el botón queda debajo de la
        // barrita de "home" en iPhone y en los Android de gestos.
        'bottom-[var(--feedback-bottom)]'
      )}
    >
      <AnimatePresence>
        {open && (
          // El techo del panel no es decorativo: sin él, en un teléfono
          // horizontal ocupaba la pantalla entera y "Enviar reporte" quedaba
          // abajo de todo, sin scroll con el que llegar. Se descuenta
          // --feedback-bottom porque el panel crece hacia arriba desde el botón
          // (las 5rem son el botón h-12 + el gap-3 + aire), así que un 80dvh
          // pelado se escaparía por arriba del viewport y se comería el título.
          // El scroll vive adentro y no en este div, para que el encabezado con
          // la X de cerrar quede siempre a la vista.
          <motion.div
            {...panelMotion}
            transition={{ duration: reduceMotion ? 0.12 : 0.22, ease: [0.16, 1, 0.3, 1] }}
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-modal={sobreCapa ? 'true' : undefined}
            aria-labelledby={`${panelId}-titulo`}
            aria-describedby={`${panelId}-detalle`}
            className="flex max-h-[min(80dvh,calc(100dvh_-_var(--feedback-bottom)_-_5rem))] w-[calc(100vw_-_2rem)] flex-col overflow-hidden sm:w-[22rem] origin-bottom-right rounded-lg border border-borde bg-superficie-tarjeta"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-4">
              <div>
                <h2 id={`${panelId}-titulo`} className="cuerpo-s font-bold text-texto">{REPORTAR_PANEL.titulo}</h2>
                <p id={`${panelId}-detalle`} className="nota text-texto-suave">{REPORTAR_PANEL.detalle}</p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label={REPORTAR.cerrar}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-texto-suave transition-colors hover:bg-superficie-suave hover:text-texto"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {status === 'sent' ? (
              <div className="flex min-h-0 flex-col items-center gap-3 overflow-y-auto px-5 py-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-logrado-fondo text-logrado">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div id={`${panelId}-gracias`} className="space-y-1">
                  <p className="cuerpo-s font-bold text-texto">{REPORTAR_PANEL.gracias}</p>
                  <p className="nota text-texto-suave">{REPORTAR_PANEL.graciasDetalle}</p>
                </div>
                <button
                  ref={cerrarGraciasRef}
                  aria-describedby={`${panelId}-gracias`}
                  type="button"
                  onClick={close}
                  className="mt-1 min-h-11 w-full rounded-lg bg-superficie-suave cuerpo-s font-semibold text-texto transition-colors hover:bg-accion-tenue"
                >
                  {REPORTAR_PANEL.cerrar}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="min-h-0 space-y-3 overflow-y-auto px-5 pb-5 pt-3">
                {/* M6: de qué pregunta es, para que nadie tenga que pegar el enunciado. */}
                {context?.questionIndex !== undefined && (
                  <p className="cuerpo-s font-semibold text-texto">
                    {REPORTAR.sobreLaPregunta(context.questionIndex + 1, context.quizTitle)}
                  </p>
                )}
                <Textarea autoComplete="off"
                  ref={textareaRef}
                  id={idDelCampo}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={4000}
                  rows={4}
                  placeholder={REPORTAR_PANEL.ejemplo}
                  aria-label={ETIQUETAS_ACCESIBLES.descripcionDelProblema}
                  aria-required="true"
                  {...propsDeError(idDelCampo, errorMessage)}
                  className="min-h-24 resize-none rounded-lg bg-superficie-tarjeta text-sm"
                />

                {/* Transparencia: lo que se adjunta se muestra antes de enviar. */}
                <p className="nota text-texto-suave">
                  {REPORTAR_PANEL.seAdjunta}
                  {context?.questionId ? ' y el identificador de la pregunta actual' : ''}{REPORTAR_PANEL.seAdjuntaCierre}
                </p>

                {errorMessage && (
                  <p id={idDelError(idDelCampo)} role="alert" className="nota font-medium text-flojo">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={status === 'sending' || !description.trim()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accion cuerpo-s font-bold text-texto-sobre-accion transition-all hover:bg-accion-hover active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                >
                  {status === 'sending' && <Cargando className="h-4 w-4" />}
                  {status === 'sending' ? ESPERANDO.enviando : 'Enviar reporte'}
                </button>
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {!conControlPropio && (
        <motion.button
          ref={triggerRef}
          type="button"
          layout={!reduceMotion}
          transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
          whileTap={reduceMotion ? undefined : { scale: 0.94 }}
          onClick={() => {
            volverARef.current = null
            if (open) close()
            else openWithContext()
          }}
          // Solo puntero que no sea táctil y foco de teclado: tras un toque en el
          // celular o tras cerrar el formulario con el mouse no queda desplegado.
          onPointerEnter={(e) => {
            if (e.pointerType !== 'touch') setSobre(true)
          }}
          onPointerLeave={() => setSobre(false)}
          onFocus={(e) => {
            let porTeclado = false
            try {
              porTeclado = e.currentTarget.matches(':focus-visible')
            } catch {
              porTeclado = false
            }
            if (porTeclado) setSobre(true)
          }}
          onBlur={() => setSobre(false)}
          style={{ borderRadius: 9999 }}
          data-recorrido="reportar"
          aria-expanded={open}
          aria-controls={panelId}
          // BM2h: en el celular el texto no se dibuja (tapaba el contenido), así que el nombre accesible lo lleva siempre.
          aria-label={open ? REPORTAR.cerrar : verTexto ? (pildora ? REPORTAR.pildora : REPORTAR.etiqueta) : REPORTAR.abrir}
          className={cn(
            // Colapsado es un círculo exacto: h-11/w-11 en el celular (44 px, el
            // mínimo táctil) y h-12/w-12 desde sm. Con texto, crece a lo ancho.
            'flex h-11 min-w-11 items-center justify-center rounded-full border border-borde bg-superficie-tarjeta cuerpo-s font-semibold text-texto transition-colors hover:bg-superficie-suave sm:h-12 sm:min-w-12',
            verTexto ? 'px-0 sm:px-3.5' : 'px-0',
            open && 'bg-superficie-suave'
          )}
        >
          <MessageSquareWarning className="h-5 w-5 shrink-0 text-accion" />
          {/* El texto no se lee aparte: el nombre accesible sale del aria-label,
              que dice lo mismo aunque el texto no esté desplegado. */}
          {verTexto && (
            <motion.span
              layout={reduceMotion ? false : 'position'}
              className="ml-2 hidden whitespace-nowrap sm:inline"
            >
              {pildora ? REPORTAR.pildora : REPORTAR.etiqueta}
            </motion.span>
          )}
        </motion.button>
      )}
    </div>
  )
}
