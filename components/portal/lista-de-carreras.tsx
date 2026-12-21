'use client'

import { useId, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Campo } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { filtrarCarreras, MATERIAS_PARA_EL_BUSCADOR, type CarreraDelPortal, type MateriaDelPortal } from '@/lib/portal-institucion'
import { PORTAL } from '@/lib/textos'
import { cn } from '@/lib/utils'

const contarMaterias = (c: CarreraDelPortal) => c.anios.reduce((n, a) => n + a.materias.length, 0)

/**
 * BV3 · Carreras → años → materias, un acordeón de dos niveles. La carrera es un botón de ancho completo (44 px, `aria-expanded`
 * y `aria-controls`) dentro de un `h2`; el año es un `h3` fijo; la materia, una tarjeta tocable con su nota «5 unidades · 32 temas».
 * Con una sola carrera arranca abierta. El buscador solo aparece con más de 8 materias y abre las carreras con coincidencias.
 */
export function ListaDeCarreras({
  carreras,
  total,
  alElegir,
}: {
  carreras: CarreraDelPortal[]
  total: number
  alElegir: (materia: MateriaDelPortal) => void
}) {
  const id = useId()
  const [busqueda, setBusqueda] = useState('')
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set(carreras.length === 1 ? [carreras[0].nombre] : []))
  const conBuscador = total > MATERIAS_PARA_EL_BUSCADOR
  const buscando = conBuscador && busqueda.trim() !== ''
  const visibles = useMemo(() => (buscando ? filtrarCarreras(carreras, busqueda) : carreras), [buscando, carreras, busqueda])

  if (carreras.length === 0) {
    return <p className="cuerpo text-texto-suave">{PORTAL.portada.vacio}</p>
  }

  return (
    <div className="flex flex-col gap-4">
      {conBuscador && (
        <Campo
          id={`${id}-buscar`}
          etiqueta={PORTAL.buscador.etiqueta}
          placeholder={PORTAL.buscador.placeholder}
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
      )}
      {/* Siempre montada: una región viva que nace con su texto no se anuncia. */}
      <div role="status" className="empty:sr-only">
        {buscando && visibles.length === 0 && <p className="cuerpo-s text-texto-suave">{PORTAL.buscador.sinResultado(busqueda.trim())}</p>}
      </div>
      <ul role="list" className="flex flex-col gap-3">
        {visibles.map((carrera, i) => {
          const abierta = buscando || abiertas.has(carrera.nombre)
          const idPanel = `${id}-carrera-${i}`
          const nombre = carrera.nombre || PORTAL.portada.otrasMaterias
          return (
            <li key={`${carrera.nombre}-${i}`} className="rounded-lg border border-borde bg-superficie-tarjeta">
              <h2>
                <button
                  type="button"
                  aria-expanded={abierta}
                  aria-controls={idPanel}
                  onClick={() =>
                    !buscando &&
                    setAbiertas((previas) => {
                      const nuevas = new Set(previas)
                      if (nuevas.has(carrera.nombre)) nuevas.delete(carrera.nombre)
                      else nuevas.add(carrera.nombre)
                      return nuevas
                    })
                  }
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left"
                >
                  <span className="titulo-m min-w-0 break-words text-texto">{nombre}</span>
                  <span className="flex shrink-0 items-center gap-2 nota text-texto-suave">
                    {PORTAL.portada.materias(contarMaterias(carrera))}
                    <ChevronDown className={cn('size-[18px]', abierta && 'rotate-180')} aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  </span>
                </button>
              </h2>
              <div id={idPanel} hidden={!abierta} className="flex flex-col gap-4 px-4 pb-4">
                {carrera.anios.map((a) => (
                  <section key={a.anio ?? 'sin-anio'} className="flex flex-col gap-2">
                    <h3 className="etiqueta text-texto-suave">{a.anio === null ? PORTAL.portada.sinAnio : PORTAL.portada.anio(a.anio)}</h3>
                    <ul role="list" className="flex flex-col gap-2">
                      {a.materias.map((m) => (
                        <li key={m.slug}>
                          <button
                            type="button"
                            onClick={() => alElegir(m)}
                            className="flex min-h-11 w-full flex-col items-start rounded-md border border-borde-control bg-superficie-base px-3 py-2 text-left hover:border-texto"
                          >
                            <span className="cuerpo-s min-w-0 max-w-full break-words font-semibold text-texto">{m.nombre}</span>
                            <span className="nota text-texto-suave">{PORTAL.portada.nota(m.unidades, m.temas)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
