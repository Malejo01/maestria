'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { pedirJson } from '@/lib/pedir-json'
import { AUTODIDACTA as T } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'

const CAMPO = 'h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto'

/**
 * LS24 — Cambiar el nombre de la materia personal (PATCH { nombre }). Mismo
 * patrón que «Cambiar la fecha»: botón, formulario, aviso en role="status" y
 * error en role="alert".
 */
export function CambiarNombre({
  id,
  nombre,
  alCambiar,
  className = '',
}: {
  id: number
  nombre: string
  alCambiar: (nombre: string) => void
  className?: string
}) {
  const reducir = useReducedMotion()
  const [abierto, setAbierto] = useState(false)
  const [valor, setValor] = useState(nombre)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const yaAbrio = useRef(false)

  // Foco: al abrir va al campo; al cerrar vuelve al botón (cuando se vuelve a montar).
  useEffect(() => {
    if (abierto) {
      yaAbrio.current = true
      input.current?.focus()
    } else if (yaAbrio.current) {
      boton.current?.focus()
    }
  }, [abierto])

  const idAyuda = useId()
  const idError = useId()
  const corto = valor.trim().length < 2

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError(null)
    const res = await pedirJson<{ nombre: string }>(`/api/autodidacta/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: valor }),
    })
    setGuardando(false)
    if ('error' in res) {
      setError(errorParaMostrar(res))
      // LS358: el foco vuelve al campo con el error.
      input.current?.focus()
      return
    }
    setMensaje(T.nombreCambiado)
    setAbierto(false)
    alCambiar(res.data.nombre)
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {!abierto && (
        <button
          ref={boton}
          type="button"
          className="nota inline-flex min-h-11 min-w-11 items-center justify-center text-accion underline underline-offset-2 hover:text-accion-hover"
          onClick={() => {
            setValor(nombre)
            setError(null)
            setAbierto(true)
            setMensaje(null)
          }}
        >
          {T.cambiarNombre}
        </button>
      )}
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.form
            key="form"
            onSubmit={guardar}
            onKeyDown={(e) => {
              // Escape cierra igual que Cancelar (el foco vuelve al botón por el efecto de `abierto`).
              if (e.key === 'Escape' && !e.nativeEvent.isComposing && !guardando) {
                e.stopPropagation()
                setAbierto(false)
              }
            }}
            className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4"
            initial={reducir ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducir ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reducir ? 0 : 0.18 }}
          >
            <label className="block space-y-1">
              <span className="cuerpo-s font-semibold text-texto">{T.nombreDeLaMateria}</span>
              <input ref={input} type="text" className={CAMPO} value={valor} maxLength={120} onChange={(e) => setValor(e.target.value)} required autoComplete="off" enterKeyHint="done" aria-invalid={error !== null} aria-describedby={[corto ? idAyuda : '', error ? idError : ''].filter(Boolean).join(' ') || undefined} />
            </label>
            {corto && (
              <p id={idAyuda} className="nota text-texto-suave">
                {T.nombreMuyCorto}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Boton type="submit" disabled={corto || guardando}>
                {guardando ? T.guardandoNombre : T.guardarNombre}
              </Boton>
              <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>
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
      <p role="status" aria-live="polite" className="cuerpo-s text-texto">
        {mensaje}
      </p>
    </div>
  )
}
