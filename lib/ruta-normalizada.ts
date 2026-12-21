/**
 * LS285: la ruta como la ve el router: sin `//`, `.`, `..`, `%xx` ni mayúsculas. Vive acá (sin dependencias del servidor)
 * para que también la use el cliente; `lib/decidir-proxy.ts` la reexporta.
 */
export function rutaNormalizada(pathname: string): string {
  let ruta = pathname
  for (let i = 0; i < 3; i++) {
    try {
      const decodificada = decodeURIComponent(ruta)
      if (decodificada === ruta) break
      ruta = decodificada
    } catch {
      break
    }
  }
  const partes: string[] = []
  for (const parte of ruta.toLowerCase().split('/')) {
    if (parte === '' || parte === '.') continue
    if (parte === '..') partes.pop()
    else partes.push(parte)
  }
  return `/${partes.join('/')}`
}
