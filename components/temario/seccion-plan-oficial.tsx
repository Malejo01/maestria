'use client'

import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Opcion } from '@/components/sistema/opcion'
import { Check, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { DEFAULT_JURISDICTION } from '@/lib/curriculum-config'
import { SUBIR_PROGRAMA, WIZARD_TEMARIO } from '@/lib/textos'
import type { Nivel } from '@/lib/types'
import { normalizeTopicKey } from './clave-de-tema'
import { SeccionPlegable } from './temario-ui'

const T = WIZARD_TEMARIO.plan

export interface EjeDelPlan {
  eje: string
  temas: string[]
}

/** «Elegir del plan oficial de Salta»: ejes y temas del diseño curricular. */
export function SeccionPlanOficial({
  nivel,
  grado,
  abierta,
  onAlternar,
  curriculumSubjects,
  browseMateria,
  onElegirMateria,
  topicSearch,
  onBuscar,
  isLoadingAxes,
  hayEjes,
  filteredAxes,
  noEstaEnElPlan = null,
  onEscribir,
  openAxes,
  onAlternarEje,
  addedTopicKeys,
  onAgregarEje,
  onAgregarTema,
  elegiste,
  ocultarMateriaElegida = false,
  eligioAca = false,
  onEligioAca,
}: {
  nivel: Nivel | null
  grado: string
  abierta: boolean
  onAlternar: () => void
  curriculumSubjects: string[]
  browseMateria: string
  onElegirMateria: (materia: string) => void
  topicSearch: string
  onBuscar: (texto: string) => void
  isLoadingAxes: boolean
  /** L17-b: la materia que se mira tiene ejes (antes de filtrar). Sin ejes no hay buscador. */
  hayEjes: boolean
  filteredAxes: EjeDelPlan[]
  /** L17-b: el nombre de la materia, si no está en el plan del año y todavía no se eligió otra. */
  noEstaEnElPlan?: string | null
  /** L17-b: «Escribirlo yo». */
  onEscribir?: () => void
  openAxes: string[]
  onAlternarEje: (eje: string) => void
  addedTopicKeys: Set<string>
  onAgregarEje: (eje: EjeDelPlan) => void
  onAgregarTema: (tema: string, eje: string) => void
  /** La materia que se eligió en el paso 2, si el temario sigue vacío: se le dice qué tocar. */
  elegiste?: string | null
  /** AS4: al crear, la materia ya elegida en el paso anterior no se vuelve a ofrecer. Al editar, la lista sigue como siempre. */
  ocultarMateriaElegida?: boolean
  /** Si se tocó una materia acá (el estado lo lleva el wizard, así no se pierde al cambiar de camino). */
  eligioAca?: boolean
  onEligioAca?: () => void
}) {
  const verMaterias = curriculumSubjects.length > 0 && (!browseMateria || eligioAca || !ocultarMateriaElegida)

  return (
    <div className="flex flex-col gap-3">
      {elegiste && abierta && <p className="cuerpo-s text-texto">{T.elegiste(elegiste)}</p>}
      <SeccionPlegable
        titulo={T.titulo}
        detalle={`${nivel} · ${grado} · ${DEFAULT_JURISDICTION}`}
        abierta={abierta}
        onAlternar={onAlternar}
      >
        {noEstaEnElPlan && (
          <div className="flex flex-col items-start gap-2">
            <p className="cuerpo-s break-words text-texto">{T.noEsta(noEstaEnElPlan, grado)}</p>
            <Boton variante="secundario" onClick={onEscribir}>
              {SUBIR_PROGRAMA.escribirlo}
            </Boton>
          </div>
        )}

        {verMaterias && (
          <div className="flex flex-wrap gap-2">
            {curriculumSubjects.map((materia) => (
              <Opcion
                key={materia}
                activa={browseMateria === materia}
                title={materia}
                onClick={() => {
                  onEligioAca?.()
                  onElegirMateria(materia)
                }}
              >
                <span title={materia} className="min-w-0 line-clamp-2 break-words">{materia}</span>
              </Opcion>
            ))}
          </div>
        )}

        {curriculumSubjects.length === 0 && (
          <p className="cuerpo-s text-texto-suave">{T.sinMaterias(nivel ?? '', grado)}</p>
        )}

        {browseMateria && !isLoadingAxes && !hayEjes && (
          <div className="flex flex-col items-start gap-2">
            <p className="cuerpo-s break-words text-texto">{T.sinEjes(browseMateria)}</p>
            <Boton variante="secundario" onClick={onEscribir}>
              {SUBIR_PROGRAMA.escribirlo}
            </Boton>
          </div>
        )}

        {hayEjes && (
          <Campo
            id="wizard-buscar-tema"
            type="search"
            etiqueta={T.buscar}
            ocultarEtiqueta
            placeholder={T.buscar}
            value={topicSearch}
            autoComplete="off"
            enterKeyHint="search"
            onChange={(event) => onBuscar(event.target.value)}
          />
        )}

        <div className="flex flex-col gap-2">
          {isLoadingAxes && (
            <p role="status" className="cuerpo-s flex items-center gap-2 text-texto-suave">
              <Cargando /> {T.cargando}
            </p>
          )}

          {hayEjes && topicSearch.trim() && filteredAxes.length === 0 && (
            <p className="cuerpo-s text-texto-suave">{T.sinResultados}</p>
          )}

          {!isLoadingAxes &&
            filteredAxes.map((axis) => {
              // AS8b: los ejes arrancan plegados; buscando, se abren los que coinciden.
              const isCollapsed = !topicSearch.trim() && !openAxes.includes(axis.eje)
              const pendingCount = axis.temas.filter((tema) => !addedTopicKeys.has(normalizeTopicKey(tema))).length
              const Chevron = isCollapsed ? ChevronRight : ChevronDown

              return (
                <div key={axis.eje} className="overflow-hidden rounded-lg border border-borde">
                  <div className="flex flex-wrap items-center gap-2 bg-superficie-base px-2 py-1">
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      className="flex min-h-11 min-w-0 basis-full items-center gap-2 rounded-md text-left sm:flex-1 sm:basis-0"
                      onClick={() => onAlternarEje(axis.eje)}
                    >
                      <Chevron aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4 shrink-0 text-texto-suave" />
                      <span title={axis.eje} className="cuerpo-s min-w-0 break-words font-semibold text-texto sm:truncate">{axis.eje}</span>
                      <span className="nota shrink-0 text-texto-suave">{T.temasDelEje(axis.temas.length)}</span>
                    </button>
                    <Boton
                      variante="secundario"
                      className="shrink-0 px-3"
                      onClick={() => onAgregarEje(axis)}
                      disabled={pendingCount === 0}
                      title={T.unidadDelEje(axis.eje)}
                      aria-label={T.unidadDelEje(axis.eje)}
                    >
                      <Plus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                      {T.todoElEje}
                    </Boton>
                  </div>

                  {!isCollapsed && (
                    <ul role="list" className="divide-y divide-borde">
                      {axis.temas.map((tema) => {
                        const isAdded = addedTopicKeys.has(normalizeTopicKey(tema))
                        return (
                          <li key={tema} className="flex items-center gap-2 px-2 py-1">
                            <span
                              className={`cuerpo-s min-w-0 flex-1 break-words ${isAdded ? 'text-texto-suave line-through' : 'text-texto'}`}
                            >
                              {tema}
                            </span>
                            <Boton
                              variante="icono"
                              disabled={isAdded}
                              onClick={() => onAgregarTema(tema, axis.eje)}
                              aria-label={isAdded ? T.yaEsta(tema) : T.agregar(tema)}
                            >
                              {isAdded ? (
                                <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                              ) : (
                                <Plus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                              )}
                            </Boton>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )
            })}
        </div>
      </SeccionPlegable>
    </div>
  )
}
