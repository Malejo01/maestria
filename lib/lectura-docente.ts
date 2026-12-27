/**
 * BD1 · Lo que la docente lee de un error del alumno («Lo que detectó MaestrIA»).
 *
 * Lo que la IA guarda en `student_misconceptions.tip` es una pista PARA EL ALUMNO
 * («preguntate…», con `**` y emojis): no se le muestra a la docente. De la fila se
 * usa `misconception_type`, que es la etiqueta de la confusión, y se arma una
 * lectura en tercera persona con el tema. Nada de esto llama a la IA.
 */

import { sinEmojis } from '@/lib/sin-emojis'
import { FICHA_ALUMNO, SIN_TEMA } from '@/lib/textos'

const LARGO_DE_ETIQUETA = 40

/** Lo que el sistema escribe cuando no hay nada mejor: no dice nada de la confusión. */
const SIN_DATO = /^(ejemplo|error en la práctica|sin datos?|n\/?a)$/i

/** Formas de hablarle al alumno (voseo y tuteo): si aparecen, el texto no es para la docente. */
const SEGUNDA_PERSONA = new RegExp(
  String.raw`(?<![\p{L}])(?:` +
    [
      'vos|tu|tus|te|ti|preguntate|acordate|tenés|sumás|restás|podés|sabés|querés|hacés|ves',
      // Voseo: «pensá», «recordá», y con enclítico, «recordalo», «revisalo», «fijate».
      '(?:record|revis|pens|prob|intent|mir|fij)á(?:lo|la|los|las|te|me)?',
      '(?:record|revis|pens|prob|intent|mir|fij)[aá]?(?:lo|la|los|las|te|me)',
      // Tuteo: «piensa», «recuerda», «revisa», «intenta», «fíjate».
      'piensa|recuerda|revisa|intenta|f[ií]jate',
    ].join('|') +
    String.raw`)(?![\p{L}])`,
  'iu',
)

/** Las marcas de markdown fuera: queda el texto corrido. Lo que es matemática («3*4», «- 3x», «> 5») no se toca. */
export function textoPlano(texto: string): string {
  return texto
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // Un marcador de lista o de título sólo si le sigue un espacio y una letra.
    .replace(/^[ \t]*(?:#{1,6}|[-*+•>])[ \t]+(?=\p{L})/gmu, '')
    // Énfasis sólo si va pegado al texto: «**x**», «__x__», «*x*».
    .replace(/\*\*(?=\S)([^\n]+?)(?<=\S)\*\*/g, '$1')
    .replace(/__(?=\S)([^\n]+?)(?<=\S)__/g, '$1')
    .replace(/(?<![\p{L}\d*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\p{L}\d*])/gu, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(?<![\p{L}\d])_([^_\n]+)_(?![\p{L}\d])/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

const mayuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t)

export function lecturaDelError({ tema, tipo }: { tema: string; tipo: string | null | undefined }): string {
  const limpio = textoPlano(sinEmojis(String(tipo ?? ''))).replace(/[.\s]+$/, '')
  // Una pregunta («¿…?») es una pista para el alumno, aunque no use el voseo.
  if (!limpio || SIN_DATO.test(limpio) || SEGUNDA_PERSONA.test(limpio) || /[¿?]/.test(limpio)) return FICHA_ALUMNO.errores.sinEnunciado(tema)
  const esEtiqueta = limpio.length <= LARGO_DE_ETIQUETA && !/[.:;!?]/.test(limpio)
  return esEtiqueta && tema !== SIN_TEMA ? `${mayuscula(limpio)} en ${tema}.` : `${mayuscula(limpio)}.`
}
