'use client'

import { nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import type { ElementType, ReactNode } from 'react'
import { Calendar, ChevronDown } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { notaConEscala } from '@/lib/nota'
import { aprueba, NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { resumenDeAciertos } from '@/lib/resultado-practica'
import { MI_PROGRESO, NOTA_PARCIAL } from '@/lib/textos'
import type { QuizAttempt } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Para comparar palabras: sin tildes, mayúsculas ni signos, y con un espacio en cada punta. */
const palabras = (texto: string) =>
  ` ${texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

/**
 * EQC1.9 · El título de la tarjeta (la tarea, o «Práctica») y la materia para la línea chica; `null` si el título ya la
 * nombra. Sin `title` (el repaso de un intento suelto no lo trae) no se sabe qué fue: se llama como la materia.
 */
function encabezado({ title, subject, topics, assignment_id, tarea_quitada }: QuizAttempt): { titulo: string; materia: string | null } {
  if (title === undefined) return { titulo: subject, materia: null }
  // EQC7.2 · Una práctica dice de qué tema fue, con lo que ya viene en el intento.
  const [tema, ...otros] = [...new Set((topics ?? []).map((t) => nombreDeTemaParaAlumno(t.trim())).filter(Boolean))]
  const practica = tema ? MI_PROGRESO.practicaDe(tema, otros.length) : MI_PROGRESO.practica
  const sinNombre = tarea_quitada ? MI_PROGRESO.tareaQuitada : assignment_id === null ? practica : MI_PROGRESO.tarea
  const titulo = title?.trim() || sinNombre
  return { titulo, materia: palabras(titulo).includes(palabras(subject)) ? null : subject }
}

/**
 * AF4: un cuestionario hecho, como una fila de lista. El encabezado es un
 * botón de verdad (Tab y Enter lo alcanzan; `aria-expanded` dice si está
 * abierto) y el detalle va debajo, fuera del botón.
 */
export function IntentoDelHistorial({
  intento,
  Icono,
  fecha,
  abierto,
  alAlternar,
  children,
}: {
  intento: QuizAttempt
  Icono: ElementType
  fecha: string
  abierto: boolean
  alAlternar: () => void
  /** El detalle de las respuestas; se muestra sólo abierto. */
  children: ReactNode
}) {
  const { titulo, materia } = encabezado(intento)
  const nombre = (
    <>
      <span title={titulo} className="cuerpo-s break-words [overflow-wrap:anywhere] font-bold text-texto">{titulo}</span>
      {materia && <span className="nota [overflow-wrap:anywhere] text-texto-suave">{materia}</span>}
    </>
  )

  if (intento.diagnostico) {
    // AK: un diagnóstico no lleva nota ni respuestas para el alumno.
    return (
      <li className="self-start rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <span className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-superficie-suave text-accion">
            <Icono aria-hidden="true" className="size-5" strokeWidth={TRAZO_ICONO} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            {nombre}
            <span className="cuerpo-s text-texto">
              {palabras(titulo).includes(' diagnostico ') ? MI_PROGRESO.hechoEl(fecha) : MI_PROGRESO.diagnosticoHecho(fecha)}
            </span>
            <span className="nota text-texto-suave">{MI_PROGRESO.diagnosticoSinNota}</span>
          </span>
        </span>
      </li>
    )
  }
  // BJ7: una materia de «Me preparo solo» no lleva nota: ni «Aprobado» ni «x/10»; sólo cuántas salieron bien.
  // BX5: solo una tarea de grupo lleva nota. Una práctica libre (`assignment_id: null`) cuenta aciertos, como «Me preparo solo».
  // EQC1.9: una tarea borrada también cae acá, a propósito: ya no se sabe si era un diagnóstico (AK: sin nota para el alumno).
  const sinNota = intento.autodidacta === true || intento.assignment_id === null
  const aprobado = !sinNota && aprueba(Number(intento.score))
  // EQB34.2 · Como en el resultado: los aciertos son sobre las calificadas.
  const aciertos = intento.correct_answers ?? 0
  const calificadas = intento.incorrect_answers === undefined ? intento.total_questions : aciertos + Number(intento.incorrect_answers)
  // EQB36.1 · Una tarea sin nada calificado no tiene nota todavía, como en el resultado y en la tarjeta.
  const sinCorregir = !sinNota && calificadas === 0 && intento.total_questions > 0
  // EQB39.2 · Con algo calificado y algo pendiente la nota es por ahora: ni «Aprobado» ni «Para repasar».
  const pendientes = sinNota || sinCorregir ? 0 : Math.max(0, intento.total_questions - calificadas)
  // EQE3 · La nota no sale de «correctas sobre calificadas»: alguna respuesta sumó una parte.
  const conParciales = !sinNota && intento.incorrect_answers !== undefined && calificadas > 0 && Math.abs(Number(intento.score) - (aciertos / calificadas) * 10) > 0.05
  const modo = MI_PROGRESO.modos[intento.mode as 'teorico' | 'practico' | 'mixto'] ?? intento.mode

  return (
    <li className="self-start rounded-lg border border-borde bg-superficie-tarjeta">
      <button
        type="button"
        data-intento={intento.id}
        aria-expanded={abierto}
        onClick={alAlternar}
        className="flex min-h-11 w-full items-start justify-between gap-3 rounded-lg p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
      >
        <span className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-superficie-suave text-accion">
            <Icono aria-hidden="true" className="size-5" strokeWidth={TRAZO_ICONO} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            {nombre}
            <span className="flex flex-wrap items-center gap-2">
              <span className="nota rounded-sm bg-superficie-suave px-2 py-0.5 text-texto">{modo}</span>
              {sinCorregir && <span className="nota font-semibold text-texto">{MI_PROGRESO.esperaATuDocente}</span>}
              {pendientes > 0 && <span className="nota font-semibold text-texto">{NOTA_PARCIAL.tuDocente(pendientes)}</span>}
              {!sinNota && !sinCorregir && pendientes === 0 && (
                <span
                  className={cn(
                    'nota rounded-sm px-2 py-0.5 font-semibold',
                    aprobado ? 'bg-logrado-fondo text-logrado' : 'border border-borde-fuerte bg-superficie-suave text-texto',
                  )}
                >
                  {aprobado ? MI_PROGRESO.aprobado : MI_PROGRESO.desaprobado}
                </span>
              )}
              {!sinNota && !sinCorregir && pendientes === 0 && !aprobado && <span className="nota text-texto-suave">{MI_PROGRESO.notaMinima(NOTA_DE_APROBACION)}</span>}
            </span>
            <span className="nota flex items-center gap-1 whitespace-nowrap text-texto-suave">
              <Calendar aria-hidden="true" className="size-3" strokeWidth={TRAZO_ICONO} />
              {fecha}
            </span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right">
            {sinCorregir ? null : sinNota ? (
              <span className="nota whitespace-nowrap text-texto">{resumenDeAciertos(aciertos, calificadas) || MI_PROGRESO.quedoSinCalificar}</span>
            ) : (
              <>
                {pendientes > 0 && <span className="nota block whitespace-nowrap text-texto-suave">{NOTA_PARCIAL.porAhora}</span>}
                <span className={cn('titulo-m block leading-none', pendientes > 0 ? 'text-texto' : aprobado ? 'text-logrado' : 'text-flojo')}>
                  {notaConEscala(intento.score)}
                </span>
                {/* EQB35.2 · Con cortas pendientes, el «2/3» dice de qué es. */}
                <span className="nota whitespace-nowrap text-texto-suave">
                  {/* EQE3 · Con respuestas que sumaron una parte, «2/2» al lado de un 5 se contradice. */}
                  {conParciales ? MI_PROGRESO.conPuntosParciales : calificadas > 0 && calificadas < intento.total_questions
                    ? MI_PROGRESO.sobreCalificadas(aciertos, calificadas)
                    : `${intento.correct_answers}/${calificadas}`}
                </span>
              </>
            )}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn('size-5 text-texto-suave transition-transform', abierto && 'rotate-180')}
            strokeWidth={TRAZO_ICONO}
          />
        </span>
      </button>
      {abierto && <div className="border-t border-borde p-4">{children}</div>}
    </li>
  )
}
