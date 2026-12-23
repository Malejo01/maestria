'use client'

import type { Ref } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Insignia } from '@/components/sistema/insignia'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { WIZARD_TEMARIO, contar } from '@/lib/textos'
import type { ProgramUnit } from '@/lib/types'
import { mostrarInsigniaPropio } from '@/lib/wizard-temario'
import { Superficie } from './temario-ui'

const T = WIZARD_TEMARIO.panel

/** «Tu temario»: las unidades armadas y sus temas, con todo lo que se les puede hacer. */
export function PanelTemario({
  units,
  topicCount,
  modoSubirPrograma,
  activeUnitId,
  customTopicDraft,
  onActivar,
  onRenombrar,
  onMover,
  onEliminar,
  onQuitarTema,
  onBorrador,
  onAgregarTemaPropio,
  planOficialAbierto = false,
  tituloRef,
}: {
  units: ProgramUnit[]
  topicCount: number
  modoSubirPrograma: boolean
  activeUnitId: string | null
  customTopicDraft: Record<string, string>
  onActivar: (unitId: string) => void
  onRenombrar: (unitId: string, nombre: string) => void
  onMover: (unitId: string, direction: -1 | 1) => void
  onEliminar: (unitId: string) => void
  onQuitarTema: (unitId: string, topicId: string) => void
  onBorrador: (unitId: string, texto: string) => void
  onAgregarTemaPropio: (unitId: string) => void
  /** BM2j: el plan oficial ya está desplegado en pantalla. */
  planOficialAbierto?: boolean
  /** EQB23.3: para llevar el foco al título después de sumar una unidad. */
  tituloRef?: Ref<HTMLHeadingElement>
}) {
  if (modoSubirPrograma && units.length === 0) return null
  const conInsigniaPropio = mostrarInsigniaPropio(units)

  return (
    <Superficie>
      <div>
        <h3 ref={tituloRef} tabIndex={-1} className="cuerpo-l rounded-sm text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">{T.titulo}</h3>
        <p className="nota text-texto-suave">
          {contar(units.length, 'unidad', 'unidades')} · {contar(topicCount, 'tema', 'temas')}
        </p>
      </div>

      {units.length === 0 && !modoSubirPrograma && <p className="cuerpo-s text-texto-suave">{planOficialAbierto ? T.vacioConPlanAbierto : T.vacio}</p>}

      <div className="flex flex-col gap-3">
        {units.map((unit, unitIndex) => {
          const isActive = activeUnitId === unit.id || (!activeUnitId && unitIndex === 0)

          return (
            <div
              key={unit.id}
              className={`flex flex-col gap-2 rounded-lg border-2 p-3 transition-colors ${isActive ? 'border-accion bg-accion-tenue' : 'border-borde'}`}
              // LS447: elegir la unidad donde caen los temas no depende del mouse: al entrar con el foco a cualquiera de sus campos (Tab) también se activa.
              // El toque en un lugar libre de la tarjeta sigue sirviendo, pero no a costa de los botones (mover, borrar), que no cambian la unidad activa.
              onFocusCapture={(event) => {
                if (!(event.target as HTMLElement).closest('button')) onActivar(unit.id)
              }}
              onPointerDown={(event) => {
                if (!(event.target as HTMLElement).closest('button')) onActivar(unit.id)
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="cuerpo-s w-5 shrink-0 font-semibold text-texto-suave">{unitIndex + 1}.</span>
                <Campo autoComplete="off"
                  id={`wizard-unidad-${unit.id}`}
                  etiqueta={T.nombreUnidad}
                  ocultarEtiqueta
                  placeholder={T.nombreUnidad}
                  value={unit.name}
                  onChange={(event) => onRenombrar(unit.id, event.target.value)}
                  className="min-w-0 flex-1 basis-40"
                />
                <div className="flex gap-1">
                  <Boton
                    variante="icono"
                    onClick={(event) => {
                      event.stopPropagation()
                      onMover(unit.id, -1)
                    }}
                    disabled={unitIndex === 0}
                    aria-label={T.subir}
                  >
                    <ArrowUp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  </Boton>
                  <Boton
                    variante="icono"
                    onClick={(event) => {
                      event.stopPropagation()
                      onMover(unit.id, 1)
                    }}
                    disabled={unitIndex === units.length - 1}
                    aria-label={T.bajar}
                  >
                    <ArrowDown aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  </Boton>
                  <Boton
                    variante="icono"
                    onClick={(event) => {
                      event.stopPropagation()
                      onEliminar(unit.id)
                    }}
                    aria-label={T.eliminar}
                  >
                    <Trash2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  </Boton>
                </div>
              </div>

              {unit.topics.length === 0 && (
                <p className="nota pl-7 text-texto-suave">{isActive ? T.caenAca : T.sinTemas}</p>
              )}

              <ul role="list" className="flex flex-col gap-1 pl-7">
                {unit.topics.map((topic) => (
                  <li key={topic.id} className="flex flex-wrap items-center gap-2">
                    {/* Debajo de sm el nombre ocupa el ancho entero y la marca y el botón bajan a
                        una segunda línea; desde sm van en la misma. */}
                    <span className="cuerpo-s min-w-0 basis-full break-words text-texto sm:flex-1 sm:basis-0">{topic.name}</span>
                    {topic.origin === 'curriculum' ? (
                      <Insignia tono="accion" titulo={topic.sourceEje}>
                        {T.curriculo}
                      </Insignia>
                    ) : (
                      conInsigniaPropio && <Insignia>{T.propio}</Insignia>
                    )}
                    <Boton variante="icono" onClick={() => onQuitarTema(unit.id, topic.id)} aria-label={T.quitar(topic.name)}>
                      <Trash2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                  </li>
                ))}
              </ul>

              <div className="flex items-center gap-2 pl-7">
                <Campo autoComplete="off"
                  id={`wizard-tema-${unit.id}`}
                  etiqueta={T.escribirTema}
                  ocultarEtiqueta
                  enterKeyHint="done"
                  placeholder={T.escribirTema}
                  value={customTopicDraft[unit.id] ?? ''}
                  onChange={(event) => onBorrador(unit.id, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      onAgregarTemaPropio(unit.id)
                    }
                  }}
                  className="min-w-0 flex-1"
                />
                <Boton variante="icono" onClick={() => onAgregarTemaPropio(unit.id)} aria-label={T.agregarTema}>
                  <Plus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                </Boton>
              </div>
            </div>
          )
        })}
      </div>
    </Superficie>
  )
}
