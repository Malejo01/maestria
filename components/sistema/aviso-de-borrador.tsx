'use client'

import { Boton } from '@/components/sistema/boton'
import { fechaHoraCortaAR } from '@/lib/fecha-ar'
import { BORRADOR_LOCAL as T } from '@/lib/textos'

/**
 * EQB7.5 (LS479) · «Tenés cambios sin guardar del <fecha>»: lo que la docente escribió quedó en este dispositivo y se puede
 * recuperar o descartar. Va dentro del formulario, arriba, sin tapar nada. La fecha es hora argentina.
 */
export function AvisoDeBorrador({ guardadoEl, onRecuperar, onDescartar }: { guardadoEl: string; onRecuperar: () => void; onDescartar: () => void }) {
  return (
    <div role="status" aria-label={T.etiqueta} className="flex flex-col gap-3 rounded-md border border-accion-tenue-borde bg-accion-tenue p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="cuerpo-s m-0 font-semibold text-texto">{T.titulo(fechaHoraCortaAR(guardadoEl))}</p>
        <p className="nota m-0 text-texto-suave">{T.detalle}</p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Boton variante="secundario" className="min-h-11" onClick={onRecuperar}>
          {T.recuperar}
        </Boton>
        <Boton variante="secundario" className="min-h-11" onClick={onDescartar}>
          {T.descartar}
        </Boton>
      </div>
    </div>
  )
}
