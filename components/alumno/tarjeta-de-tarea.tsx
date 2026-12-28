'use client'

import { anioEnAR, fechaConCeroYAnioAR, fechaCortaConCeroAR, fechaYHoraNumAR } from '@/lib/fecha-ar'
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import { Anuncio } from '@/components/sistema/anuncio'
import { BotonQueEspera } from '@/components/sistema/boton-que-espera'
import { Cargando } from '@/components/sistema/cargando'
import { almacenDelNavegador, cargarBorrador, evaluarBorrador, resumenDeBorrador } from '@/lib/borrador-cuestionario'
import { ASSIGNMENT_STATE_LABEL } from '@/lib/classrooms'
import { tamanoDeTarea } from '@/lib/diagnostico'
import { notaConEscala } from '@/lib/nota'
import { useAppStore } from '@/lib/store'
import { ETIQUETAS_ACCESIBLES, MI_PROGRESO, NOTA_PARCIAL, MIS_TAREAS_ALUMNO as T } from '@/lib/textos'
import type { StudentAssignment } from '@/lib/types'
import { obtenerViewerId } from '@/lib/viewer-cliente'

/** LS47 · «29/11»: sólo el día, para «Se cerró el 29/11». LS47b: con el año («29/11/2025») si es de otro año que el actual. */
function formatDay(value: string): string {
  const fecha = new Date(value)
  const otroAnio = anioEnAR(fecha) !== anioEnAR(new Date())
  return otroAnio ? fechaConCeroYAnioAR(fecha) : fechaCortaConCeroAR(fecha)
}

function formatDate(value: string | null): string {
  if (!value) return ''
  return fechaYHoraNumAR(value)
}

/**
 * EQC1.5 · Cuántas preguntas respondió en el borrador de esta tarea en este dispositivo, o `null` si no hay uno que sirva.
 * Misma clave y mismas comprobaciones que components/quiz-borrador.tsx. La tarjeta no tiene las preguntas, así que
 * `'preguntas'` (lo último que mira `evaluarBorrador`) solo puede compararse por cantidad; si el docente editó una,
 * el cuestionario lo descarta al abrir.
 *
 * EQC12.2: `'cambio'` si lo empezado es de una tarea con otra cantidad de preguntas (el cuestionario lo va a descartar).
 */
function useRespondidasDelBorrador(asignacionId: number | undefined, preguntas: number, duenioDeLaLista?: string): number | 'cambio' | null {
  // EQC6.4: con el dueño de la lista alcanza; lo que la pestaña recuerda puede ser de quien entró antes en este aparato.
  const [idPedido, setViewerId] = useState<string | null>(null)
  const viewerId = duenioDeLaLista ?? idPedido
  useEffect(() => {
    if (asignacionId === undefined || duenioDeLaLista) return
    let vigente = true
    void obtenerViewerId().then((id) => {
      if (vigente) setViewerId(id)
    })
    return () => {
      vigente = false
    }
  }, [asignacionId, duenioDeLaLista])

  // Al salir del cuestionario (o si se respondió en otra pestaña) se vuelve a leer.
  const suscribir = useCallback((avisar: () => void) => {
    const dejar = useAppStore.subscribe(avisar)
    window.addEventListener('storage', avisar)
    return () => {
      dejar()
      window.removeEventListener('storage', avisar)
    }
  }, [])
  const leer = () => {
    if (!viewerId || asignacionId === undefined) return null
    const borrador = cargarBorrador(almacenDelNavegador(), viewerId, `tarea-${asignacionId}`)
    if (!borrador) return null
    const evaluacion = evaluarBorrador(borrador, { ahora: new Date() })
    if (!evaluacion.valido && evaluacion.motivo !== 'preguntas') return null
    const { respondidas, total } = resumenDeBorrador(borrador)
    if (respondidas === 0) return null
    return total === preguntas ? respondidas : 'cambio'
  }
  // En el servidor no hay almacén: el primer dibujo es siempre sin borrador.
  return useSyncExternalStore(suscribir, leer, () => null)
}

/** EQD3.1 · Desde cuándo se avisa que abrir la tarea está tardando. */
const ESPERA_LENTA_MS = 6_000

