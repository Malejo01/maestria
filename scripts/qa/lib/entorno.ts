/**
 * Claves de IA para los scripts de calidad, sin tocar la base.
 *
 * `.env.local` es PRODUCCIÓN: de ahí se leen SÓLO las claves de los modelos
 * (nunca `DATABASE_URL`). Orden: lo ya exportado en el proceso, `.env.staging.local`,
 * `.env.local`. No imprime ningún valor.
 */
import { existsSync, readFileSync } from 'node:fs'

export const CLAVES_DE_IA = ['GOOGLE_GENERATIVE_AI_API_KEY', 'ANTHROPIC_API_KEY', 'AI_GATEWAY_API_KEY'] as const

/** `KEY=valor` por línea, sólo de las claves pedidas. Sin comillas. */
export function leerClaves(texto: string, claves: readonly string[] = CLAVES_DE_IA): Record<string, string> {
  const out: Record<string, string> = {}
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (!m || !claves.includes(m[1])) continue
    const valor = m[2].replace(/^["']|["']$/g, '')
    if (valor) out[m[1]] = valor
  }
  return out
}

export function cargarClavesDeIA(archivos: string[] = ['.env.staging.local', '.env.local']): void {
  for (const archivo of archivos) {
    if (!existsSync(archivo)) continue
    const claves = leerClaves(readFileSync(archivo, 'utf8'))
    for (const [k, v] of Object.entries(claves)) if (!process.env[k]) process.env[k] = v
  }
}
