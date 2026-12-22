'use client'

import { useRef } from 'react'
import { Boton } from '@/components/sistema/boton'
import { fechaHoraCortaAR } from '@/lib/fecha-ar'
import { BORRADOR_LOCAL as T } from '@/lib/textos'

const CAMPOS = 'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled)'

/**
 * EQB7.5 (LS479) · «Tenés cambios sin guardar del <fecha>»: lo que la docente escribió quedó en este dispositivo y se puede
 * recuperar o descartar. Va dentro del formulario, arriba, sin tapar nada. La fecha es hora argentina.
 *
 * La región `role="status"` queda siempre montada (con `guardadoEl` en `null` está vacía) y lo que cambia es su contenido: así los
 * lectores de pantalla anuncian el aviso cuando aparece. Al tocar un botón el aviso desaparece con el foco adentro, así que el foco se
 * mueve a propósito: tras «Recuperarlos», al primer campo del formulario; tras «Descartar», a la propia región (`tabIndex={-1}`).
 */
export function AvisoDeBorrador({ guardadoEl, onRecuperar, onDescartar }: { guardadoEl: string | null; onRecuperar: () => void; onDescartar: () => void }) {
  const region = useRef<HTMLDivElement>(null)

  const recuperar = () => {
    onRecuperar()
    setTimeout(() => {
      const ambito = region.current?.closest('[role="dialog"], article') ?? document
      const primero = Array.from(ambito.querySelectorAll<HTMLElement>(CAMPOS)).find((el) => !region.current?.contains(el) && !el.closest('[hidden]'))
      ;(primero ?? region.current)?.focus()
    }, 0)
  }
  const descartar = () => {
    onDescartar()
    setTimeout(() => region.current?.focus(), 0)
  }

  return (
    <div ref={region} role="status" aria-label={T.etiqueta} tabIndex={-1}>
      {guardadoEl && (
        <div className="flex flex-col gap-3 rounded-md border border-accion-tenue-borde bg-accion-tenue p-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="cuerpo-s m-0 font-semibold text-texto">{T.titulo(fechaHoraCortaAR(guardadoEl))}</p>
            <p className="nota m-0 text-texto-suave">{T.detalle}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Boton variante="secundario" className="min-h-11" onClick={recuperar}>
              {T.recuperar}
            </Boton>
            <Boton variante="secundario" className="min-h-11" onClick={descartar}>
              {T.descartar}
            </Boton>
          </div>
        </div>
      )}
    </div>
  )
}
