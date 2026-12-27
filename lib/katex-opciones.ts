/**
 * LS304 · Las opciones de KaTeX de toda la app, en un solo lugar.
 *
 * `trust: false` va EXPLÍCITO: con `trust` encendido KaTeX dibuja `\href`, `\url`, `\includegraphics` y `\htmlClass`
 * / `\htmlId` / `\htmlStyle` / `\htmlData`, o sea enlaces con esquema de script, imágenes y atributos propios dentro del HTML
 * que se inserta en la página. Una fórmula la escribe la IA, un docente o (en una respuesta) un alumno: nunca es de
 * fiar. Apagado, esos comandos salen como texto de error. No se enciende por comodidad: tests/xss.test.ts lo exige.
 */
export const OPCIONES_KATEX = {
  throwOnError: false,
  strict: false,
  trust: false,
  // EQD5.2 · Tope, en em, de las medidas que escribe quien arma la fórmula (`\rule`, `\kern`): no tapan la pantalla.
  maxSize: 20,
} as const
