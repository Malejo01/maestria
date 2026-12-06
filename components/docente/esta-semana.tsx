'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { SubirPrograma } from '@/components/docente/subir-programa'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { aQuienSaludar, armarMensaje, linkDeWhatsApp } from '@/lib/compartir-tarea'
import { temaCorto } from '@/lib/alumnos-docente'
import { partesDelAlumno, textoParaCopiar, type FilaDeLaSemana } from '@/lib/esta-semana'
import { EVENTO_VER_DETALLE_SEMANA, useEstaSemana, type LecturaDeLaSemana } from '@/components/docente/use-esta-semana'
import { ESTA_SEMANA as T, MIS_ALUMNOS } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * AB5 · «Esta semana» en el panel: una frase («3 de tus 4 alumnos practicaron
 * esta semana. A Juan le falta logaritmos.»), una fila por alumno y «Copiar
 * resumen» para el WhatsApp del profe. Si nadie practicó, el link de la
 * última tarea para reenviarlo. Sin alumnos no se dibuja (el arranque guía).
 */
export function EstaSemana({
  refrescarCon,
  lectura,
  sinExamenes = false,
  sinAgregar = false,
}: {
  refrescarCon?: unknown
  /** AG3 · La lectura ya hecha por el inicio del docente: no se vuelve a pedir. */
  lectura?: LecturaDeLaSemana
  /** AG3 · Los exámenes que se acercan ya están arriba, en «Para hoy». */
  sinExamenes?: boolean
  /** AQ2 · En «Hoy» el acceso grande «Agregar alumno» ya está arriba: sin segundo botón igual. */
  sinAgregar?: boolean
}) {
  const propia = useEstaSemana(refrescarCon, !lectura)
  const { datos, fallo, leer } = lectura ?? propia
  const [copiado, setCopiado] = useState<'nada' | 'resumen' | 'link' | 'fallo'>('nada')
  // AE3: la materia sin programa cuyo temario se está subiendo.
  const [subiendo, setSubiendo] = useState<number | null>(null)
  // AG · En el celular la lista por alumno va plegada: la frase ya resume la semana.
  const [detalleAbierto, setDetalleAbierto] = useState(false)
  useEffect(() => {
    const abrir = () => setDetalleAbierto(true)
    window.addEventListener(EVENTO_VER_DETALLE_SEMANA, abrir)
    return () => window.removeEventListener(EVENTO_VER_DETALLE_SEMANA, abrir)
  }, [])

  const mensaje = useMemo(() => {
    const tarea = datos?.ultimaTarea
    if (!tarea || typeof window === 'undefined') return null
    return armarMensaje({
      nombre: aQuienSaludar(tarea.alumnos),
      temas: tarea.temas,
      materia: tarea.materia,
      link: `${window.location.origin}/aula/${tarea.codigo}`,
      hasta: tarea.hasta ? new Date(tarea.hasta) : null,
    })
  }, [datos])

  // AG4 · Nunca en blanco: si falla la lectura o todavía no hay alumnos, lo dice y ofrece el paso.
  if (!datos && fallo) {
    return (
      <EstadoVacio
        data-esta-semana-vacia="error"
        titulo={T.titulo}
        detalle={T.fallo.detalle}
        accion={
          <Boton variante="secundario" onClick={() => void leer()}>
            {T.fallo.reintentar}
          </Boton>
        }
      />
    )
  }
  if (!datos) return null
  if (datos.resumen.total === 0) {
    return (
      <EstadoVacio
        data-esta-semana-vacia="sin-alumnos"
        titulo={T.titulo}
        detalle={T.vacio.detalle}
        accion={
          sinAgregar ? undefined : (
            <Boton asChild>
              <Link href="/teacher?seccion=alumnos&vista=alumnos&agregar=1">{T.vacio.agregar}</Link>
            </Boton>
          )
        }
      />
    )
  }
  const { resumen } = datos

  async function copiar(texto: string, que: 'resumen' | 'link') {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(que)
    } catch {
      setCopiado('fallo')
    }
  }

  return (
    <Aparecer>
      <section aria-labelledby="esta-semana-titulo" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-5" data-esta-semana>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="esta-semana-titulo" className="cuerpo font-bold text-texto">
            {T.titulo}
          </h2>
          <p className="nota text-texto-suave">{resumen.filas.every((f) => f.soloParticular) ? T.detalleSinGrupos : T.detalle}</p>
        </div>
        <p className="cuerpo text-texto" data-frase>
          {resumen.frase}
        </p>

        {!sinExamenes && (datos.examenes?.length ?? 0) > 0 && (
          <ul aria-label={T.examenes} className="space-y-1" data-examenes>
            {(datos.examenes ?? []).map((examen) => (
              <li key={examen.clave} className="cuerpo-s font-semibold text-texto">
                {examen.frase}
              </li>
            ))}
          </ul>
        )}

        {resumen.filas.length > 0 && (
          <button
            type="button"
            aria-expanded={detalleAbierto}
            aria-controls="esta-semana-detalle"
            onClick={() => setDetalleAbierto((v) => !v)}
            className="cuerpo-s inline-flex min-h-11 items-center gap-1.5 rounded-sm font-semibold text-accion hover:text-accion-hover sm:hidden"
          >
            {detalleAbierto ? T.ocultarDetalle : T.verDetalle(resumen.filas.length)}
            <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', detalleAbierto && 'rotate-180')} strokeWidth={TRAZO_ICONO} />
          </button>
        )}
        <ul id="esta-semana-detalle" className={cn('divide-y divide-borde rounded-md border border-borde sm:block', !detalleAbierto && 'hidden')}>
          {resumen.filas.map((fila, i) => (
            <FilaAlumno key={`${fila.nombre}-${i}`} fila={fila} />
          ))}
        </ul>

        <div className="flex flex-col gap-2 sm:flex-row">
          {resumen.nadie && resumen.filas.every((f) => f.todaviaNoEntro) ? (
            // AR0 · Nadie entró: lo que sirve es el link de la invitación, no ir a Tareas.
            <Boton asChild variante="secundario">
              <Link href={resumen.filas.length === 1 && resumen.filas[0].invitacionId ? `/teacher/alumnos/invitacion/${resumen.filas[0].invitacionId}` : '/teacher?seccion=alumnos&vista=alumnos'}>
                {resumen.filas.length === 1 ? T.verSuLink : T.verSusLinks}
              </Link>
            </Boton>
          ) : resumen.nadie && mensaje ? (
            <>
              <Boton onClick={() => void copiar(mensaje, 'link')}>
                <span aria-live="polite">{copiado === 'link' ? T.copiado : T.reenviar}</span>
              </Boton>
              <Boton asChild variante="secundario" className="gap-1.5">
                <a href={linkDeWhatsApp(mensaje)} target="_blank" rel="noopener noreferrer">
                  {T.abrirWhatsApp}
                  <ExternalLink className="h-4 w-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                </a>
              </Boton>
            </>
          ) : resumen.nadie && datos.programaPendiente ? (
            <>
              <p className="nota flex items-center font-semibold text-flojo">
                {MIS_ALUMNOS.programaPendiente.aviso(datos.programaPendiente.nombre)}
              </p>
              <Boton
                variante="secundario"
                aria-label={MIS_ALUMNOS.programaPendiente.subirDe(datos.programaPendiente.nombre)}
                onClick={() => setSubiendo(datos.programaPendiente?.materiaId ?? null)}
              >
                {MIS_ALUMNOS.programaPendiente.subir}
              </Boton>
            </>
          ) : resumen.nadie ? (
            <Boton asChild variante="secundario">
              <Link href="/teacher?seccion=tareas">{T.irATareas}</Link>
            </Boton>
          ) : null}
          <Boton variante={resumen.nadie ? 'secundario' : 'principal'} onClick={() => void copiar(textoParaCopiar(resumen, new Date()), 'resumen')}>
            <span aria-live="polite">{copiado === 'resumen' ? T.copiado : T.copiar}</span>
          </Boton>
        </div>
        {copiado === 'fallo' && <p className="nota text-flojo">{T.noSeCopio}</p>}
        <SubirPrograma
          programaId={subiendo}
          abierto={subiendo !== null}
          onCambiar={(abierto) => {
            if (!abierto) setSubiendo(null)
          }}
          alSubir={() => void leer()}
        />
      </section>
    </Aparecer>
  )
}

function FilaAlumno({ fila }: { fila: FilaDeLaSemana }) {
  return (
    <li className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3" data-fila-semana>
      <div className="min-w-0">
        <p className="cuerpo-s font-semibold text-texto">{fila.nombre}</p>
        {partesDelAlumno(fila).length > 0 ? (
          partesDelAlumno(fila).map((linea) => (
            <p key={linea} className="nota text-texto-suave">
              {linea}
            </p>
          ))
        ) : fila.todaviaNoEntro ? (
          // AM7c: quien todavía no entró no «dejó de practicar»: falta que entre.
          <p className="nota text-texto-suave">{T.todaviaNoEntro(fila.nombre.trim().split(/\s+/)[0] || fila.nombre)}</p>
        ) : (
          <p className={cn('nota', fila.activo ? 'text-texto-suave' : 'text-flojo')}>{fila.activo ? T.practico : T.noPractico}</p>
        )}
      </div>
      {fila.temaMasFlojo && (
        <p className="nota shrink-0 text-texto-suave">
          {T.leFalta}: <span className="font-semibold text-flojo">{temaCorto(fila.temaMasFlojo)}</span>
        </p>
      )}
    </li>
  )
}
