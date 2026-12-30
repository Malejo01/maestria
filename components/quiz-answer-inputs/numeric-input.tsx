'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { Card } from '@/components/ui/card'
import { SignosDelTeclado } from './signos-del-teclado'
import { cn } from '@/lib/utils'
import { corregirNumerica, leerRespuesta, textoDelMotivo } from '@/lib/fraccion'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { formatearNumero, respuestaNumerica } from '@/lib/numeros'
import { esFactorizacion, factorizacionEnLatex, leerProducto, textoDeFactorizacion, type MotivoDeFactorizacion } from '@/lib/factorizacion'
import { llevaBarra } from '@/lib/notacion-matematica'
import { CAMPO_DE_RESPUESTA, ETIQUETAS_ACCESIBLES, RESPUESTA_NUMERICA as RN, TECLADO_MATEMATICO } from '@/lib/textos'
import dynamic from 'next/dynamic'

/**
 * O18: el teclado matemático se baja recién cuando una pregunta lo muestra
 * (no lo necesitan ni /aulas ni las preguntas de opción múltiple). Ocupa su
 * lugar mientras llega, para que la pantalla no salte.
 */
const BarraMatematica = dynamic(() => import('./barra-matematica').then((m) => m.BarraMatematica), {
  ssr: false,
  loading: () => <div className="min-h-11" aria-hidden="true" />,
})
import type { NumericQuestion } from '@/lib/types'

const MOTIVOS_DE_FACTORIZACION: string[] = ['no_primo', 'producto_distinto', 'sin_factorizar', 'ilegible']

/**
 * Lo que vale lo escrito. L3: en una factorización, el producto (`2x2x3x5` →
 * 60), que no es un número para `leerRespuesta`; la corrección mira el texto.
 */
function leer(texto: string, question: NumericQuestion, factoriza: boolean): number | null {
  if (factoriza) return leerProducto(texto)?.valor ?? null
  return leerRespuesta(texto, { admiteMixto: question.admiteMixto })?.valor ?? null
}

interface NumericInputProps {
  question: NumericQuestion
  value: number | null
  submitted: boolean
  /** El número leído y el texto tal cual (K2: la forma importa en una fracción). */
  onChange: (value: number | null, texto: string) => void
  isCorrect?: boolean | null
  disabled?: boolean
  /** EQD7.1: la correcta la dibuja quien llama, después de «Respuesta incorrecta» (`CorreccionNumerica`). */
  correccionAparte?: boolean
}

/**
 * La respuesta correcta de una numérica mal contestada, con su margen y su motivo.
 * K2: si el valor era el correcto pero la forma no (`6/8` por la irreducible), se le dice por qué.
 */
export function CorreccionNumerica({ question, value, texto }: { question: NumericQuestion; value: number | null; texto?: string }) {
  const factoriza = esFactorizacion(question)
  const escrito = texto ?? (value === null ? '' : formatearNumero(value))
  const parsed = leer(escrito, question, factoriza)
  const motivo = parsed !== null && (value === null || parsed === value) ? corregirNumerica(question, parsed, escrito).motivo : undefined
  return (
    <Card className="p-3 rounded-lg border border-logrado/30 bg-logrado-fondo text-center">
      <span className="cuerpo-s font-semibold text-logrado">
        {RN.respuestaCorrecta}{' '}
        <LaTeXRenderer
          content={
            factoriza
              ? factorizacionEnLatex(question.correctAnswer)
              : respuestaNumerica(question.correctAnswer, question.tolerance, question.fraccion)
          }
        />
      </span>
      {motivo && MOTIVOS_DE_FACTORIZACION.includes(motivo) && (
        <p className="mt-1 cuerpo-s text-texto">
          {textoDeFactorizacion(motivo as MotivoDeFactorizacion, question.correctAnswer)}
        </p>
      )}
      {motivo && !MOTIVOS_DE_FACTORIZACION.includes(motivo) && question.fraccion && (
        <p className="mt-1 cuerpo-s text-texto">
          <LaTeXRenderer content={textoDelMotivo(motivo as 'sin_simplificar' | 'no_es_fraccion', question.fraccion)} />
        </p>
      )}
    </Card>
  )
}

