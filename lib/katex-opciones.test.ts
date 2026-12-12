/**
 * LS304 · Las fórmulas son el único lugar donde la app mete HTML en la página (`LaTeXRenderer` → dangerouslySetInnerHTML).
 * Lo que sale de KaTeX con las opciones de la app no puede llevar un enlace, una imagen, un manejador de eventos ni
 * un `javascript:`, venga la fórmula de la IA, de un docente o de un alumno.
 */
import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { OPCIONES_KATEX } from '@/lib/katex-opciones'

const HOSTILES = [
  String.raw`\href{javascript:alert(1)}{clic}`,
  String.raw`\url{javascript:alert(1)}`,
  String.raw`\href{data:text/html;base64,PHNjcmlwdD4=}{x}`,
  String.raw`\includegraphics{javascript:alert(1)}`,
  String.raw`\includegraphics[height=1em]{https://example.com/x.png}`,
  String.raw`\htmlClass{a" onmouseover="alert(1)}{x}`,
  String.raw`\htmlId{a" onfocus="alert(1)}{x}`,
  String.raw`\htmlStyle{background:url(javascript:alert(1))}{x}`,
  String.raw`\htmlData{a=b" onclick="alert(1)}{x}`,
  String.raw`x<img src=x onerror=alert(1)>`,
  String.raw`\text{<script>alert(1)</script>}`,
  String.raw`\textbf{</span><iframe src=//evil.example>}`,
]

/** Etiquetas que KaTeX nunca debería producir con `trust: false`. */
const ETIQUETAS_PROHIBIDAS = new Set(['a', 'img', 'script', 'iframe', 'object', 'embed', 'link', 'style', 'form', 'input', 'button', 'base', 'meta', 'video', 'audio', 'foreignobject', 'use', 'image'])

/** Recorre las etiquetas del HTML (no el texto: la fórmula original aparece escapada en <annotation>, y eso es texto). */
function problemas(html: string): string[] {
  const salida: string[] = []
  for (const m of html.matchAll(/<([a-zA-Z][\w:-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*\/?>/g)) {
    const etiqueta = m[1].toLowerCase()
    if (ETIQUETAS_PROHIBIDAS.has(etiqueta)) salida.push(`etiqueta <${etiqueta}>`)
    for (const at of m[2].matchAll(/\s+([\w:-]+)(?:="([^"]*)")?/g)) {
      const nombre = at[1].toLowerCase()
      const valor = (at[2] ?? '').toLowerCase()
      if (/^on/.test(nombre) || ['href', 'src', 'srcdoc', 'xlink:href', 'formaction', 'action'].includes(nombre)) salida.push(`atributo ${nombre}`)
      if (/javascript:|data:text|url\(/.test(valor)) salida.push(`valor peligroso en ${nombre}`)
    }
  }
  // Una etiqueta que el recorrido no pudo leer (comillas sin cerrar, atributos raros) también es sospechosa.
  const sinLeer = html.replace(/<[a-zA-Z/][^<>]*>/g, '').match(/<[a-zA-Z]/g)
  if (sinLeer) salida.push('etiqueta sin leer')
  return salida
}

describe('LS304 · KaTeX con las opciones de la app', () => {
  it('no confía en comandos de enlaces ni de HTML', () => {
    expect(OPCIONES_KATEX.trust).toBe(false)
    expect(OPCIONES_KATEX.throwOnError).toBe(false)
  })

  it.each(HOSTILES)('%s no genera HTML peligroso', (fuente) => {
    for (const displayMode of [false, true]) {
      const html = katex.renderToString(fuente, { ...OPCIONES_KATEX, displayMode })
      expect(problemas(html), html).toEqual([])
    }
  })

  it('una fórmula normal sigue dibujándose', () => {
    const html = katex.renderToString(String.raw`\frac{a}{b} + \sqrt{x^2}`, { ...OPCIONES_KATEX })
    expect(html).toContain('katex')
    expect(html).toContain('mfrac')
  })
})
