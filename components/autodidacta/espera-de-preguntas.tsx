'use client'

import { Cargando } from '@/components/sistema/cargando'
import { useEsperaLarga } from '@/hooks/use-espera-larga'
import { AUTODIDACTA as T, CARGANDO } from '@/lib/textos'

/**
 * BI7d · La espera de las preguntas, pegada al botón que se apretó: dice cuánto
 * puede tardar y que no hay que cerrar la pantalla. Se monta recién al apretar.
 * LS368 · Primero un texto corto; el aviso de «hasta medio minuto» solo aparece si la espera ya pasó de unos segundos
 * (una carga corta no tiene que asustar).
 */
export function EsperaDePreguntas({ id }: { id?: string }) {
  const larga = useEsperaLarga()
  return (
    <p id={id} role="status" className="cuerpo-s flex items-center gap-2 text-texto">
      <Cargando /> {larga ? T.esperaLarga : CARGANDO.armandoPreguntas}
    </p>
  )
}
