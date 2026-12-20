'use client'

import { useEffect, useState } from 'react'
import { contarRindiendo } from '@/lib/en-vivo'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { useEnVivo } from './en-vivo'

const T = PAGINA_DEL_GRUPO.tareas

/** Cada cuánto se revisa el reloj local para que «rindiendo» envejezca sin ir al servidor. */
const REVISAR_MS = 15_000

/**
 * AO7 · La pastilla «● N rindiendo ahora» de la tarjeta de una tarea abierta.
 * Lee la misma ruta en vivo (con ETag: si nada cambió, 304) sólo mientras la
 * tarjeta está a la vista; si no hay nadie rindiendo, no dibuja nada. Tocarla
 * abre el panel de la tarea, con «En vivo» arriba.
 */
export function RindiendoAhora({ grupoId, tareaId, alTocar, titulo }: { grupoId: number; tareaId: number; alTocar: () => void; titulo?: string }) {
  // La pastilla de la tarjeta mira más despacio que el panel abierto (puede haber hasta 8 tarjetas a la vez).
  const { datos } = useEnVivo(grupoId, tareaId, 30_000)
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), REVISAR_MS)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reloj: al llegar datos nuevos se recalcula contra la hora de ahora
    if (datos) setAhora(Date.now())
  }, [datos])

  const n = datos ? contarRindiendo(datos.alumnos ?? [], ahora) : 0
  // La región vive siempre (aunque vacía): así el lector de pantalla anuncia cuando aparece.
  return (
    <span aria-live="polite" className="contents">
      {n > 0 && (
        <span className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={alTocar}
            className="nota inline-flex min-h-11 items-center gap-2 self-start rounded-md border border-accion bg-accion-tenue px-3 font-semibold text-accion focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
          >
            <span aria-hidden="true">●</span>
            {T.rindiendoAhora(n)}
          </button>
          {titulo && <span className="nota text-texto-suave">{titulo}</span>}
        </span>
      )}
    </span>
  )
}
