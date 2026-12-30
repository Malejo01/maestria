import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * L62 · La convención de archivo de Next (`opengraph-image`, `icon`, …) arma la URL de la imagen con el valor real del segmento:
 * dentro de `[token]` el secreto queda en los metadatos y en una URL que los crawlers guardan y vuelven a pedir.
 */
const rutas = (readdirSync('app', { recursive: true }) as string[]).map((r) => `app/${r.replaceAll('\\', '/')}`)

/** Los segmentos de `app/` que llevan algo que vale como contraseña (o se le parece por el nombre). */
const SEGMENTO_SECRETO = /^\[+(\.\.\.)?[^\]]*(token|codigo|code|invitacion|clave|secret|key)[^\]]*\]+$/i
const IMAGEN_DE_METADATOS = /\/(opengraph-image|twitter-image|icon|apple-icon)\d*\.[a-z]+$/i
const esRutaDeImagen = (ruta: string) =>
  IMAGEN_DE_METADATOS.test(ruta) || (/\/route\.tsx?$/.test(ruta) && /ImageResponse|imagenParaCompartir/.test(readFileSync(ruta, 'utf8')))

const conSecretoEnLaUrl = (lista: string[]) => lista.filter((r) => IMAGEN_DE_METADATOS.test(r) && r.split('/').some((s) => SEGMENTO_SECRETO.test(s)))
const DEL_PORTAL = 'app/(portal)/i/[slug]/'
const conOtroDinamico = (lista: string[]) => lista.filter((r) => r.startsWith(DEL_PORTAL) && r.slice(DEL_PORTAL.length).includes('['))

describe('las imágenes para compartir no llevan secretos en la URL', () => {
  it('la guardia reconoce lo que tiene que frenar', () => {
    const malas = ['app/x/[token]/opengraph-image.tsx', 'app/x/[codigo]/y/twitter-image.tsx', 'app/x/[invitacionId]/icon.png', 'app/x/[...token]/apple-icon2.tsx']
    expect(conSecretoEnLaUrl([...malas, 'app/i/[slug]/opengraph-image.tsx', 'app/x/[token]/page.tsx'])).toEqual(malas)
    expect(conOtroDinamico([`${DEL_PORTAL}c/[token]/route.tsx`, `${DEL_PORTAL}imagen/route.tsx`])).toEqual([`${DEL_PORTAL}c/[token]/route.tsx`])
  })

  it('lee las imágenes de verdad', () => {
    expect(rutas).toContain(`${DEL_PORTAL}opengraph-image.tsx`)
  })

  it('ninguna imagen de metadatos cuelga de un segmento con secreto', () => {
    expect(conSecretoEnLaUrl(rutas)).toEqual([])
  })

  it('bajo /i/[slug], una ruta de imagen no lleva más segmentos dinámicos que el slug', () => {
    expect(conOtroDinamico(rutas.filter(esRutaDeImagen))).toEqual([])
  })
})
