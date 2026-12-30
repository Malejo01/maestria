/**
 * L66-1 · Chequeo de solo lectura de las páginas a las que llegan los anuncios. Solo hace GET a la base que le pasan, sin cookies
 * ni datos, y dice qué está mal en lo publicado. Lo que necesita un navegador está en `LO_QUE_NO_SE_VE`.
 * El script es `scripts/qa/chequeo-de-anuncios.ts`.
 */

export interface Respuesta {
  estado: number
  tipo: string | null
  /** `Content-Security-Policy` o la de solo reporte. */
  csp: string | null
  /** Los `Set-Cookie`, uno por cookie. */
  cookies: string[]
  cuerpo: string
}

/** Un GET sin cookies que no sigue redirecciones. */
export type Traer = (url: string) => Promise<Respuesta>

export interface PaginaDeAnuncio {
  ruta: string
  /** La canónica esperada. Sin canónica: la página no se indexa (`noindex`). */
  canonica?: string
  /** El botón: el atributo del link y lo que su destino tiene que llevar. */
  llamada?: { marca: string; destino: Record<string, string> }
  /** C16: en `nunca`, ni el id del píxel puede viajar. */
  pixel: 'puede' | 'nunca'
  /** Se abre como desde el anuncio y tiene que dejar la cookie de origen. */
  desdeElAnuncio?: boolean
  /** BU2: el proxy tiene que servir la misma página que esta variante. */
  igualQue?: string
}

export interface Resultado {
  ruta: string
  fallas: string[]
  avisos: string[]
}

export interface Opciones {
  /** El slug del portal de un instituto. Sin él, el portal no se revisa. */
  portal?: string
  /** El píxel tiene que estar cargado (H1). */
  conPixel?: boolean
}

export const LO_QUE_NO_SE_VE = [
  'Que el evento del píxel llegue a Meta: en «Probar eventos», aceptando las cookies.',
  'Que el botón sume el origen, el ref y las UTM de la URL: se arma en el navegador.',
  'El ingreso, el registro y el envío de emails.',
] as const

const ANUNCIO = '?origen=meta&ref=AD-chequeo&utm_source=meta&utm_medium=paid&utm_campaign=chequeo'
const DOMINIO_DEL_PIXEL = 'https://connect.facebook.net'
const COOKIE_DE_ORIGEN = 'maestria_origen='

export function paginasDeAnuncio(portal?: string): PaginaDeAnuncio[] {
  const profes = { marca: 'data-empezar-profes', destino: { rol: 'docente' } }
  return [
    { ruta: '/profes', canonica: '/profes', llamada: profes, pixel: 'puede', desdeElAnuncio: true },
    ...['a1', 'a2', 'a3'].map((a): PaginaDeAnuncio => ({ ruta: `/profes/${a}`, canonica: '/profes', llamada: profes, pixel: 'puede' })),
    { ruta: '/profes?utm_content=a2', canonica: '/profes', pixel: 'puede', igualQue: '/profes/a2' },
    { ruta: '/alumnos', canonica: '/alumnos', llamada: { marca: 'data-empezar-alumnos', destino: { rol: 'alumno', callbackUrl: '/preparar' } }, pixel: 'nunca', desdeElAnuncio: true },
    // Con WhatsApp cargado el botón es otro (ver `botonDeInstitutos`).
    { ruta: '/institutos', canonica: '/institutos', pixel: 'nunca', desdeElAnuncio: true },
    { ruta: '/cursos', canonica: '/cursos', llamada: { marca: 'data-empezar-cursos', destino: { rol: 'docente', modalidad: 'curso' } }, pixel: 'nunca', desdeElAnuncio: true },
    { ruta: '/preparar', pixel: 'nunca' },
    ...(portal ? [{ ruta: `/i/${encodeURIComponent(portal)}`, canonica: `/i/${encodeURIComponent(portal)}`, pixel: 'nunca' } as PaginaDeAnuncio] : []),
  ]
}

const sinEntidades = (texto: string) => texto.replace(/&amp;/g, '&')

function atributo(etiqueta: string, nombre: string): string | null {
  const m = new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)
  return m ? sinEntidades(m[1]) : null
}

const etiquetas = (html: string, nombre: string): string[] => html.match(new RegExp(`<${nombre}\\b[^>]*>`, 'g')) ?? []

/** La ruta (sin dominio) de una URL absoluta o relativa. */
function soloLaRuta(url: string): string {
  const u = new URL(url, 'http://base.invalid')
  return `${u.pathname}${u.search}`
}

/** La ruta de la imagen de vista previa. Sin el dominio: se pide siempre a la base que se está revisando. */
export function rutaDeLaImagen(html: string): string | null {
  const meta = etiquetas(html, 'meta').find((m) => atributo(m, 'property') === 'og:image')
  const contenido = meta ? atributo(meta, 'content') : null
  return contenido ? soloLaRuta(contenido) : null
}

