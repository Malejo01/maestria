/**
 * Genera el CSS de tokens desde design-reference/sistema/tokens.json.
 *
 *   node scripts/generar-tokens.mjs            # escribe design-reference/sistema/tokens.css y app/tokens.css
 *   node scripts/generar-tokens.mjs --check    # no escribe: falla si alguno de los dos difiere del JSON
 *
 * El JSON es la fuente de verdad; los dos CSS son copias generadas, no se editan a mano.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// fileURLToPath y no import.meta.dirname: funciona en cualquier Node que corra el CI.
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const json = JSON.parse(readFileSync(join(raiz, 'design-reference/sistema/tokens.json'), 'utf8'))

const bloque = (selector, lineas) => `${selector} {\n${lineas.map((l) => `  ${l}`).join('\n')}\n}\n`
const colores = (tema) => json.color.tokens.map((t) => `--${t.name}: ${t.value[tema]};`)

let css = '/* MaestrIA — generado desde tokens.json. No edites este archivo a mano. */\n'
css += bloque(':root,\n[data-theme="claro"]', colores('claro'))
css += bloque('[data-theme="oscuro"]', colores('oscuro'))
css += bloque(':root', [
  ...json.spacing.tokens.map((t) => `--${t.name}: ${t.value};`),
  ...json.radius.tokens.map((t) => `--${t.name}: ${t.value};`),
  ...json.effect.tokens.map((t) => `--${t.name}: ${t.value};`),
  ...Object.entries(json.type.families).map(([n, v]) => `--font-${n}: ${v};`),
])
for (const g of json.type.groups) {
  for (const s of g.styles) {
    const l = [`font-family: var(--font-${g.family});`, `font-size: ${s.fontSize};`, `line-height: ${s.lineHeight};`, `font-weight: ${s.fontWeight};`]
    if (s.letterSpacing) l.push(`letter-spacing: ${s.letterSpacing};`)
    css += bloque(`.${s.name}`, l)
  }
}

const destinos = ['design-reference/sistema/tokens.css', 'app/tokens.css'].map((r) => join(raiz, r))
const normal = (s) => s.replace(/\r\n/g, '\n')
if (process.argv.includes('--check')) {
  const mal = destinos.filter((d) => normal(readFileSync(d, 'utf8')) !== css)
  if (mal.length) { console.error('Desactualizado:\n' + mal.join('\n')); process.exit(1) }
  console.log('tokens.css al día')
} else {
  for (const d of destinos) writeFileSync(d, css)
  console.log('Generado:', destinos.join(', '))
}
