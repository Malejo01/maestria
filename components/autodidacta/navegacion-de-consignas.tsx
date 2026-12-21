'use client'

import { cn } from '@/lib/utils'
import { TRABAJO_PRACTICO } from '@/lib/textos'
import type { EstadoDeConsigna } from '@/lib/borrador-tp'

const CLAVE: Record<EstadoDeConsigna, keyof typeof TRABAJO_PRACTICO.estado> = { sin_empezar: 'sinEmpezar', empezada: 'empezada', lista: 'lista' }

const T = TRABAJO_PRACTICO

/**
 * BW5 · «Consigna 1 · 2 · 3 · 4»: un botón numerado por consigna con su estado (sin empezar, empezada o lista).
 * La actual lleva `aria-current="step"`; las marcadas (faltan al intentar entregar) dicen «Falta».
 */
export function NavegacionDeConsignas({ estados, actual, marcadas, alIr }: { estados: EstadoDeConsigna[]; actual: number; marcadas: ReadonlySet<number>; alIr: (indice: number) => void }) {
  return (
    <nav aria-label={T.navegacion}>
      <ol role="list" className="grid grid-cols-4 gap-2">
        {estados.map((estado, i) => {
          const esActual = i === actual
          const etiqueta = marcadas.has(i) && estado !== 'lista' ? T.faltaEnPestana : T.estado[CLAVE[estado]]
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => alIr(i)}
                aria-current={esActual ? 'step' : undefined}
                aria-label={T.pestanaConEstado(i + 1, etiqueta)}
                data-estado={estado}
                className={cn(
                  'flex min-h-11 w-full flex-col items-center justify-center rounded-lg border-2 px-1 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco',
                  esActual ? 'border-accion bg-accion-tenue text-texto' : 'border-borde-fuerte bg-superficie-tarjeta text-texto',
                )}
              >
                {/* axe label-content-name-mismatch: el texto visible («2 sin empezar») tiene que estar, con su espacio, dentro del nombre. */}
                <span className="cuerpo-s font-semibold">{i + 1}</span>{' '}
                <span className="nota text-texto-suave">{etiqueta}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
