'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, Check, X } from 'lucide-react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { conFormulas } from './con-formulas'
import { textosLegibles } from '@/lib/formula-legible'
import { useComaDecimal } from '@/components/notacion-decimal'
import { moverEnOrden } from '@/lib/tipos-moodle'
import { cn } from '@/lib/utils'
import type { OrderingQuestion } from '@/lib/types'
import { ETIQUETAS_ACCESIBLES, TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'

/**
 * Ronda T · F4 — Ordenamiento: la lista arranca barajada (nunca ya ordenada)
 * y cada elemento sube o baja con sus botones (teclado, lector de pantalla y
 * dedo, sin arrastrar). Al enviar, cada lugar dice si quedó bien y, si no,
 * cuál iba ahí.
 */
export function OrderingInput({
  question,
  orden,
  submitted,
  disabled = false,
  onChange,
  sinCorregir = false,
}: {
  question: OrderingQuestion
  /** Los índices de `items`, en el orden en que los dejó el alumno. */
  orden: number[]
  submitted: boolean
  disabled?: boolean
  onChange: (orden: number[]) => void
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}) {
  const sinMovimiento = useReducedMotion()
  const decimales = useComaDecimal()
  const bloqueado = submitted || disabled
  const raiz = useRef<HTMLDivElement>(null)
  // LS355: lo que se anuncia después de mover, y a qué elemento hay que devolverle el foco (al reordenar, el navegador puede soltarlo).
  const [anuncio, setAnuncio] = useState('')
  const seguir = useRef<{ indice: number; dir: 'subir' | 'bajar' } | null>(null)

  function mover(lugar: number, dir: 'subir' | 'bajar') {
    const indice = orden[lugar]
    const delta = dir === 'subir' ? -1 : 1
    onChange(moverEnOrden(orden, lugar, delta))
    setAnuncio(T.ordenamiento.movido(textosLegibles(question.items, decimales)[indice] ?? '', lugar + delta + 1, orden.length))
    seguir.current = { indice, dir }
  }

  useLayoutEffect(() => {
    const destino = seguir.current
    if (!destino) return
    seguir.current = null
    const fila = raiz.current?.querySelector(`[data-elemento-orden="${destino.indice}"]`)
    const propio = fila?.querySelector<HTMLButtonElement>(`button[data-mover="${destino.dir}"]`)
    const otro = fila?.querySelector<HTMLButtonElement>(`button[data-mover="${destino.dir === 'subir' ? 'bajar' : 'subir'}"]`)
    ;(propio && !propio.disabled ? propio : otro)?.focus()
  }, [orden])

  return (
    <div ref={raiz} className="space-y-3">
      <p className="cuerpo-s font-semibold text-texto-suave">{T.ordenamiento.consigna}</p>
      <p role="status" className="sr-only">
        {anuncio}
      </p>
      <ol role="list" className="space-y-2" aria-label={T.ordenamiento.lista}>
        {orden.map((indice, lugar) => {
          const bien = submitted && !sinCorregir && indice === lugar
          const mal = submitted && !sinCorregir && indice !== lugar
          const texto = question.items[indice] ?? ''
          return (
            <motion.li
              key={indice}
              layout={sinMovimiento ? false : 'position'}
              transition={{ duration: 0.18 }}
              data-elemento-orden={indice}
              className={cn(
                'rounded-lg border-2 bg-superficie-tarjeta/80 p-3',
                !submitted && 'border-borde',
                sinCorregir && 'border-4 border-accion bg-superficie-suave',
                bien && 'border-4 border-logrado bg-logrado-fondo',
                mal && 'border-4 border-flojo bg-flojo/10',
              )}
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-md cuerpo-s font-bold tabular-nums',
                    bien ? 'bg-logrado text-texto-sobre-accion' : mal ? 'bg-flojo text-texto-sobre-accion' : 'bg-superficie-suave text-texto',
                  )}
                >
                  {bien ? <Check className="size-4" strokeWidth={TRAZO_ICONO} /> : mal ? <X className="size-4" strokeWidth={TRAZO_ICONO} /> : lugar + 1}
                </span>
                <span className="min-w-0 flex-1 break-words cuerpo-l font-semibold text-texto">
                  <LaTeXRenderer content={texto} />
                  {sinCorregir && <span className="sr-only"> {ETIQUETAS_ACCESIBLES.correccion.sinCorregir}</span>}
                  {bien && <span className="sr-only"> {ETIQUETAS_ACCESIBLES.correccion.bien}</span>}
                  {mal && <span className="sr-only"> {ETIQUETAS_ACCESIBLES.correccion.mal}</span>}
                </span>
                {!bloqueado && (
                  <span className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className="flex size-11 items-center justify-center rounded-md border border-borde text-texto hover:border-accion disabled:opacity-40"
                      aria-label={T.ordenamiento.subir(textosLegibles(question.items, decimales)[indice])}
                      data-mover="subir"
                      disabled={lugar === 0}
                      onClick={() => mover(lugar, 'subir')}
                    >
                      <ArrowUp className="size-5" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </button>
                    <button
                      type="button"
                      className="flex size-11 items-center justify-center rounded-md border border-borde text-texto hover:border-accion disabled:opacity-40"
                      aria-label={T.ordenamiento.bajar(textosLegibles(question.items, decimales)[indice])}
                      data-mover="bajar"
                      disabled={lugar === orden.length - 1}
                      onClick={() => mover(lugar, 'bajar')}
                    >
                      <ArrowDown className="size-5" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </button>
                  </span>
                )}
              </div>
              {mal && <p className="nota mt-2 font-semibold text-texto">{conFormulas(T.ordenamiento.iba(lugar + 1, question.items[lugar] ?? ''))}</p>}
            </motion.li>
          )
        })}
      </ol>
    </div>
  )
}
