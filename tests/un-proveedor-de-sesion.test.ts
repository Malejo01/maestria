import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS41 · La sesión del navegador se lee una sola vez por marco. `__NEXTAUTH` de next-auth es un singleton del módulo:
 * un proveedor raíz sin sesión inicial, con otro adentro, hacía que cada uno pidiera /api/auth/session y se repitieran
 * entre sí por BroadcastChannel (6 lecturas al abrir el panel del docente). Cada marco pone el suyo.
 */
const leer = (ruta: string) => readFileSync(ruta, 'utf8')

describe('LS41 · un solo proveedor de sesión por marco', () => {
  it('la raíz no pone proveedor: se anidaría con el de cada marco', () => {
    expect(leer('app/layout.tsx')).not.toMatch(/SessionProvider/)
  })

  it('los marcos con la sesión del servidor la pasan al proveedor', () => {
    for (const ruta of ['app/(app)/layout.tsx', 'app/(focus)/layout.tsx', 'app/(publica)/layout.tsx']) {
      const fuente = leer(ruta)
      expect(fuente, ruta).toMatch(/<SessionProvider session=\{session\}>/)
      expect(fuente, ruta).toMatch(/getSession/)
    }
  })

  it('la entrada (que no lee la sesión en el servidor) tiene su proveedor, y nada la anida dos veces', () => {
    expect(leer('app/(entrada)/layout.tsx')).toMatch(/<SessionProvider>/)
    // La publica sin sesión delega en la entrada: no suma un segundo proveedor sin sesión.
    expect(leer('app/(publica)/layout.tsx').match(/<SessionProvider/g)).toHaveLength(1)
  })

  it('LS43 · el link de grupo no anida un proveedor dentro del de la entrada: vive en su propio marco, con la sesión del servidor', () => {
    expect(existsSync('app/(entrada)/aula')).toBe(false)
    expect(existsSync('app/(aula)/aula/[codigo]/page.tsx')).toBe(true)
    expect(leer('app/(aula)/aula/[codigo]/page.tsx')).not.toMatch(/SessionProvider/)
    const marco = leer('app/(aula)/layout.tsx')
    expect(marco).toMatch(/<SessionProvider session=\{session\}>/)
    expect(marco).toMatch(/getSession/)
    // El marco visual es el mismo que el de la entrada.
    expect(marco).toMatch(/MarcoDeEntrada/)
    expect(leer('app/(entrada)/layout.tsx')).toMatch(/MarcoDeEntrada/)
  })

  it('LS43 · nada fuera de los marcos con proveedor usa la sesión del navegador ni la barra (la raíz, /admin, etc. no tienen proveedor)', () => {
    const conProveedor = new Set(['(app)', '(focus)', '(publica)', '(entrada)', '(aula)', '(portal)'])
    const archivos: string[] = []
    const recorrer = (dir: string) => {
      for (const nombre of readdirSync(dir)) {
        const ruta = join(dir, nombre)
        if (statSync(ruta).isDirectory()) recorrer(ruta)
        else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\./.test(nombre)) archivos.push(ruta.replaceAll('\\', '/'))
      }
    }
    recorrer('app')
    const usaSesionOBarra = /next-auth\/react|\bCaparazon\b|\bMenuUsuario\b|caparazon\/caparazon|caparazon\/menu-usuario/
    const sueltos = archivos.filter((ruta) => {
      const grupo = ruta.split('/')[1]
      return !conProveedor.has(grupo) && usaSesionOBarra.test(readFileSync(ruta, 'utf8'))
    })
    expect(sueltos).toEqual([])
  })
})
