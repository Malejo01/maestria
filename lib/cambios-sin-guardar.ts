/**
 * LS446 · Los formularios con cambios sin guardar. La parte pura: el registro de quién tiene cambios y la decisión de si un
 * clic en un link es una salida de la app que hay que frenar.
 *
 * El App Router no deja bloquear una navegación: no hay un evento «antes de cambiar de ruta». Lo que sí se puede es mirar el clic en un
 * link (`<a>`) antes de que llegue a Next, y preguntar. Queda sin cubrir el botón «atrás» del navegador (se avisa en el informe).
 */

export type Registro = {
  /** Marca o desmarca a un formulario (su id) como con cambios sin guardar. */
  marcar: (id: string, sucio: boolean) => void
  hayCambios: () => boolean
  /** Se llama cuando cambia si hay o no cambios. Devuelve cómo dejar de escuchar. */
  suscribir: (alCambiar: () => void) => () => void
}

export function crearRegistro(): Registro {
  const sucios = new Set<string>()
  const oyentes = new Set<() => void>()
  return {
    marcar(id, sucio) {
      const antes = sucios.size > 0
      if (sucio) sucios.add(id)
      else sucios.delete(id)
      if (antes !== sucios.size > 0) for (const oyente of [...oyentes]) oyente()
    },
    hayCambios: () => sucios.size > 0,
    suscribir(alCambiar) {
      oyentes.add(alCambiar)
      return () => {
        oyentes.delete(alCambiar)
      }
    },
  }
}

/** El registro de la pantalla abierta: lo usan el hook de cada formulario y el aviso del caparazón. */
export const registroDeCambios = crearRegistro()

export type ClicEnLink = {
  defaultPrevented: boolean
  button: number
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export type DatosDelLink = { href: string | null; target: string | null; download: boolean }

/**
 * Si el clic sale de esta pantalla hacia otra de la app, la ruta (con búsqueda) a la que iría; si no, `null` y el clic sigue su camino.
 * No frena: un clic con modificadores (abre otra pestaña), un link a otra pestaña o descarga, un `#ancla` o el mismo lugar, otro sitio
 * y lo que no es http(s) (`mailto:`, `tel:`).
 */
export function destinoDeLaSalida(clic: ClicEnLink, link: DatosDelLink, actual: { origen: string; ruta: string }): string | null {
  if (clic.defaultPrevented || clic.button !== 0 || clic.metaKey || clic.ctrlKey || clic.shiftKey || clic.altKey) return null
  if (!link.href || link.href.startsWith('#') || link.download || (link.target && link.target !== '_self')) return null
  let url: URL
  try {
    url = new URL(link.href, actual.origen)
  } catch {
    return null
  }
  if (url.origin !== actual.origen) return null
  const destino = `${url.pathname}${url.search}`
  if (destino === actual.ruta) return null
  return `${destino}${url.hash}`
}
