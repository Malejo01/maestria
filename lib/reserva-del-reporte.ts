/**
 * BD9: el botón «Reportar un problema» (components/feedback-button.tsx) flota
 * abajo a la derecha y el contenido de la página (components/caparazon) reserva
 * el lugar que ocupa, así que el último renglón nunca queda debajo.
 *
 * Las dos clases salen de los mismos números y van juntas: si se mueve o se
 * agranda el botón, la reserva cambia con él (lib/reserva-del-reporte.test.ts
 * lo exige). Son literales porque Tailwind sólo ve las clases escritas enteras.
 *
 *   celular: separación 0.5rem + botón 2.75rem (44 px) + aire 1rem = 4.25rem
 *   escritorio (sm+): separación 1.5rem + botón 3rem (48 px) + aire 1rem = 5.5rem
 *
 * Los dos suman lo que ya publican la barra inferior del celular
 * (`--alto-barra-inferior`), la zona segura del teléfono y el pie fijo de la
 * pantalla (`--alto-barra-de-accion`), para quedar siempre encima de ellos.
 */

/** Dónde se apoya el botón: distancia al borde inferior. */
export const POSICION_DEL_REPORTE = {
  celular: `[--feedback-bottom:calc(0.5rem_+_var(--alto-barra-inferior,0px)_+_env(safe-area-inset-bottom)_+_var(--alto-barra-de-accion,0px))]`,
  escritorio: `sm:[--feedback-bottom:calc(1.5rem_+_var(--alto-barra-inferior,0px)_+_env(safe-area-inset-bottom)_+_var(--alto-barra-de-accion,0px))]`,
} as const

/** El relleno inferior del contenido principal que deja libre ese lugar. */
export const RESERVA_DEL_REPORTE = {
  celular: 'pb-[calc(4.25rem+var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom,0px)+var(--alto-barra-de-accion,0px))]',
  escritorio: 'sm:pb-[calc(5.5rem+var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom,0px)+var(--alto-barra-de-accion,0px))]',
} as const

