'use client'

import { Fragment, useMemo, useState } from 'react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { conFormulas, conNombre, llevaFormula } from './con-formulas'
import { textosLegibles } from '@/lib/formula-legible'
import { useComaDecimal } from '@/components/notacion-decimal'
import { barajarFijo, partesDelTexto } from '@/lib/tipos-moodle'
import { cn } from '@/lib/utils'
import type { GapsQuestion } from '@/lib/types'
import { ETIQUETAS_ACCESIBLES, TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'

/**
 * Ronda T · F5 — Completar los huecos de un texto.
 *
 *  - `gapselect` (seleccionar): en cada hueco, una lista con las palabras.
 *  - `ddwtos` (arrastrar): un banco de palabras; se toca una palabra y
 *    después el hueco (también con teclado y lector de pantalla, sin
 *    arrastrar). Tocar un hueco lleno lo vacía. Cada palabra va en un solo
 *    hueco.
 *
 * `elegidas[i]` es el índice en `choices` de lo puesto en el hueco i+1.
 */
export function GapsInput({
  question,
  elegidas,
  submitted,
  disabled = false,
  onChange,
  sinCorregir = false,
}: {
  question: GapsQuestion
  elegidas: (number | null)[]
  submitted: boolean
  disabled?: boolean
  onChange: (elegidas: (number | null)[]) => void
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}) {
  const partes = useMemo(() => partesDelTexto(question.text), [question.text])
  const orden = useMemo(() => barajarFijo(question.choices.map((_, i) => i), question.id), [question])
  // EQD7.1: donde no se dibuja (la lista, los nombres, los anuncios), la palabra en texto.
  const decimales = useComaDecimal()
  const enTexto = useMemo(() => textosLegibles(question.choices, decimales), [question.choices, decimales])
  const [enMano, setEnMano] = useState<number | null>(null)
  const bloqueado = submitted || disabled
  const arrastrar = question.type === 'ddwtos'

  // Arrastrar: cada palabra va en un solo hueco (se saca de donde estaba).
  // Seleccionar: cada lista es independiente, como en Moodle.
  // LS355: lo que oye quien usa un lector de pantalla (tomar, poner, sacar y soltar una palabra).
  const [anuncio, setAnuncio] = useState('')
  const poner = (hueco: number, valor: number | null) => {
    const nuevo = arrastrar ? elegidas.map((v) => (valor !== null && v === valor ? null : v)) : [...elegidas]
    nuevo[hueco] = valor
    onChange(nuevo)
  }

  const estadoDe = (hueco: number) => (!submitted ? null : sinCorregir ? 'sin_corregir' : elegidas[hueco] === hueco ? 'bien' : 'mal')

  // LS355: Escape suelta la palabra que se tomó (y no cierra el diálogo que pueda haber alrededor).
  function alTeclear(evento: React.KeyboardEvent<HTMLDivElement>) {
    if (evento.key !== 'Escape' || enMano === null) return
    evento.stopPropagation()
    setAnuncio(T.huecos.anuncio.soltaste(enTexto[enMano]))
    setEnMano(null)
  }

  return (
    <div className="space-y-4" onKeyDown={alTeclear}>
      <p className="cuerpo-s font-semibold text-texto-suave">{arrastrar ? T.huecos.consignaArrastrar : T.huecos.consignaSeleccionar}</p>
      <p role="status" className="sr-only">
        {anuncio}
      </p>
      <div className="rounded-lg border-2 border-borde bg-superficie-tarjeta/80 p-4 cuerpo-l font-normal leading-10 text-texto" data-texto-con-huecos>
        {partes.map((parte, i) => {
          if (parte.tipo === 'texto') return <LaTeXRenderer key={i} content={parte.texto} className="!inline" />
          const h = parte.hueco - 1
          const estado = estadoDe(h)
          const sufijo = estado === 'bien' ? ` ${ETIQUETAS_ACCESIBLES.correccion.bien}` : estado === 'mal' ? ` ${ETIQUETAS_ACCESIBLES.correccion.mal}` : estado === 'sin_corregir' ? ` ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` : ''
          const clases = cn(
            'mx-1 inline-flex min-h-11 min-w-24 items-center justify-center rounded-md border-2 px-2 align-middle cuerpo-l font-semibold',
            !estado && 'border-borde-control bg-superficie-tarjeta',
            estado === 'bien' && 'border-logrado bg-logrado-fondo',
            estado === 'mal' && 'border-flojo bg-flojo/10',
            estado === 'sin_corregir' && 'border-accion bg-accion-tenue',
          )
          if (!arrastrar) {
            return (
              <select
                key={i}
                className={cn(clases, 'cuerpo-s')}
                aria-label={`${T.huecos.hueco(parte.hueco)}${sufijo}`}
                value={elegidas[h] ?? ''}
                disabled={bloqueado}
                data-hueco={parte.hueco}
                data-estado-hueco={estado ?? undefined}
                onChange={(e) => poner(h, e.target.value === '' ? null : Number(e.target.value))}
              >
                <option value="">{T.huecos.elegir}</option>
                {orden.map((c) => (
                  <option key={c} value={c}>
                    {enTexto[c]}
                  </option>
                ))}
              </select>
            )
          }
          const puesta = elegidas[h]
          const conFormulaPuesta = puesta !== null && puesta !== undefined && llevaFormula(question.choices[puesta])
          return (
            <button
              key={i}
              type="button"
              className={clases}
              // Con una fórmula puesta, el nombre sale del contenido: axe toma el texto del KaTeX como visible y lo compara con el `aria-label`.
              aria-label={conFormulaPuesta ? undefined : `${T.huecos.huecoCon(parte.hueco, puesta === null || puesta === undefined ? null : enTexto[puesta])}${sufijo}`}
              disabled={bloqueado}
              data-hueco={parte.hueco}
              data-estado-hueco={estado ?? undefined}
              onClick={() => {
                if (enMano !== null) {
                  poner(h, enMano)
                  setAnuncio(T.huecos.anuncio.puesta(enTexto[enMano], parte.hueco))
                  setEnMano(null)
                } else if (puesta !== null && puesta !== undefined) {
                  poner(h, null)
                  setAnuncio(T.huecos.anuncio.sacada(enTexto[puesta], parte.hueco))
                }
              }}
            >
              {puesta === null || puesta === undefined ? ' ' : conFormulaPuesta ? conNombre(question.choices[puesta], `${T.huecos.huecoCon(parte.hueco, enTexto[puesta])}${sufijo}`) : conFormulas(question.choices[puesta])}
            </button>
          )
        })}
      </div>

      {arrastrar && !bloqueado && (
        <div className="space-y-2">
          <p className="nota text-texto-suave">{enMano === null ? T.huecos.tocaPalabra : conFormulas(T.huecos.tocaHueco(question.choices[enMano]))}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label={T.huecos.banco}>
            {orden.map((c) => {
              const usada = elegidas.includes(c)
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={enMano === c}
                  disabled={usada}
                  data-palabra={c}
                  onClick={() => {
                    setEnMano(enMano === c ? null : c)
                    setAnuncio(enMano === c ? T.huecos.anuncio.soltaste(enTexto[c]) : T.huecos.anuncio.tomaste(enTexto[c]))
                  }}
                  className={cn(
                    'min-h-11 rounded-full border-2 px-4 cuerpo-l font-semibold',
                    enMano === c ? 'border-accion bg-accion text-texto-sobre-accion' : 'border-borde-control bg-superficie-tarjeta text-texto',
                    usada && 'opacity-40',
                  )}
                >
                  {conNombre(question.choices[c], enTexto[c])}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {submitted && !sinCorregir && elegidas.some((v, i) => v !== i) && (
        <p className="nota font-semibold text-logrado">
          {/* Cada palabra se dibuja sola: dos con «$» (dinero) no forman una fórmula. */}
          {T.huecos.correctas([])}
          {partes.flatMap((p) => (p.tipo === 'hueco' ? [question.choices[p.hueco - 1] ?? ''] : [])).map((palabra, i) => (
            <Fragment key={i}>
              {i > 0 && ' · '}
              {conFormulas(palabra)}
            </Fragment>
          ))}
        </p>
      )}
    </div>
  )
}
