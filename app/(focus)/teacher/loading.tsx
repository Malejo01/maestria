import { EsqueletoDePantalla } from '@/components/sistema/esqueleto'
import { CARGANDO } from '@/lib/textos'

/** LS463 · Lo que se ve al instante mientras el servidor arma esta pantalla (el esqueleto del sistema, con su propia etiqueta). */
export default function CargandoParaImprimir() {
  return <EsqueletoDePantalla etiqueta={CARGANDO.paraImprimir} />
}
