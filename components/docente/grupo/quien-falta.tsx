'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { mensajeRecordatorio, mensajeRecordatorioAlGrupo } from '@/lib/mensajes-whatsapp'
import { pedirJson } from '@/lib/pedir-json'
import { CONTADORES, MENSAJES_WHATSAPP, PAGINA_DEL_GRUPO } from '@/lib/textos'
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
  cerradaEl,
}: {
  grupoId: number
  tareaId: number
  cantidad: number
  recordatorio?: DatosDelRecordatorio
  /** AO7 · Tarea cerrada o vencida: no se ofrece recordar; se dice desde cuándo. Fecha ya formateada. */
  cerradaEl?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [faltan, setFaltan] = useState<AlumnoEnTarea[] | null>(null)
  // AT3 · Los invitados que todavía no entraron: faltan en toda tarea del grupo entero.
  const [invitados, setInvitados] = useState<{ id: number; nombre: string }[]>([])
  const [error, setError] = useState(false)

  async function leer() {
    setError(false)
    const respuesta = await pedirJson<{ alumnos: AlumnoEnTarea[]; invitados?: { id: number; nombre: string }[] }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}`)
    if ('error' in respuesta) {
      setError(true)
      return
    }
    setInvitados(Array.isArray(respuesta.data.invitados) ? respuesta.data.invitados : [])
    setFaltan((respuesta.data.alumnos ?? []).filter((a) => a.intentos === 0))
  }

  // Los que faltan, para el mensaje al grupo: los que entraron sin entregar y los invitados que no entraron.
  const todos = [...(faltan ?? []), ...invitados]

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
          {faltan && cerradaEl && todos.length > 0 && <p className="nota text-texto-suave">{T.seCerroEl(cerradaEl)}</p>}
          {faltan && recordatorio && !cerradaEl && todos.length > 0 && (
            <>
              <p className="nota text-texto-suave">{T.avisoWhatsApp}</p>
              <BotonWhatsApp
                etiqueta={W.recordarATodos}
                mensaje={mensajeRecordatorioAlGrupo({ nombres: todos.map((a) => a.nombre), ...recordatorio })}
              />
            </>
          )}
          {faltan && (
            <ul className="nota flex flex-col gap-1 text-texto">
              {todos.length === 0 && <li className="text-texto-suave">{T.nadieFalta}</li>}
              {faltan.map((a) => (
                <li key={a.memberId} className="flex flex-wrap items-center gap-x-2 break-words">
                  <span>
                    {a.nombre}
                    {!a.verificado && <span className="text-texto-suave"> · {T.sinCuenta}</span>}
                  </span>
                  {recordatorio && !cerradaEl && (
                    <BotonWhatsApp
                      compacto
                      etiqueta={W.recordarle}
                      para={a.nombre}
                      copiarAria={T.copiarAria(a.nombre)}
                      mensaje={mensajeRecordatorio({ nombre: a.nombre, ...recordatorio })}
                    />
                  )}
                </li>
              ))}
              {invitados.map((i) => (
                <li key={`invitacion-${i.id}`} className="flex flex-wrap items-center gap-x-2 break-words" data-invitado>
                  <span>
                    {i.nombre}
                    <span className="text-texto-suave"> · {CONTADORES.invitadoNoEntro}</span>
                  </span>
                  {recordatorio && !cerradaEl && (
                    <BotonWhatsApp
                      compacto
                      etiqueta={W.recordarle}
                      para={i.nombre}
                      copiarAria={T.copiarAria(i.nombre)}
                      mensaje={mensajeRecordatorio({ nombre: i.nombre, ...recordatorio })}
                    />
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
