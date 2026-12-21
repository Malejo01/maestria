// CS5 · Atribución del peso de cliente por módulo. Lógica pura (sin disco): la usa scripts/qa/peso-de-pagina.mjs --por-modulo.
// Entrada: el `clientModules` y el `entryJSFiles` de un page_client-reference-manifest.js, y el peso de cada trozo.

/** Deja el nombre del módulo legible: sin «[project]/», sin «.claude/worktrees/<x>/», sin «#export» ni «<module evaluation>». */
export function nombreDeModulo(clave) {
  return String(clave)
    .replace(/\s*<module evaluation>\s*$/, '')
    .replace(/#.*$/, '')
    .replace(/^\[project\]\//, '')
    .replace(/^\.claude\/worktrees\/[^/]+\//, '')
}

/** Normaliza la ruta de un trozo: «/_next/static/chunks/a.js» y «static/chunks/a.js» son el mismo. */
export function nombreDeTrozo(c) {
  return String(c).replace(/^\/?_next\//, '').replace(/^\//, '')
}

/**
 * Los trozos que carga una página y los módulos de cliente que caen en cada uno.
 * @returns {Map<string, Set<string>>} trozo -> módulos (los trozos de entrada, sin módulos, quedan con un Set vacío)
 */
export function trozosDeUnManifiesto(manifiesto) {
  const trozos = new Map()
  const agregar = (c) => {
    if (!String(c).endsWith('.js')) return
    const n = nombreDeTrozo(c)
    if (!trozos.has(n)) trozos.set(n, new Set())
    return trozos.get(n)
  }
  for (const lista of Object.values(manifiesto.entryJSFiles ?? {})) for (const c of lista) agregar(c)
  for (const [clave, mod] of Object.entries(manifiesto.clientModules ?? {})) {
    for (const c of mod.chunks ?? []) agregar(c)?.add(nombreDeModulo(clave))
  }
  return trozos
}

/** Los N trozos más pesados (por gzip; empate: por crudo y luego por nombre, para que la salida sea estable). */
export function masPesados(trozos, pesos, n = 15) {
  return [...trozos.entries()]
    .map(([trozo, modulos]) => ({ trozo, modulos: [...modulos].sort(), crudo: pesos.get(trozo)?.crudo ?? 0, gz: pesos.get(trozo)?.gz ?? 0 }))
    .sort((a, b) => b.gz - a.gz || b.crudo - a.crudo || a.trozo.localeCompare(b.trozo))
    .slice(0, n)
}

/** Los trozos presentes en TODAS las páginas dadas (lo común del caparazón), con la unión de sus módulos. */
export function comunes(paginas) {
  if (paginas.length === 0) return new Map()
  const [primera, ...resto] = paginas
  const salida = new Map()
  for (const [trozo, modulos] of primera) {
    if (!resto.every((p) => p.has(trozo))) continue
    const todos = new Set(modulos)
    for (const p of resto) for (const m of p.get(trozo)) todos.add(m)
    salida.set(trozo, todos)
  }
  return salida
}

/** Suma de pesos de un conjunto de trozos. */
export function sumar(trozos, pesos) {
  let crudo = 0
  let gz = 0
  for (const t of trozos.keys()) {
    crudo += pesos.get(t)?.crudo ?? 0
    gz += pesos.get(t)?.gz ?? 0
  }
  return { crudo, gz }
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`

/** Texto de un trozo con sus módulos (hasta `max`, el resto se cuenta). */
export function lineaDeTrozo(t, max = 6) {
  const vistos = t.modulos.slice(0, max)
  const mas = t.modulos.length - vistos.length
  const cola = vistos.map((m) => `      - ${m}`).join('\n') + (mas > 0 ? `\n      … y ${mas} módulos más` : '')
  return `  ${kb(t.gz)} gzip · ${kb(t.crudo)} · ${t.trozo} (${t.modulos.length} módulos)${cola ? `\n${cola}` : ''}`
}
