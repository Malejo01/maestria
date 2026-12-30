'use client'

import { AlertCircle, CheckCircle, CircleMinus, Clock, Lightbulb, XCircle } from 'lucide-react'
import { EnsayoEnHistorial, esEnsayoGuardado } from '@/components/alumno/ensayo-en-historial'
import { ExplicacionMarkdown } from '@/components/explicacion-markdown'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { estadoDeLaCorta, leerMarcaDelDocente } from '@/lib/cortas-revisadas'
import { esPuntajeParcial, puntajeDe } from '@/lib/answer-grading'
import { PANTALLA_DE_RESULTADOS, ENSAYO, GUARDADO_DEL_RESULTADO, MI_PROGRESO, RESULTADOS, REVISION_DEL_CUESTIONARIO } from '@/lib/textos'
import type { AttemptAnswer } from '@/lib/types'
import { cn } from '@/lib/utils'
import { formatAttemptAnswerText, partesDeRespuestaGuardada } from './texto-de-respuesta'
import { RespuestaDibujada } from '@/components/respuesta-dibujada'

/**
 * AF4: las respuestas de UN intento, una por una. Lo correcto va en verde de
 * token y lo errado en naranja (el sistema no usa rojo). Pedir la explicación
 * de un error es una acción explícita; la lógica vive en la página.
 */
