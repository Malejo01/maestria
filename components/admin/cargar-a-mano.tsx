'use client'

import { useId, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { pedirJson } from '@/lib/pedir-json'
import { TOPE_NOMBRE_MATERIA } from '@/lib/programas-compartidos'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

/** K20-2 · Crear un programa vacío, sin archivo ni IA, y pasar al editor. */
export function CargarAMano() {
  const router = useRouter()
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function crear(evento: FormEvent) {
    evento.preventDefault()
    if (creando) return
    if (!nombre.trim()) return setError(T.errores.sinNombre)
    setCreando(true)
    setError(null)
    const res = await pedirJson<{ id: number }>('/api/admin/programas/manual', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre }) })
    if ('error' in res) {
      setCreando(false)
      return setError(errorParaMostrar(res) ?? res.error)
    }
    // Sigue «creando» hasta que se va: así no se crea dos veces.
    router.push(`/admin/programas/${res.data.id}`)
  }

  return (
    <form onSubmit={crear} noValidate className="space-y-2 border-t border-borde pt-3" data-cargar-a-mano>
      <p className="cuerpo-s text-texto-suave">{T.aMano.detalle}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor={id} className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="nota text-texto-suave">{T.aMano.etiqueta}</span>
          <input
            id={id}
            {...propsDeError(id, error)}
            aria-required="true"
            value={nombre}
            maxLength={TOPE_NOMBRE_MATERIA}
            onChange={(e) => setNombre(e.target.value)}
            className="cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-base px-3 text-texto"
          />
        </label>
        <Boton type="submit" variante="secundario" disabled={creando}>
          {creando ? T.aMano.creando : T.aMano.boton}
        </Boton>
      </div>
      {error && (
        <p id={idDelError(id)} role="alert" className="cuerpo-s text-flojo">
          {error}
        </p>
      )}
    </form>
  )
}
