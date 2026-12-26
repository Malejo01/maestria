'use client'

import { useCallback, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { mensajeRecordatorio, mensajeRecordatorioAlGrupo } from '@/lib/mensajes-whatsapp'
import { nombresQueFaltan } from '@/lib/revision-del-alumno'
import { pedirJson } from '@/lib/pedir-json'
import { CONTADORES, MENSAJES_WHATSAPP, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { cn } from '@/lib/utils'
import type { AlumnoEnTarea } from './planilla-de-tarea'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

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
  abiertoDeEntrada = false,
  nombresDeEntrada,
  entraronDespues = 0,
  conSumados = false,
}: {
  grupoId: number
  tareaId: number
  cantidad: number
  recordatorio?: DatosDelRecordatorio
  /** AO7 · Tarea cerrada o vencida: no se ofrece recordar; se dice desde cuándo. Fecha ya formateada. */
  cerradaEl?: string
  /** AT6b · Viene de «Ver quién» (`&faltan=<tarea>`): se abre sola y lee la lista. */
  abiertoDeEntrada?: boolean
  /** CE5 · Quién falta, ya leído por la pestaña con un solo pedido por grupo: se ven los primeros nombres sin desplegar. Ausente: no se muestran. */
  nombresDeEntrada?: string[]
  /** EQC8.2 · Cuántos entraron después del vencimiento: no van en `cantidad`, pero se ven al desplegar. */
  entraronDespues?: number
  /** Entre ellos hay alguien sumado por nombre que no entró. */
  conSumados?: boolean
}) {
  const [abierto, setAbierto] = useState(abiertoDeEntrada)
  const [faltan, setFaltan] = useState<AlumnoEnTarea[] | null>(null)
  // AT3 · Los invitados que todavía no entraron: faltan en toda tarea del grupo entero.
  const [invitados, setInvitados] = useState<{ id: number; nombre: string; entroDespues?: boolean }[]>([])
  const [error, setError] = useState(false)

  const leer = useCallback(async (v?: Vigencia) => {
    setError(false)
    const respuesta = await pedirJson<{ alumnos: AlumnoEnTarea[]; invitados?: { id: number; nombre: string; entroDespues?: boolean }[] }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}`)
    if (!sigueVigente(v)) return
    if ('error' in respuesta) {
      setError(true)
      return
    }
    setInvitados(Array.isArray(respuesta.data.invitados) ? respuesta.data.invitados : [])
    setFaltan((respuesta.data.alumnos ?? []).filter((a) => a.intentos === 0))
  }, [grupoId, tareaId])

  useCargaInicial(leer, { activo: abiertoDeEntrada })

  // Los que faltan, para el mensaje al grupo: los que entraron sin entregar y los invitados que no entraron.
  const todos = [...(faltan ?? []), ...invitados]
  const { nombres: primeros, mas } = nombresQueFaltan(nombresDeEntrada ?? [])

  // EQC8.2 · Al final, quienes llegaron con la tarea ya vencida (miembros e invitados).
  const enOrden = [
    ...(faltan ?? []).filter((a) => !a.entroDespues).map((alumno) => ({ alumno, invitado: null })),
    ...invitados.filter((i) => !i.entroDespues).map((invitado) => ({ alumno: null, invitado })),
    ...(faltan ?? []).filter((a) => a.entroDespues).map((alumno) => ({ alumno, invitado: null })),
    ...invitados.filter((i) => i.entroDespues).map((invitado) => ({ alumno: null, invitado })),
  ]

  if (cantidad === 0 && entraronDespues === 0) return <p className="nota text-texto-suave">{T.nadieFalta}</p>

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
        {cantidad > 0 ? T.quienFalta(cantidad) : T.entraronDespues(entraronDespues, conSumados)}
      </button>
      {!abierto && primeros.length > 0 && (
        <p className="nota text-texto-suave" data-quien-falta-nombres>
          {T.faltanNombres(primeros, mas)}
        </p>
      )}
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
              <p className="nota text-texto-suave">{T.avisoWhatsApp(todos.length)}</p>
              <BotonWhatsApp
                etiqueta={W.recordarATodos}
                mensaje={mensajeRecordatorioAlGrupo({ nombres: todos.map((a) => a.nombre), ...recordatorio })}
              />
            </>
          )}
          {faltan && (
            <ul role="list"
              className={cn('nota grid gap-x-6 gap-y-1 text-texto', todos.length > 6 && 'grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]')}
              data-quien-falta-lista
            >
              {todos.length === 0 && <li className="text-texto-suave">{T.nadieFalta}</li>}
              {enOrden.map(({ alumno: a, invitado: i }) => a ? (
                <li key={a.memberId} className="flex min-h-11 min-w-0 items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate" title={a.nombre}>
                    {a.nombre}
                    {a.entroDespues && <span className="block whitespace-normal text-texto-suave">{T.entroDespues}</span>}
                  </span>
                  {recordatorio && !cerradaEl && (
                    <span className="shrink-0">
                      <BotonWhatsApp
                        compacto
                        etiqueta={W.recordarle}
                        para={a.nombre}
                        copiarAria={T.copiarAria(a.nombre)}
                        mensaje={mensajeRecordatorio({ nombre: a.nombre, ...recordatorio })}
                      />
                    </span>
                  )}
                </li>
              ) : i ? (
                <li key={`invitacion-${i.id}`} className="flex min-h-11 min-w-0 items-center justify-between gap-2" data-invitado>
                  <span className="min-w-0 flex-1 break-words">
                    {i.nombre}
                    <span className="text-texto-suave"> · {CONTADORES.invitadoNoEntro}</span>
                    {i.entroDespues && <span className="block text-texto-suave">{T.sumadoDespues}</span>}
                  </span>
                  {recordatorio && !cerradaEl && (
                    <span className="shrink-0">
                      <BotonWhatsApp
                        compacto
                        etiqueta={W.recordarle}
                        para={i.nombre}
                        copiarAria={T.copiarAria(i.nombre)}
                        mensaje={mensajeRecordatorio({ nombre: i.nombre, ...recordatorio })}
                      />
                    </span>
                  )}
                </li>
              ) : null)}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
