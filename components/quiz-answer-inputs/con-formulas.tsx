import { LaTeXRenderer } from '@/components/latex-renderer'
import { TextoDecimal } from '@/components/notacion-decimal'
import { partirFormulas } from '@/lib/partir-formulas'

export const llevaFormula = (texto: string) => partirFormulas(texto).some((p) => p.formula)

/** EQD7.1 y EQD8.3 · Con fórmulas se dibuja; el texto común, con la coma decimal, igual que en su nombre y en opción múltiple. */
export const conFormulas = (texto: string) => (texto.includes('$') ? <LaTeXRenderer content={texto} /> : <TextoDecimal>{texto}</TextoDecimal>)

/**
 * Dentro de un control: con una fórmula, el dibujo se ve y no se lee, y lo que se lee es `dicho`, en texto (Chrome no
 * toma el MathML como nombre, y el botón quedaba sin ninguno).
 */
export const conNombre = (texto: string, dicho: string) =>
  llevaFormula(texto) ? (
    <>
      <span aria-hidden="true">{conFormulas(texto)}</span>
      <span className="sr-only">{dicho}</span>
    </>
  ) : (
    conFormulas(texto)
  )
