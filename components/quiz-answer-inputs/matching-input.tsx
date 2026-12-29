'use client'

import { useMemo } from 'react'
import { Check, X } from 'lucide-react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { conFormulas } from './con-formulas'
import { useComaDecimal } from '@/components/notacion-decimal'
import { textoLegible, textosLegibles } from '@/lib/formula-legible'
import { barajarFijo, respuestasDelEmparejamiento } from '@/lib/tipos-moodle'
import { cn } from '@/lib/utils'
import type { MatchingQuestion } from '@/lib/types'
import { ETIQUETAS_ACCESIBLES, TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'

const normal = (t: string | null | undefined) => (t ?? '').replace(/\s+/g, ' ').trim()

/** Lo que entra en una línea de la lista a 390 px, con margen. */
const LARGO_QUE_ENTRA = 32

/**
 * Ronda T · F3 — Emparejamiento: cada elemento con una lista de respuestas
 * (las de los pares y los distractores, barajadas siempre igual para esa
 * pregunta). Una lista nativa: se usa con el teclado y con el lector de
 * pantalla sin nada extra. Al enviar, cada renglón dice si estuvo bien y,
 * si no, cuál era.
 */
export function MatchingInput({
  question,
  selected,
  submitted,
  disabled = false,
  onChange,
  sinCorregir = false,
}: {
  question: MatchingQuestion
  selected: (string | null)[]
  submitted: boolean
  disabled?: boolean
  onChange: (value: (string | null)[]) => void
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}) {
  const respuestas = useMemo(() => barajarFijo(respuestasDelEmparejamiento(question), question.id), [question])
  // EQD7.1: en la lista no se puede dibujar. El `value` sigue siendo el original.
  const decimales = useComaDecimal()
  const enTexto = useMemo(() => textosLegibles(respuestas, decimales), [respuestas, decimales])

  return (
    <div className="space-y-3">
      <p className="cuerpo-s font-semibold text-texto-suave">{T.emparejamiento.consigna}</p>
      <ol role="list" className="space-y-3">
        {question.pairs.map((par, i) => {
          const elegida = selected[i] ?? null
          const bien = submitted && !sinCorregir && normal(elegida) === normal(par.right)
          const mal = submitted && !sinCorregir && !bien
          return (
            <li
              key={i}
              className={cn(
                'space-y-2 rounded-lg border-2 bg-superficie-tarjeta/80 p-4',
                !submitted && 'border-borde',
                sinCorregir && 'border-4 border-accion bg-superficie-suave',
                bien && 'border-4 border-logrado bg-logrado-fondo',
                mal && 'border-4 border-flojo bg-flojo/10',
              )}
            >
              <div className="flex items-start gap-2 cuerpo-l font-semibold text-texto">
                {bien && <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-logrado" strokeWidth={TRAZO_ICONO} />}
                {mal && <X aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />}
                <LaTeXRenderer content={par.left} className="min-w-0 break-words" />
              </div>
              <select
                className="cuerpo-s h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto disabled:opacity-90"
                aria-label={`${T.emparejamiento.pareja(textoLegible(par.left, decimales))}${bien ? ` ${ETIQUETAS_ACCESIBLES.correccion.bien}` : mal ? ` ${ETIQUETAS_ACCESIBLES.correccion.mal}` : sinCorregir ? ` ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` : ''}`}
                value={elegida ?? ''}
                disabled={submitted || disabled}
                data-pareja={i}
                onChange={(e) => {
                  const nuevo = [...selected]
                  nuevo[i] = e.target.value || null
                  onChange(nuevo)
                }}
              >
                <option value="">{T.emparejamiento.elegir}</option>
                {respuestas.map((r, j) => (
                  <option key={r} value={r}>
                    {enTexto[j]}
                  </option>
                ))}
              </select>
              {/* EQC1.8: la lista es de una línea y a 390 px corta una respuesta larga: se la muestra entera (el lector ya la dice con la lista). */}
              {elegida && textoLegible(elegida, decimales).length > LARGO_QUE_ENTRA && (
                <p data-elegida="" aria-hidden="true" className="nota break-words text-texto"><LaTeXRenderer content={elegida} /></p>
              )}
              {mal && <p className="nota font-semibold text-texto">{conFormulas(T.emparejamiento.correcta(par.right))}</p>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