export function DetalleDelIntento({
  respuestas,
  cargando,
  fallo,
  alReintentar,
  explicaciones,
  explicando,
  alExplicar,
  esPractica,
}: {
  /** EQB34.2 · Sin tarea no hay docente que corrija: cambia lo que dice una corta sin calificar. */
  esPractica?: boolean
  respuestas: AttemptAnswer[] | undefined
  cargando: boolean
  /** LS336b: el pedido falló: aviso con «Reintentar ahora». */
  fallo?: boolean
  alReintentar?: () => void
  explicaciones: Record<string, string>
  explicando: string | null
  alExplicar: (respuesta: AttemptAnswer) => void
}) {
  if (cargando) {
    return (
      <p className="cuerpo-s flex items-center justify-center gap-2 py-4 text-texto-suave" role="status">
        <Cargando className="size-5" /> {MI_PROGRESO.cargandoDetalles}
      </p>
    )
  }
  if (!respuestas && fallo) {
    return (
      <div className="cuerpo-s flex flex-wrap items-center justify-center gap-2 py-2 text-center text-texto" role="alert">
        <span>{MI_PROGRESO.sinDetalles}</span>
        {alReintentar && (
          <Boton variante="secundario" onClick={alReintentar}>
            {GUARDADO_DEL_RESULTADO.reintentar}
          </Boton>
        )}
      </div>
    )
  }
  if (!respuestas) return <p className="cuerpo-s py-2 text-center text-texto-suave">{MI_PROGRESO.sinDetalles}</p>

  // EQF7 · Una errada sin la correcta: la tarea deja otro intento (lib/intento-del-alumno-server.ts). Se dice una vez, arriba.
  const faltaLaCorrecta =
    !esPractica &&
    respuestas.some(
      (r) =>
        !r.is_correct &&
        r.answer_payload?.noCuenta !== true &&
        !esEnsayoGuardado(r.question_type, r.answer_payload) &&
        !(r.question_type === 'short_answer' && estadoDeLaCorta(r.answer_payload, r.is_correct) === 'sin-calificar') &&
        formatAttemptAnswerText(r, 'correct') === '',
    )

  return (
    <>
    {faltaLaCorrecta && <p className="nota mb-3 text-texto-suave" data-correcta-mas-tarde="">{MI_PROGRESO.correctaMasTarde}</p>}
    <ol role="list" className="flex flex-col gap-3">
      {respuestas.map((respuesta, i) => {
        // AL0: vacía cuando la clave no viene: ni «Correcta:» ni explicación (la IA la diría).
        // EQB34.2 · Mismo criterio que el resultado (EQB33.1): la corta que nadie calificó no está bien ni mal.
        const pendiente = respuesta.question_type === 'short_answer' && estadoDeLaCorta(respuesta.answer_payload, respuesta.is_correct) === 'sin-calificar'
        const textoPendiente = esPractica ? MI_PROGRESO.quedoSinCalificar : MI_PROGRESO.esperaATuDocente
        // EQE3 · La que suma una parte no va en verde con «Bien».
        // EQE5.2: ni bien ni mal.
        const noCuenta = respuesta.answer_payload?.noCuenta === true
        const parcial = !pendiente && respuesta.is_correct === true && esPuntajeParcial(respuesta.answer_payload?.puntaje)
        const correcta = pendiente || esEnsayoGuardado(respuesta.question_type, respuesta.answer_payload) ? '' : formatAttemptAnswerText(respuesta, 'correct')
        return (
          <li key={respuesta.id}>
            {esEnsayoGuardado(respuesta.question_type, respuesta.answer_payload) ? (
              // W5: el ensayo, en corrección o con la devolución del docente.
              <EnsayoEnHistorial numero={i + 1} consigna={respuesta.question_text} payload={respuesta.answer_payload ?? {}} />
            ) : (
              <div
                className={cn(
                  'rounded-md border p-3',
                  noCuenta || pendiente || parcial ? 'border-borde bg-superficie-tarjeta' : respuesta.is_correct ? 'border-logrado bg-logrado-fondo' : 'border-flojo bg-flojo-fondo',
                )}
              >
                <div className="flex items-start gap-2">
                  {noCuenta ? (
                    <CircleMinus role="img" aria-label={REVISION_DEL_CUESTIONARIO.noContar.marca} className="mt-0.5 size-5 shrink-0 text-texto-suave" strokeWidth={TRAZO_ICONO} />
                  ) : pendiente ? (
                    <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-texto-suave" strokeWidth={TRAZO_ICONO} />
                  ) : parcial ? (
                    <CircleMinus role="img" aria-label={MI_PROGRESO.revisadaValoracion.parcial} className="mt-0.5 size-5 shrink-0 text-texto-suave" strokeWidth={TRAZO_ICONO} />
                  ) : respuesta.is_correct ? (
                    <CheckCircle role="img" aria-label={MI_PROGRESO.bien} className="mt-0.5 size-5 shrink-0 text-logrado" strokeWidth={TRAZO_ICONO} />
                  ) : (
                    <XCircle role="img" aria-label={MI_PROGRESO.mal} className="mt-0.5 size-5 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <p className="cuerpo-s flex gap-1 font-semibold text-texto">
                      <span className="shrink-0">{i + 1}.</span> <LaTeXRenderer content={respuesta.question_text} className="min-w-0 break-words" />
                    </p>
                    {noCuenta && <p className="nota font-semibold text-texto" data-no-cuenta="">{MI_PROGRESO.noCuenta}</p>}
                    <RevisadaPorTuProfe payload={respuesta.answer_payload} />
                    {respuesta.answer_payload?.claveCorregida === true && <p className="nota text-texto">{MI_PROGRESO.claveCorregida}</p>}
                    {pendiente && <p className="nota font-semibold text-texto">{textoPendiente}</p>}
                    {!respuesta.is_correct && (
                      <>
                        <div className="nota flex flex-col gap-1 text-texto">
                          <p>
                            {MI_PROGRESO.tuRespuesta} <RespuestaDibujada partes={partesDeRespuestaGuardada(respuesta, 'selected')} />
                          </p>
                          {correcta && (
                            <p>
                              {MI_PROGRESO.correcta} <RespuestaDibujada partes={partesDeRespuestaGuardada(respuesta, 'correct')} />
                            </p>
                          )}
                        </div>
                        {explicaciones[respuesta.id] ? (
                          <div className="flex items-start gap-2 rounded-md border border-accion-tenue-borde bg-accion-tenue p-3">
                            <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accion" strokeWidth={TRAZO_ICONO} />
                            <ExplicacionMarkdown content={explicaciones[respuesta.id]} tamano="compacto" className="flex-1" />
                          </div>
                        ) : respuesta.question_type === 'short_answer' || !correcta ? null : (
                          <Boton
                            variante="secundario"
                            className="self-start"
                            onClick={() => alExplicar(respuesta)}
                            disabled={explicando === String(respuesta.id)}
                          >
                            {explicando === String(respuesta.id) ? (
                              <>
                                <Cargando className="size-4" />
                                {RESULTADOS.cargando}
                              </>
                            ) : (
                              <>
                                <AlertCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                                {RESULTADOS.explicarError}
                              </>
                            )}
                          </Boton>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ol>
    </>
  )
}

/** BO3 · La docente revisó esta respuesta corta: se dice, con su valoración y la nota que le dejó, si la hay. */
function RevisadaPorTuProfe({ payload }: { payload: Record<string, unknown> | null | undefined }) {
  const marca = leerMarcaDelDocente(payload)
  // EQE2.1: sin revisar, la que la IA dio por parcial dice cuánto suma (en la práctica no queda `correccionIa`). Un ensayo lo dice en su devolución.
  if (!marca) return esPuntajeParcial(payload?.puntaje) && !payload?.estadoDeCorreccion ? <p className="nota text-texto">{PANTALLA_DE_RESULTADOS.parcialEnLaNota(puntajeDe({ puntaje: payload?.puntaje }))}</p> : null
  return (
    <div className="nota flex flex-col gap-0.5 text-texto" data-revisada-por-tu-profe="">
      <p className="font-semibold">
        {MI_PROGRESO.revisadaPorTuProfe}: {MI_PROGRESO.revisadaValoracion[marca.valoracion]}
        {marca.valoracion === 'parcial' && <span className="block font-normal text-texto">{ENSAYO.cuentaEnLaNota(puntajeDe({ isCorrect: true, puntaje: payload?.puntaje }))}</span>}
      </p>
      {marca.nota && <p className="whitespace-pre-line">{marca.nota}</p>}
    </div>
  )
}
