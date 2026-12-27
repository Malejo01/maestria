'use client'

import { useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { Etiqueta, CLASES_DE_CAMPO } from '@/components/sistema/campo'
import { Insignia } from '@/components/sistema/insignia'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { buscar, etiquetasDe, hrefDeFicha, textoDeLaUrl, type AlumnoBuscable } from '@/lib/buscar-alumno'
import { BUSCAR_ALUMNO as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * AN0 · Buscador de alumnos por nombre. Combobox con lista (WAI-ARIA): flechas
 * para moverse, Enter o un toque abren la ficha. Busca en TODOS los alumnos que
 * recibe, sin importar ningún filtro, y cada resultado dice su grupo o
 * «Particular». Lo usa «Alumnos» y, desde AN3, el inicio.
 *
 * Todo sucede en el cliente sobre la lista ya cargada: nada de endpoint.
 */
export function BuscadorDeAlumnos({ alumnos, className, alBuscar }: { alumnos: AlumnoBuscable[]; className?: string; /** EQD5.2 · Lo escrito, para abrir en la lista donde está lo buscado. */ alBuscar?: (texto: string) => void }) {
  const router = useRouter()
  const id = useId()
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(true)
  const [activo, setActivo] = useState(-1)
  useEffect(() => alBuscar?.(texto), [alBuscar, texto])

  // LS4: «Ver los N alumnos» de la barra llega con ?buscar=: el texto ya puesto.
  useEffect(() => {
    const dado = textoDeLaUrl(window.location.search)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la URL solo se lee en el cliente, después de hidratar
    if (dado) setTexto(dado)
  }, [])

  // Sólo se puede abrir a quien tiene ficha (los pendientes tienen la de su invitación).
  const abribles = useMemo(() => alumnos.filter((a) => hrefDeFicha(a) !== null), [alumnos])
  const resultados = useMemo(() => buscar(abribles, texto), [abribles, texto])
  const hayTexto = texto.trim() !== ''
  const lista = hayTexto && abierto
  const idListado = `${id}-lista`
  const idOpcion = (i: number) => `${id}-op-${i}`

  function abrir(alumno: AlumnoBuscable) {
    const href = hrefDeFicha(alumno)
    if (href) router.push(href)
  }

  function alTeclear(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!resultados.length) return
      e.preventDefault()
      setAbierto(true)
      const paso = e.key === 'ArrowDown' ? 1 : -1
      setActivo((actual) => (actual + paso + resultados.length) % resultados.length)
    } else if (e.key === 'Enter') {
      const elegido = activo >= 0 ? resultados[activo] : resultados.length === 1 ? resultados[0] : undefined
      if (elegido) {
        e.preventDefault()
        abrir(elegido)
      }
    } else if (e.key === 'Escape') {
      if (lista) {
        e.preventDefault()
        setAbierto(false)
      } else if (texto) {
        setTexto('')
      }
    }
  }

  return (
    <div
      className={cn('relative', className)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAbierto(false)
      }}
    >
      <Etiqueta htmlFor={`${id}-campo`} oculta>
        {T.buscador.etiqueta}
      </Etiqueta>
      <div className="relative">
        <Search
          aria-hidden="true"
          strokeWidth={TRAZO_ICONO}
          className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-texto-suave"
        />
        <input
          id={`${id}-campo`}
          type="text"
          role="combobox"
          autoComplete="off"
          enterKeyHint="search"
          aria-expanded={lista && resultados.length > 0}
          aria-controls={idListado}
          aria-autocomplete="list"
          aria-activedescendant={lista && activo >= 0 && activo < resultados.length ? idOpcion(activo) : undefined}
          placeholder={T.buscador.placeholder}
          value={texto}
          className={cn(CLASES_DE_CAMPO, 'pl-10')}
          onChange={(e) => {
            setTexto(e.target.value)
            setAbierto(true)
            setActivo(-1)
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={alTeclear}
        />
      </div>

      {/* Anuncia cuántos hay sin mover el foco. */}
      <p role="status" className="sr-only">
        {hayTexto ? (resultados.length ? T.buscador.cantidad(resultados.length) : T.buscador.ninguno) : ''}
      </p>

      <ul
        id={idListado}
        role="listbox"
        aria-label={T.buscador.lista}
        hidden={!lista || resultados.length === 0}
        className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-md border border-borde-fuerte bg-superficie-tarjeta"
      >
        {resultados.map((alumno, i) => (
          <li
            key={alumno.clave}
            id={idOpcion(i)}
            role="option"
            aria-selected={i === activo}
            // El foco se queda en el campo: sin esto, tocar la opción lo cerraría antes del clic.
            onMouseDown={(e) => e.preventDefault()}
            onMouseMove={() => setActivo(i)}
            onClick={() => abrir(alumno)}
            className={cn(
              'flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 cuerpo-s text-texto',
              i === activo && 'bg-accion-tenue outline outline-2 -outline-offset-2 outline-accion',
            )}
          >
            <span title={alumno.nombre} className="min-w-0 flex-1 basis-40 break-words font-semibold">{alumno.nombre}</span>
            <span className="flex flex-wrap gap-1">
              {etiquetasDe(alumno).map((etiqueta) => (
                <Insignia key={etiqueta}>{etiqueta}</Insignia>
              ))}
              {alumno.pendiente && <Insignia>{T.buscador.todaviaNoEntro}</Insignia>}
            </span>
          </li>
        ))}
      </ul>

      {lista && resultados.length === 0 && (
        <p className="nota mt-1 text-texto-suave" aria-hidden="true">
          {T.buscador.ninguno}
        </p>
      )}
    </div>
  )
}
