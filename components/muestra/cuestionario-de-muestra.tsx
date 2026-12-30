'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnswerInput, emptySelectionFor, type AnswerSelection } from '@/components/quiz-answer-inputs'
import { ExplicacionMarkdown } from '@/components/explicacion-markdown'
import { Boton } from '@/components/sistema/boton'
import { isCorrectMultipleChoice, isCorrectNumeric, isCorrectTrueFalse } from '@/lib/answer-grading'
import { PREGUNTAS_DE_MUESTRA, type NivelDeMuestra } from '@/lib/muestra'
import { DESTINO_DEL_CAMINO } from '@/lib/portada'
import { PRACTICA_SIN_CUENTA } from '@/lib/textos'
import type { Question } from '@/lib/types'

const T = PRACTICA_SIN_CUENTA.muestra

/** ¿Hay algo para comprobar? (los mismos criterios que el cuestionario real). */
function hayRespuesta(seleccion: AnswerSelection): boolean {
  switch (seleccion.type) {
    case 'multiple_choice':
    case 'true_false':
    case 'numeric':
      return seleccion.value !== null
    default:
      return false
  }
}

/** Corrección en el navegador, con las mismas funciones que el resto del motor. La muestra sólo usa tipos que no piden IA. */
function corregir(pregunta: Question, seleccion: AnswerSelection): boolean {
  if (pregunta.type === 'multiple_choice' && seleccion.type === 'multiple_choice' && seleccion.value !== null) {
    return isCorrectMultipleChoice(pregunta, seleccion.value)
  }
  if (pregunta.type === 'true_false' && seleccion.type === 'true_false' && seleccion.value !== null) {
    return isCorrectTrueFalse(pregunta, seleccion.value)
  }
  if (pregunta.type === 'numeric' && seleccion.type === 'numeric' && seleccion.value !== null) {
    return isCorrectNumeric(pregunta, seleccion.value, seleccion.texto)
  }
  return false
}

/** Lo que había que responder, en una frase, para mostrar tras fallar. */
function laCorrecta(pregunta: Question): string | null {
  if (pregunta.type === 'multiple_choice') return pregunta.options[pregunta.correctAnswer] ?? null
  if (pregunta.type === 'true_false') return pregunta.correctAnswer ? T.verdadero : T.falso
  if (pregunta.type === 'numeric') return String(pregunta.correctAnswer).replace('.', ',')
  return null
}

/**
 * AG8: la muestra para quien no tiene cuenta. Las preguntas son fijas
 * (lib/muestra.ts), se responden con los mismos componentes de respuesta que
 * el cuestionario real y se corrigen con las mismas funciones. No guarda nada
 * ni pide nada a la red.
 */
export function CuestionarioDeMuestra({ nivel }: { nivel: NivelDeMuestra }) {
  const preguntas = PREGUNTAS_DE_MUESTRA[nivel]
  const [indice, setIndice] = useState(0)
  const [seleccion, setSeleccion] = useState<AnswerSelection>(() => emptySelectionFor(preguntas[0]))
  const [comprobada, setComprobada] = useState<boolean | null>(null)
  const [aciertos, setAciertos] = useState(0)

  const terminado = indice >= preguntas.length
  // Al pasar de pregunta (o al cierre), el foco va al título: quien usa teclado o lector de pantalla no queda en un botón que ya no está.
  const titulo = useRef<HTMLHeadingElement>(null)
  const primeraVez = useRef(true)
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false
      return
    }
    titulo.current?.focus()
  }, [indice])
  const pregunta = preguntas[indice]

  function comprobar() {
    const acerto = corregir(pregunta, seleccion)
    setComprobada(acerto)
    if (acerto) setAciertos((n) => n + 1)
  }

  function siguiente() {
    const proximo = indice + 1
    setIndice(proximo)
    setComprobada(null)
    if (proximo < preguntas.length) setSeleccion(emptySelectionFor(preguntas[proximo]))
  }

  if (terminado) {
    return (
      <section aria-labelledby="muestra-cierre" className="flex w-full max-w-xl flex-col gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-6">
        <h1 id="muestra-cierre" ref={titulo} tabIndex={-1} className="titulo-l text-texto outline-none">
          {T.resultado(aciertos, preguntas.length)}
        </h1>
        <p className="cuerpo text-texto">{T.cierre}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Boton asChild>
            <Link href="/sign-in?rol=docente">{T.paraEnsenar}</Link>
          </Boton>
          <Boton asChild>
            <Link href={DESTINO_DEL_CAMINO.examen}>{T.paraEstudiar}</Link>
          </Boton>
          <Boton asChild variante="secundario">
            <Link href="/probar">{T.otroNivel}</Link>
          </Boton>
          <Boton asChild variante="secundario">
            <Link href="/">{T.volver}</Link>
          </Boton>
        </div>
        <p className="nota text-texto-suave">{T.sinGuardar}</p>
      </section>
    )
  }

  const esUltima = indice === preguntas.length - 1

  return (
    <section aria-label={T.titulo} className="flex w-full max-w-xl flex-col gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-5 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <p className="nota font-semibold text-texto-suave">
          {nivel} · {T.pregunta(indice + 1, preguntas.length)}
        </p>
        <progress
          className="h-2 w-24 shrink-0 appearance-none overflow-hidden rounded-full border-0 bg-superficie-suave [&::-moz-progress-bar]:bg-accion [&::-webkit-progress-bar]:bg-superficie-suave [&::-webkit-progress-value]:bg-accion"
          max={preguntas.length}
          value={indice + (comprobada === null ? 0 : 1)}
          aria-label={T.pregunta(indice + 1, preguntas.length)}
        />
      </header>

      <h1 ref={titulo} tabIndex={-1} className="titulo-m text-texto outline-none">
        {pregunta.question}
      </h1>

      <AnswerInput
        key={pregunta.id}
        question={pregunta}
        selection={seleccion}
        submitted={comprobada !== null}
        isCorrect={comprobada}
        onChange={setSeleccion}
      />

      {/* LS118b · La región viva está siempre montada (vacía no ocupa lugar) y el texto entra adentro: una región que nace con el texto no se anuncia. */}
      <div role="status" className="empty:sr-only">
        {comprobada !== null && (
          <div className="flex flex-col gap-2 rounded-md border border-borde bg-superficie-suave p-4">
            <p className="cuerpo font-bold text-texto">{comprobada ? T.acerto : T.erro}</p>
            {!comprobada && laCorrecta(pregunta) && (
              <p className="cuerpo-s text-texto">
                {T.laRespuesta} <strong>{laCorrecta(pregunta)}</strong>
              </p>
            )}
            <ExplicacionMarkdown content={pregunta.explanation} tamano="compacto" nivelBase={2} />
          </div>
        )}
      </div>

      <div className="flex">
        {comprobada === null ? (
          <Boton ancho onClick={comprobar} disabled={!hayRespuesta(seleccion)}>
            {T.comprobar}
          </Boton>
        ) : (
          <Boton ancho onClick={siguiente}>
            {esUltima ? T.verResultado : T.siguiente}
          </Boton>
        )}
      </div>
    </section>
  )
}
