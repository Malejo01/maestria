import { Cargando } from '@/components/sistema/cargando'
import { AUTODIDACTA as T } from '@/lib/textos'

/**
 * BI7d · La espera de las preguntas, pegada al botón que se apretó: dice cuánto
 * puede tardar y que no hay que cerrar la pantalla. Se monta recién al apretar.
 */
export function EsperaDePreguntas({ id }: { id?: string }) {
  return (
    <p id={id} role="status" className="cuerpo-s flex items-center gap-2 text-texto">
      <Cargando /> {T.esperaLarga}
    </p>
  )
}
