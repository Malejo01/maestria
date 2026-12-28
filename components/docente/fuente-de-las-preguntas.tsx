'use client'

/**
 * L11-2 · «De dónde salen las preguntas» (C327): el primer bloque de «Generar la tarea» en una materia con banco del programa.
 * Solo dibuja: la lectura la hace `useBancoDelPrograma` y la cuenta `repartoDeArmar`.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Boton } from '@/components/sistema/boton'
import type { FuenteDeArmar, RepartoDeArmar } from '@/lib/programas-compartidos-banco-armar'
import { BANCO_EN_ARMAR as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

const FUENTES: readonly FuenteDeArmar[] = ['mezcla', 'solo', 'ia']

export function FuenteDeLasPreguntas({
  fuente,
  onFuente,
  estado,
  cuantas,
  usadas = false,
  cantidad,
  manuales,
  reparto,
  minimo,
  onBajar,
  onReintentar,
  disabled = false,
}: {
  fuente: FuenteDeArmar
  onFuente: (fuente: FuenteDeArmar) => void
  estado: 'cargando' | 'listo' | 'falla'
  /** Cuántas devolvió el banco: como mucho, la cantidad pedida. */
  cuantas: number
  /** El número de arriba descontó preguntas que ya puso en sus tareas. */
  usadas?: boolean
  /** `null` con la cantidad a medio escribir. */
  cantidad: number | null
  /** Las elegidas a mano: van en la tarea además de las del banco del programa. */
  manuales: number
  reparto: RepartoDeArmar
  minimo: number
  onBajar: (cantidad: number) => void
  /** Vuelve a pedir la lectura que falló. */
  onReintentar?: () => void
  disabled?: boolean
}) {
  const idDelTitulo = useId()
  const opcionesRef = useRef<Partial<Record<FuenteDeArmar, HTMLButtonElement | null>>>({})
  // La región viva se monta vacía y el texto entra después: una que nace con texto no se anuncia.
  const [montada, setMontada] = useState(false)
  useEffect(() => {
    const reloj = window.setTimeout(() => setMontada(true), 0)
    return () => window.clearTimeout(reloj)
  }, [])
  const fallo = estado === 'falla'
  const posibles = FUENTES.filter((f) => !(fallo && f === 'solo'))
  // «Solo» no se puede elegir si no se leyó el banco: vale «Mezcla».
  const elegida = posibles.includes(fuente) ? fuente : 'mezcla'
  const hayCuenta = estado === 'listo' && cantidad !== null
  const noAlcanza = hayCuenta && elegida === 'solo' && !reparto.alcanza
  // La ruta devuelve hasta la cantidad pedida: recién con menos se sabe cuántas hay en total.
  const sabeCuantas = hayCuenta && cuantas < cantidad
  const hastaDondeLlega = manuales + reparto.delPrograma

  const elegir = (f: FuenteDeArmar) => {
    onFuente(f)
    opcionesRef.current[f]?.focus()
  }
  const moverConFlechas = (event: KeyboardEvent<HTMLButtonElement>) => {
    const i = posibles.indexOf(elegida)
    const destino =
      event.key === 'ArrowDown' || event.key === 'ArrowRight'
        ? (i + 1) % posibles.length
        : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
          ? (i - 1 + posibles.length) % posibles.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? posibles.length - 1
              : null
    if (destino === null) return
    event.preventDefault()
    elegir(posibles[destino])
  }

  return (
    <div className="space-y-2" data-banco-en-armar>
      <p id={idDelTitulo} className="cuerpo-s font-semibold text-texto">{T.titulo}</p>
      <div role="radiogroup" aria-labelledby={idDelTitulo} className="space-y-2">
        {FUENTES.map((f) => {
          const activa = elegida === f
          return (
            <button
              key={f}
              ref={(el) => {
                opcionesRef.current[f] = el
              }}
              type="button"
              role="radio"
              aria-checked={activa}
              tabIndex={activa ? 0 : -1}
              disabled={disabled || (fallo && f === 'solo')}
              onClick={() => onFuente(f)}
              onKeyDown={moverConFlechas}
              className={cn(
                'flex min-h-11 w-full items-start gap-3 rounded-lg border-2 px-3 py-2 text-left transition-colors',
                'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                'disabled:pointer-events-none disabled:opacity-50',
                activa ? 'border-accion bg-accion-tenue' : 'border-borde bg-superficie-tarjeta hover:border-accion',
              )}
            >
              <span aria-hidden="true" className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2', activa ? 'border-accion' : 'border-borde-control')}>
                {activa && <span className="size-2.5 rounded-full bg-accion" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-texto">{T[f].titulo}</span>
                <span className="block cuerpo-s text-texto-suave">{T[f].detalle}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div role="status" aria-atomic="true" className="space-y-1 cuerpo-s text-texto-suave empty:sr-only">
        {montada && estado === 'cargando' && <p>{T.buscando}</p>}
        {montada && fallo && <p>{T.noSePudoLeer}</p>}
        {montada && hayCuenta && !noAlcanza && (
          <>
            {sabeCuantas && <p>{T.hay(cuantas, usadas)}</p>}
            <p className="font-semibold text-texto">{T.reparto(reparto.delPrograma, reparto.ia)}</p>
          </>
        )}
        {montada && noAlcanza && (
          <>
            <p className="font-semibold text-texto">{cuantas === 0 ? T.hay(0, usadas) : T.noAlcanza(cuantas, cantidad, usadas)}</p>
            {!reparto.llegaAlMinimo && <p>{T.noLlegaAlMinimo(minimo)}</p>}
          </>
        )}
      </div>

      {/* Fuera de la región viva: el botón no es parte del anuncio. Con la cantidad a medio escribir no hay qué pedir. */}
      {montada && fallo && cantidad !== null && onReintentar && (
        <Boton
          variante="secundario"
          disabled={disabled}
          onClick={() => {
            onReintentar()
            // El botón se va mientras vuelve a leer: el foco no se pierde.
            opcionesRef.current[elegida]?.focus()
          }}
          className="w-full sm:w-auto"
        >
          {T.reintentar}
        </Boton>
      )}

      {noAlcanza && (
        <div className="flex flex-col gap-2 sm:flex-row">
          {reparto.llegaAlMinimo && (
            <Boton
              variante="secundario"
              disabled={disabled}
              onClick={() => {
                onBajar(hastaDondeLlega)
                // El botón se va con el aviso: el foco no se pierde.
                opcionesRef.current[elegida]?.focus()
              }}
              className="w-full sm:w-auto"
            >
              {T.bajarA(hastaDondeLlega)}
            </Boton>
          )}
          <Boton variante="secundario" disabled={disabled} onClick={() => elegir('mezcla')} className="w-full sm:w-auto">
            {T.pasarAMezcla}
          </Boton>
        </div>
      )}
    </div>
  )
}
