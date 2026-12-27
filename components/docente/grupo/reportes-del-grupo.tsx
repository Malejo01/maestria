'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, MessageSquareWarning } from 'lucide-react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { Anuncio } from '@/components/sistema/anuncio'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { numeroDePregunta } from '@/lib/reportes'
import type { ReporteParaLeer } from '@/lib/reportes-server'
import { rutaDeRevision } from '@/lib/tarea-docente'
import { ETIQUETAS_ACCESIBLES, REPORTES_DEL_GRUPO as T, vocabularioDe, type Vocabulario } from '@/lib/textos'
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

  // EQC13.2 · «Ya la revisé»: cuál se está marcando, cuál falló, cuántos se marcaron y adónde va el foco.
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [fallo, setFallo] = useState<number | null>(null)
  const [marcados, setMarcados] = useState(0)
  const enfocar = useRef<number | 'fin' | null>(null)
  const botones = useRef(new Map<number, HTMLButtonElement>())
  const fin = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const destino = enfocar.current
    if (destino === null) return
    enfocar.current = null
    if (destino === 'fin') fin.current?.focus()
    else botones.current.get(destino)?.focus()
  }, [reportes])

  async function marcar(id: number) {
    if (ocupado !== null) return
    setOcupado(id)
    setFallo(null)
    const respuesta = await pedirJson(`/api/teacher/grupos/${grupoId}/reportes/${id}`, { method: 'PATCH' })
    setOcupado(null)
    if ('error' in respuesta) return setFallo(id)
    const indice = reportes.findIndex((r) => r.id === id)
    const quedan = reportes.filter((r) => r.id !== id)
    enfocar.current = quedan.length === 0 ? 'fin' : quedan[Math.min(indice, quedan.length - 1)].id
    setReportes(quedan)
    setMarcados((n) => n + 1)
  }

  useEffect(() => {
    let vigente = true
    void pedirJson<{ reportes: ReporteParaLeer[] }>(`/api/teacher/grupos/${grupoId}/reportes`).then((respuesta) => {
      if (vigente && !('error' in respuesta)) setReportes(respuesta.data.reportes ?? [])
    })
    return () => {
      vigente = false
    }
  }, [grupoId])

  if (reportes.length === 0 && marcados === 0) return null

  // Cada marca cambia el texto (con un espacio de ancho cero), para que se anuncie también la segunda.
  const anuncio = marcados === 0 ? null : T.revisado + '\u200B'.repeat(marcados % 2)

  if (reportes.length === 0) {
    return (
      <div>
        <Anuncio texto={anuncio} />
        <p ref={fin} tabIndex={-1} className="nota text-texto-suave">{T.sinPendientes}</p>
      </div>
    )
  }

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
      <Anuncio texto={anuncio} />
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
              {fallo === r.id && (
                <p role="alert" className="nota font-semibold text-flojo">{T.noSePudo}</p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {r.dondeQuedo.cuestionarioId !== null && (
                  <Link
                    href={rutaDeRevision(r.dondeQuedo.cuestionarioId, `/teacher/grupos/${grupoId}`)}
                    className="nota inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2"
                  >
                    {T.revisar}
                  </Link>
                )}
                {/* aria-disabled: mientras se guarda, el botón conserva el foco. */}
                <Boton
                  variante="secundario"
                  ref={(el) => {
                    if (el) botones.current.set(r.id, el)
                    else botones.current.delete(r.id)
                  }}
                  aria-disabled={ocupado === r.id}
                  aria-label={ETIQUETAS_ACCESIBLES.conContexto(fallo === r.id ? T.reintentar : T.yaLaRevise, r.texto.slice(0, 60))}
                  onClick={() => void marcar(r.id)}
                >
                  {fallo === r.id ? T.reintentar : T.yaLaRevise}
                </Boton>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
