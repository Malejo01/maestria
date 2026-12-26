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
   * AT5 · El paso de «Tus primeros pasos» que, al completarse, hace innecesario este globo: si ya está
   * hecho no se muestra, y al completarse se cierra el recorrido.
   */
  completaCon?: string
  /**
   * AT4 · Al tocar «Siguiente», el globo toca el botón señalado (si todavía no está abierto) para que el
   * paso que sigue encuentre lo que muestra. Sólo para botones de lectura con `aria-expanded` (abren o
   * cierran algo, no cambian datos): si ya está abierto no se toca.
   */
  tocarAlSeguir?: boolean
  /** La demo guiada (AN2/AT4) marca sus pasos: el aviso del ejemplo sabe así que hay una demo a medias. */
  demo?: boolean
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

/**
 * LS66 · Con mala señal la lista que tiene el botón todavía no llegó, y el aviso «No vemos ese botón» sale de más.
 * Si en pantalla hay una carga en curso (`aria-busy="true"`), la espera sigue; pero con tope de {@link TOPE_DE_ESPERAS}
 * veces la espera normal, para que un indicador trabado no deje el globo esperando para siempre.
 */
export const TOPE_DE_ESPERAS = 3

export function debeSeguirEsperando(transcurridoMs: number, hayCargaEnCurso: boolean, esperaMs: number): boolean {
  return hayCargaEnCurso && transcurridoMs < esperaMs * TOPE_DE_ESPERAS
}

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
    (paso.completaCon === undefined || typeof paso.completaCon === 'string') &&
    (paso.tocarAlSeguir === undefined || typeof paso.tocarAlSeguir === 'boolean') &&
    (paso.demo === undefined || typeof paso.demo === 'boolean') &&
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

/**
 * El paso que hay que mostrar en esta pantalla, o null si el recorrido espera en otra o si el paso
 * ya está hecho (AT5: `pasosHechos` son los de «Tus primeros pasos» completos).
 */
export function pasoParaMostrar(
  estado: EstadoDelRecorrido | null,
  camino: string | null,
  parametros: { get(nombre: string): string | null } | null,
  pasosHechos: readonly string[] = [],
): PasoDelRecorrido | null {
  const paso = estado?.pasos[estado.indice] ?? null
  if (paso?.completaCon && pasosHechos.includes(paso.completaCon)) return null
  return paso && estaEnLaRuta(paso.ruta, camino, parametros) ? paso : null
}

/* AT5 · Los pasos de «Tus primeros pasos» que ya están hechos (los declara esa lista; el globo los lee). */
let pasosHechosAhora: readonly string[] = []

export function pasosHechosDelRecorrido(): readonly string[] {
  return pasosHechosAhora
}

/**
 * La lista de primeros pasos avisa cuáles están hechos. Si el recorrido en curso señala uno de ellos
 * (el docente tocó «Mostrame dónde», lo hizo y volvió), se cierra: el globo no vuelve a aparecer.
 */
