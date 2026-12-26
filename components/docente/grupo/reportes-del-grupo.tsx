'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, MessageSquareWarning } from 'lucide-react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { numeroDePregunta } from '@/lib/reportes'
import type { ReporteParaLeer } from '@/lib/reportes-server'
import { rutaDeRevision } from '@/lib/tarea-docente'
import { REPORTES_DEL_GRUPO as T, vocabularioDe, type Vocabulario } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * M6: en la página del grupo, lo que reportaron sus alumnos en las tareas de
 * este docente (sin resolver): el texto del reporte y la pregunta, con el link
 * para revisarla. No dice quién reportó. Sin reportes (o sin la 029), nada.
 */
export function ReportesDelGrupo({
  grupoId,
  particular = false,
  vocabulario = vocabularioDe(null),
}: {
  grupoId: number
  /** EQB19.1 · Docente particular: «la materia» o «tus alumnos» en lugar de «grupo». */
  particular?: boolean
  /** EQB19.1 · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
}) {
  const [reportes, setReportes] = useState<ReporteParaLeer[]>([])
  // AG · Plegado a una línea: el aviso avisa, el detalle se abre si hace falta.
  const [abierto, setAbierto] = useState(false)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ reportes: ReporteParaLeer[] }>(`/api/teacher/grupos/${grupoId}/reportes`).then((respuesta) => {
      if (vigente && !('error' in respuesta)) setReportes(respuesta.data.reportes ?? [])
    })
    return () => {
      vigente = false
    }
  }, [grupoId])

  if (reportes.length === 0) return null

  const titulo = particular ? T.tituloParticular(reportes.length) : vocabulario(T.titulo(reportes.length))

  return (
    <section
      aria-label={titulo}
      className="flex flex-col gap-3 rounded-lg border border-flojo bg-flojo-fondo px-4 py-1"
    >
      <h2 className="cuerpo-s font-bold text-texto">
        <button
          type="button"
          aria-expanded={abierto}
          aria-controls={`reportes-del-grupo-${grupoId}`}
          onClick={() => setAbierto((v) => !v)}
          className="flex min-h-11 w-full items-center gap-2 text-left"
        >
          <MessageSquareWarning aria-hidden="true" className="size-5 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />
          <span className="flex-1">{titulo}</span>
          <ChevronDown aria-hidden="true" className={cn('size-5 shrink-0 text-texto transition-transform', abierto && 'rotate-180')} strokeWidth={TRAZO_ICONO} />
        </button>
      </h2>
      <ul role="list" id={`reportes-del-grupo-${grupoId}`} className={cn('flex flex-col gap-3 pb-3', !abierto && 'hidden')}>
        {reportes.map((r) => {
          const numero = numeroDePregunta(r.dondeQuedo.preguntaIndice)
          return (
            <li key={r.id} className="flex flex-col gap-1 rounded-md border border-borde bg-superficie-tarjeta p-3">
              <p className="cuerpo-s whitespace-pre-wrap break-words text-texto">«{r.texto}»</p>
              {r.dondeQuedo.cuestionario && numero !== null && (
                <p className="nota font-semibold text-texto-suave">{T.pregunta(numero, r.dondeQuedo.cuestionario)}</p>
              )}
              {r.pregunta && <LaTeXRenderer content={r.pregunta.question} className="nota text-texto-suave" />}
              {r.dondeQuedo.cuestionarioId !== null && (
                <Link
                  href={rutaDeRevision(r.dondeQuedo.cuestionarioId, `/teacher/grupos/${grupoId}`)}
                  className="nota self-start font-semibold text-accion underline underline-offset-2"
                >
                  {T.revisar}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
