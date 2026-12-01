'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { pedirJson } from '@/lib/pedir-json'
import { PRACTICA_TEMAS } from '@/lib/textos'

const T = PRACTICA_TEMAS.docente

interface Unidad {
  id: string
  name: string
  topics: { id: string; name: string }[]
}
interface Estado {
  disponible: boolean
  unidades: Unidad[]
  abiertos: string[] | null
}

/**
 * AK1 · Los temas que el docente abre a la práctica de su grupo. Se ve en la
 * página del grupo (un clic en «Elegir temas» para abrir la lista). Sin la
 * migración 056, o sin temario, no se dibuja nada y la práctica sigue sobre el
 * programa entero (la válvula está en el servidor).
 */
export function TemasDePractica({ grupoId }: { grupoId: number }) {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [editando, setEditando] = useState(false)
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [guardando, setGuardando] = useState(false)
  const botonDeEditar = useRef<HTMLButtonElement>(null)
  const devolverFoco = useRef(false)
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null)

  const leer = useCallback(async () => {
    const respuesta = await pedirJson<Estado>(`/api/teacher/classrooms/${grupoId}/practica-temas`)
    if ('error' in respuesta) return setEstado({ disponible: false, unidades: [], abiertos: null })
    setEstado(respuesta.data)
  }, [grupoId])

  useEffect(() => {
    void leer()
  }, [leer])

  // Al guardar o cancelar, el foco vuelve al botón que abrió la lista (el formulario se desmonta).
  useEffect(() => {
    if (!editando && devolverFoco.current) {
      devolverFoco.current = false
      botonDeEditar.current?.focus()
    }
  }, [editando])

  if (!estado?.disponible) return null
  const todos = estado.unidades.flatMap((u) => u.topics.map((t) => t.id))
  if (todos.length === 0) return null

  function abrirEdicion() {
    setElegidos(new Set(estado?.abiertos ?? todos))
    setMensaje(null)
    setEditando(true)
  }

  function alternar(ids: string[], marcar: boolean) {
    setElegidos((previo) => {
      const siguiente = new Set(previo)
      for (const id of ids) {
        if (marcar) siguiente.add(id)
        else siguiente.delete(id)
      }
      return siguiente
    })
  }

  async function guardar(temas: string[] | null) {
    if (temas !== null && temas.length === 0) return setMensaje({ texto: T.sinElegir, error: true })
    setGuardando(true)
    setMensaje(null)
    const respuesta = await pedirJson<{ abiertos: string[] | null }>(`/api/teacher/classrooms/${grupoId}/practica-temas`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ temas }),
    })
    setGuardando(false)
    if ('error' in respuesta) return setMensaje({ texto: T.errorAlGuardar, error: true })
    setEstado((e) => (e ? { ...e, abiertos: respuesta.data.abiertos } : e))
    setMensaje({ texto: respuesta.data.abiertos === null ? T.guardadoTodo : T.guardado, error: false })
    devolverFoco.current = true
    setEditando(false)
  }

  const resumen = estado.abiertos === null ? T.todos(todos.length) : T.algunos(estado.abiertos.length, todos.length)

  return (
    <section aria-labelledby="temas-de-practica" className="flex flex-col gap-3 border-t border-borde pt-4" data-testid="temas-de-practica">
      <div className="flex flex-col gap-1">
        <h2 id="temas-de-practica" className="titulo-m text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        <p className="cuerpo-s text-texto" data-testid="temas-de-practica-resumen">
          {resumen}
        </p>
      </div>

      {!editando && (
        <div>
          <Boton ref={botonDeEditar} variante="secundario" onClick={abrirEdicion} className="focus:outline-2 focus:outline-offset-2 focus:outline-foco">
            {estado.abiertos === null ? T.elegir : T.elegirOtros}
          </Boton>
        </div>
      )}

      {editando && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void guardar(todos.filter((id) => elegidos.has(id)))
          }}
        >
          {estado.unidades
            .filter((u) => u.topics.length > 0)
            .map((unidad) => {
              const ids = unidad.topics.map((t) => t.id)
              const marcados = ids.filter((id) => elegidos.has(id)).length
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
                        checked={elegidos.has(tema.id)}
                        onChange={(e) => alternar([tema.id], e.target.checked)}
                        className="size-5 shrink-0 accent-accion"
                      />
                      <span className="cuerpo-s text-texto">{tema.name}</span>
                    </label>
                  ))}
                </fieldset>
              )
            })}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap">
            <Boton type="button" variante="secundario" disabled={guardando} onClick={() => {
                devolverFoco.current = true
                setEditando(false)
              }}>
              {T.cancelar}
            </Boton>
            <Boton type="button" variante="secundario" disabled={guardando} onClick={() => void guardar(null)}>
              {T.todoElTemario}
            </Boton>
            <Boton type="submit" disabled={guardando}>
              {T.guardar}
            </Boton>
          </div>
        </form>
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
