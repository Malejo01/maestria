/**
 * BD1 · Ningún emoji en las pantallas de la docente. Sirve para lo que escribe
 * la IA (que los mete en pistas y devoluciones pensadas para el alumno).
 *
 * Es emoji lo que se dibuja como tal (`Emoji_Presentation`: 💡 🎉) o lo que trae el
 * selector U+FE0F (❤️ ▶️ ©️). `Extended_Pictographic` a secas también agarraría
 * ↔ ↗ ✔ ✖ © ™ ▶, que en un texto de matemática son símbolos: esos quedan, igual que
 * las flechas y los operadores (U+2190–U+22FF) y ➕ ➖ ➗ ✓ ✔ ✖.
 *
 * También saca el pegamento de secuencias (U+200D), la tecla encerrada (U+20E3), los
 * tonos de piel, las banderas y los selectores sueltos. No toca letras ni números.
 */
const SIMBOLOS = String.raw`\u{2190}-\u{22FF}\u{2795}-\u{2797}\u{2713}\u{2714}\u{2716}`
const EMOJI = new RegExp(
  String.raw`(?![${SIMBOLOS}])(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\u{FE0F})|[\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]`,
  'gu',
)

export function sinEmojis(texto: string): string {
  if (typeof texto !== 'string' || texto === '') return ''
  return texto
    .replace(EMOJI, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+(?=[,.;:!?])/g, '')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .trim()
}
