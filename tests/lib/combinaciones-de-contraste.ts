/**
 * LS389 · Analizador de fuente: cada `text-<token>` que comparte cadena de clases con un `bg-<token>/<N>` (fondo translúcido).
 * Un grupo es una cadena entre comillas (`'bg-flojo/10 text-flojo'`, también en mapas y `cn()`) o la unión de todas las cadenas de
 * un mismo `className`. Las variantes (`hover:`, `dark:`, `sm:`…) no cuentan: sólo el estado base.
 */
import ts from 'typescript'
import { TEMAS, TOKENS, contrasteDeClases, type Tema } from './contraste'

export type Combinacion = { linea: number; texto: string; fondo: string; grande: boolean }

const NOMBRES = new Set(Object.keys(TOKENS.claro))
const BASE = (c: string) => !c.includes(':') && !c.includes('[')

/** Texto grande según WCAG: ≥ 24 px, o ≥ 18,66 px en negrita (los `titulo-*` del sistema son de peso 800). */
function esGrande(clases: string[]): boolean {
  const negrita = clases.some((c) => /^font-(bold|extrabold|black|semibold)$/.test(c))
  if (clases.some((c) => /^(text-(2xl|3xl|4xl|5xl)|titulo-(xl|l|m))$/.test(c))) return true
  return negrita && clases.includes('text-xl')
}

function combinacionesDe(cadena: string): Array<{ texto: string; fondo: string; grande: boolean }> {
  const clases = cadena.split(/\s+/).filter(Boolean).filter(BASE)
  const fondos = clases.map((c) => /^bg-([a-z-]+)\/(\d{1,3})$/.exec(c)).filter((m): m is RegExpExecArray => !!m && NOMBRES.has(m[1])).map((m) => `${m[1]}/${m[2]}`)
  if (!fondos.length) return []
  const textos = clases.map((c) => /^text-([a-z-]+)(?:\/(\d{1,3}))?$/.exec(c)).filter((m): m is RegExpExecArray => !!m && NOMBRES.has(m[1])).map((m) => (m[2] ? `${m[1]}/${m[2]}` : m[1]))
  const grande = esGrande(clases)
  return fondos.flatMap((fondo) => textos.map((texto) => ({ texto, fondo, grande })))
}

export function analizarCombinaciones(codigo: string): Combinacion[] {
  const sf = ts.createSourceFile('x.tsx', codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida = new Map<string, Combinacion>()
  const agregar = (nodo: ts.Node, cadena: string) => {
    const linea = sf.getLineAndCharacterOfPosition(nodo.getStart(sf)).line + 1
    for (const c of combinacionesDe(cadena)) salida.set(`${linea}|${c.texto}|${c.fondo}`, { linea, ...c })
  }
  const literales = (n: ts.Node): string[] => {
    const l: string[] = []
    const v = (x: ts.Node) => {
      if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x)) l.push(x.text)
      else if (ts.isTemplateHead(x) || ts.isTemplateMiddle(x) || ts.isTemplateTail(x)) l.push(x.text)
      ts.forEachChild(x, v)
    }
    v(n)
    return l
  }
  const visitar = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) agregar(n, n.text)
    if (ts.isJsxAttribute(n) && n.name.getText(sf) === 'className' && n.initializer) agregar(n, literales(n.initializer).join(' '))
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return [...salida.values()].sort((a, b) => a.linea - b.linea)
}

/** Peor contraste de la combinación en los dos temas, y el mínimo que le toca. */
export function evaluar(c: { texto: string; fondo: string; grande: boolean }): { minimo: number; peor: number; tema: Tema } {
  let peor = Infinity
  let tema: Tema = 'claro'
  for (const t of TEMAS) {
    const r = contrasteDeClases(t, c.texto, c.fondo)
    if (r < peor) { peor = r; tema = t }
  }
  return { minimo: c.grande ? 3 : 4.5, peor, tema }
}
