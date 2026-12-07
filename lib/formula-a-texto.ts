/**
 * Texto plano de una opción con fórmulas (`$\frac{a}{b}$`), para el `aria-label` de los botones del
 * cuestionario: KaTeX dibuja la fórmula con partes ocultas al lector de pantalla y el botón quedaba sin nombre.
 * Es una lectura aproximada, no un traductor completo de LaTeX. Solo se transforma lo que está entre `$…$`,
 * `$$…$$` o `\(…\)`; el texto de afuera queda igual. Lo que no se reconoce se omite (no se lee en inglés).
 */
const B = String.fromCharCode(92)

const SIMBOLOS: Record<string, string> = {
  pi: 'pi', alpha: 'alfa', beta: 'beta', gamma: 'gama', delta: 'delta', theta: 'theta', lambda: 'lambda', mu: 'mu', sigma: 'sigma', omega: 'omega',
  infty: 'infinito', cdot: 'por', times: 'por', div: 'dividido', pm: 'más menos', leq: 'menor o igual que', geq: 'mayor o igual que',
  neq: 'distinto de', le: 'menor o igual que', ge: 'mayor o igual que', ne: 'distinto de', approx: 'aproximadamente', rightarrow: 'flecha',
  to: 'flecha', sin: 'seno de', cos: 'coseno de', tan: 'tangente de', log: 'logaritmo de', ln: 'logaritmo natural de', sum: 'suma',
  int: 'integral', ldots: 'puntos suspensivos', dots: 'puntos suspensivos', cdots: 'puntos suspensivos',
}

const ES_FORMULA = new RegExp(`\\$\\$([\\s\\S]*?)\\$\\$|\\$((?:\\\\[$]|[^$])+?)\\$|\\${B}\\(([\\s\\S]*?)\\${B}\\)`, 'g')

/** ¿El contenido de un par de `$` es una fórmula y no plata («$ 500 y $ 600») o un número suelto? */
function esFormulaReal(dentro: string, desdobladoPorDolares: boolean): boolean {
  if (!dentro.trim()) return false
  if (desdobladoPorDolares && (/^\s/.test(dentro) || /\s$/.test(dentro))) return false
  return !/^[\d.,\s%]+$/.test(dentro)
}

function dentroATexto(formula: string): string {
  let t = formula
  t = t
    .replace(/\^\s*(?:\{\s*(?:\\circ)\s*\}|\\circ)/g, ' grados ')
    .replace(/\^\s*\{\s*2\s*\}|\^\s*2(?![\w{])/g, ' al cuadrado ')
    .replace(/\^\s*\{\s*3\s*\}|\^\s*3(?![\w{])/g, ' al cubo ')
    .replace(/\^\s*\{([^{}]*)\}/g, ' a la $1 ')
    .replace(/\^\s*(\w)/g, ' a la $1 ')
    .replace(/_\s*\{([^{}]*)\}/g, ' sub $1 ')
    .replace(/_\s*(\w)/g, ' sub $1 ')
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)\b\s*\.?/g, ' ')
    .replace(/\\[dt]?frac\s*(\d)\s*(\d)/g, ' $1 sobre $2 ')
  for (let i = 0; i < 6; i++) {
    const antes = t
    t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, ' $1 sobre $2 ')
    t = t.replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, ' raíz $1 de $2 ')
    t = t.replace(/\\sqrt\s*\{([^{}]*)\}/g, ' raíz de $1 ')
    t = t.replace(/\\(?:text|mathrm|mathbf)\s*\{([^{}]*)\}/g, ' $1 ')
    if (t === antes) break
  }
  return t
    .replace(/\\circ\b/g, ' grados ')
    .replace(/\\([a-zA-Z]+)/g, (_, nombre: string) => (SIMBOLOS[nombre] ? ` ${SIMBOLOS[nombre]} ` : ' '))
    .replace(/\\[^a-zA-Z]/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s*=\s*/g, ' igual a ')
    .replace(/\s*\+\s*/g, ' más ')
    .replace(/\s+-\s+|(?<=\w)-(?=\w)/g, ' menos ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function formulaATexto(contenido: string): string {
  return contenido
    .replace(ES_FORMULA, (todo, doble: string | undefined, simple: string | undefined, parentesis: string | undefined) => {
      const dentro = doble ?? simple ?? parentesis ?? ''
      if (!esFormulaReal(dentro, doble === undefined && parentesis === undefined)) return todo
      return ` ${dentroATexto(dentro)} `
    })
    .replace(/\s+/g, ' ')
    .trim()
}

/** ¿Tiene al menos una fórmula de verdad? Un `$` suelto, «Cuesta $ 500» o «50 %» no cuentan. */
export function tieneFormula(contenido: string): boolean {
  for (const m of contenido.matchAll(ES_FORMULA)) {
    const doble = m[1]
    const simple = m[2]
    const parentesis = m[3]
    if (esFormulaReal(doble ?? simple ?? parentesis ?? '', doble === undefined && parentesis === undefined)) return true
  }
  return false
}
