'use client'

import { useRef, useState } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { MOTIVOS, type Motivo, type Valoracion } from '@/lib/valoraciones'
import { ETIQUETAS_ACCESIBLES, VALORACIONES as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * O8: el pulgar del docente en una pregunta de *Revisar y editar*. Arriba se
 * guarda al tocar; abajo pide el motivo con chips y se guarda al elegirlo.
 * Tocar el pulgar marcado lo saca. Los pulgares abajo entran al prompt de la
 * materia como "Evitá esto".
 *
 * `deshabilitado`: con cambios sin guardar, los índices pueden no coincidir
 * con lo guardado (el servidor valora lo guardado), así que se espera.
 */
export function ValorarPregunta({
  numero,
  valoracion,
  deshabilitado,
  titleDeshabilitado,
  alValorar,
  alSacar,
}: {
  /** EQC14.3 · El número de la pregunta: va en el nombre accesible de los botones, que se repiten por pregunta. */
  numero: number
  valoracion: Valoracion | null
  deshabilitado?: boolean
  titleDeshabilitado?: string
  alValorar: (valor: 1 | -1, motivo: Motivo | null) => Promise<boolean>
  alSacar: () => Promise<boolean>
}) {
  const [eligiendoMotivo, setEligiendoMotivo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const enCurso = useRef(false)
  const botonAbajo = useRef<HTMLButtonElement>(null)

  // EQC14.3: mientras guarda, `aria-disabled` y no `disabled` (deshabilitado pierde el foco); el segundo clic no hace nada.
  async function correr(accion: () => Promise<boolean>) {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(true)
    await accion()
    enCurso.current = false
    setOcupado(false)
  }

  const arriba = valoracion?.valor === 1
  const abajo = valoracion?.valor === -1
  const textoDeAbajo = abajo && valoracion?.motivo ? T.motivos[valoracion.motivo] : T.abajo
  const base = 'inline-flex min-h-11 items-center gap-1 rounded-full border px-3 nota font-semibold transition-colors disabled:opacity-50 aria-disabled:opacity-50'

  return (
    <div className="flex flex-col gap-2" title={deshabilitado ? titleDeshabilitado : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={arriba}
          aria-label={ETIQUETAS_ACCESIBLES.dePregunta(T.arriba, numero)}
          disabled={deshabilitado}
          aria-disabled={ocupado || undefined}
          onClick={() => void correr(() => (arriba ? alSacar() : alValorar(1, null)))}
          className={cn(base, arriba ? 'border-logrado text-logrado' : 'border-borde-control text-texto-suave hover:text-texto')}
        >
          <ThumbsUp aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
          {T.arriba}
        </button>
        <button
          ref={botonAbajo}
          type="button"
          aria-pressed={abajo || eligiendoMotivo}
          aria-label={ETIQUETAS_ACCESIBLES.dePregunta(textoDeAbajo, numero)}
          aria-expanded={eligiendoMotivo}
          disabled={deshabilitado}
          aria-disabled={ocupado || undefined}
          onClick={() => {
            if (enCurso.current) return
            if (abajo) void correr(alSacar)
            else setEligiendoMotivo((v) => !v)
          }}
          className={cn(base, abajo || eligiendoMotivo ? 'border-flojo text-flojo' : 'border-borde-control text-texto-suave hover:text-texto')}
        >
          <ThumbsDown aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
          {textoDeAbajo}
        </button>
      </div>
      {eligiendoMotivo && !abajo && (
        <div role="group" aria-label={T.porQue} className="flex flex-wrap gap-2">
          {MOTIVOS.map((m) => (
            <button
              key={m}
              type="button"
              aria-disabled={ocupado || undefined}
              onClick={() =>
                void correr(async () => {
                  const ok = await alValorar(-1, m)
                  if (ok) {
                    // Los motivos se van con el foco adentro: vuelve al botón que los abrió.
                    botonAbajo.current?.focus()
                    setEligiendoMotivo(false)
                  }
                  return ok
                })
              }
              className="min-h-11 rounded-full border border-borde-control bg-superficie-tarjeta px-3 nota font-semibold text-texto hover:border-flojo"
            >
              {T.motivos[m]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
