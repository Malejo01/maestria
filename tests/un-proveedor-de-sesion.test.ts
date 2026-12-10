import { readFileSync } from 'node:fs'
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
})
