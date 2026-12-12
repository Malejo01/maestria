import type { EstadoTema } from '@/lib/alumnos-docente'
import { CHIP_TEMA } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * Cómo le va a un alumno en un tema (design-reference/sistema/componentes/ChipTema).
 *
 *  - dominado:  `logrado` sobre `logrado-fondo`.
 *  - flojo:     `flojo` sobre `flojo-fondo`. Naranja, nunca rojo: dice "reforzá
 *               esto", no "fracasaste".
 *  - sin datos: `texto-suave` con borde. No es lo mismo que flojo.
 *
 * El color nunca va solo: el chip lleva el nombre del tema escrito, y el estado
 * va además en texto para lectores de pantalla.
 *
 * K7: ese texto oculto es una prop (`anuncio`). Por defecto dice el estado del
 * tema ("Dominado", "Flojo"); con `anuncio={null}` el chip anuncia sólo lo que
 * muestra. El diagnóstico lo usa así: su chip dice "Acertó" y una sola
 * pregunta no alcanza para decir que un tema está dominado.
 */
const CLASES: Record<EstadoTema, string> = {
  dominado: 'bg-logrado-fondo text-logrado',
  flojo: 'bg-flojo-fondo text-flojo',
  sin_datos: 'border border-borde bg-superficie-tarjeta text-texto-suave',
}

export function ChipTema({
  tema,
  estado,
  titulo,
  className,
  anuncio,
}: {
  tema: string
  estado: EstadoTema
  /** Lo que se agrega para lectores de pantalla después del texto. `null`: nada. Por defecto, el estado. */
  anuncio?: string | null
  /** El nombre completo, si `tema` va acortado: sale al pasar el mouse. */
  titulo?: string
  className?: string
}) {
  return (
    <span
      title={titulo && titulo !== tema ? titulo : undefined}
      className={cn(
        'inline-flex max-w-full items-center rounded-sm px-2 py-1 text-[0.6875rem] font-semibold leading-[1.2727]',
        CLASES[estado],
        className,
      )}
    >
      <span title={tema} className="truncate">{tema}</span>
      {anuncio !== null && <span className="sr-only">: {anuncio ?? CHIP_TEMA[estado]}</span>}
    </span>
  )
}