/** El id del píxel viaja como propiedad del componente, escapado dentro del HTML. No se devuelve ni se imprime. */
const llevaPixel = (html: string) => /pixelId\\*"\s*:\s*\\*"\d{5,20}/.test(html) || html.includes('fbevents.js')

const titulo = (html: string) => /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1].trim() ?? null

function revisarBoton(pagina: PaginaDeAnuncio, html: string): string[] {
  const links = etiquetas(html, 'a')
  if (pagina.ruta === '/institutos') {
    const hay = links.some((a) => atributo(a, 'data-empezar-institutos') !== null || /^https:\/\/wa\.me\//.test(atributo(a, 'href') ?? ''))
    return hay ? [] : ['no está el botón (ni WhatsApp ni el alta de docente)']
  }
  if (!pagina.llamada) return []
  const { marca, destino } = pagina.llamada
  const botones = links.filter((a) => atributo(a, marca) !== null)
  if (botones.length === 0) return [`no está el botón (${marca})`]
  const bien = botones.every((a) => {
    const u = new URL(atributo(a, 'href') ?? '', 'http://base.invalid')
    return u.pathname === '/sign-in' && Object.entries(destino).every(([k, v]) => u.searchParams.get(k) === v)
  })
  return bien ? [] : [`el botón no lleva al ingreso esperado (${new URLSearchParams(destino).toString()})`]
}

async function revisar(pagina: PaginaDeAnuncio, base: string, traer: Traer, opciones: Opciones): Promise<Resultado> {
  const fallas: string[] = []
  const avisos: string[] = []
  const resultado = { ruta: pagina.ruta, fallas, avisos }
  const pedida = `${base}${pagina.ruta}${pagina.desdeElAnuncio ? ANUNCIO : ''}`
  const r = await traer(pedida)
  if (r.estado !== 200) {
    fallas.push(`responde ${r.estado}, no 200`)
    return resultado
  }
  const html = r.cuerpo

  const canonica = etiquetas(html, 'link').find((l) => atributo(l, 'rel') === 'canonical')
  const href = canonica ? atributo(canonica, 'href') : null
  if (pagina.canonica) {
    if (!href || new URL(href, base).pathname !== pagina.canonica) fallas.push(`la canónica no es ${pagina.canonica}`)
    const imagen = rutaDeLaImagen(html)
    if (!imagen) fallas.push('no declara imagen de vista previa')
    else {
      const i = await traer(`${base}${imagen}`)
      if (i.estado !== 200 || !i.tipo?.startsWith('image/')) fallas.push(`la imagen de vista previa responde ${i.estado} (${i.tipo ?? 'sin tipo'})`)
    }
  } else if (!etiquetas(html, 'meta').some((m) => atributo(m, 'name') === 'robots' && atributo(m, 'content')?.includes('noindex'))) {
    fallas.push('tendría que pedir que no la indexen')
  }

  fallas.push(...revisarBoton(pagina, html))

  const pixel = llevaPixel(html)
  if (pagina.pixel === 'nunca') {
    if (pixel) fallas.push('lleva el píxel y no puede (C16)')
  } else if (!pixel) {
    ;(opciones.conPixel ? fallas : avisos).push('sin píxel: falta META_PIXEL_ID o un Redeploy después de cargarla')
  } else if (!r.csp?.includes(DOMINIO_DEL_PIXEL)) {
    fallas.push('lleva el píxel y la política de contenido no habilita connect.facebook.net')
  }

  if (pagina.desdeElAnuncio && !r.cookies.some((c) => c.startsWith(COOKIE_DE_ORIGEN))) fallas.push('viniendo del anuncio no deja la cookie maestria_origen')

  if (pagina.igualQue) {
    const otra = await traer(`${base}${pagina.igualQue}`)
    if (otra.estado !== 200 || titulo(html) !== titulo(otra.cuerpo)) fallas.push(`no sirve la misma página que ${pagina.igualQue}`)
  }
  return resultado
}

/** Revisa las páginas de anuncio, de a una. Tira si la base no es una URL http(s). */
export async function chequearAnuncios(baseCruda: string, traer: Traer, opciones: Opciones = {}): Promise<Resultado[]> {
  const url = new URL(baseCruda)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('La base tiene que ser http o https.')
  const base = url.origin
  const resultados: Resultado[] = []
  for (const pagina of paginasDeAnuncio(opciones.portal)) {
    try {
      resultados.push(await revisar(pagina, base, traer, opciones))
    } catch (error) {
      resultados.push({ ruta: pagina.ruta, fallas: [`no respondió: ${error instanceof Error ? error.message : String(error)}`], avisos: [] })
    }
  }
  return resultados
}