function useTarda(abriendo: boolean): boolean {
  const [tarda, setTarda] = useState(false)
  useEffect(() => {
    if (!abriendo) return
    const id = window.setTimeout(() => setTarda(true), ESPERA_LENTA_MS)
    return () => {
      window.clearTimeout(id)
      setTarda(false)
    }
  }, [abriendo])
  return tarda
}

/**
 * Una tarea en Mis tareas del alumno. L5: la segunda línea empieza por cuántas
 * preguntas tiene y cuánto lleva ("15 preguntas · unos 20 min"), para poder
 * elegir una corta.
 */
export function TarjetaDeTarea({
  assignment,
  asignacionId,
  duenioDeLaLista,
  materia,
  docente,
  principal,
  abriendo,
  otraAbriendo = false,
  alEmpezar,
  ancla,
  extra,
  sinEntregar = false,
}: {
  assignment: Pick<
    StudentAssignment,
    'title' | 'questionCount' | 'state' | 'dueAt' | 'opensAt' | 'attemptsUsed' | 'maxAttempts' | 'bestScore' | 'tipo' | 'ultimoIntentoId' | 'sinCalificar' | 'porCorregir'
  >
  /** EQC1.5 · Para buscar lo que quedó empezado en este dispositivo. */
  asignacionId?: number
  /** EQC6.4: de quién es la lista en pantalla. */
  duenioDeLaLista?: string
  materia: string
  docente: string
  /** Un solo azul: la primera tarea para hacer es la principal. */
  principal: boolean
  abriendo: boolean
  /** EQC1.14: se está abriendo otra tarea; esta no responde hasta que termine. */
  otraAbriendo?: boolean
  alEmpezar: () => void
  /** P3: el id del elemento, para que un aviso de la campanita lleve a esta tarea (`/aulas?tarea=12`). */
  ancla?: string
  /** AK2: lo que va debajo de la tarjeta (con los intentos usados, «Practicar los mismos temas»). */
  extra?: ReactNode
  /** EQD6.2 · Se cerró sin que la entregara (ver `noLaEntrego`). */
  sinEntregar?: boolean
}) {
  const tarda = useTarda(abriendo)
  const disponible = assignment.state === 'disponible'
  // LS47: vencida no admite intentos: sin «Te queda… intento» y sin un botón apagado que no lleva a nada.
  const vencida = assignment.state === 'vencida' && assignment.dueAt !== null
  // AD1: un diagnóstico no es una tarea con nota: lleva su etiqueta y su aviso, y nunca muestra «tu mejor nota».
  const esDiagnostico = assignment.tipo === 'diagnostico'
  const delBorrador = useRespondidasDelBorrador(disponible ? asignacionId : undefined, assignment.questionCount, duenioDeLaLista)
  const respondidas = typeof delBorrador === 'number' ? delBorrador : null
  // EQC12.4 · Entregar borra el borrador, así que el que hay es del intento en curso (el primero o cualquiera).
  const cambiada = disponible && delBorrador === 'cambio'
  const empezada = disponible && respondidas !== null
  // EQC1.5 · Lo que todavía no abrió no tiene intentos que contar; con lo empezado, «sin empezar» sería falso.
  const sinIntentosQueContar = assignment.state === 'programada' || (empezada && assignment.maxAttempts === null && assignment.attemptsUsed === 0)
  // EQC7.3 · De un diagnóstico ya rendido alcanza con «Ya lo rendiste» (abajo).
  const yaRendido = esDiagnostico && assignment.state === 'sin_intentos' && assignment.attemptsUsed > 0
  return (
    <li
      id={ancla}
      className="flex scroll-mt-24 flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 data-[destacada]:border-accion data-[destacada]:ring-2 data-[destacada]:ring-accion-tenue-borde sm:flex-row sm:flex-wrap sm:items-center"
    >
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {esDiagnostico && <p className="nota font-semibold text-texto-suave">{T.diagnostico.etiqueta}</p>}
        <h3 className="cuerpo text-texto">{assignment.title}</h3>
        <p className="nota text-texto-suave">
          {[materia, docente, assignment.dueAt ? T.hasta(formatDate(assignment.dueAt)) : null].filter(Boolean).join(' · ')}
        </p>
        <p className="nota mt-1 text-texto-suave">
          {[
            assignment.questionCount > 0 ? tamanoDeTarea(assignment.questionCount) : null,
            vencida ? T.seCerro(formatDay(assignment.dueAt!)) : disponible || yaRendido ? null : ASSIGNMENT_STATE_LABEL[assignment.state],
            sinEntregar ? (esDiagnostico ? T.diagnostico.noLoRendiste : T.noLaEntregaste) : null,
            assignment.opensAt && assignment.state === 'programada' ? T.desde(formatDate(assignment.opensAt)) : null,
            empezada ? T.respondidas(respondidas, assignment.questionCount) : null,
            // Cerrada, como la vencida: lo ya hecho sí; «Te quedan…» prometería algo que no se puede.
            vencida || assignment.state === 'cerrada'
              ? assignment.attemptsUsed > 0
                ? T.hechaAntesDeCerrar(assignment.attemptsUsed)
                : null
              : sinIntentosQueContar || yaRendido
                ? null
                : T.intentos(assignment.attemptsUsed, assignment.maxAttempts),
            assignment.bestScore !== null && !esDiagnostico
              ? assignment.porCorregir
                ? `${NOTA_PARCIAL.porAhora}: ${notaConEscala(assignment.bestScore)} · ${NOTA_PARCIAL.tuDocente(assignment.porCorregir)}`
                : T.mejorNota(notaConEscala(assignment.bestScore))
              : null,
            // EQB36.1 · Con intentos y nada calificado, las mismas palabras que el historial y el resultado.
            assignment.sinCalificar && !esDiagnostico ? MI_PROGRESO.esperaATuDocente : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {cambiada && <p className="nota mt-1 font-semibold text-texto">{T.cambiada}</p>}
        {/* AU6c: repasar el último resultado después de salir. En un diagnóstico, nunca (AO2): el servidor ni manda el id. */}
        {!esDiagnostico && assignment.ultimoIntentoId && (
          <Link
            href={`/history?intento=${encodeURIComponent(assignment.ultimoIntentoId)}`}
            aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.verComoMeFue, assignment.title)}
            className="nota mt-1 inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2"
          >
            {T.verComoMeFue}
          </Link>
        )}
        {esDiagnostico && <p className="nota mt-1 text-texto-suave">{T.diagnostico.aviso}</p>}
        {/* EQC1.5 · Sin botón, que ya lo rindió se sigue leyendo. */}
        {esDiagnostico && !disponible && !vencida && assignment.attemptsUsed > 0 && (
          <p className="nota mt-1 font-semibold text-texto">{T.diagnostico.hecho}</p>
        )}
      </div>
      {/* EQC1.5 · Sin botones apagados: si no se puede empezar, la segunda línea dice por qué. */}
      {disponible && <Anuncio texto={tarda ? T.abriendoLento : null} />}
      {tarda && (
        <p aria-hidden="true" data-abriendo-lento="" className="nota text-texto sm:basis-full">
          {T.abriendoLento}
        </p>
      )}
      {disponible && (
        /* EQC2.2: el botón llega dibujado antes de que la página responda; un toque ahí se cumple después. */
        <BotonQueEspera
          aviso={T.toqueRecibido}
          variante={principal ? 'principal' : 'secundario'}
          className="shrink-0"
          // CP6 · LS400: si la lista se dibuja de nuevo al salir del cuestionario, el foco reencuentra este botón por su tarea.
          {...(ancla ? { 'data-foco-id': `empezar-${ancla}` } : {})}
          disabled={abriendo || otraAbriendo}
          // EQC14.3: «Empezar tarea», «Seguir la tarea» y «Hacer otro intento» se repiten en cada tarjeta; el nombre dice cuál.
          aria-label={esDiagnostico ? undefined : ETIQUETAS_ACCESIBLES.conContexto(empezada ? T.seguir : assignment.attemptsUsed > 0 ? T.volverAHacer : T.empezar, assignment.title)}
          onClick={alEmpezar}
        >
          {abriendo && <Cargando />}
          {empezada
            ? esDiagnostico
              ? T.diagnostico.seguir
              : T.seguir
            : esDiagnostico
              ? assignment.attemptsUsed > 0
                ? T.diagnostico.hecho
                : T.diagnostico.empezar
              : assignment.attemptsUsed > 0
                ? T.volverAHacer
                : T.empezar}
        </BotonQueEspera>
      )}
      {extra && <div className="sm:basis-full">{extra}</div>}
    </li>
  )
}
