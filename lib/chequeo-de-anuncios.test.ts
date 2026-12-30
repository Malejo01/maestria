import { describe, expect, it } from 'vitest'
import { chequearAnuncios, paginasDeAnuncio, rutaDeLaImagen, type Respuesta } from '@/lib/chequeo-de-anuncios'

/** L66-1: el chequeo de solo lectura de lo publicado, con HTML y encabezados de muestra. */
const BASE = 'http://localhost:3100'
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://connect.facebook.net; img-src 'self'"
const PIXEL = '<script>self.__next_f.push([1,"{\\"pixelId\\":\\"123456789012\\"}"])</script>'

const botones: Record<string, string> = {
  '/profes': '<a class="x" data-empezar-profes="true" href="/sign-in?rol=docente&amp;callbackUrl=%2Fteacher&amp;origen=profes">Empezar</a>',
  '/alumnos': '<a href="/sign-in?rol=alumno&amp;callbackUrl=%2Fpreparar" data-empezar-alumnos="true">Empezar</a>',
  '/institutos': '<a href="https://wa.me/5490000000000?text=hola">Escribinos</a>',
  '/cursos': '<a data-empezar-cursos="true" href="/sign-in?rol=docente&amp;callbackUrl=%2Fteacher&amp;origen=cursos&amp;modalidad=curso">Empezar</a>',
}

function html(ruta: string): string {
  const angulo = /^\/profes\/(a\d)$/.exec(ruta)?.[1]
  const base = ruta.startsWith('/profes') ? '/profes' : ruta
  const cabeza =
    ruta === '/preparar'
      ? '<meta name="robots" content="noindex, nofollow"/>'
      : `<link rel="canonical" href="https://maestria.example${base}"/><meta property="og:image" content="https://maestria.example${base}/opengraph-image?abc"/>`
  return `<html><head>${cabeza}</head><body><h1>Título ${angulo ?? base}</h1>${botones[base] ?? ''}${base === '/profes' ? PIXEL : ''}</body></html>`
}

interface Cambios {
  pagina?: (ruta: string, r: Respuesta) => Respuesta
  imagen?: (ruta: string) => Respuesta
}

function falso(cambios: Cambios = {}) {
  const pedidos: string[] = []
  const traer = async (url: string): Promise<Respuesta> => {
    pedidos.push(url)
    const u = new URL(url)
    if (u.pathname.endsWith('image')) return cambios.imagen?.(u.pathname) ?? { estado: 200, tipo: 'image/png', csp: null, cookies: [], cuerpo: '' }
    const contenido = u.searchParams.get('utm_content')?.slice(0, 2)
    const ruta = u.pathname === '/profes' && contenido?.startsWith('a') ? `/profes/${contenido}` : u.pathname
    const cookies = u.searchParams.has('origen') ? ['maestria_origen=meta; Path=/; HttpOnly'] : []
    const r: Respuesta = { estado: 200, tipo: 'text/html; charset=utf-8', csp: CSP, cookies, cuerpo: html(ruta) }
    return cambios.pagina?.(u.pathname, r) ?? r
  }
  return { traer, pedidos }
}

const chequear = (cambios: Cambios = {}, opciones: { portal?: string; conPixel?: boolean } = {}) => chequearAnuncios(BASE, falso(cambios).traer, opciones)
const fallas = async (cambios: Cambios, opciones = {}) => (await chequear(cambios, opciones)).filter((r) => r.fallas.length > 0)

