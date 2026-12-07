/**
 * Texto plano de una opción con fórmulas (`$\frac{a}{b}$`), para el `aria-label` de los botones del
 * cuestionario: KaTeX dibuja la fórmula con partes ocultas al lector de pantalla y el botón quedaba sin nombre.
 * Es una lectura aproximada, no un traductor completo de LaTeX.
 */
const SIMBOLOS: Record<string, string> = {
  pi: 'pi', alpha: 'alfa', beta: 'beta', theta: 'theta', infty: 'infinito', cdot: 'por', times: 'por', div: 'dividido',
  pm: 'más menos', leq: 'menor o igual que', geq: 'mayor o igual que', neq: 'distinto de', le: 'menor o igual que', ge: 'mayor o igual que',
  ne: 'distinto de', approx: 'aproximadamente', rightarrow: 'flecha', to: 'flecha', sin: 'seno de', cos: 'coseno de', tan: 'tangente de',
  log: 'logaritmo de', ln: 'logaritmo natural de', sum: 'suma', int: 'integral',
}

export function formulaATexto(contenido: string): string {
  let t = contenido
  // Potencias y subíndices primero: sus llaves no deben trabar a las fracciones.
  t = t
    .replace(/\^\s*\{?\s*2\s*\}?/g, ' al cuadrado ')
    .replace(/\^\s*\{?\s*3\s*\}?/g, ' al cubo ')
    .replace(/\^\s*\{([^{}]*)\}/g, ' a la $1 ')
    .replace(/\^\s*(\w)/g, ' a la $1 ')
    .replace(/_\s*\{([^{}]*)\}/g, ' sub $1 ')
    .replace(/_\s*(\w)/g, ' sub $1 ')

  // Fracciones y raíces, de adentro hacia afuera.
  for (let i = 0; i < 6; i++) {
    const antes = t
    t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1 sobre $2 ')
    t = t.replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, ' raíz $1 de $2 ')
    t = t.replace(/\\sqrt\s*\{([^{}]*)\}/g, ' raíz de $1 ')
    t = t.replace(/\\(?:text|mathrm|mathbf)\s*\{([^{}]*)\}/g, ' $1 ')
    if (t === antes) break
  }
  t = t
    .replace(/\\([a-zA-Z]+)/g, (_, nombre: string) => ` ${SIMBOLOS[nombre] ?? nombre} `)
    .replace(/\\[^a-zA-Z]/g, ' ')
    .replace(/[$]/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s*=\s*/g, ' igual a ')
    .replace(/\s*\+\s*/g, ' más ')
    .replace(/\s+-\s+|(?<=\w)-(?=\w)/g, ' menos ')
    .replace(/\s+/g, ' ')
    .trim()
  return t
}

/** ¿Tiene fórmula? (`$…$`, `\(…\)` o una orden de LaTeX). */
export function tieneFormula(contenido: string): boolean {
  return /\$|\\\(|\\[a-zA-Z]+/.test(contenido)
}
