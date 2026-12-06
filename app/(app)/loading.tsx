import { Esqueleto, ZonaDeCarga } from '@/components/sistema/esqueleto'
import { CARGANDO } from '@/lib/textos'

/**
 * AM8: lo que se ve al instante al navegar a una pantalla con sesión, mientras
 * el servidor arma la página. Un título, y tarjetas de alto fijo: cuando llega
 * el contenido no hay nada que empujar.
 */
export default function CargandoPantalla() {
  return (
    <ZonaDeCarga etiqueta={CARGANDO.pantalla} className="flex flex-col gap-3">
      <Esqueleto className="h-8 w-48 max-w-full" />
      {[0, 1, 2].map((fila) => (
        <div key={fila} className="flex min-h-[5.5rem] flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <Esqueleto className="h-4 w-40 max-w-full" />
          <Esqueleto className="h-3 w-24 max-w-full" />
        </div>
      ))}
    </ZonaDeCarga>
  )
}
