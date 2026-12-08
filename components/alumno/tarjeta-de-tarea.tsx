'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { ASSIGNMENT_STATE_LABEL } from '@/lib/classrooms'
import { tamanoDeTarea } from '@/lib/diagnostico'
import { formatearNumero } from '@/lib/numeros'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'
import type { StudentAssignment } from '@/lib/types'

function formatDate(value: string | null): string {
  if (!value) return ''
  return new Date(value).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
}

/**
 * Una tarea en Mis tareas del alumno. L5: la segunda línea empieza por cuántas
 * preguntas tiene y cuánto lleva ("15 preguntas · unos 20 min"), para poder
 * elegir una corta.
 */
export function TarjetaDeTarea({
  assignment,
  materia,
  docente,
  principal,
  abriendo,
  alEmpezar,
  ancla,
  extra,
}: {
  assignment: Pick<
    StudentAssignment,
    'title' | 'questionCount' | 'state' | 'dueAt' | 'opensAt' | 'attemptsUsed' | 'maxAttempts' | 'bestScore' | 'tipo' | 'ultimoIntentoId'
  >
  materia: string
  docente: string
  /** Un solo azul: la primera tarea para hacer es la principal. */
  principal: boolean
  abriendo: boolean
  alEmpezar: () => void
  /** P3: el id del elemento, para que un aviso de la campanita lleve a esta tarea (`/aulas?tarea=12`). */
  ancla?: string
  /** AK2: lo que va debajo de la tarjeta (con los intentos usados, «Practicar los mismos temas»). */
  extra?: ReactNode
}) {
  const disponible = assignment.state === 'disponible'
  // AD1: un diagnóstico no es una tarea con nota: lleva su etiqueta y su aviso, y nunca muestra «tu mejor nota».
  const esDiagnostico = assignment.tipo === 'diagnostico'
  return (
    <li
      id={ancla}
      className="flex scroll-mt-24 flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 data-[destacada]:border-accion data-[destacada]:ring-2 data-[destacada]:ring-accion-tenue-borde sm:flex-row sm:flex-wrap sm:items-center"
    >
      <div className="min-w-0 flex-1">
        {esDiagnostico && <p className="nota font-semibold text-texto-suave">{T.diagnostico.etiqueta}</p>}
        <h3 className="cuerpo text-texto">{assignment.title}</h3>
        <p className="nota text-texto-suave">
          {[materia, docente, assignment.dueAt ? T.hasta(formatDate(assignment.dueAt)) : null].filter(Boolean).join(' · ')}
        </p>
        <p className="nota mt-1 text-texto-suave">
          {[
            assignment.questionCount > 0 ? tamanoDeTarea(assignment.questionCount) : null,
            disponible ? null : ASSIGNMENT_STATE_LABEL[assignment.state],
            assignment.opensAt && assignment.state === 'programada' ? T.desde(formatDate(assignment.opensAt)) : null,
            T.intentos(assignment.attemptsUsed, assignment.maxAttempts),
            assignment.bestScore !== null && !esDiagnostico ? T.mejorNota(formatearNumero(Number(assignment.bestScore), { decimales: 1 })) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {/* AU6c: repasar el último resultado después de salir. En un diagnóstico, nunca (AO2): el servidor ni manda el id. */}
        {!esDiagnostico && assignment.ultimoIntentoId && (
          <Link
            href={`/history?intento=${encodeURIComponent(assignment.ultimoIntentoId)}`}
            className="nota mt-1 inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2"
          >
            {T.verComoMeFue}
          </Link>
        )}
        {esDiagnostico && <p className="nota mt-1 text-texto-suave">{T.diagnostico.aviso}</p>}
      </div>
      <Boton
        variante={principal ? 'principal' : 'secundario'}
        className="shrink-0"
        disabled={!disponible || abriendo}
        onClick={alEmpezar}
      >
        {abriendo && <Cargando />}
        {esDiagnostico ? (assignment.attemptsUsed > 0 ? T.diagnostico.hecho : T.diagnostico.empezar) : assignment.attemptsUsed > 0 ? T.volverAHacer : T.empezar}
      </Boton>
      {extra && <div className="sm:basis-full">{extra}</div>}
    </li>
  )
}
