/**
 * LS446 · Los formularios con cambios sin guardar. La parte pura: el registro de quién tiene cambios y la decisión de si un
 * clic en un link es una salida de la app que hay que frenar.
 *
 * El App Router no deja bloquear una navegación: no hay un evento «antes de cambiar de ruta». Lo que sí se puede es mirar el clic en un
 * link (`<a>`) antes de que llegue a Next, y preguntar. Queda sin cubrir el botón «atrás» del navegador (se avisa en el informe).
 */

/** Qué se perdería al salir. L47 (C589): «generando» es una tarea que se está armando con la IA. */
export type Motivo = 'cambios' | 'generando'

export type Registro = {
  /** Marca o desmarca a un formulario (su id) como con algo que se pierde al salir. */
  marcar: (id: string, sucio: boolean, motivo?: Motivo) => void
  hayCambios: () => boolean
  /** Lo que se pregunta: si algo se está generando, eso; si no, los cambios; `null` si no hay nada. */
  motivo: () => Motivo | null
  /** Se llama cuando cambia `motivo()`. Devuelve cómo dejar de escuchar. */
  suscribir: (alCambiar: () => void) => () => void
}

export function crearRegistro(): Registro {
  const sucios = new Map<string, Motivo>()
  const oyentes = new Set<() => void>()
  const motivo = (): Motivo | null => (sucios.size === 0 ? null : [...sucios.values()].includes('generando') ? 'generando' : 'cambios')
  return {
    marcar(id, sucio, por = 'cambios') {
      const antes = motivo()
      if (sucio) sucios.set(id, por)
      else sucios.delete(id)
      if (antes !== motivo()) for (const oyente of [...oyentes]) oyente()
    },
    hayCambios: () => sucios.size > 0,
    motivo,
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
