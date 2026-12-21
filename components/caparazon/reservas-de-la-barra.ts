/**
 * CS5 · El lugar que ocupan en la barra las piezas que se bajan a pedido (`next/dynamic` en caparazon.tsx).
 * Lo comparten la pieza real y su `loading`: así el lugar reservado y el definitivo miden lo mismo (CLS 0).
 */
export const RESERVA_DE_LA_BARRA = {
  /** El campo del buscador (lg y más): ocupa el ancho disponible hasta el tope. */
  buscador: 'hidden min-w-0 flex-1 lg:block lg:max-w-xs xl:max-w-sm',
  /** El alto de un campo (min-h-11 = 44 px, como CLASES_DE_CAMPO). */
  altoDelCampo: 'min-h-11',
  /** La lupa (menos de 1024 px): un botón de ícono de 44 × 44. */
  lupa: 'size-11 shrink-0 lg:hidden',
  /** La campanita: 44 × 44. */
  campanita: 'size-11 shrink-0',
} as const
