'use client'

import { useId, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { TablaDeCursos } from '@/components/institucion/tabla-de-cursos'
import { filtrarCursos, MIN_CURSOS_PARA_BUSCAR } from '@/lib/buscar-en-la-coordinacion'
import type { VistaDeCoordinacion } from '@/lib/instituciones'
import { INSTITUCION as T } from '@/lib/textos'

const b = T.coordinacion.buscar

/**
 * CP2 · La tabla de cursos de la coordinación, con «Buscar un curso» cuando son más de 8.
 * Filtra las filas que ya llegaron; no recalcula nada (totales, ocultos y temas salen de la vista entera).
 */
export function CursosDeLaCoordinacion({
  vista,
  conTemasPorCurso,
  sinTemas,
}: {
  vista: Pick<VistaDeCoordinacion, 'cursos' | 'totales'>
  conTemasPorCurso?: boolean
  /** L28-c (C452): sin la sección de temas debajo. */
  sinTemas?: boolean
}) {
  const id = useId()
  const campo = useRef<HTMLInputElement>(null)
  const [busqueda, setBusqueda] = useState('')
  const conBusqueda = vista.cursos.length > MIN_CURSOS_PARA_BUSCAR
  const textoBuscado = conBusqueda ? busqueda.trim().replace(/\s+/g, ' ') : ''
  const visibles = textoBuscado ? filtrarCursos(vista.cursos, textoBuscado) : vista.cursos

  return (
    <div className="space-y-3" data-cursos-de-la-coordinacion>
      {conBusqueda && (
        <>
          <div className="flex flex-col gap-1 sm:w-80" data-buscar-cursos>
            <Etiqueta htmlFor={id}>{b.etiqueta}</Etiqueta>
            <input
              ref={campo}
              id={id}
              type="search"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={80}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-describedby={`${id}-ayuda`}
              className={CLASES_DE_CAMPO}
            />
            <p id={`${id}-ayuda`} className="nota text-texto-suave">{b.ayuda}</p>
          </div>
          {/* Región siempre montada y con la altura reservada: la tabla no baja al escribir la primera letra. Con 0 resultados avisa «ninguno», una sola vez, acá. */}
          <p role="status" className="cuerpo-s min-h-6 text-texto" data-buscar-mostrando>
            {textoBuscado ? (visibles.length === 0 ? b.ninguno(textoBuscado) : b.mostrando(visibles.length, vista.cursos.length)) : ''}
          </p>
        </>
      )}
      {textoBuscado && visibles.length === 0 ? (
        <div className="space-y-2" data-buscar-ninguno>
          <Boton
            variante="secundario"
            onClick={() => {
              setBusqueda('')
              campo.current?.focus()
            }}
          >
            {b.borrar}
          </Boton>
        </div>
      ) : (
        <TablaDeCursos vista={vista} conTemasPorCurso={conTemasPorCurso} sinTemas={sinTemas} filas={textoBuscado ? visibles : undefined} />
      )}
    </div>
  )
}
