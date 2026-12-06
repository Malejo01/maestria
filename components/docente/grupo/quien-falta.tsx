'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { mensajeRecordatorio, mensajeRecordatorioAlGrupo } from '@/lib/mensajes-whatsapp'
import { pedirJson } from '@/lib/pedir-json'
import { MENSAJES_WHATSAPP, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { cn } from '@/lib/utils'
import type { AlumnoEnTarea } from './planilla-de-tarea'

const T = PAGINA_DEL_GRUPO.tareas
const W = MENSAJES_WHATSAPP.botones

/** AO5 · De qué tarea es el recordatorio: su nombre, hasta cuándo y el link del grupo. */
export interface DatosDelRecordatorio {
  tarea: string
  hasta: Date | null
  link: string
}

/**
 * AF1: la lista de quién falta en UNA tarea, desplegable. Lee la misma ruta
 * que la planilla (GET .../assignments/[id]) sólo al abrirse, y se queda con
 * los que no tienen ningún intento. Un alumno sin cuenta verificada (entró
 * por el link con su nombre) se marca «sin cuenta».
 */
export function QuienFalta({
  grupoId,
  tareaId,
  cantidad,
  recordatorio,
}: {
  grupoId: number
  tareaId: number
  cantidad: number
  recordatorio?: DatosDelRecordatorio
}) {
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
          {faltan && recordatorio && faltan.length > 0 && (
            <BotonWhatsApp
              etiqueta={W.recordarATodos}
              mensaje={mensajeRecordatorioAlGrupo({ nombres: faltan.map((a) => a.nombre), ...recordatorio })}
            />
          )}
          {faltan && (
            <ul className="nota flex flex-col gap-1 text-texto">
              {faltan.length === 0 && <li className="text-texto-suave">{T.nadieFalta}</li>}
              {faltan.map((a) => (
                <li key={a.memberId} className="flex flex-wrap items-center gap-x-2 break-words">
                  <span>
                    {a.nombre}
                    {!a.verificado && <span className="text-texto-suave"> · {T.sinCuenta}</span>}
                  </span>
                  {recordatorio && (
                    <BotonWhatsApp etiqueta={W.recordarle} para={a.nombre} mensaje={mensajeRecordatorio({ nombre: a.nombre, ...recordatorio })} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
