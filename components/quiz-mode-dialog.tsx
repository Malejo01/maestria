'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { tarjetaDeModo } from '@/lib/area-interfaz'
import type { AreaId } from '@/lib/areas'
import { Cargando } from '@/components/sistema/cargando'

import { BookOpen, Calculator, ChevronLeft, Minus, Plus } from 'lucide-react'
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
import { MODO_Y_CANTIDAD } from '@/lib/textos'
import {
  atajosEnRango,
  cantidadValida,
  guardarUltimoModo,
  leerUltimoModo,
  modoVecino,
  motivoDeshabilitado,
  textoDelBoton,
  type ModoDeCuestionario,
} from '@/lib/modo-y-cantidad'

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
  /** Ronda T · F8: los tipos como en Moodle (sólo el docente). */
  conMasTipos?: boolean
  /** Ronda T · A4: con el área, los modos dicen lo que significan en ella. */
  area?: AreaId
}

const modeCards = [
  {
    mode: 'teorico' as const,
    title: 'Teoría',
    description: 'Conceptos, definiciones, propiedades y fundamentos.',
    icon: BookOpen,
  },
  {
    mode: 'practico' as const,
    title: 'Ejercicios',
    description: 'Resolución de ejercicios, cuentas y aplicación directa.',
    icon: Calculator,
  },
  {
    mode: 'mixto' as const,
    title: 'Teoría y ejercicios',
    description: 'Combina ejercicios teóricos y prácticos.',
    icon: BookOpen,
  },
]

export function QuizModeDialog({
  open,
  onOpenChange,
  onSelectMode,
  rol,
  onBack,
  isLoading = false,
  title = 'Elegir tipo de cuestionario',
  description = 'Elegí si querés preguntas de teoría, de ejercicios o de las dos.',
  showQuestionCountSelector = true,
  questionCountValue = '10',
  onQuestionCountValueChange,
  onDecreaseQuestionCount,
  onIncreaseQuestionCount,
  isQuestionCountValid = true,
  minQuestionCount = 5,
  maxQuestionCount = 50,
  showQuestionTypeSelector = false,
  questionTypes = ['multiple_choice'],
  onQuestionTypesChange,
  conMasTipos = false,
  area,
}: QuizModeDialogProps) {
  const [modo, setModo] = useState<ModoDeCuestionario | null>(null)
  const opcionesRef = useRef<Record<string, HTMLButtonElement | null>>({})

  // Al abrir: el docente sin nada marcado; el alumno con el último modo que usó.
  useEffect(() => {
    if (!open) return
    setModo(rol === 'alumno' ? leerUltimoModo() : null)
  }, [open, rol])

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
  const motivo = motivoDeshabilitado(modo, cantidadOk, minQuestionCount, maxQuestionCount)
  const puedeGenerar = !isLoading && motivo === null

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

  const generar = () => {
    if (!modo || !puedeGenerar) return
    if (rol === 'alumno') guardarUltimoModo(modo)
    if (showQuestionCountSelector && cantidad !== null) onSelectMode(modo, cantidad)
    else onSelectMode(modo)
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
      <DialogContent className="flex max-w-md flex-col rounded-3xl border-2 p-0">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-2 text-left space-y-2">
          {onBack && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="min-h-11 px-2 text-xs font-bold text-muted-foreground hover:text-foreground gap-1 -ml-2 self-start"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{MODO_Y_CANTIDAD.volver}</span>
            </Button>
          )}
          <DialogTitle className="text-xl font-black text-foreground">{title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">
            {description}
          </DialogDescription>
        </DialogHeader>

        {/* `min-h-0` es imprescindible: sin eso un hijo flex no baja de su
            altura de contenido y el `overflow-y-auto` nunca llega a activarse. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 space-y-3">
          {showQuestionCountSelector && (
            <div className="rounded-2xl border-2 border-border/70 bg-muted/20 p-4 space-y-3">
              <p className="text-sm font-semibold text-foreground">{MODO_Y_CANTIDAD.cantidad}</p>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onDecreaseQuestionCount?.()}
                  disabled={isLoading}
                  aria-label={MODO_Y_CANTIDAD.disminuir}
                  className="h-11 w-11 shrink-0 rounded-full p-0"
                >
                  <Minus className="h-5 w-5" />
                </Button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={minQuestionCount}
                  max={maxQuestionCount}
                  step={1}
                  value={questionCountValue}
                  onChange={(event) => onQuestionCountValueChange?.(event.target.value)}
                  disabled={isLoading}
                  className={cn(
                    'h-12 min-w-0 flex-1 rounded-md border bg-background px-3 text-center text-3xl font-black outline-none',
                    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    !isQuestionCountValid && 'border-flojo text-flojo focus-visible:ring-flojo',
                  )}
                  aria-label={MODO_Y_CANTIDAD.cantidad}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onIncreaseQuestionCount?.()}
                  disabled={isLoading}
                  aria-label={MODO_Y_CANTIDAD.aumentar}
                  className="h-11 w-11 shrink-0 rounded-full p-0"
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
                      'min-h-11 min-w-14 rounded-full px-4 font-bold',
                      cantidad === n && 'border-accion bg-accion-tenue',
                    )}
                  >
                    {n}
                  </Button>
                ))}
              </div>
              <p className={cn('text-center text-xs', isQuestionCountValid ? 'text-muted-foreground' : 'text-flojo')}>
                {isQuestionCountValid
                  ? MODO_Y_CANTIDAD.rango(minQuestionCount, maxQuestionCount)
                  : MODO_Y_CANTIDAD.rangoInvalido(minQuestionCount, maxQuestionCount)}
              </p>
            </div>
          )}

          {showQuestionTypeSelector && (
            <div className="rounded-2xl border-2 border-border/70 bg-muted/20 p-4 space-y-2">
              <p className="text-sm font-semibold text-foreground">Tipos de pregunta</p>
              <QuestionTypeSelector
                conMasTipos={conMasTipos}
                value={questionTypes}
                onChange={(next) => onQuestionTypesChange?.(next)}
                disabled={isLoading}
              />
            </div>
          )}

          <div role="radiogroup" aria-label={MODO_Y_CANTIDAD.grupoDeModos} className="space-y-3">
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
                    'flex min-h-11 w-full items-center gap-4 rounded-2xl border-2 px-4 py-4 text-left transition-colors',
                    'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                    'disabled:pointer-events-none disabled:opacity-50',
                    elegido
                      ? 'border-accion bg-accion-tenue'
                      : 'border-border bg-background hover:border-accion',
                  )}
                >
                  <div
                    className={cn(
                      'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
                      elegido ? 'bg-accion text-texto-sobre-accion' : 'bg-accion-tenue text-foreground',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-foreground">{modeTitle}</div>
                    <div className="text-sm text-muted-foreground whitespace-normal">{modeDescription}</div>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="space-y-2 pt-1">
            <Button
              type="button"
              onClick={generar}
              disabled={!puedeGenerar}
              aria-describedby={motivo ? 'motivo-generar' : undefined}
              className="min-h-12 w-full rounded-2xl text-base font-bold whitespace-normal"
            >
              {isLoading ? <Cargando className="h-5 w-5" /> : null}
              {modo ? textoDelBoton(modo, cantidad) : MODO_Y_CANTIDAD.generar}
            </Button>
            {motivo && (
              <p id="motivo-generar" role="status" aria-live="polite" className="text-center text-sm text-muted-foreground">
                {motivo}
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
