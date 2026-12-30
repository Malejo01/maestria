'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'
import { tarjetaDeModo } from '@/lib/area-interfaz'
import type { AreaId } from '@/lib/areas'
import { Cargando } from '@/components/sistema/cargando'

import { BookOpen, Calculator, Check, ChevronLeft, Layers, Minus, Plus } from 'lucide-react'
import { Anuncio } from '@/components/sistema/anuncio'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { QuestionTypeSelector } from '@/components/question-type-selector'
import { cn } from '@/lib/utils'
import type { QuestionType } from '@/lib/types'
import { QUESTION_TYPE_OPTIONS } from '@/lib/question-types'
import { DIFICULTAD_AL_GENERAR, type Dificultad, MODO_Y_CANTIDAD, PAGINA_DEL_GRUPO, DIALOGO_DE_ENFOQUE as DE } from '@/lib/textos'
import {
  atajosEnRango,
  cantidadValida,
  guardarUltimoModo,
  MAX_PREGUNTAS_POR_TAREA,
  leerUltimoModo,
  modoVecino,
  motivoDeshabilitado,
  textoDelBoton,
  type ModoDeCuestionario,
} from '@/lib/modo-y-cantidad'
import { useAperturas } from '@/lib/use-aperturas'

interface QuizModeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /**
   * AM4: recién lo llama el botón «Generar», con el modo elegido y la cantidad
   * (sin cantidad cuando `showQuestionCountSelector` es false).
   */
  onSelectMode: (mode: ModoDeCuestionario, cantidad?: number) => void
  /**
   * Quién elige, dicho por el llamador. El docente abre sin nada marcado; el
   * alumno (revancha y práctica) abre con el último modo que usó.
   */
  rol: 'docente' | 'alumno'
  /** C492 · Lo que la docente eligió al crear la materia: el diálogo abre con eso marcado. */
  enfoqueDeLaMateria?: string | null
  onBack?: () => void
  isLoading?: boolean
  title?: string
  description?: string
  showQuestionCountSelector?: boolean
  questionCountValue?: string
  onQuestionCountValueChange?: (value: string) => void
  onDecreaseQuestionCount?: () => void
  onIncreaseQuestionCount?: () => void
  isQuestionCountValid?: boolean
  minQuestionCount?: number
  maxQuestionCount?: number
  /**
   * Off by default: the quick "revancha"/weak-points retry dialogs reuse this
   * component but keep asking for exactly what they always asked (mode only).
   * Only the full quiz-creation flows (subject-content) turn this on.
   */
  showQuestionTypeSelector?: boolean
  questionTypes?: QuestionType[]
  onQuestionTypesChange?: (next: QuestionType[]) => void
  /** L59 (K17): la dificultad de la docente. Sin `onDificultadChange` no hay selector. */
  dificultad?: Dificultad
  onDificultadChange?: (next: Dificultad) => void
  /** Ronda T · F8: los tipos como en Moodle (sólo el docente). */
  conMasTipos?: boolean
  /** BO4b · Si la docente ya tocó los tipos (lo lleva el padre, que sobrevive al cierre del diálogo). */
  tiposTocados?: boolean
  /** Ronda T · A4: con el área, los modos dicen lo que significan en ella. */
  area?: AreaId
  /** CQ7b · Repaso de las erradas que llegó entero: con esa cantidad exacta no se usa IA, no hace falta elegir enfoque. */
  repasoLlegaron?: number
  /** L66 · Con el tope de tareas: la IA no arma preguntas nuevas. */
  sinIA?: boolean
  /** L11-2 · «De dónde salen las preguntas» (C327). Sin la prop, el diálogo es el de siempre. */
  fuente?: {
    /** Va primero en el cuerpo, arriba de «Cantidad». */
    bloque: ReactNode
    /** No hace falta IA: no se pide enfoque. */
    sinEnfoque?: boolean
    textoDelBoton?: string
    /** Por qué no se puede generar todavía. */
    motivo?: string
    /** El bloque ya lo dice en su región viva: el diálogo lo muestra y no lo vuelve a anunciar. */
    motivoYaAnunciado?: boolean
    tituloDelEnfoque?: string
  }
}

