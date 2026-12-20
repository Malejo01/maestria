'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { LoLeido } from '@/components/autodidacta/lo-leido'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { AUTODIDACTA as T } from '@/lib/textos'
import { cuenta, type Seleccion, type UnidadLeida } from '@/lib/temario-elegido'
import { temarioCompleto, type TemaQuitado } from '@/lib/temas-de-la-materia'
import type { ProgramUnit } from '@/lib/types'

/**
 * CH1 · «Editar los temas» de una materia ya creada. La misma lista de casillas de CG2 (`LoLeido`): lo de hoy marcado y,
 * desmarcado y con la marca «Quitado», lo que se quitó antes. Solo se quita y se vuelve a poner; no se escribe ningún tema.
 * Se guarda con PATCH { temas: ids }: los nombres salen siempre del servidor.
 */
export function EditarTemas({
  id,
  unidades,
  quitados,
  alGuardar,
  className = '',
}: {
  id: number
  unidades: ProgramUnit[]
  quitados: TemaQuitado[]
  alGuardar: () => void
  className?: string
}) {
  const reducir = useReducedMotion()
  const [abierto, setAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const yaAbrio = useRef(false)
  const idMotivo = useId()
  const idError = useId()

  const completo = useMemo(() => temarioCompleto(unidades, quitados), [unidades, quitados])
  const lista: UnidadLeida[] = useMemo(() => completo.map((c) => ({ name: c.unidad.name, topics: c.temas.map((t) => ({ name: t.tema.name })) })), [completo])
  const inicial = useMemo<Seleccion>(
    () => ({ unidades: completo.map((c) => c.temas.some((t) => !t.quitado)), temas: completo.map((c) => c.temas.map((t) => !t.quitado)) }),
    [completo],
  )
  const [seleccion, setSeleccion] = useState<Seleccion>(inicial)

  // Foco: al cerrar vuelve al botón (cuando se vuelve a montar).
  useEffect(() => {
    if (abierto) yaAbrio.current = true
    else if (yaAbrio.current) boton.current?.focus()
  }, [abierto])

  const total = cuenta(lista, seleccion)
  const sinTemas = total.temas === 0

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (sinTemas) return
    setGuardando(true)
    setError(null)
    const temas = completo.flatMap((c, i) => c.temas.filter((_, j) => seleccion.temas[i]?.[j]).map((t) => t.tema.id))
    const res = await pedirJson<{ temas: number }>(`/api/autodidacta/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ temas }),
    })
    setGuardando(false)
    if ('error' in res) {
      setError(errorParaMostrar(res))
      return
    }
    setMensaje(T.editarTemas.guardado)
    setAbierto(false)
    alGuardar()
  }

  return (
    <div className={`space-y-2 ${className}`} data-editar-temas>
      {!abierto && (
        <button
          ref={boton}
          type="button"
          className="nota inline-flex min-h-11 min-w-11 items-center justify-center text-accion underline underline-offset-2 hover:text-accion-hover"
          onClick={() => {
            setSeleccion(inicial)
            setError(null)
            setMensaje(null)
            setAbierto(true)
          }}
        >
          {T.editarTemas.boton}
        </button>
      )}
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.form
            key="form"
            onSubmit={guardar}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !e.nativeEvent.isComposing && !guardando) {
                e.stopPropagation()
                setAbierto(false)
              }
            }}
            aria-label={T.editarTemas.titulo}
            className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4"
            initial={reducir ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducir ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reducir ? 0 : 0.18 }}
          >
            <p className="cuerpo-s text-texto">{T.editarTemas.aviso}</p>
            <LoLeido
              unidades={lista}
              seleccion={seleccion}
              alCambiar={setSeleccion}
              abierta
              estabaQuitado={(i, j) => !inicial.temas[i]?.[j]}
              textos={{ resumen: T.editarTemas.titulo, ayuda: T.editarTemas.ayuda, lista: T.editarTemas.listaDeTemas, contador: T.editarTemas.quedan, quitado: T.editarTemas.quitado }}
            />
            {sinTemas && (
              <p id={idMotivo} className="nota text-texto-suave">
                {T.editarTemas.sinTemas}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Boton type="submit" disabled={sinTemas || guardando} aria-describedby={sinTemas ? idMotivo : undefined}>
                {guardando ? T.editarTemas.guardando : T.editarTemas.guardar}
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
