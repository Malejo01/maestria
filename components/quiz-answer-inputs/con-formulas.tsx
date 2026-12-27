import { LaTeXRenderer } from '@/components/latex-renderer'

/** EQD7.1 · Con fórmulas se dibuja; el texto común queda como estaba, sin envoltorios. */
export const conFormulas = (texto: string) => (texto.includes('$') ? <LaTeXRenderer content={texto} /> : texto)
