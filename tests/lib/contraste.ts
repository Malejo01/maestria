/** LS370 · Contraste WCAG de los tokens de `app/tokens.css` (los dos temas), con alfa de Tailwind (`bg-flojo/10`, `text-flojo/80`). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export type Tema = 'claro' | 'oscuro'
export const TEMAS: Tema[] = ['claro', 'oscuro']

export function tokensDe(css: string): Record<Tema, Record<string, string>> {
  const salida = { claro: {}, oscuro: {} } as Record<Tema, Record<string, string>>
  for (const m of css.matchAll(/(?::root,\s*)?\[data-theme="(claro|oscuro)"\]\s*\{([^}]*)\}/g)) {
    for (const v of m[2].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) salida[m[1] as Tema][v[1]] = v[2].toLowerCase()
  }
  return salida
}

export const TOKENS = tokensDe(readFileSync(join(__dirname, '..', '..', 'app', 'tokens.css'), 'utf8'))

type Rgb = [number, number, number]
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb
const luminancia = ([r, g, b]: Rgb) => {
  const c = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

/** Razón de contraste WCAG entre dos colores `#rrggbb`. */
export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(rgb(a)), luminancia(rgb(b))].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** `frente` con opacidad `alfa` (0–1) sobre `fondo`. */
export function mezclar(frente: string, fondo: string, alfa: number): string {
  const f = rgb(frente)
  const g = rgb(fondo)
  return '#' + f.map((v, i) => Math.round(v * alfa + g[i] * (1 - alfa)).toString(16).padStart(2, '0')).join('')
}

/** Superficies sobre las que cae un fondo translúcido: la de la página o la de una tarjeta. */
export const SUPERFICIES_BASE = ['superficie-tarjeta', 'superficie-base'] as const

/**
 * Contraste de `text-<texto>[/alfa]` sobre `bg-<fondo>[/alfa]` en un tema. Un fondo translúcido cae sobre la tarjeta o la página:
 * se toma el peor de los dos. Un texto translúcido se mezcla con el fondo ya resuelto.
 */
export function contrasteDeClases(tema: Tema, texto: string, fondo: string): number {
  const T = TOKENS[tema]
  const [tTok, tAlfa] = texto.split('/')
  const [fTok, fAlfa] = fondo.split('/')
  const bases = fAlfa ? SUPERFICIES_BASE.map((s) => mezclar(T[fTok], T[s], Number(fAlfa) / 100)) : [T[fTok]]
  return Math.min(...bases.map((b) => contraste(tAlfa ? mezclar(T[tTok], b, Number(tAlfa) / 100) : T[tTok], b)))
}