describe('chequearAnuncios', () => {
  it('con todo en orden no hay fallas, y solo pide cosas de la base', async () => {
    const { traer, pedidos } = falso()
    const resultados = await chequearAnuncios(BASE, traer, { conPixel: true })
    expect(resultados.flatMap((r) => r.fallas)).toEqual([])
    expect(pedidos.every((p) => new URL(p).origin === BASE)).toBe(true)
  })

  it('suma el portal solo si se lo pasan', () => {
    expect(paginasDeAnuncio().some((p) => p.ruta.startsWith('/i/'))).toBe(false)
    expect(paginasDeAnuncio('un-instituto').find((p) => p.ruta === '/i/un-instituto')?.pixel).toBe('nunca')
  })

  it('una respuesta que no es 200 es una falla', async () => {
    const rojas = await fallas({ pagina: (ruta, r) => (ruta === '/alumnos' ? { ...r, estado: 307 } : r) })
    expect(rojas.map((r) => r.ruta)).toEqual(['/alumnos'])
    expect(rojas[0].fallas.join(' ')).toContain('307')
  })

  it('la canónica tiene que ser la propia', async () => {
    const rojas = await fallas({ pagina: (ruta, r) => (ruta === '/cursos' ? { ...r, cuerpo: r.cuerpo.replace('example/cursos"', 'example/"') } : r) })
    expect(rojas.map((r) => r.ruta)).toEqual(['/cursos'])
    expect(rojas[0].fallas.join(' ')).toContain('canónica')
  })

  it('la imagen de vista previa tiene que responder como imagen', async () => {
    const rojas = await fallas({ imagen: (ruta) => ({ estado: ruta.startsWith('/alumnos') ? 404 : 200, tipo: 'image/png', csp: null, cookies: [], cuerpo: '' }) })
    expect(rojas.map((r) => r.ruta)).toEqual(['/alumnos'])
  })

  it('sin el botón, o con el botón a otro lado, falla', async () => {
    const rojas = await fallas({ pagina: (ruta, r) => (ruta === '/alumnos' ? { ...r, cuerpo: r.cuerpo.replace('rol=alumno', 'rol=docente') } : r) })
    expect(rojas.map((r) => r.ruta)).toEqual(['/alumnos'])
  })

  it('C16: el píxel en una página que no lo lleva es una falla', async () => {
    const rojas = await fallas({ pagina: (ruta, r) => (ruta === '/alumnos' ? { ...r, cuerpo: r.cuerpo + PIXEL } : r) })
    expect(rojas.map((r) => r.ruta)).toEqual(['/alumnos'])
    expect(rojas[0].fallas.join(' ')).not.toContain('123456789012')
  })

  it('con píxel, la política de contenido tiene que habilitar a Meta', async () => {
    const rojas = await fallas({ pagina: (_ruta, r) => ({ ...r, csp: "default-src 'self'; script-src 'self'" }) })
    expect(rojas.every((r) => r.ruta.startsWith('/profes'))).toBe(true)
    expect(rojas[0].fallas.join(' ')).toContain('connect.facebook.net')
  })

  it('sin píxel es un aviso, y falla solo si se lo espera', async () => {
    const sinPixel: Cambios = { pagina: (_ruta, r) => ({ ...r, cuerpo: r.cuerpo.replace(PIXEL, '') }) }
    const resultados = await chequear(sinPixel)
    expect(resultados.flatMap((r) => r.fallas)).toEqual([])
    expect(resultados.find((r) => r.ruta === '/profes')!.avisos.join(' ')).toContain('píxel')
    expect((await fallas(sinPixel, { conPixel: true })).length).toBeGreaterThan(0)
  })

  it('si el anuncio no deja la cookie de origen, falla', async () => {
    const rojas = await fallas({ pagina: (_ruta, r) => ({ ...r, cookies: [] }) })
    expect(rojas.map((r) => r.ruta)).toContain('/profes')
    expect(rojas[0].fallas.join(' ')).toContain('maestria_origen')
  })

  it('el ángulo por utm_content tiene que servir la misma página que la variante', async () => {
    const rojas = await fallas({ pagina: (ruta, r) => (ruta === '/profes' ? { ...r, cuerpo: html('/profes') } : r) })
    expect(rojas.map((r) => r.ruta)).toEqual(['/profes?utm_content=a2'])
  })

  it('si un pedido tira, esa página falla y las demás se revisan igual', async () => {
    const { traer } = falso()
    const resultados = await chequearAnuncios(BASE, async (url) => {
      if (url.includes('/cursos')) throw new Error('sin conexión')
      return traer(url)
    })
    expect(resultados.filter((r) => r.fallas.length).map((r) => r.ruta)).toEqual(['/cursos'])
  })

  it('una base que no es http no se acepta', async () => {
    await expect(chequearAnuncios('maestria', falso().traer)).rejects.toThrow()
  })
})

describe('rutaDeLaImagen', () => {
  it('se queda con la ruta, sin el dominio, y entiende &amp;', () => {
    expect(rutaDeLaImagen('<meta content="https://otro.example/a/opengraph-image?x=1&amp;y=2" property="og:image"/>')).toBe('/a/opengraph-image?x=1&y=2')
    expect(rutaDeLaImagen('<html></html>')).toBeNull()
  })
})
