// L65-3 · La parte pura de scripts/qa/medir-anuncios.mjs: rutas, medianas, avisos y la tabla en markdown.

export const UTM = 'utm_source=instagram&utm_medium=paid&utm_campaign=eqa-l65&utm_content=a1'
export const META = { lcp: 2500, cls: 0.1 }

/** Las páginas a las que lleva un anuncio. La portada de un instituto necesita su slug. */
export function rutasDelAnuncio(portal = '') {
  const rutas = ['/', '/profes', '/profes/a1', '/profes/a2', '/profes/a3', '/alumnos', '/institutos', '/cursos', '/preparar', '/sign-in']
  if (portal) rutas.push(`/i/${encodeURIComponent(portal)}`)
  return rutas.map((r) => `${r}?${r === '/sign-in' ? 'rol=docente&' : ''}${UTM}`)
}

export function soloLocal(base) {
  const url = new URL(base)
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Solo se mide contra esta máquina (localhost).')
  return url.origin
}

export function mediana(valores) {
  const v = [...valores].sort((a, b) => a - b)
  const medio = Math.floor(v.length / 2)
  return v.length % 2 ? v[medio] : (v[medio - 1] + v[medio]) / 2
}

const masRepetido = (valores) => [...valores].sort((a, b) => valores.filter((x) => x === b).length - valores.filter((x) => x === a).length)[0]

export function resumir(ruta, corridas) {
  const de = (clave) => mediana(corridas.map((c) => c[clave]))
  const [camino] = ruta.split('?')
  const primera = corridas[0]
  const r = {
    ruta: camino,
    lcp: Math.round(de('lcp')),
    peor: Math.round(Math.max(...corridas.map((c) => c.lcp))),
    fcp: Math.round(de('fcp')),
    cls: Math.round(de('cls') * 1000) / 1000,
    tbt: Math.round(de('tbt')),
    kb: Math.round(de('kb')),
    js: Math.round(de('js')),
    meta: Math.max(...corridas.map((c) => c.meta)),
    elemento: masRepetido(corridas.map((c) => c.elemento)),
  }
  const avisos = []
  if (primera.status >= 400) avisos.push(`HTTP ${primera.status}`)
  if (primera.final !== camino) avisos.push(`redirige a ${primera.final}`)
  if (r.lcp > META.lcp) avisos.push('LCP')
  if (r.cls >= META.cls) avisos.push('CLS')
  return { ...r, avisos }
}

export function tablaMarkdown(titulo, filas) {
  const celda = (v) => String(v).replaceAll('|', '\\|')
  return [
    `### ${titulo}`,
    '',
    '| Ruta | LCP ms | peor | FCP ms | CLS | TBT ms | KB | KB de JS | Pedidos a Meta | Elemento del LCP | Avisos |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...filas.map((f) => `| ${[f.ruta, f.lcp, f.peor, f.fcp, f.cls, f.tbt, f.kb, f.js, f.meta, f.elemento, f.avisos.join(', ') || 'bien'].map(celda).join(' | ')} |`),
    '',
  ].join('\n')
}
