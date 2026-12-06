'use client'

import { useId } from 'react'
import { Check } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DIAGNOSTICO_TERMINADO as T } from '@/lib/textos'

/**
 * AD1: la pantalla final de un DIAGNÓSTICO. No es una nota: sin puntaje, sin
 * porcentaje, sin aciertos y sin racha. Sólo dice que se entregó y vuelve a
 * las tareas. El resultado lo ve la docente, tema por tema.
 */
export function DiagnosticoTerminado({ alVolver }: { alVolver: () => void }) {
  const idDelTitulo = useId()
  return (
    <section aria-labelledby={idDelTitulo} className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-logrado-fondo text-logrado">
        <Check aria-hidden="true" className="size-6" strokeWidth={TRAZO_ICONO} />
      </span>
      <h1 id={idDelTitulo} className="titulo-m text-texto">{T.titulo}</h1>
      <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      <p className="cuerpo-s text-texto-suave">{T.cuandoCierre}</p>
      <Boton onClick={alVolver}>{T.volver}</Boton>
    </section>
  )
}