/**
 * Entrada de una respuesta numérica.
 *
 * Era `type="number"`, y eso rompía el caso más común de este país: la mayoría
 * de los navegadores **descartan la coma decimal** en un input numérico, así
 * que un alumno en es-AR que escribía `3,5` obtenía un valor vacío. El botón
 * "Verificar" quedaba deshabilitado sin decir por qué, y el alumno no tenía
 * forma de saber que el problema era el separador decimal.
 *
 * Ahora es texto libre interpretado con `parseNumericAnswer`, que ya entendía
 * coma, punto, fracción (`7/4`), LaTeX (`\frac{7}{4}`) y porcentaje — un módulo
 * escrito, testeado y sin usar en este camino.
 *
 * Aceptar más formas no alcanza por sí solo: si el alumno escribe `1/2` y no
 * ve qué entendimos, no puede detectar que quisimos leer otra cosa. Por eso el
 * input devuelve la interpretación en pantalla ("Leímos: 0,5") y avisa **antes**
 * de enviar cuando no puede interpretar nada.
 */
export function NumericInput({ question, value, submitted, onChange, isCorrect, disabled = false, correccionAparte = false }: NumericInputProps) {
  // LS438: dos respuestas numéricas en la misma pantalla (la revisión del docente) no pueden repetir el id que el campo señala.
  const idUnico = useId()
  const idAyuda = `${idUnico}-ayuda`
  const idError = `${idUnico}-error`
  /**
   * El texto crudo es la fuente de verdad de este componente, y no se
   * sincroniza nunca desde `value`: el padre sólo conoce el número ya
   * interpretado, así que copiar de vuelta perdería la forma que el alumno
   * escribió (`1/2` se volvería `0,5` mientras tipea). El engine remonta este
   * componente por pregunta con `key`, de modo que el inicializador alcanza
   * para que el estado no sobreviva a la pregunta que lo originó.
   */
  const [raw, setRaw] = useState(() => (value === null ? '' : formatearNumero(value)))

  // K2: lee también el número mixto (`1 1/2`) si la pregunta lo admite, y
  // conserva la fracción tal como la escribió.
  const factoriza = esFactorizacion(question)
  const conBarra = llevaBarra({ ...question, esFactorizacion: factoriza })
  const campo = useRef<HTMLInputElement>(null)
  const lectura = useMemo(
    () => (factoriza ? null : leerRespuesta(raw, { admiteMixto: question.admiteMixto })),
    [raw, question.admiteMixto, factoriza],
  )
  const parsed = factoriza ? leer(raw, question, true) : (lectura?.valor ?? null)
  const esFraccion = Boolean(question.fraccion)
  const hasText = raw.trim().length > 0
  const noSeEntiende = hasText && parsed === null
  // K1: `1.500` se lee mil quinientos. Se le dice siempre, aunque el número
  // mostrado coincida con lo que escribió: quien quiso decir 1,5 tiene que verlo.
  const usaPuntoDeMiles = !factoriza && parsed !== null && /^\s*[+-]?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?\s*$/.test(raw)

  // LS12: ya corregida, el campo muestra lo que VALIÓ (en una tarea, la primera respuesta que fijó el servidor) y no
  // lo que se escribió después. Si lo escrito se lee igual, se deja tal cual (`1/2` no se vuelve `0,5`).
  const campoVisible = submitted && value !== null && parsed !== value ? formatearNumero(value) : raw

  const textoDelCampo = factoriza
    ? TECLADO_MATEMATICO.factorizacion.placeholder
    : esFraccion
      ? CAMPO_DE_RESPUESTA.fraccion
      : CAMPO_DE_RESPUESTA.numero

  return (
    <div className="space-y-3">
      <input
        ref={campo}
        // `text`, no `number`: es el arreglo. `inputMode="decimal"` sigue
        // pidiéndole al celular el teclado numérico, que es lo único que
        // valía la pena de `type="number"`. L3: con la barra, el teclado de
        // texto: el numérico no tiene `^` ni `x`.
        type="text"
        inputMode={conBarra ? 'text' : 'decimal'}
        autoComplete="off"
        value={campoVisible}
        onChange={(event) => {
          const next = event.target.value
          setRaw(next)
          onChange(leer(next, question, factoriza), next)
        }}
        disabled={submitted || disabled}
        placeholder={textoDelCampo}
        // El placeholder no es una etiqueta: el campo se nombra con el mismo texto.
        aria-label={submitted && isCorrect === null ? `${textoDelCampo} ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` : textoDelCampo}
        aria-required="true"
        aria-invalid={noSeEntiende}
        aria-describedby={noSeEntiende ? idError : !hasText && !submitted ? idAyuda : undefined}
        className={cn(
          'w-full p-4 rounded-lg border-2 bg-superficie-tarjeta/80 cuerpo-l font-bold text-center transition-all',
          !submitted && !noSeEntiende && 'border-borde-control focus:border-accion',
          !submitted && noSeEntiende && 'border-flojo focus:border-flojo',
          submitted && isCorrect === null && 'border-accion bg-superficie-suave border-4',
          submitted && isCorrect && 'border-logrado bg-logrado-fondo border-4',
          submitted && isCorrect === false && 'border-flojo bg-flojo/10 border-4'
        )}
      />

      {/* En todas las numéricas, no según la respuesta: si no, la delatarían. Con la barra no: ella ya trae los dos signos. */}
      {!conBarra && !submitted && !disabled && (
        <SignosDelTeclado
          campo={campo}
          valor={raw}
          alCambiar={(next) => {
            setRaw(next)
            onChange(leer(next, question, factoriza), next)
          }}
        />
      )}

      {conBarra && (
        <BarraMatematica
          campo={campo}
          valor={raw}
          deshabilitada={submitted || disabled}
          alCambiar={(next) => {
            setRaw(next)
            onChange(leer(next, question, factoriza), next)
          }}
        />
      )}

      {/* Qué entendimos. Sólo cuando aporta algo: si el alumno escribió "3,5"
          y leímos 3,5, repetírselo es ruido; el valor está en confirmar las
          formas que se transforman — fracciones, LaTeX, porcentajes. */}
      {!submitted && !factoriza && parsed !== null && !(esFraccion && lectura?.fraccion) && (usaPuntoDeMiles || formatearNumero(parsed) !== raw.trim()) && (
        <p className="text-center cuerpo-s text-texto-suave">
          {RN.leimos} <strong className="text-texto">{formatearNumero(parsed)}</strong>
          {usaPuntoDeMiles ? ' (el punto separa los miles)' : ''}
        </p>
      )}

      {!submitted && !hasText && (
        <p id={idAyuda} className="text-center nota text-texto-suave">
          {factoriza ? (
            TECLADO_MATEMATICO.factorizacion.ayuda
          ) : esFraccion ? (
            <>
              {RN.fraccionConBarra} <code>3/4</code>
              {question.admiteMixto ? <>{RN.oMixto} <code>1 1/2</code></> : null}.
            </>
          ) : (
            <>
              {RN.decimales} <code>0,75</code> o <code>0.75</code>{RN.puntoMiles}{' '}
              <code>1.500</code> {RN.esMilQuinientos}
            </>
          )}
        </p>
      )}

      {/* El aviso llega ANTES de enviar, que es todo el punto: con el input
          viejo el alumno se quedaba mirando un botón deshabilitado y sin causa. */}
      {!submitted && noSeEntiende && factoriza && (
        <p id={idError} className="text-center cuerpo-s text-flojo">
          {textoDeFactorizacion('ilegible', question.correctAnswer)}
        </p>
      )}

      {!submitted && noSeEntiende && !factoriza && (
        <p id={idError} className="text-center cuerpo-s text-flojo">
          {RN.noEntendimos}<code>3,5</code>{RN.conPunto}<code>3.5</code>{RN.comoFraccion}<code>7/2</code>)
          {question.admiteMixto ? <>{RN.mixto}<code>1 1/2</code>)</> : null}.
        </p>
      )}

      {submitted && isCorrect === false && !correccionAparte && <CorreccionNumerica question={question} value={value} texto={raw} />}
    </div>
  )
}
