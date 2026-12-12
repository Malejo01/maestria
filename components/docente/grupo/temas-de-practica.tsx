'use client'

import { useCallback, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { pedirJson } from '@/lib/pedir-json'
import { PRACTICA_TEMAS } from '@/lib/textos'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

const T = PRACTICA_TEMAS.docente

interface Unidad {
  id: string
  name: string
  topics: { id: string; name: string }[]
}
export interface EstadoDeTemas {
  disponible: boolean
  unidades: Unidad[]
  abiertos: string[] | null
  /** AQ2 · Ejercicios de práctica de los últimos 7 días por id de tema. */
  ejercicios?: Record<string, number>
}

export interface LecturaDeTemas {
  /** null = todavía no se leyó. */
  estado: EstadoDeTemas | null
  alCambiarAbiertos: (abiertos: string[] | null) => void
  /** Vuelve a leer lo que el servidor tiene guardado. */
  releer: () => Promise<void>
}

/** La lectura de los temas abiertos del grupo: la comparten la pestaña (¿hay opción?) y su contenido. */
export function useTemasDePractica(grupoId: number): LecturaDeTemas {
  const [estado, setEstado] = useState<EstadoDeTemas | null>(null)

  const leer = useCallback(async (v?: Vigencia) => {
    const respuesta = await pedirJson<EstadoDeTemas>(`/api/teacher/classrooms/${grupoId}/practica-temas`)
    if (!sigueVigente(v)) return
    if ('error' in respuesta) return setEstado({ disponible: false, unidades: [], abiertos: null })
    setEstado(respuesta.data)
  }, [grupoId])

  useCargaInicial(leer)

  const alCambiarAbiertos = useCallback((abiertos: string[] | null) => setEstado((e) => (e ? { ...e, abiertos } : e)), [])

  return { estado, alCambiarAbiertos, releer: leer }
}

/** ¿Hay algo que elegir? Sin la migración 056 o sin temario, no. */
export const hayTemasParaElegir = (estado: EstadoDeTemas | null): boolean =>
  Boolean(estado?.disponible && estado.unidades.some((u) => u.topics.length > 0))

/**
 * AK1 · Los temas que el docente abre a la práctica de su grupo.
 * AQ2 · Pestaña «Práctica» del grupo: la lista siempre a la vista y cada casilla
 * guarda al tocarla (nada de «Guardar temas»), con los ejercicios de la semana
 * por tema. Sin la migración 056, o sin temario, no se dibuja nada y la práctica
 * sigue sobre el programa entero (la válvula está en el servidor).
 */
export function TemasDePractica({ grupoId, lectura }: { grupoId: number; lectura?: LecturaDeTemas }) {
  const propia = useTemasDePractica(grupoId)
  const { estado, alCambiarAbiertos, releer } = lectura ?? propia
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null)
  // Cada toque numera su pedido: sólo el último cuenta (si tocás rápido, no se pisan).
  const ultimoPedido = useRef(0)
  // Los PATCH van de a uno, en el orden en que se tocó: no llegan desordenados al servidor.
  const cola = useRef<Promise<unknown>>(Promise.resolve())

  if (!estado?.disponible) return null
  const todos = estado.unidades.flatMap((u) => u.topics.map((t) => t.id))
  if (todos.length === 0) return null
  const abiertos = new Set(estado.abiertos ?? todos)
  const ejercicios = estado.ejercicios ?? {}

  async function guardar(siguiente: string[] | null) {
    if (siguiente !== null && siguiente.length === 0) return setMensaje({ texto: T.sinElegir, error: true })
    const pedido = ++ultimoPedido.current
    setMensaje(null)
    // Se ve ya; si el servidor no lo guarda, se relee lo que sí tiene.
    alCambiarAbiertos(siguiente !== null && siguiente.length === todos.length ? null : siguiente)
    const enviar = () =>
      pedirJson<{ abiertos: string[] | null }>(`/api/teacher/classrooms/${grupoId}/practica-temas`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ temas: siguiente }),
      })
    const turno = cola.current.then(enviar, enviar)
    cola.current = turno
    const respuesta = await turno
    if (pedido !== ultimoPedido.current) return
    if ('error' in respuesta) {
      await releer()
      return setMensaje({ texto: T.errorAlGuardar, error: true })
    }
    alCambiarAbiertos(respuesta.data.abiertos)
    setMensaje({ texto: respuesta.data.abiertos === null ? T.guardadoTodo : T.guardado, error: false })
  }

  function alternar(ids: string[], marcar: boolean) {
    const siguiente = new Set(abiertos)
    for (const id of ids) {
      if (marcar) siguiente.add(id)
      else siguiente.delete(id)
    }
    void guardar(todos.filter((id) => siguiente.has(id)))
  }

  const resumen = estado.abiertos === null ? T.todos(todos.length) : T.algunos(estado.abiertos.length, todos.length)

  return (
    <section aria-labelledby="temas-de-practica" className="flex flex-col gap-3" data-testid="temas-de-practica">
      <div className="flex flex-col gap-1">
        <h2 id="temas-de-practica" className="titulo-m text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        <p className="cuerpo-s text-texto" data-testid="temas-de-practica-resumen">
          {resumen}
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {estado.unidades
          .filter((u) => u.topics.length > 0)
          .map((unidad) => {
            const ids = unidad.topics.map((t) => t.id)
            const marcados = ids.filter((id) => abiertos.has(id)).length
            return (
              <fieldset key={unidad.id} className="flex flex-col gap-1 border-0 p-0">
                <legend className="cuerpo-s mb-1 font-bold text-texto">{unidad.name}</legend>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foco">
                  <input
                    type="checkbox"
                    checked={marcados === ids.length}
                    ref={(el) => {
                      if (el) el.indeterminate = marcados > 0 && marcados < ids.length
                    }}
                    onChange={(e) => alternar(ids, e.target.checked)}
                    className="size-5 shrink-0 accent-accion"
                  />
                  <span className="cuerpo-s text-texto-suave">{T.marcarUnidad(unidad.name)}</span>
                </label>
                {unidad.topics.map((tema) => (
                  <label
                    key={tema.id}
                    className="flex min-h-11 cursor-pointer items-center gap-3 pl-6 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foco"
                  >
                    <input
                      type="checkbox"
                      checked={abiertos.has(tema.id)}
                      onChange={(e) => alternar([tema.id], e.target.checked)}
                      className="size-5 shrink-0 accent-accion"
                    />
                    <span className="flex min-w-0 flex-1 flex-col py-1">
                      <span className="cuerpo-s break-words text-texto">{tema.name}</span>
                      {(ejercicios[tema.id] ?? 0) > 0 && (
                        <span className="nota text-texto-suave" data-ejercicios-del-tema>
                          {T.ejerciciosEstaSemana(ejercicios[tema.id] ?? 0)}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
            )
          })}
      </div>

      {estado.abiertos !== null && (
        <div>
          <Boton variante="secundario" onClick={() => void guardar(null)}>
            {T.todoElTemario}
          </Boton>
        </div>
      )}

      {/* Siempre montado: un lector de pantalla anuncia el texto cuando aparece. */}
      <p role="status" className="nota text-texto">
        {mensaje && !mensaje.error ? mensaje.texto : ''}
      </p>
      {mensaje?.error && (
        <p role="alert" className="nota text-texto">
          {mensaje.texto}
        </p>
      )}
    </section>
  )
}
