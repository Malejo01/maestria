'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { cn } from '@/lib/utils'
import type { AlumnoEnTarea } from './planilla-de-tarea'

const T = PAGINA_DEL_GRUPO.tareas

/**
 * AF1: la lista de quién falta en UNA tarea, desplegable. Lee la misma ruta
 * que la planilla (GET .../assignments/[id]) sólo al abrirse, y se queda con
 * los que no tienen ningún intento. Un alumno sin cuenta verificada (entró
 * por el link con su nombre) se marca «sin cuenta».
 */
export function QuienFalta({ grupoId, tareaId, cantidad }: { grupoId: number; tareaId: number; cantidad: number }) {
  const [abierto, setAbierto] = useState(false)
  const [faltan, setFaltan] = useState<AlumnoEnTarea[] | null>(null)
  const [error, setError] = useState(false)

  async function leer() {
    setError(false)
    const respuesta = await pedirJson<{ alumnos: AlumnoEnTarea[] }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}`)
    if ('error' in respuesta) {
      setError(true)
      return
    }
    setFaltan((respuesta.data.alumnos ?? []).filter((a) => a.intentos === 0))
  }

  if (cantidad === 0) return <p className="nota text-texto-suave">{T.nadieFalta}</p>

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        aria-expanded={abierto}
        onClick={() => {
          const siguiente = !abierto
          setAbierto(siguiente)
          if (siguiente && faltan === null) void leer()
        }}
        className="cuerpo-s -ml-1 flex min-h-11 items-center gap-1 self-start rounded-sm px-1 text-texto hover:underline"
      >
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 shrink-0 text-texto-suave transition-transform', abierto && 'rotate-180')}
          strokeWidth={TRAZO_ICONO}
        />
        {T.quienFalta(cantidad)}
      </button>
      {abierto && (
        <>
          {error && (
            <p className="nota text-flojo" role="alert">
              {T.noSePudoQuienFalta}
            </p>
          )}
          {!error && faltan === null && (
            <p className="nota flex items-center gap-2 text-texto-suave" role="status">
              <Cargando /> {T.buscandoQuienFalta}
            </p>
          )}
          {faltan && (
            <ul className="nota flex flex-col gap-0.5 text-texto">
              {faltan.length === 0 && <li className="text-texto-suave">{T.nadieFalta}</li>}
              {faltan.map((a) => (
                <li key={a.memberId} className="break-words">
                  {a.nombre}
                  {!a.verificado && <span className="text-texto-suave"> · {T.sinCuenta}</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