const modeCards = [
  {
    mode: 'teorico' as const,
    title: DE.teorico.titulo,
    description: DE.teorico.detalle,
    icon: BookOpen,
  },
  {
    mode: 'practico' as const,
    title: DE.practico.titulo,
    description: DE.practico.detalle,
    icon: Calculator,
  },
  {
    mode: 'mixto' as const,
    title: DE.mixto.titulo,
    description: DE.mixto.detalle,
    icon: Layers,
  },
]

function QuizModeDialogConEstado({
  open,
  onOpenChange,
  onSelectMode,
  rol,
  enfoqueDeLaMateria,
  onBack,
  isLoading = false,
  title = DE.titulo,
  description = DE.detalle,
  showQuestionCountSelector = true,
  questionCountValue = '10',
  onQuestionCountValueChange,
  onDecreaseQuestionCount,
  onIncreaseQuestionCount,
  isQuestionCountValid = true,
  minQuestionCount = 5,
  maxQuestionCount = MAX_PREGUNTAS_POR_TAREA,
  showQuestionTypeSelector = false,
  questionTypes = ['multiple_choice'],
  onQuestionTypesChange,
  dificultad = 'intermedio',
  onDificultadChange,
  conMasTipos = false,
  tiposTocados,
  area,
  repasoLlegaron,
  sinIA,
  fuente,
}: QuizModeDialogProps) {
  // Al abrir: el docente con el enfoque de su materia (C492), o nada marcado; el alumno con el último modo que usó (cada apertura monta esto de cero: ver `QuizModeDialog`).
  const [modo, setModo] = useState<ModoDeCuestionario | null>(() =>
    rol === 'alumno' ? leerUltimoModo() : (modeCards.find((c) => c.mode === enfoqueDeLaMateria)?.mode ?? null),
  )
  const opcionesRef = useRef<Record<string, HTMLButtonElement | null>>({})
  const inputRef = useRef<HTMLInputElement | null>(null)
  const sinMovimiento = useReducedMotion()
  const idDelTitulo = useId()
  const idDeFormatos = useId()
  const idDelRango = useId()
  // El error de cantidad aparece al salir del campo, no mientras se tipea.
  const [cantidadTocada, setCantidadTocada] = useState(false)
  const [formatosAbiertos, setFormatosAbiertos] = useState(false)
  const formatosRef = useRef<HTMLDivElement | null>(null)
  // Al abrir «Formato», la lista se lleva a la vista: en una pantalla baja queda bajo el pliegue.
  useEffect(() => {
    if (formatosAbiertos) formatosRef.current?.scrollIntoView?.({ block: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [formatosAbiertos, sinMovimiento])
  // «Generar» sin modo: el motivo se destaca un momento.
  const [resaltarMotivo, setResaltarMotivo] = useState(false)
  const temporizador = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (temporizador.current !== null) window.clearTimeout(temporizador.current)
    },
    [],
  )


  const tarjetas = area
    ? modeCards.map((card) => {
        const { titulo, detalle } = tarjetaDeModo(area, card.mode)
        return { ...card, title: titulo, description: detalle }
      })
    : modeCards

  const cantidad = showQuestionCountSelector
    ? cantidadValida(questionCountValue, minQuestionCount, maxQuestionCount)
    : null
  const cantidadOk = !showQuestionCountSelector || (isQuestionCountValid && cantidad !== null)
  // CQ7b · (P2-3) Mientras la cantidad no pase lo cargado no se genera nada: sin enfoque, y el botón dice que se revisa (L27, C443).
  const soloLoCargado = Boolean(repasoLlegaron) && showQuestionCountSelector && cantidadOk && cantidad !== null && cantidad <= repasoLlegaron!
  const textosDelRepaso = PAGINA_DEL_GRUPO.tareas.masErradas
  const descripcionDelRepaso = repasoLlegaron && showQuestionCountSelector && cantidadOk && cantidad !== null
    ? soloLoCargado
      ? textosDelRepaso.dialogoSoloCargadas
      : sinIA
        ? textosDelRepaso.dialogoSinIA(repasoLlegaron)
        : textosDelRepaso.dialogoArmaMas(cantidad - repasoLlegaron, repasoLlegaron)
    : null
  const sinEnfoque = soloLoCargado || Boolean(fuente?.sinEnfoque)
  const motivo = (cantidadOk && fuente?.motivo) || motivoDeshabilitado(sinEnfoque ? 'mixto' : modo, cantidadOk, minQuestionCount, maxQuestionCount)
  const puedeGenerar = !isLoading && motivo === null
  const mostrarError = cantidadTocada && !isQuestionCountValid && questionCountValue.trim() !== ''
  const esDocente = rol === 'docente'
  const resumenDeFormatos = QUESTION_TYPE_OPTIONS.filter((o) => questionTypes.includes(o.value))
    .map((o) => o.label)
    .join(' · ')

  const moverConFlechas = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const extremo = event.key === 'Home' ? tarjetas[0].mode : tarjetas[tarjetas.length - 1].mode
      setModo(extremo)
      opcionesRef.current[extremo]?.focus()
      return
    }
    const paso =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : null
    if (paso === null) return
    event.preventDefault()
    const siguiente = modoVecino(modo, paso)
    setModo(siguiente)
    opcionesRef.current[siguiente]?.focus()
  }

  const resaltar = () => {
    setResaltarMotivo(true)
    if (temporizador.current !== null) window.clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(() => setResaltarMotivo(false), 1500)
  }

  const generar = () => {
    // Deshabilitado solo en apariencia (aria-disabled): el toque responde y lleva a lo que falta.
    if (isLoading) return
    if (!modo && !sinEnfoque) {
      const primero = opcionesRef.current[tarjetas[0].mode]
      primero?.scrollIntoView?.({ block: 'center', behavior: sinMovimiento ? 'auto' : 'smooth' })
      primero?.focus()
      resaltar()
      return
    }
    if (!puedeGenerar) {
      setCantidadTocada(true)
      inputRef.current?.focus()
      resaltar()
      return
    }
    // Sin IA el enfoque no cuenta: se pasa uno cualquiera y no se guarda como el último que eligió.
    const elegido = sinEnfoque ? 'mixto' : modo
    if (!elegido) return
    if (rol === 'alumno' && !sinEnfoque) guardarUltimoModo(elegido)
    if (showQuestionCountSelector && cantidad !== null) onSelectMode(elegido, cantidad)
    else onSelectMode(elegido)
  }

  // Con ninguno marcado, el foco entra por la primera opción.
  const entraPor = modo ?? tarjetas[0].mode

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/*
        `flex flex-col` en lugar del `grid` del base, y el `overflow-hidden` que
        estaba acá se fue: era lo que impedía scrollear. Con el contador, los
        cuatro tipos de pregunta y los tres modos, este diálogo mide 786 px —
        más que los 768 de un portátil, y bastante más que los 720 de un
        1920×1080 al 150%, donde "Examen Mixto" quedaba entero fuera de vista.

        El header queda fijo (`shrink-0`) y scrollea sólo el cuerpo: el título y
        el botón de volver tienen que seguir a la vista mientras se elige.
      */}
      <DialogContent
        className="flex max-w-md flex-col rounded-lg border-2 border-borde p-0"
        onOpenAutoFocus={(event) => {
          // L13.4: con las fuentes del banco, el foco entra por la marcada, que va primero: en una pantalla baja el
          // diálogo no abre desplazado y en el celular no se abre el teclado.
          if (fuente) {
            const marcada = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-banco-en-armar] [role=radio][aria-checked=true]')
            if (marcada) {
              event.preventDefault()
              marcada.focus()
              return
            }
          }
          // CQ7b: con cantidad, el foco entra por ella (con «solo lo cargado» es el único control con sentido).
          if (showQuestionCountSelector && inputRef.current) {
            event.preventDefault()
            inputRef.current.focus()
          }
        }}
      >
        <DialogHeader className="shrink-0 px-6 pt-6 pb-2 text-left space-y-2">
          {onBack && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="min-h-11 px-2 text-xs font-bold text-texto-suave hover:text-texto gap-1 -ml-2 self-start"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{MODO_Y_CANTIDAD.volver}</span>
            </Button>
          )}
          <DialogTitle className="text-xl font-black text-texto">{title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">
            {descripcionDelRepaso ?? description}
          </DialogDescription>
        </DialogHeader>

        {/* `min-h-0` es imprescindible: sin eso un hijo flex no baja de su
            altura de contenido y el `overflow-y-auto` nunca llega a activarse. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 space-y-3">
          {fuente?.bloque}
          {showQuestionCountSelector && (
            <div className="rounded-lg border-2 border-borde bg-superficie-base p-4 space-y-3">
              <p className="cuerpo-s font-semibold text-texto">{MODO_Y_CANTIDAD.cantidad}</p>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onDecreaseQuestionCount?.()}
                  disabled={isLoading}
                  aria-label={MODO_Y_CANTIDAD.disminuir}
                  className="min-h-11 h-auto whitespace-normal w-11 shrink-0 rounded-full p-0"
                >
                  <Minus className="h-5 w-5" />
                </Button>
                <input
                  ref={inputRef}
                  type="number"
                  inputMode="numeric"
                  min={minQuestionCount}
                  max={maxQuestionCount}
                  step={1}
                  value={questionCountValue}
                  onChange={(event) => onQuestionCountValueChange?.(event.target.value)}
                  onBlur={() => setCantidadTocada(true)}
                  disabled={isLoading}
                  className={cn(
                    'h-12 min-w-0 flex-1 rounded-lg border border-borde-control bg-superficie-tarjeta px-3 text-center titulo-xl outline-none',
                    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    mostrarError && 'border-flojo text-flojo focus-visible:ring-flojo',
                  )}
                  aria-label={MODO_Y_CANTIDAD.cantidad}
                  aria-required="true"
                  aria-invalid={mostrarError || undefined}
                  aria-describedby={idDelRango}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onIncreaseQuestionCount?.()}
                  disabled={isLoading}
                  aria-label={MODO_Y_CANTIDAD.aumentar}
                  className="min-h-11 h-auto whitespace-normal w-11 shrink-0 rounded-full p-0"
                >
                  <Plus className="h-5 w-5" />
                </Button>
              </div>
              <div className="flex justify-center gap-2" role="group" aria-label={MODO_Y_CANTIDAD.atajos}>
                {atajosEnRango(minQuestionCount, maxQuestionCount).map((n) => (
                  <Button
                    key={n}
                    type="button"
                    variant="outline"
                    onClick={() => onQuestionCountValueChange?.(String(n))}
                    disabled={isLoading}
                    aria-label={MODO_Y_CANTIDAD.atajo(n)}
                    aria-pressed={cantidad === n}
                    className={cn(
                      'min-h-11 min-w-14 gap-1 rounded-full px-4 font-bold',
                      cantidad === n && 'border-accion bg-accion-tenue font-black',
                    )}
                  >
                    {cantidad === n && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    {n}
                  </Button>
                ))}
              </div>
              <p id={idDelRango} className={cn('text-center nota', mostrarError ? 'text-flojo' : 'text-texto-suave')}>
                {mostrarError
                  ? MODO_Y_CANTIDAD.rangoInvalido(minQuestionCount, maxQuestionCount)
                  : MODO_Y_CANTIDAD.rango(minQuestionCount, maxQuestionCount)}
              </p>
            </div>
          )}

          {!sinEnfoque && (
          <>
          <p id={idDelTitulo} className="pt-1 cuerpo-s font-semibold text-texto">
            {fuente?.tituloDelEnfoque ?? (esDocente ? MODO_Y_CANTIDAD.grupoDeModosDocente : MODO_Y_CANTIDAD.grupoDeModos)}
          </p>
          <div role="radiogroup" aria-labelledby={idDelTitulo} className="space-y-2">
            {tarjetas.map(({ mode, title: modeTitle, description: modeDescription, icon: Icon }) => {
              const elegido = modo === mode
              return (
                <button
                  key={mode}
                  ref={(el) => {
                    opcionesRef.current[mode] = el
                  }}
                  type="button"
                  role="radio"
                  aria-checked={elegido}
                  tabIndex={entraPor === mode ? 0 : -1}
                  disabled={isLoading}
                  onClick={() => setModo(mode)}
                  onKeyDown={moverConFlechas}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-3 rounded-lg border-2 px-3 py-3 text-left transition-colors',
                    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    'disabled:pointer-events-none disabled:opacity-50',
                    elegido
                      ? 'border-accion bg-accion-tenue'
                      : 'border-borde bg-superficie-tarjeta hover:border-accion',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                      elegido ? 'border-accion bg-accion' : 'border-borde',
                    )}
                  >
                    {elegido && <Check className="h-3 w-3 text-texto-sobre-accion" />}
                  </span>
                  <div
                    className={cn(
                      'flex h-12 w-12 shrink-0 items-center justify-center rounded-lg',
                      elegido ? 'bg-accion text-texto-sobre-accion' : 'bg-accion-tenue text-texto',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-texto">{modeTitle}</div>
                    <div className="cuerpo-s text-texto-suave whitespace-normal">{modeDescription}</div>
                  </div>
                </button>
              )
            })}
          </div>
          </>
          )}

          {onDificultadChange && !soloLoCargado && !fuente?.sinEnfoque && (
            <fieldset className="min-w-0">
              <legend className="mb-2 block cuerpo-s font-semibold text-texto">{DIFICULTAD_AL_GENERAR.titulo}</legend>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(DIFICULTAD_AL_GENERAR.opciones) as Dificultad[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={dificultad === d}
                    disabled={isLoading}
                    onClick={() => onDificultadChange(d)}
                    className={cn(
                      'inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border-2 px-1 cuerpo-s font-semibold transition-colors',
                      'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50',
                      dificultad === d ? 'border-accion bg-accion-tenue text-texto' : 'border-borde bg-superficie-tarjeta text-texto-suave hover:border-accion',
                    )}
                  >
                    {dificultad === d && <Check className="size-4 shrink-0" aria-hidden="true" />}
                    {DIFICULTAD_AL_GENERAR.opciones[d]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {showQuestionTypeSelector && !soloLoCargado && (
            <div className="rounded-lg border-2 border-borde bg-superficie-base p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 cuerpo-s text-texto">
                  <span className="font-semibold">{MODO_Y_CANTIDAD.formatoTitulo}: </span>
                  {resumenDeFormatos}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-expanded={formatosAbiertos}
                  aria-controls={idDeFormatos}
                  onClick={() => setFormatosAbiertos((v) => !v)}
                  className="min-h-11 shrink-0 px-3 font-bold"
                >
                  {formatosAbiertos ? MODO_Y_CANTIDAD.listoFormato : MODO_Y_CANTIDAD.cambiar}
                </Button>
              </div>
              {formatosAbiertos && (
                <div id={idDeFormatos} ref={formatosRef}>
                  <QuestionTypeSelector
                    conMasTipos={conMasTipos}
                    primerToqueReemplaza={esDocente}
                    esDocente={esDocente}
                    tocado={tiposTocados}
                    value={questionTypes}
                    onChange={(next) => onQuestionTypesChange?.(next)}
                    disabled={isLoading}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        <div
          data-pie-del-dialogo
          className="shrink-0 space-y-2 border-t border-borde bg-superficie-tarjeta px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          {/* LS124b: región viva siempre montada y PRIMER hijo (fuera del flujo: el space-y no cambia); el motivo entra en ella. */}
          <Anuncio texto={fuente?.motivoYaAnunciado && motivo === fuente.motivo ? null : motivo} />
          <Button
            type="button"
            onClick={generar}
            disabled={isLoading}
            aria-disabled={motivo !== null || undefined}
            aria-describedby={motivo ? 'motivo-generar' : undefined}
            className={cn(
              'min-h-12 w-full rounded-lg text-base font-bold whitespace-normal',
              motivo !== null && 'opacity-50',
            )}
          >
            {isLoading ? <Cargando className="h-5 w-5" /> : null}
            {soloLoCargado && cantidad !== null ? textosDelRepaso.revisarCargadas(cantidad) : (fuente?.textoDelBoton ?? (modo ? textoDelBoton(modo, cantidad) : MODO_Y_CANTIDAD.generar))}
          </Button>
          {motivo && (
            <p
              id="motivo-generar"
              aria-hidden="true"
              className={cn(
                'text-center cuerpo-s transition-colors',
                resaltarMotivo ? 'font-bold text-texto' : 'text-texto-suave',
              )}
            >
              {motivo}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * LS9 · Cada apertura monta el contenido con estado de cero (modo, cantidad tocada, formatos), sin un efecto que lo reinicie.
 * El `Dialog` queda adentro y sigue montado al cerrarse, así que la animación de cierre y el foco de vuelta no cambian.
 */
export function QuizModeDialog(props: QuizModeDialogProps) {
  const aperturas = useAperturas(props.open)
  return <QuizModeDialogConEstado key={aperturas} {...props} />
}
