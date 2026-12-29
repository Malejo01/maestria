import { LaTeXRenderer } from '@/components/latex-renderer'
import { TextoDecimal } from '@/components/notacion-decimal'

/**
 * EQD7.1 · Una respuesta armada por piezas: cada una se dibuja sola, para que el «$» de un precio no se aparee con el
 * de la fórmula siguiente. Sin ningún «$», es el mismo dibujo de siempre.
 */
export function RespuestaDibujada({ partes }: { partes: readonly string[] }) {
  if (partes.length < 2 || !partes.some((p) => p.includes('$'))) return <LaTeXRenderer content={partes.join('')} />
  return (
    <span className="break-words">
      {partes.map((p, i) => (p.includes('$') ? <LaTeXRenderer key={i} content={p} className="!inline" /> : <span key={i}><TextoDecimal>{p}</TextoDecimal></span>))}
    </span>
  )
}