export function declararPasosHechos(hechos: readonly string[], almacen: Almacen | null = almacenDeSesion()) {
  const cambio = hechos.length !== pasosHechosAhora.length || hechos.some((h, i) => h !== pasosHechosAhora[i])
  pasosHechosAhora = [...hechos]
  const actual = leerRecorrido(almacen)
  const paso = actual?.pasos[actual.indice]
  if (paso?.completaCon && hechos.includes(paso.completaCon)) cerrarRecorrido(almacen)
  else if (cambio) avisar()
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

/**
 * EQB35.1 · La pantalla ya leyó sus datos y sabe que no hay nada que señalar: marca el lugar con
 * `data-recorrido-vacio="<objetivo>"` y el globo dice qué falta sin esperar {@link SEGUNDOS_DE_ESPERA}.
 */
export function selectorDelVacio(objetivo: string): string {
  return selectorDelObjetivo(objetivo).replace('data-recorrido', 'data-recorrido-vacio')
}

/* ───────────────────────── AT4 · Dónde va el globo ───────────────────────── */

export interface CajaDelObjetivo {
  top: number
  left: number
  width: number
  height: number
}

export type LadoDelGlobo = 'abajo' | 'arriba' | 'derecha' | 'izquierda' | 'desplazar' | 'sobre'

export interface PosicionDelGlobo {
  lado: LadoDelGlobo
  /** Posición `fixed` del globo, en píxeles de la ventana. */
  top: number
  left: number
  ancho: number
  /** Alto máximo del globo (con más contenido, se desplaza adentro). */
  altoMaximo: number
  /**
   * Cuántos píxeles hay que bajar la página para que el globo entre sin tapar el objetivo
   * (0 si ya entra). Con `lado: 'desplazar'` el globo espera pegado al borde hasta que la página se mueva.
   */
  desplazar: number
  /** Ni moviendo la página entra sin tapar (un objetivo más alto que la pantalla): el globo queda abajo, sobre su parte de abajo. */
  tapa: boolean
}

export interface MedidasDelGlobo {
  ventana: { ancho: number; alto: number }
  /** Lo que el globo ocupa de verdad (alto real, ya dibujado). */
  globo: { ancho: number; alto: number }
  margen: number
  /** Lo que ocupa el encabezado fijo de arriba: el globo no sube por debajo de él. */
  barra: number
}

/**
 * AT4 · Dónde poner el globo para que NUNCA tape el objetivo que señala.
 *
 * Prueba primero el lado que más lugar suele tener (arriba si el objetivo está en la mitad de abajo de la
 * pantalla, abajo si no), después el otro, después los costados. Si no entra en ninguno, pide bajar o subir
 * la página lo justo (`desplazar`); sólo si el objetivo es más alto que la pantalla, el globo queda sobre su
 * parte de abajo (`tapa`), con el comienzo a la vista. Usa el alto real del globo, no un tope fijo.
 */
export function posicionDelGlobo(caja: CajaDelObjetivo, medidas: MedidasDelGlobo): PosicionDelGlobo {
  const p = posicionSinAcotar(caja, medidas)
  // Con el objetivo fuera de la pantalla, el globo igual queda dentro de ella.
  const minimo = medidas.barra + medidas.margen
  const alto = Math.min(medidas.globo.alto, p.altoMaximo)
  const maximo = Math.max(minimo, medidas.ventana.alto - medidas.margen - alto)
  return { ...p, top: Math.max(minimo, Math.min(p.top, maximo)) }
}

function posicionSinAcotar(caja: CajaDelObjetivo, medidas: MedidasDelGlobo): PosicionDelGlobo {
  const { ventana, margen, barra } = medidas
  const ancho = Math.min(medidas.globo.ancho, ventana.ancho - margen * 2)
  const altoMaximo = Math.max(120, ventana.alto - barra - margen * 2)
  const alto = Math.min(medidas.globo.alto, altoMaximo)
  const izquierdaAlineada = Math.max(margen, Math.min(caja.left, ventana.ancho - ancho - margen))
  const base = { ancho, altoMaximo, desplazar: 0, tapa: false }

  const bordeInferior = caja.top + caja.height
  const topAbajo = bordeInferior + margen
  const topArriba = caja.top - margen - alto
  const entraAbajo = topAbajo + alto <= ventana.alto - margen
  const entraArriba = topArriba >= barra + margen

  const centro = caja.top + caja.height / 2
  const primero: 'abajo' | 'arriba' = centro > ventana.alto / 2 ? 'arriba' : 'abajo'
  const orden = primero === 'arriba' ? (['arriba', 'abajo'] as const) : (['abajo', 'arriba'] as const)
  for (const lado of orden) {
    if (lado === 'abajo' && entraAbajo) return { ...base, lado, top: topAbajo, left: izquierdaAlineada }
    if (lado === 'arriba' && entraArriba) return { ...base, lado, top: topArriba, left: izquierdaAlineada }
  }

  // Al costado, a la altura del objetivo (o lo más cerca que entre).
  const topLateral = Math.max(barra + margen, Math.min(caja.top, ventana.alto - margen - alto))
  const derecha = caja.left + caja.width + margen
  if (derecha + ancho <= ventana.ancho - margen) return { ...base, lado: 'derecha', top: topLateral, left: derecha }
  const izquierda = caja.left - margen - ancho
  if (izquierda >= margen) return { ...base, lado: 'izquierda', top: topLateral, left: izquierda }

  // Con la página movida: el objetivo sube (o baja) lo justo para que el globo entre del otro lado.
  const lugarAbajo = ventana.alto - margen - topAbajo
  const lugarArriba = caja.top - margen - barra - margen
  const topDeEspera = ventana.alto - margen - alto
  const bajar = Math.max(0, alto - lugarAbajo)
  const margenParaSubir = Math.max(0, caja.top - (barra + margen))
  if (bajar > 0 && bajar <= margenParaSubir) {
    return { ...base, lado: 'desplazar', top: topDeEspera, left: izquierdaAlineada, desplazar: bajar }
  }
  const subir = Math.max(0, alto - lugarArriba)
  const margenParaBajar = Math.max(0, ventana.alto - margen - bordeInferior)
  if (subir > 0 && subir <= margenParaBajar) {
    return { ...base, lado: 'desplazar', top: barra + margen, left: izquierdaAlineada, desplazar: -subir }
  }
  // Más alto que la pantalla: se lleva su comienzo a la vista y el globo se apoya abajo, sobre lo que ya se pasó.
  return { ...base, lado: 'sobre', top: topDeEspera, left: izquierdaAlineada, desplazar: caja.top - (barra + margen), tapa: true }
}
