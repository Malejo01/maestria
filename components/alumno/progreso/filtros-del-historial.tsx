'use client'

import { useId } from 'react'
import { Opcion } from '@/components/sistema/opcion'
import { CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { MI_PROGRESO } from '@/lib/textos'

/** Desde cuántas materias (sin contar «Todas») el filtro es un desplegable. */
export const MATERIAS_PARA_DESPLEGABLE = 5

export type FiltroDeModo = 'all' | 'teorico' | 'practico' | 'mixto'

const MODOS: FiltroDeModo[] = ['all', 'teorico', 'practico', 'mixto']

/** AF4: filtrar por materia y por modo, con botones que dicen si están activos. */
export function FiltrosDelHistorial({
  materias,
  materia,
  alElegirMateria,
  modo,
  alElegirModo,
}: {
  /** Incluye 'all' al principio. */
  materias: string[]
  materia: string
  alElegirMateria: (materia: string) => void
  modo: FiltroDeModo
  alElegirModo: (modo: FiltroDeModo) => void
}) {
  const idSelect = useId()
  const idMateria = useId()
  const idModo = useId()
  return (
    <section aria-label={MI_PROGRESO.filtros.titulo} className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      {/* LS4 · Con 5 materias o más la fila de botones es una pared: pasa a un desplegable con etiqueta visible. */}
      {materias.filter((m) => m !== 'all').length >= MATERIAS_PARA_DESPLEGABLE ? (
        <div className="flex flex-col gap-2">
          <Etiqueta htmlFor={idSelect}>{MI_PROGRESO.filtros.materia}</Etiqueta>
          <select id={idSelect} className={`${CLASES_DE_CAMPO} min-w-0`} value={materia} onChange={(e) => alElegirMateria(e.target.value)}>
            {materias.map((m) => (
              <option key={m} value={m}>
                {m === 'all' ? MI_PROGRESO.filtros.todasLasMaterias : m}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div role="group" aria-labelledby={idMateria} className="flex flex-col gap-2">
          <p id={idMateria} className="cuerpo-s font-semibold text-texto">{MI_PROGRESO.filtros.materia}</p>
          <div className="flex flex-wrap gap-2">
            {materias.map((m) => (
              <Opcion key={m} activa={materia === m} onClick={() => alElegirMateria(m)} className="[overflow-wrap:anywhere]">
                {m === 'all' ? MI_PROGRESO.filtros.todasLasMaterias : m}
              </Opcion>
            ))}
          </div>
        </div>
      )}
      <div role="group" aria-labelledby={idModo} className="flex flex-col gap-2">
        <p id={idModo} className="cuerpo-s font-semibold text-texto">{MI_PROGRESO.filtroModo}</p>
        <div className="flex flex-wrap gap-2">
          {MODOS.map((m) => (
            <Opcion key={m} activa={modo === m} onClick={() => alElegirModo(m)}>
              {MI_PROGRESO.modos[m]}
            </Opcion>
          ))}
        </div>
      </div>
    </section>
  )
}
