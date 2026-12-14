import { EsqueletoDePantalla } from '@/components/sistema/esqueleto'
import { CARGANDO } from '@/lib/textos'

/**
 * AM8: lo que se ve al instante al navegar a una pantalla con sesión, mientras
 * el servidor arma la página. Un título, y tarjetas de alto fijo: cuando llega
 * el contenido no hay nada que empujar. Las rutas pesadas tienen el suyo, con su propia etiqueta (LS368).
 */
export default function CargandoPantalla() {
  return <EsqueletoDePantalla etiqueta={CARGANDO.pantalla} />
}
