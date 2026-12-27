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

/** Dónde se apoya el botón del lado derecho (el celular en rem es 1 = `right-4`). Lo usan el botón y el test del margen lateral. */
export const DERECHA_DEL_REPORTE = { celular: 'right-4', escritorio: 'sm:right-6' } as const

/** El relleno inferior del contenido principal que deja libre ese lugar. */
export const RESERVA_DEL_REPORTE = {
  celular: 'pb-[calc(4.25rem+var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom,0px)+var(--alto-barra-de-accion,0px))]',
  escritorio: 'sm:pb-[calc(5.5rem+var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom,0px)+var(--alto-barra-de-accion,0px))]',
} as const

/**
 * LS170: el margen del lado derecho para un bloque con botones pegados al borde (una tarjeta ancha con acciones a la derecha): el botón
 * flotante (separación 1.5rem + 3rem de ancho en escritorio) tapaba el borde del último botón. El contenido ya tiene su propio margen
 * (`sm:px-6` = 1.5rem), así que el bloque agrega lo que falta hasta pasar el botón con medio rem de aire:
 *   1.5 + 3 + 0.5 − 1.5 = 3.5rem → `sm:pr-14`.
 */
export const MARGEN_LATERAL_DEL_REPORTE = 'sm:pr-14'

/**
 * COM9b: el botón «Algo no anduvo» lleva este atributo en su raíz. Con el cuestionario a pantalla completa abierto (diálogo
 * modal) es lo único de afuera que NO queda inerte: el cuestionario es donde más se lo necesita. Decisión conservadora: sigue
 * usable con mouse, toque y teclado (Tab lo recorre al final de la vuelta de la capa) en vez de quedar oculto.
 */
/** Atributo (sin valor) de la raíz de components/feedback-button.tsx. */
export const ATRIBUTO_DEL_REPORTE = 'data-reporte-de-problema'
/** COM9g: atributo (sin valor) de la capa del cuestionario (components/quiz-overlay.tsx): con ella abierta, el panel del reporte pasa a ser el diálogo modal de arriba. */
export const ATRIBUTO_DE_LA_CAPA = 'data-capa-del-cuestionario'
export const REPORTE_FUERA_DEL_FONDO = `[${ATRIBUTO_DEL_REPORTE}]`

/**
 * EQC1.6 · La capa del cuestionario trae su propio control de reporte: el flotante se oculta mientras ELLA está montada, no según la
 * vista (mientras su código baja, o si no llega, el flotante es el único). La capa lo anuncia y el botón lo escucha.
 */
let capaMontada = false
const oyentesDeLaCapa = new Set<() => void>()
export function anunciarCapa(montada: boolean): void {
  capaMontada = montada
  oyentesDeLaCapa.forEach((avisar) => avisar())
}
export function suscribirCapa(avisar: () => void): () => void {
  oyentesDeLaCapa.add(avisar)
  return () => {
    oyentesDeLaCapa.delete(avisar)
  }
}
export const hayCapaMontada = (): boolean => capaMontada

/**
 * EQC8.5 · Una pantalla con su propio control de reporte (sin ser la capa del cuestionario: el panel sigue sin ser modal).
 * Mientras esté montada, el flotante no se dibuja. Devuelve cómo soltarlo.
 */
let controlesEnPantalla = 0
export function anunciarControlEnPantalla(): () => void {
  controlesEnPantalla += 1
  oyentesDeLaCapa.forEach((avisar) => avisar())
  return () => {
    controlesEnPantalla -= 1
    oyentesDeLaCapa.forEach((avisar) => avisar())
  }
}
export const hayControlDeReporte = (): boolean => capaMontada || controlesEnPantalla > 0

/**
 * COM9b: a 390 px el botón flotante (44 px, a `right-4`) pasaba por encima de las últimas letras de un párrafo largo (la
 * descripción del «Trabajo práctico»). El párrafo deja libre ese borde, solo en pantallas chicas:
 *   derecha 1rem + botón 2.75rem + aire 0.5rem − margen del contenido (px-4) 1rem = 3.25rem → `pr-[3.25rem]`.
 */
export const MARGEN_LATERAL_EN_CELULAR = 'pr-[3.25rem] sm:pr-0'

/**
 * EQB9.9 · A 390 px el botón (separación 0.5rem + 2.75rem de ancho) tapaba el final de los renglones de una tarjeta con texto corrido.
 * Un bloque de texto en el celular deja ese lado libre: offset derecho 1rem (`right-4`, `DERECHA_DEL_REPORTE`) + 2.75 de ancho + 0.5 de aire − 1 del margen del contenido (`px-4`) = 3.25rem → `pr-13`.
 * Desde `sm` el botón ya no pisa el texto de esas tarjetas, así que vuelve a 0.
 */
export const MARGEN_LATERAL_DEL_REPORTE_CELULAR = 'pr-13 sm:pr-0'
