import { Target } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { PROFES as T } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { nivelDeAcierto, type NivelDeAcierto } from './nivel-de-acierto'

/** Color del nivel: tokens del sistema. No hay un token «regular»; usa el de acción (azul), distinto del verde y del naranja. */
const RELLENO: Record<NivelDeAcierto, string> = { bien: 'bg-logrado', regular: 'bg-accion', flojo: 'bg-flojo' }
const TEXTO: Record<NivelDeAcierto, string> = { bien: 'text-logrado', regular: 'text-accion', flojo: 'text-flojo' }

/**
 * AU1: la ficha de ejemplo de /profes, armada en código: sin la X decorativa ni
 * la insignia «sin verificar» de la captura anterior, y con barras que cambian
 * de color según el nivel. El nivel va también escrito, no sólo en color.
 */
export function TarjetaDeEjemplo() {
  const E = T.ejemplo
  return (
    <section aria-label={E.titulo} className="rounded-lg border border-borde bg-superficie-tarjeta p-4" data-tarjeta-ejemplo>
      <h2 className="sr-only">{E.titulo}</h2>
      <div className="flex items-start justify-between gap-2">
        <p className="cuerpo font-bold text-texto">{E.alumno}</p>
        <span className="etiqueta shrink-0 rounded-full border border-borde px-2 py-1 text-texto-suave">{E.rotulo}</span>
      </div>
      <p className="nota mb-3 text-texto-suave">{E.alumnoDetalle}</p>
      <h3 className="cuerpo-s mb-2 flex items-center gap-2 font-semibold text-texto">
        <Target className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        {E.precision}
      </h3>
      <ul role="list" className="flex flex-col gap-3">
        {E.temas.map(({ tema, bien, total }) => {
          const porcentaje = Math.round((bien / total) * 100)
          const nivel = nivelDeAcierto(bien, total)
          const etiqueta = E.niveles[nivel]
          return (
            <li key={tema} data-nivel={nivel} className="flex flex-col gap-1">
              <div className="cuerpo-s flex items-baseline justify-between gap-2 text-texto">
                <span className="min-w-0 break-words">{tema}</span>
                <span className="nota shrink-0 text-texto-suave">
                  {bien}/{total}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-base"
                  role="meter"
                  aria-valuenow={porcentaje}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={E.aciertos(bien, total, porcentaje, etiqueta)}
                >
                  <div className={cn('h-full', RELLENO[nivel])} style={{ width: `${porcentaje}%` }} />
                </div>
                <span className="nota min-w-24 shrink-0 whitespace-nowrap text-right font-semibold tabular-nums text-texto">
                  {porcentaje} % <span className={TEXTO[nivel]}>{etiqueta}</span>
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
