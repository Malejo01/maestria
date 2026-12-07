'use client'

import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { EVENTO_VER_DETALLE_SEMANA } from '@/components/docente/use-esta-semana'
import { parrafosDelResumen, type ResumenDelLunes } from '@/lib/resumen-lunes'
import { RESUMEN_LUNES as R } from '@/lib/textos'

/**
 * AY1 · La tarjeta del lunes en «Para hoy»: el mismo resumen que el mail, con
 * un solo botón que abre el detalle de «Esta semana».
 */
export function TarjetaDelLunes({ resumen }: { resumen: ResumenDelLunes }) {
  return (
    <Aparecer>
      <section aria-labelledby="resumen-lunes-titulo" className="mb-3 space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-5" data-resumen-lunes>
        <h2 id="resumen-lunes-titulo" className="cuerpo font-bold text-texto">
          {R.tarjeta.titulo}
        </h2>
        <div className="space-y-1">
          {parrafosDelResumen(resumen).map((linea, i) => (
            <p key={`${i}-${linea}`} className="cuerpo-s text-texto">
              {linea}
            </p>
          ))}
        </div>
        <Boton variante="secundario" asChild>
          <a href="#esta-semana-titulo" aria-label={R.tarjeta.etiqueta} onClick={() => window.dispatchEvent(new Event(EVENTO_VER_DETALLE_SEMANA))}>
            {R.tarjeta.boton}
          </a>
        </Boton>
      </section>
    </Aparecer>
  )
}
