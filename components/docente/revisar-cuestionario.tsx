'use client'

import { useState } from 'react'
import { Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Esqueleto, ZonaDeCarga } from '@/components/sistema/esqueleto'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { EditorDePregunta, VistaDePregunta } from '@/components/teacher-quiz-review'
import { puedeCompletar, type EstadoDeLaRevision } from '@/lib/borrador-docente'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

export interface PreguntaEnRevision {
  /** Estable: con él funcionan editar y rehacer antes de guardar. */
  id: string
  /** Posición (1, 2, 3…) dentro del cuestionario. */
  indice: number
  pregunta: Question
}

export interface RevisarCuestionarioProps {
  titulo: string
  total: number
  estado: EstadoDeLaRevision
  preguntas: PreguntaEnRevision[]
  onEditar: (id: string, pregunta: Question) => void
  onRehacer: (id: string) => void
  onBorrar: (id: string) => void
  onAgregar: () => void
  onCompletarFaltantes: () => void
  onGuardar: () => void
  guardando: boolean
  /** Sólo después de guardar: recién ahí aparecen asignar, compartir y probar. */
  despuesDeGuardar?: { onAsignar: () => void; onCompartir: () => void; onProbar: () => void }
}

/**
 * AM5 · «Primero revisar, después guardar». La pantalla de revisión de un
 * cuestionario recién generado. Es presentacional: no sabe de la red; el
 * contenedor (parte 2) la conecta con la generación en vivo y con la API de
 * borradores. Cada pregunta se ve apenas llega, las que faltan son esqueletos
 * y se puede editar una mientras llegan las demás.
 */
export function RevisarCuestionario({
  titulo,
  total,
  estado,
  preguntas,
  onEditar,
  onRehacer,
  onBorrar,
  onAgregar,
  onCompletarFaltantes,
  onGuardar,
  guardando,
  despuesDeGuardar,
}: RevisarCuestionarioProps) {
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [borrador, setBorrador] = useState<Question | null>(null)

  const llegaron = preguntas.length
  const esqueletos = estado === 'generando' ? Math.max(0, total - llegaron) : 0
  const guardado = Boolean(despuesDeGuardar)

  function empezarAEditar(item: PreguntaEnRevision) {
    setEditandoId(item.id)
    setBorrador(structuredClone(item.pregunta))
  }

  function cerrarEdicion() {
    setEditandoId(null)
    setBorrador(null)
  }

  return (
    <section aria-label={titulo} className="min-w-0 space-y-4">
      <header className="space-y-1">
        <h2 className="titulo-l text-texto">{T.titulo(total)}</h2>
        <p className="cuerpo-s text-texto-suave">{titulo}</p>
        {estado === 'generando' && <p className="nota text-texto-suave">{T.generando(llegaron, total)}</p>}
        {estado === 'cortado' && (
          <p role="status" className="nota text-texto-suave">
            {T.cortado(llegaron, total)}
          </p>
        )}
        {estado === 'error' && (
          <p role="alert" className="nota text-flojo">
            {T.error}
          </p>
        )}
      </header>

      <ol className="min-w-0 space-y-3">
        {preguntas.map((item) => {
          const enEdicion = editandoId === item.id && borrador !== null
          return (
            <li key={item.id} className="min-w-0 space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
              <p className="etiqueta text-texto-suave">{item.indice}</p>
              {enEdicion ? (
                <>
                  <EditorDePregunta
                    question={borrador}
                    onChange={(cambios) => setBorrador({ ...borrador, ...cambios } as Question)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Boton
                      onClick={() => {
                        onEditar(item.id, { ...borrador, origin: 'editada' } as Question)
                        cerrarEdicion()
                      }}
                    >
                      {T.aplicar}
                    </Boton>
                    <Boton variante="secundario" onClick={cerrarEdicion}>
                      {T.cancelar}
                    </Boton>
                  </div>
                </>
              ) : (
                <>
                  <VistaDePregunta question={item.pregunta} />
                  {!guardado && (
                    <div className="flex flex-wrap gap-2">
                      <Boton variante="secundario" aria-label={T.aria.editar(item.indice)} onClick={() => empezarAEditar(item)}>
                        <Pencil aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {T.editar}
                      </Boton>
                      <Boton variante="secundario" aria-label={T.aria.rehacer(item.indice)} onClick={() => onRehacer(item.id)}>
                        <RefreshCw aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {T.rehacer}
                      </Boton>
                      <Boton variante="secundario" aria-label={T.aria.borrar(item.indice)} onClick={() => onBorrar(item.id)}>
                        <Trash2 aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {T.borrar}
                      </Boton>
                    </div>
                  )}
                </>
              )}
            </li>
          )
        })}

        {esqueletos > 0 && (
          <li className="list-none">
            <ZonaDeCarga etiqueta={T.generando(llegaron, total)} className="space-y-3">
              {Array.from({ length: esqueletos }, (_, i) => (
                <div key={i} data-esqueleto className="min-w-0 space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
                  <p className="cuerpo-s text-texto-suave">{T.armando(llegaron + i + 1, total)}</p>
                  <Esqueleto className="h-4 w-4/5" />
                  <Esqueleto className="h-4 w-3/5" />
                </div>
              ))}
            </ZonaDeCarga>
          </li>
        )}
      </ol>

      {!guardado && estado !== 'generando' && (
        <Boton variante="secundario" onClick={onAgregar}>
          {T.agregar}
        </Boton>
      )}

      {puedeCompletar(estado, total, llegaron) && (
        <Boton variante="secundario" onClick={onCompletarFaltantes}>{T.completarFaltantes}</Boton>
      )}

      {guardado ? (
        <div className="space-y-3" aria-live="polite">
          <p className="cuerpo text-texto">{T.guardado}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Boton onClick={despuesDeGuardar!.onAsignar}>{T.despues.asignar}</Boton>
            <Boton variante="secundario" onClick={despuesDeGuardar!.onCompartir}>
              {T.despues.compartir}
            </Boton>
            <Boton variante="secundario" onClick={despuesDeGuardar!.onProbar}>
              {T.despues.probar}
            </Boton>
          </div>
        </div>
      ) : (
        <Boton ancho disabled={guardando || estado === 'generando' || llegaron === 0} onClick={onGuardar}>
          {guardando ? T.guardando : T.guardar}
        </Boton>
      )}
    </section>
  )
}
