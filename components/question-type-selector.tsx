'use client'

import { useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DEFAULT_QUESTION_TYPES, QUESTION_TYPE_OPTIONS, type QuestionTypeOption } from '@/lib/question-types'
import { alternarTipo, esSoloLaDeDefecto } from '@/lib/seleccion-de-tipos'
import { esTipoMoodle } from '@/lib/tipos-moodle'
import { TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'
import type { QuestionType } from '@/lib/types'

/** El orden de los que van a la vista: la respuesta larga, justo después de la corta. */
const ORDEN_A_LA_VISTA: QuestionType[] = ['multiple_choice', 'true_false', 'short_answer', 'essay', 'numeric']

interface QuestionTypeSelectorProps {
  value: QuestionType[]
  onChange: (next: QuestionType[]) => void
  disabled?: boolean
  className?: string
  /**
   * Ronda T · F8: los tipos "como en Moodle" (varias correctas,
   * emparejamiento, ordenamiento, huecos, palabra faltante, calculada), en un
   * grupo aparte. Sólo para el docente: son para llevar a Moodle.
   */
  conMasTipos?: boolean
  /** W5: los de "Más tipos" que el perfil del área pone primero (el ensayo, en las conceptuales). */
  sugeridos?: readonly QuestionType[]
  /** AZ7 · Con `alumno`, las descripciones le hablan a quien practica («Escribís la respuesta…»). */
  variante?: 'docente' | 'alumno'
  /** BO4 · Solo el selector de la docente en Armar: mientras sea la de defecto, el primer toque la reemplaza. */
  primerToqueReemplaza?: boolean
  /**
   * BO4b · Si la docente ya tocó los tipos. Lo lleva el padre: al desmontar y volver a montar el selector
   * (reabrir el diálogo, volver de otro paso) no se pierde. Sin esto, el selector lo recuerda solo mientras esté montado.
   */
  tocado?: boolean
  /** BO4b · Avisa al padre el primer toque que cambió algo. */
  onTocar?: () => void
  /** BO4b · Es el selector de la docente: sus chips miden 44 px (el del alumno no se toca). */
  esDocente?: boolean
  /** BW2 · Se pueden destildar todos: quien lo usa avisa por qué no deja generar. */
  permiteVacio?: boolean
  /** BW2 · Tipos que no se ofrecen (la numérica en una materia sin unidades cuantitativas). */
  ocultos?: readonly QuestionType[]
}

/**
 * Multi-select chips for which question types the generator may use.
 * Always keeps at least one type selected — an empty selection would
 * silently fall back to multiple_choice server-side, which is confusing
 * when the checkboxes on screen show nothing checked.
 *
 * F8: los cuatro de siempre a la vista; los de Moodle, en "Más tipos (como en
 * Moodle)", que se abre solo si ya hay alguno elegido.
 */
export function QuestionTypeSelector({ value, onChange, disabled = false, className, conMasTipos = false, sugeridos = [], variante = 'docente', primerToqueReemplaza = false, tocado: tocadoDelPadre, onTocar, esDocente = false, permiteVacio = false, ocultos = [] }: QuestionTypeSelectorProps) {
  const sinMovimiento = useReducedMotion()
  const idDelGrupo = useId()
  // BM2d: «Respuesta larga» va a la vista, al lado de «Respuesta corta» (sólo el docente la corrige).
  const aLaVista = (tipo: QuestionType) => !esTipoMoodle(tipo) || (conMasTipos && tipo === 'essay')
  const deSiempre = QUESTION_TYPE_OPTIONS.filter((o) => aLaVista(o.value) && !ocultos.includes(o.value)).sort((a, b) => ORDEN_A_LA_VISTA.indexOf(a.value) - ORDEN_A_LA_VISTA.indexOf(b.value))
  const deMoodle = conMasTipos
    ? QUESTION_TYPE_OPTIONS.filter((o) => esTipoMoodle(o.value) && !aLaVista(o.value)).sort((a, b) => Number(sugeridos.includes(b.value)) - Number(sugeridos.includes(a.value)))
    : []
  const elegidosDeMoodle = value.filter((t) => esTipoMoodle(t) && !aLaVista(t)).length
  const [abierto, setAbierto] = useState(elegidosDeMoodle > 0)

  const [tocadoPropio, setTocadoPropio] = useState(false)
  const tocado = tocadoDelPadre ?? tocadoPropio
  // BO4b · El anuncio vale solo para el valor que dejó el toque: si `value` cambia por fuera (sugeridos, reset), no se muestra.
  const [aviso, setAviso] = useState<{ texto: string; valor: QuestionType[] } | null>(null)
  const igual = (a: QuestionType[], b: QuestionType[]) => a.length === b.length && a.every((t) => b.includes(t))
  const anuncio = aviso && igual(aviso.valor, value) ? aviso.texto : ''

  const toggle = (type: QuestionType) => {
    if (disabled) return
    const intacto = primerToqueReemplaza && !tocado && esSoloLaDeDefecto(value, DEFAULT_QUESTION_TYPES)
    const { siguiente, reemplazo } = alternarTipo(value, type, intacto, permiteVacio)
    if (siguiente.length === value.length && siguiente.every((t) => value.includes(t))) return
    if (primerToqueReemplaza) {
      setTocadoPropio(true)
      onTocar?.()
    }
    if (reemplazo) {
      const etiqueta = (t: QuestionType) => QUESTION_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t
      setAviso({ texto: T.reemplazo(etiqueta(type), value.map(etiqueta).join(', ')), valor: siguiente })
    } else {
      setAviso(null)
    }
    onChange(siguiente)
  }

  const chip = ({ value: type, label, description, descripcionAlumno, Icon }: QuestionTypeOption) => {
    const isSelected = value.includes(type)
    return (
      <button
        key={type}
        type="button"
        disabled={disabled}
        onClick={() => toggle(type)}
        aria-pressed={isSelected}
        data-tipo-de-pregunta={type}
        className={cn(
          'flex items-start gap-2 rounded-lg border p-3 text-left transition-colors disabled:opacity-50 disabled:pointer-events-none',
          esDocente && 'min-h-11',
          isSelected ? 'border-accion bg-superficie-suave text-texto' : 'border-borde bg-superficie-tarjeta text-texto-suave hover:border-borde-fuerte',
        )}
      >
        <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block cuerpo-s font-semibold leading-tight">{label}</span>
          <span className={cn('block nota leading-snug', isSelected && 'text-texto')}>{variante === 'alumno' ? (descripcionAlumno ?? description) : description}</span>
          {sugeridos.includes(type) && <span className="mt-1 block nota font-semibold text-texto">{T.masTipos.sugerido}</span>}
        </span>
      </button>
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* BO4: región viva siempre montada; avisa cuando el primer toque reemplazó al de defecto. */}
      <p role="status" aria-live="polite" className="sr-only" data-aviso-de-reemplazo>
        {anuncio}
      </p>
      <div className="grid grid-cols-2 gap-2">{deSiempre.map(chip)}</div>
      {deMoodle.length > 0 && (
        <div className="rounded-lg border border-borde">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left cuerpo-s font-semibold text-texto"
            aria-expanded={abierto}
            aria-controls={idDelGrupo}
            onClick={() => setAbierto((a) => !a)}
          >
            <span>
              {T.masTipos.titulo}
              {elegidosDeMoodle > 0 && <span className="ml-2 font-normal text-texto-suave">{T.masTipos.elegidos(elegidosDeMoodle)}</span>}
            </span>
            <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 transition-transform', abierto && 'rotate-180')} />
          </button>
          <AnimatePresence initial={false}>
            {abierto && (
              <motion.div
                id={idDelGrupo}
                initial={sinMovimiento ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={sinMovimiento ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={{ duration: sinMovimiento ? 0 : 0.18 }}
                className="overflow-hidden"
              >
                <div className="space-y-2 px-3 pb-3">
                  <p className="nota text-texto-suave">{T.masTipos.detalle}</p>
                  {/* A 360-390 px, "Emparejamiento" no entra en media columna: una sola. */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{deMoodle.map(chip)}</div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
