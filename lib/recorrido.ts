/**
 * AM7 · El recorrido guiado: la parte pura.
 *
 * Un recorrido es una lista de pasos `{ ruta, objetivo, texto }`:
 *
 *  - `ruta`: la pantalla donde está el botón («/teacher?seccion=alumnos»). Se
 *    cumple si el camino coincide y la URL tiene todos los parámetros que la
 *    ruta pide (puede tener más).
 *  - `objetivo`: el valor de `data-recorrido` del elemento a iluminar. Nunca un
 *    selector de CSS: un `data-recorrido` no se rompe cuando alguien cambia las
 *    clases o el orden de la pantalla.
 *  - `texto`: lo que dice el globo, escrito para una persona que nunca usó nada
 *    parecido.
 *
 * El estado vive en sessionStorage, así que sobrevive a la navegación entre
 * rutas (y a recargar), pero no a cerrar la pestaña. Lo usan «Tus primeros
 * pasos» (AM7), la demo guiada (AN2) y «¿Cómo hago…?» (AN5): la API es esta.
 *
 * El componente que lo dibuja es components/sistema/recorrido.tsx.
 */

export interface PasoDelRecorrido {
  ruta: string
  objetivo: string
  texto: string
  /**
   * Qué decir si el botón no está en la pantalla (casi siempre porque falta
   * algo antes). Si el paso no lo trae, el globo dice el aviso genérico y ofrece «Seguir».
   */
  sinObjetivo?: {
    texto: string
    /** Un botón que lleva al paso que falta: empieza ese recorrido y va a su pantalla. */
    accion?: { texto: string; paso: PasoDelRecorrido }
  }
}

export interface EstadoDelRecorrido {
  pasos: PasoDelRecorrido[]
  /** Cuál de los `pasos` se está mostrando. */
  indice: number
}

/** Cuántos segundos espera el componente a que aparezca el objetivo antes de avisar. */
export const SEGUNDOS_DE_ESPERA = 6

/** Cambia el estado del recorrido (se inició, avanzó o se cerró): el componente vuelve a leerlo. */
export const EVENTO_RECORRIDO = 'maestria:recorrido'

const CLAVE = 'maestria-recorrido'

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** sessionStorage, o null donde no hay (o está bloqueado). */
export function almacenDeSesion(): Almacen | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

function esPaso(valor: unknown): valor is PasoDelRecorrido {
  const paso = valor as Partial<PasoDelRecorrido> | null
  return (
    typeof paso?.ruta === 'string' &&
    typeof paso.objetivo === 'string' &&
    paso.objetivo !== '' &&
    typeof paso.texto === 'string' &&
    (paso.sinObjetivo === undefined ||
      (typeof paso.sinObjetivo?.texto === 'string' &&
        (paso.sinObjetivo.accion === undefined ||
          (typeof paso.sinObjetivo.accion?.texto === 'string' && esPaso(paso.sinObjetivo.accion.paso)))))
  )
}

/** Lee el recorrido en curso. Con datos rotos o sin almacenamiento, no hay recorrido. */
export function leerRecorrido(almacen: Almacen | null): EstadoDelRecorrido | null {
  try {
    const crudo = almacen?.getItem(CLAVE)
    if (!crudo) return null
    const dato = JSON.parse(crudo) as Partial<EstadoDelRecorrido> | null
    if (!dato || !Array.isArray(dato.pasos) || dato.pasos.length === 0 || !dato.pasos.every(esPaso)) return null
    const indice = Number(dato.indice)
    if (!Number.isInteger(indice) || indice < 0 || indice >= dato.pasos.length) return null
    return { pasos: dato.pasos, indice }
  } catch {
    return null
  }
}

function guardar(almacen: Almacen | null, estado: EstadoDelRecorrido | null) {
  try {
    if (estado) almacen?.setItem(CLAVE, JSON.stringify(estado))
    else almacen?.removeItem(CLAVE)
  } catch {
    // Sin almacenamiento el recorrido sigue en memoria mientras no se navegue.
  }
}

function avisar() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_RECORRIDO))
}

/**
 * Empieza un recorrido. Quien llama lleva a la persona a `pasos[0].ruta` (con
 * `router.push`); el componente se encarga del resto cuando la pantalla llega.
 */
export function iniciarRecorrido(pasos: PasoDelRecorrido[], almacen: Almacen | null = almacenDeSesion()): EstadoDelRecorrido | null {
  if (pasos.length === 0 || !pasos.every(esPaso)) return null
  const estado = { pasos, indice: 0 }
  guardar(almacen, estado)
  avisar()
  return estado
}

/** Pasa al paso siguiente; si era el último, termina. Devuelve el estado nuevo (o null). */
export function avanzarRecorrido(almacen: Almacen | null = almacenDeSesion()): EstadoDelRecorrido | null {
  const actual = leerRecorrido(almacen)
  const siguiente = actual && actual.indice + 1 < actual.pasos.length ? { ...actual, indice: actual.indice + 1 } : null
  guardar(almacen, siguiente)
  avisar()
  return siguiente
}

/** Cierra el recorrido sin terminarlo. */
export function cerrarRecorrido(almacen: Almacen | null = almacenDeSesion()) {
  guardar(almacen, null)
  avisar()
}

/**
 * ¿La pantalla actual es la de `ruta`? El camino tiene que ser el mismo y la
 * URL, tener todos los parámetros de la ruta con el mismo valor.
 */
export function estaEnLaRuta(ruta: string, camino: string | null, parametros: { get(nombre: string): string | null } | null): boolean {
  const [caminoDeLaRuta, consulta = ''] = ruta.split('?')
  const sinBarra = (texto: string) => (texto.length > 1 ? texto.replace(/\/+$/, '') : texto)
  if (camino === null || sinBarra(caminoDeLaRuta) !== sinBarra(camino)) return false
  for (const [nombre, valor] of new URLSearchParams(consulta)) {
    if (parametros?.get(nombre) !== valor) return false
  }
  return true
}

/** El paso que hay que mostrar en esta pantalla, o null si el recorrido espera en otra. */
export function pasoParaMostrar(
  estado: EstadoDelRecorrido | null,
  camino: string | null,
  parametros: { get(nombre: string): string | null } | null,
): PasoDelRecorrido | null {
  const paso = estado?.pasos[estado.indice] ?? null
  return paso && estaEnLaRuta(paso.ruta, camino, parametros) ? paso : null
}

/**
 * Entre varios elementos con el mismo `data-recorrido` (una lista, o una tabla
 * y unas tarjetas de las que una está oculta), el primero que se ve. -1 si
 * ninguno se ve.
 */
export function elegirObjetivo(candidatos: readonly { visible: boolean }[]): number {
  return candidatos.findIndex((candidato) => candidato.visible)
}

/** El valor de `data-recorrido` escapado para usarlo dentro de un selector de atributo. */
export function selectorDelObjetivo(objetivo: string): string {
  return `[data-recorrido="${objetivo.replace(/["\\]/g, '\\$&')}"]`
}
