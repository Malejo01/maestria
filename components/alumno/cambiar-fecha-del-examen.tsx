'use client'

import { useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { pedirJson } from '@/lib/pedir-json'
import type { CorrimientoDelPase } from '@/lib/autodidacta'
import { AUTODIDACTA as T } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'

const CAMPO = 'h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto'

const enTexto = (fecha: string) => fechaCompletaDeDiaAR(fecha)

/** La frase de lo que pasó con el pase (o sólo con la fecha). */
export function fraseDelCambio(resultado: CorrimientoDelPase, pase: string | null): string {
  if (!pase) return T.fechaCambiada
  if (resultado === 'corrido') return T.paseCorrido(enTexto(pase))
  if (resultado === 'ya-corrido') return T.paseYaCorrido(enTexto(pase))
  if (resultado === 'no-acorta') return T.paseNoAcorta(enTexto(pase))
  return T.fechaCambiada
}

/**
 * Ronda U · U2 — Cambiar la fecha del examen de la materia personal. Si el
 * alumno tiene el pase, se corre con la fecha nueva una sola vez y nunca se
 * acorta (lo decide el servidor; acá sólo se cuenta qué pasó).
 */
export function CambiarFechaDelExamen({
  materiaId,
  fechaExamen,
  onCambio,
  className = '',
  abierta = false,
  onCancelar,
}: {
  materiaId: number
  fechaExamen: string | null
  onCambio: (fechaExamen: string, pase: string | null) => void
  className?: string
  /** BK3: arranca con el formulario abierto (para «¿Cómo te fue?»). */
  abierta?: boolean
  /** Si viene, «Cancelar» lo llama en lugar de cerrar el formulario. */
  onCancelar?: () => void
}) {
  const reducir = useReducedMotion()
  const enfocado = useRef(false)
  const campo = useRef<HTMLInputElement | null>(null)
  const idError = useId()
  const [abierto, setAbierto] = useState(abierta)
  const [fecha, setFecha] = useState(abierta ? '' : (fechaExamen ?? ''))
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError(null)
    const res = await pedirJson<{ fechaExamen: string; pase: string | null; resultado: CorrimientoDelPase }>(`/api/autodidacta/${materiaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fechaExamen: fecha }),
    })
    setGuardando(false)
    if ('error' in res) {
      setError(errorParaMostrar(res))
      // LS358: el foco vuelve al campo con el error.
      campo.current?.focus()
      return
    }
    setMensaje(fraseDelCambio(res.data.resultado, res.data.pase))
    setAbierto(false)
    onCambio(res.data.fechaExamen, res.data.pase)
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {/* LS118: la región viva va PRIMERA. Con `space-y` todo hijo menos el último lleva margen: al final, el botón o el formulario ganaban 8 px por un nodo que no se ve. */}
      <Anuncio texto={mensaje} />
      {!abierto && (
        <button
          type="button"
          className="nota inline-flex min-h-11 min-w-11 items-center justify-center text-accion underline underline-offset-2 hover:text-accion-hover"
          onClick={() => {
            setAbierto(true)
            setMensaje(null)
          }}
        >
          {fechaExamen ? T.cambiarFecha : T.ponerFecha}
        </button>
      )}
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.form
            key="form"
            onSubmit={guardar}
            className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4"
            initial={reducir ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducir ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reducir ? 0 : 0.18 }}
          >
            <label className="block space-y-1">
              <span className="cuerpo-s font-semibold text-texto">{T.fechaNueva}</span>
              <input
                type="date"
                className={CAMPO}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                required
                aria-invalid={error !== null}
                aria-describedby={error ? idError : undefined}
                ref={(el) => {
                  campo.current = el
                  if (el && abierta && !enfocado.current) {
                    enfocado.current = true
                    el.focus()
                  }
                }}
              />
            </label>
            <p className="nota text-texto-suave">{T.avisoDelPase}</p>
            <div className="flex flex-wrap gap-2">
              <Boton type="submit" disabled={!fecha || guardando}>
                {guardando ? T.guardandoFecha : T.guardarFecha}
              </Boton>
              <Boton type="button" variante="secundario" onClick={() => (onCancelar ? onCancelar() : setAbierto(false))}>
                {T.cancelar}
              </Boton>
            </div>
            {error && (
              <p id={idError} role="alert" className="cuerpo-s text-flojo">
                {error}
              </p>
            )}
          </motion.form>
        )}
      </AnimatePresence>
      {mensaje && (
        <p aria-hidden="true" className="cuerpo-s text-texto">
          {mensaje}
        </p>
      )}
    </div>
  )
}
