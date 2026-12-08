/**
 * BD1 · Ningún emoji en las pantallas de la docente. Sirve para lo que escribe
 * la IA (que los mete en pistas y devoluciones pensadas para el alumno).
 *
 * Saca los pictogramas, los selectores de variación (U+FE0F), el pegamento de
 * secuencias (U+200D), la tecla encerrada (U+20E3), los tonos de piel y las
 * banderas. No toca letras, números ni signos de la matemática (→, ≈, ², π).
 */
const EMOJI = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu

export function sinEmojis(texto: string): string {
  if (typeof texto !== 'string' || texto === '') return ''
  return texto
    .replace(EMOJI, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+(?=[,.;:!?])/g, '')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .trim()
}
