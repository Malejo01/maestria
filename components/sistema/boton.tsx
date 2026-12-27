import * as React from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Los botones del sistema (design-reference/sistema/componentes/Boton), armados
 * sobre el primitivo vendored de shadcn en vez de reescribirlo.
 *
 *  - principal:  la acción que la pantalla quiere que pase. Una sola por pantalla.
 *  - secundario: una alternativa legítima a la principal.
 *  - icono:      acciones de barra sin texto. Mide 44 × 44 aunque el ícono sea de 18.
 *  - terciario:  BZ5 · lo que se ofrece sin empujar (Cancelar en un diálogo con dos caminos): sin borde ni fondo, con el texto del cuerpo.
 *  - destructivo: LS444 · lo que no se deshace (borrar, quitar). Solo dentro de un diálogo de confirmación que nombra lo que se borra
 *                y deja el foco inicial en «Cancelar» (tests/confirmar-borrados.test.ts lo exige). Usa el color de «flojo», nunca rojo.
 *
 * (El cuarto, el grande de dos líneas, es exclusivo de la entrada y vive en
 * components/entrada/elegir-rol.tsx.)
 *
 * Todos miden al menos 44 px de alto: el área táctil no se negocia.
 *
 * LS171 · Deshabilitado: sigue viéndose como botón (superficie base con borde, sin la mitad de opacidad que lo dejaba
 * como texto plano en oscuro) y el texto queda en `texto-suave`: se lee, pero no invita.
 * LS204 · La superficie es la base y no la suave: `superficie-suave` lleva tinte azul (en oscuro, azul marino) y un
 * deshabilitado se leía como un botón azul tenue activo. Sobre la base el texto suave da 7,4:1 en oscuro y 4,6:1 en claro.
 */
type Variante = 'principal' | 'secundario' | 'terciario' | 'icono' | 'destructivo'

const CLASES: Record<Variante, string> = {
  principal: 'min-h-11 h-auto px-4 py-2.5 rounded-md cuerpo-s font-bold bg-accion text-texto-sobre-accion hover:bg-accion-hover disabled:border disabled:border-borde disabled:bg-superficie-base disabled:text-texto-suave disabled:opacity-100',
  secundario:
    'min-h-11 h-auto px-4 py-2.5 rounded-md cuerpo-s font-bold border border-borde-control bg-superficie-tarjeta text-texto hover:bg-superficie-tarjeta hover:border-texto hover:text-texto dark:bg-superficie-tarjeta dark:border-borde-control dark:hover:bg-superficie-tarjeta disabled:border-borde disabled:bg-superficie-base disabled:text-texto-suave disabled:opacity-100',
  terciario:
    'min-h-11 h-auto px-4 py-2.5 rounded-md cuerpo-s font-semibold border border-transparent bg-transparent text-texto hover:bg-superficie-suave hover:border-transparent hover:text-texto dark:bg-transparent dark:border-transparent dark:hover:bg-superficie-suave disabled:bg-transparent disabled:text-texto-suave disabled:opacity-100',
  destructivo:
    'min-h-11 h-auto px-4 py-2.5 rounded-md cuerpo-s font-bold border border-flojo bg-superficie-tarjeta text-flojo hover:bg-flojo-fondo hover:border-flojo hover:text-flojo disabled:border-borde disabled:bg-superficie-base disabled:text-texto-suave',
  icono:
    'size-11 rounded-md border border-borde-control bg-superficie-tarjeta text-texto-suave hover:bg-superficie-tarjeta hover:border-texto hover:text-texto dark:bg-superficie-tarjeta dark:border-borde-control dark:hover:bg-superficie-tarjeta disabled:border-borde disabled:bg-superficie-base disabled:text-texto-suave disabled:opacity-100 [&_svg]:size-[18px]',
}

/**
 * LS171c · Con `pareceHabilitado`, el botón deshabilitado se dibuja IGUAL que habilitado (sin el estilo apagado). Es para
 * lo que está deshabilitado «por dentro» antes de hidratar (AZ7, `link-de-grupo.tsx`): un botón que a la vista nadie apagó.
 * La marca es el atributo `data-parece-habilitado`, no una clase: los tests y el CSS miran la intención.
 */
const COMO_HABILITADO: Record<Variante, string> = {
  principal: 'disabled:border-0 disabled:bg-accion disabled:text-texto-sobre-accion',
  secundario: 'disabled:border-borde-fuerte disabled:bg-superficie-tarjeta disabled:text-texto',
  terciario: '',
  destructivo: 'disabled:border-flojo disabled:bg-superficie-tarjeta disabled:text-flojo',
  icono: '',
}

/**
 * EQD5.2 · Para el contenedor de una fila de acciones: con la letra al 200 % o un nombre largo, el rótulo parte en renglones en
 * vez de cortarse (el primitivo trae `nowrap` y `shrink-0`).
 */
export const BOTONES_QUE_PARTEN =
  '[&>*]:min-w-0 [&>*]:max-w-full [&_a]:max-w-full [&_a]:shrink [&_a]:whitespace-normal [&_a]:text-center [&_a]:[overflow-wrap:anywhere] [&_button]:max-w-full [&_button]:shrink [&_button]:whitespace-normal [&_button]:text-center [&_button]:[overflow-wrap:anywhere]'

type BotonProps = Omit<React.ComponentProps<typeof Button>, 'variant' | 'size'> & {
  variante?: Variante
  /** LS171c · Deshabilitado, pero dibujado como habilitado (solo para el tramo previo a la hidratación). */
  pareceHabilitado?: boolean
  /** Ocupa todo el ancho disponible. */
  ancho?: boolean
}

export function Boton({ variante = 'principal', ancho = false, pareceHabilitado = false, className, type, asChild, ...props }: BotonProps) {
  return (
    <Button
      // Con asChild el hijo es un <a>: no lleva `type`.
      {...(asChild ? {} : { type: type ?? 'button' })}
      asChild={asChild}
      variant={variante === 'principal' ? 'default' : 'outline'}
      className={cn(CLASES[variante], pareceHabilitado && COMO_HABILITADO[variante], ancho && 'w-full', className)}
      {...(pareceHabilitado ? { 'data-parece-habilitado': '' } : {})}
      {...props}
    />
  )
}
