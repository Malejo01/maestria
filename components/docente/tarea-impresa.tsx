'use client'

import { sinMarcaDeVersion } from '@/lib/duplicar-tarea'
import Link from 'next/link'
import { ArrowLeft, Printer } from 'lucide-react'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { NotacionDeLaMateria } from '@/components/notacion-decimal'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Pregunta } from '@/components/docente/examen-impreso'
import type { PreguntaDelExamen } from '@/lib/examen-ab'
import type { Modalidad } from '@/lib/modalidad'
import { TAREA_IMPRESA as T } from '@/lib/textos'

/**
 * AP2 · La tarea guardada en papel: la hoja del alumno (nombre, fecha y las
 * preguntas con el número de la app) y, en otra página, la clave. Una sola
 * versión. `@media print` saca la interfaz; el navegador lo guarda en PDF.
 */
export function TareaImpresa({ titulo: tituloGuardado, materia, preguntas, modalidad }: { titulo: string; materia: string; preguntas: PreguntaDelExamen[]; modalidad?: Modalidad | null }) {
  // EQD4.1: la hoja la lee el alumno.
  const titulo = sinMarcaDeVersion(tituloGuardado)
  return (
    <NotacionDeLaMateria materia={materia}>
      <div className="mx-auto max-w-[760px] px-4 py-6 print:max-w-none print:p-0" data-tarea-impresa>
        <div className="mb-6 flex flex-col gap-3 print:hidden sm:flex-row sm:items-center sm:justify-between">
          <Link href="/teacher?seccion=tareas" className="cuerpo-s inline-flex min-h-11 items-center gap-2 rounded-sm font-semibold text-texto-suave hover:text-texto">
            <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
            {T.volver}
          </Link>
          <Boton onClick={() => window.print()}>
            <Printer aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.imprimir}
          </Boton>
        </div>
        <p className="nota mb-6 text-texto-suave print:hidden">{T.ayuda}</p>

        <article className="hoja-impresa text-texto" data-hoja-del-alumno>
          <header className="border-b border-texto pb-3">
            <p className="nota uppercase tracking-wider text-texto-suave">{materia}</p>
            <h1 className="titulo-m mt-1 break-after-avoid">{titulo}</h1>
            <div className="cuerpo-s mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
              <span className="font-semibold">{T.alumno}</span>
              <span className="border-b border-borde-fuerte">&nbsp;</span>
              {/* EQB30.1b: con clases particulares no hay curso que anotar. Sin dato, el renglón va. */}
              {modalidad !== 'particular' && (
                <>
                  <span className="font-semibold">{T.curso}</span>
                  <span className="border-b border-borde-fuerte">&nbsp;</span>
                </>
              )}
              <span className="font-semibold">{T.fecha}</span>
              <span className="border-b border-borde-fuerte">&nbsp;</span>
            </div>
          </header>
          <ol role="list" className="mt-4 flex flex-col">
            {preguntas.map((p) => (
              <Pregunta key={p.numero} p={p} />
            ))}
          </ol>
        </article>

        <article className="hoja-impresa mt-10 break-before-page border-t-4 border-texto pt-6 text-texto print:mt-0 print:border-t-0 print:pt-0" data-hoja-de-respuestas>
          <h2 className="titulo-m break-after-avoid">{T.hojaDocente}</h2>
          <p className="nota mt-1 text-texto-suave">
            {titulo} · {T.noEntregar}
          </p>
          <ol role="list" className="mt-4 flex flex-col">
            {preguntas.map((p) => (
              <li key={p.numero} className="cuerpo-s flex break-inside-avoid gap-2 border-b border-borde py-1.5 last:border-b-0">
                <span className="font-bold">{p.numero}.</span>
                <LaTeXRenderer content={p.correcta} className="min-w-0 flex-1" />
              </li>
            ))}
          </ol>
        </article>
      </div>
    </NotacionDeLaMateria>
  )
}
