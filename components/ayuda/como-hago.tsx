'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { EVENTO_ABRIR_REPORTE } from '@/lib/algo-no-anduvo'
import { accionPorId, pasoDeLaAccion, type AccionDeAyuda } from '@/lib/como-hago'
import { iniciarRecorrido } from '@/lib/recorrido'
import { COMO_HAGO as T } from '@/lib/textos'

const MAX = 300

type Estado =
  | { tipo: 'quieta' }
  | { tipo: 'buscando' }
  | { tipo: 'respuesta'; respuesta: string; accion: AccionDeAyuda | null; articulo: { slug: string; titulo: string } | null }
  /** No supo, falló o se pasó del tope: se ofrece «Algo no anduvo». */
  | { tipo: 'sinRespuesta'; texto: string }

/**
 * AN5 · El buscador «¿Cómo hago…?». Escribís lo que querés hacer, la IA elige una
 * acción del índice y «Mostrame dónde» te lleva a la pantalla y marca el botón con
 * el recorrido guiado de AM7. Si no sabe, falla o se pasó del tope, ofrece
 * «Algo no anduvo». Nada de acá cambia datos.
 *
 * `alIrAlLugar` y `alReportar`: el diálogo del menú se cierra antes de navegar o de
 * abrir el formulario de reporte.
 */
export function ComoHago({ alIrAlLugar, alReportar }: { alIrAlLugar?: () => void; alReportar?: () => void }) {
  const router = useRouter()
  const reducido = useReducedMotion()
  const idPregunta = useId()
  const [pregunta, setPregunta] = useState('')
  const [estado, setEstado] = useState<Estado>({ tipo: 'quieta' })
  const [aviso, setAviso] = useState<string | null>(null)

  async function preguntar() {
    const texto = pregunta.replace(/\s+/g, ' ').trim()
    if (!texto) return setAviso(T.preguntaVacia)
    if (texto.length > MAX) return setAviso(T.preguntaLarga(MAX))
    setAviso(null)
    setEstado({ tipo: 'buscando' })
    try {
      const res = await fetch('/api/ayuda/como-hago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pregunta: texto }),
      })
      const cuerpo = (await res.json().catch(() => null)) as {
        respuesta?: string
        accion?: string | null
        articulo?: { slug: string; titulo: string } | null
        sabe?: boolean
        error?: string
      } | null
      if (!res.ok) return setEstado({ tipo: 'sinRespuesta', texto: res.status === 429 && cuerpo?.error ? cuerpo.error : T.error })
      const accion = accionPorId(cuerpo?.accion)
      if (!cuerpo?.sabe || (!accion && !cuerpo.articulo)) return setEstado({ tipo: 'sinRespuesta', texto: T.noSe })
      setEstado({ tipo: 'respuesta', respuesta: cuerpo.respuesta ?? '', accion, articulo: cuerpo.articulo ?? null })
    } catch {
      setEstado({ tipo: 'sinRespuesta', texto: T.error })
    }
  }

  function mostrarDonde(accion: AccionDeAyuda) {
    iniciarRecorrido([pasoDeLaAccion(accion)])
    alIrAlLugar?.()
    router.push(accion.ruta)
  }

  function reportar() {
    alReportar?.()
    // Con el diálogo cerrado, el botón flotante de «Algo no anduvo» abre su formulario.
    window.setTimeout(() => window.dispatchEvent(new Event(EVENTO_ABRIR_REPORTE)), 0)
  }

  const buscando = estado.tipo === 'buscando'

  return (
    <div className="space-y-4" data-como-hago="">
      <form
        className="space-y-2"
        onSubmit={(evento) => {
          evento.preventDefault()
          if (!buscando) void preguntar()
        }}
      >
        <label htmlFor={idPregunta} className="nota block font-semibold text-texto-suave">
          {T.etiqueta}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={idPregunta}
            value={pregunta}
            maxLength={MAX}
            onChange={(evento) => setPregunta(evento.target.value)}
            placeholder={T.placeholder}
            autoComplete="off"
            className="h-12 min-w-0 flex-1 rounded-md border border-borde-fuerte bg-superficie-tarjeta px-3 text-[15px] text-texto placeholder:text-texto-suave placeholder:opacity-70"
          />
          <Boton type="submit" disabled={buscando}>
            {buscando ? <Cargando /> : null}
            {buscando ? T.preguntando : T.preguntar}
          </Boton>
        </div>
        {aviso && (
          <p className="nota text-flojo" role="alert">
            {aviso}
          </p>
        )}
      </form>

      <div aria-live="polite">
        {estado.tipo === 'respuesta' && (
          <motion.div
            initial={reducido ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducido ? 0 : 0.2 }}
            className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4"
            data-respuesta=""
          >
            <p className="cuerpo text-texto">{estado.respuesta}</p>
            <div className="flex flex-wrap gap-2">
              {estado.accion && <Boton onClick={() => mostrarDonde(estado.accion!)}>{T.mostrarDonde}</Boton>}
              {estado.articulo && (
                <Boton variante="secundario" asChild>
                  <Link href={`/ayuda/${estado.articulo.slug}`} onClick={alIrAlLugar}>
                    {T.verGuia}: {estado.articulo.titulo}
                  </Link>
                </Boton>
              )}
            </div>
          </motion.div>
        )}
        {estado.tipo === 'sinRespuesta' && (
          <motion.div
            initial={reducido ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducido ? 0 : 0.2 }}
            className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4"
            data-sin-respuesta=""
          >
            <p className="cuerpo text-texto">{estado.texto}</p>
            <Boton variante="secundario" onClick={reportar}>
              {T.contarloEnReporte}
            </Boton>
          </motion.div>
        )}
      </div>
    </div>
  )
}

/** El buscador en un diálogo: lo abre el ítem «¿Cómo hago…?» del menú de la cuenta. */
export function ComoHagoDialogo({ abierto, alCambiar }: { abierto: boolean; alCambiar: (abierto: boolean) => void }) {
  return (
    <Dialog open={abierto} onOpenChange={alCambiar}>
      <DialogContent className="rounded-lg border-borde sm:max-w-[520px]">
        <DialogTitle className="titulo-m text-texto">{T.titulo}</DialogTitle>
        <DialogDescription className="cuerpo-s text-texto-suave">{T.detalle}</DialogDescription>
        <ComoHago alIrAlLugar={() => alCambiar(false)} alReportar={() => alCambiar(false)} />
      </DialogContent>
    </Dialog>
  )
}
