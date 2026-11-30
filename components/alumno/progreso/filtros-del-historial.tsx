'use client'

import { Opcion } from '@/components/sistema/opcion'
import { MI_PROGRESO } from '@/lib/textos'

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
  return (
    <section aria-label={MI_PROGRESO.filtros.titulo} className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <div role="group" aria-label={MI_PROGRESO.filtros.materia} className="flex flex-wrap gap-2">
        {materias.map((m) => (
          <Opcion key={m} activa={materia === m} onClick={() => alElegirMateria(m)}>
            {m === 'all' ? MI_PROGRESO.filtros.todasLasMaterias : m}
          </Opcion>
        ))}
      </div>
      <div role="group" aria-label={MI_PROGRESO.filtroModo} className="flex flex-wrap gap-2">
        {MODOS.map((m) => (
          <Opcion key={m} activa={modo === m} onClick={() => alElegirModo(m)}>
            {MI_PROGRESO.modos[m]}
          </Opcion>
        ))}
      </div>
    </section>
  )
}
