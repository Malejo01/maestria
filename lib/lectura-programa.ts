/**
 * Cómo se lee un programa que sube el docente (I1, 16/11/2026).
 *
 * Hasta acá, una foto pasaba por `tesseract.js` —que en producción se quedó
 * colgado hasta el 504 de los 300 s— y un PDF escaneado devolvía cero
 * caracteres y un "no pudimos leer". Son justo los dos formatos que más usa un
 * docente que no se lleva bien con la tecnología, y la pantalla de subida le
 * ofrece uno de ellos.
 *
 * Ahora hay dos caminos, y esto decide cuál:
 *   - `texto`: Word, o un PDF con capa de texto. Se extrae el texto y se le
 *     manda al modelo, como siempre.
 *   - `archivo`: una imagen, o un PDF que no trae texto (escaneo). El archivo
 *     entero va al modelo, que lo lee y lo estructura en la misma llamada.
 *
 * Puro: no lee el archivo ni llama al modelo.
 */

export const MIME_PDF = 'application/pdf'
export const MIME_IMAGENES = ['image/jpeg', 'image/png', 'image/webp'] as const

/** Menos que esto en todo el PDF, y es un escaneo (con algún sello o número de página suelto). */
export const MINIMO_DE_TEXTO = 200
/** Menos que esto por página, también: un escaneo con una carátula tipeada no es un PDF digital. */
export const MINIMO_POR_PAGINA = 40

/**
 * BK1: pdf-parse agrega «-- 1 of 6 --» entre páginas. Un escaneo de 6 páginas
 * «tenía texto» (92 caracteres de marcas) y pasaba el umbral de la ruta del alumno.
 * El texto que cuenta es el que queda sin esas marcas.
 */
export function quitarMarcasDePagina(texto: string): string {
  return texto.replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gim, '').replace(/\n{3,}/g, '\n\n').trim()
}

/** Cuánto se espera al modelo. La ruta tiene `maxDuration = 90`: nunca más los 300 s. */
export const TIEMPO_MAXIMO_DEL_MODELO_MS = 60_000

/**
 * LS240b · Cuánto puede durar TODO el pedido de leer un programa. La ruta tiene `maxDuration = 90`: pasado eso la plataforma
 * la corta sin dejar cerrar la fila de uso. Con este plazo, lo que ya no entra (la división de párrafos por IA) se saltea
 * y la respuesta sale a tiempo.
 */
export const PLAZO_TOTAL_DE_LA_LECTURA_MS = 80_000
/** Con menos que esto por delante no se abre otra llamada a la IA para dividir un párrafo. */
export const MINIMO_PARA_DIVIDIR_MS = 5_000
/** Cada cuánto el servidor manda un latido mientras espera al modelo (menos que `ESPERA_SIN_NOVEDADES_MS` del cliente). */
export const INTERVALO_DEL_LATIDO_MS = 10_000

export type ComoLeer = 'texto' | 'archivo'

export const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
export const MIME_DOC = 'application/msword'

/**
 * El MIME de verdad de un programa, mirando también la extensión (los navegadores mandan cualquier cosa).
 * Una sola función para todas las rutas que leen programas. Si nada coincide, devuelve el tipo que vino.
 */
export function normalizarMimeDePrograma(nombre: string, tipo: string): string {
  const n = nombre.toLowerCase()
  if (n.endsWith('.doc') || tipo === MIME_DOC) return MIME_DOC
  if (n.endsWith('.png') || tipo === 'image/png') return 'image/png'
  if (n.endsWith('.jpg') || n.endsWith('.jpeg') || tipo === 'image/jpeg') return 'image/jpeg'
  if (n.endsWith('.webp') || tipo === 'image/webp') return 'image/webp'
  if (n.endsWith('.docx')) return MIME_DOCX
  if (n.endsWith('.pdf')) return MIME_PDF
  return tipo
}

/** Los primeros bytes que tiene que traer cada tipo (la cabecera del formato). */
const CABECERAS: Record<string, number[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  [MIME_PDF]: [0x25, 0x50, 0x44, 0x46], // %PDF
  [MIME_DOCX]: [0x50, 0x4b, 0x03, 0x04], // zip: PK\x03\x04
  [MIME_DOC]: [0xd0, 0xcf, 0x11, 0xe0], // OLE
}

/**
 * BK1: ¿los primeros bytes del archivo son los del tipo que dice ser? Un `.png` que es otra cosa no gasta IA.
 * WEBP es «RIFF....WEBP». Un tipo que no conocemos devuelve true: ese lo rechaza quien valida el tipo.
 */
export function cabeceraCoincideConElTipo(mimeType: string, bytes: Uint8Array): boolean {
  if (mimeType === 'image/webp') {
    const en = (desde: number, texto: string) => [...texto].every((c, i) => bytes[desde + i] === c.charCodeAt(0))
    return bytes.length >= 12 && en(0, 'RIFF') && en(8, 'WEBP')
  }
  const esperada = CABECERAS[mimeType]
  if (!esperada) return true
  return bytes.length >= esperada.length && esperada.every((b, i) => bytes[i] === b)
}

/** Cuántos bytes hace falta mirar para `cabeceraCoincideConElTipo`. */
export const BYTES_DE_CABECERA = 12

/** LS286 · Lo más que puede ocupar un .docx descomprimido (un Word de 5 MB con fotos ronda los 10 a 30 MB). */
export const ZIP_MAXIMO_DESCOMPRIMIDO_BYTES = 100 * 1024 * 1024
/** Y cuántas partes: un docx real tiene decenas; una bomba suele tener miles. */
export const ZIP_MAXIMO_DE_ENTRADAS = 5_000

export type EntradaDeZip = { metodo: number; comprimido: number; local: number }
type Rechazo = { ok: false; motivo: string }

/**
 * LS286 y EQC10.5 · El directorio central de un zip, recorrido como lo recorre JSZip (la que usa mammoth): desde donde dice el
 * final y mientras siga la firma, sin fiarse de la cantidad declarada. Si la cantidad no coincide, hay bytes antepuestos o el
 * zip es zip64 (un .docx de 5 MB no lo necesita), se rechaza. Sin descomprimir nada.
 */
export function recorrerZip(bytes: Uint8Array): { ok: true; entradas: EntradaDeZip[] } | Rechazo {
  const no = (motivo: string): Rechazo => ({ ok: false, motivo })
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // El último fin de directorio central de TODO el archivo, como JSZip (no solo el de los últimos 64 KB).
  let fin = -1
  for (let i = bytes.length - 4; i >= 0; i--) {
    if (vista.getUint32(i, true) === 0x06054b50) {
      fin = i
      break
    }
  }
  if (fin < 0 || fin > bytes.length - 22) return no('sin directorio central')
  if ([4, 6, 8, 10].some((d) => vista.getUint16(fin + d, true) === 0xffff) || [12, 16].some((d) => vista.getUint32(fin + d, true) === 0xffffffff)) return no('zip64')
  const declaradas = vista.getUint16(fin + 10, true)
  const tamanoCentral = vista.getUint32(fin + 12, true)
  let posicion = vista.getUint32(fin + 16, true)
  if (declaradas > ZIP_MAXIMO_DE_ENTRADAS) return no('demasiadas entradas')
  if (posicion + tamanoCentral !== fin) return no('bytes antepuestos o directorio central fuera de rango')
  const entradas: EntradaDeZip[] = []
  let total = 0
  while (posicion + 4 <= bytes.length && vista.getUint32(posicion, true) === 0x02014b50) {
    if (posicion + 46 > bytes.length) return no('entrada ilegible')
    if (entradas.length >= ZIP_MAXIMO_DE_ENTRADAS) return no('demasiadas entradas')
    const comprimido = vista.getUint32(posicion + 20, true)
    const local = vista.getUint32(posicion + 42, true)
    if (comprimido === 0xffffffff || local === 0xffffffff) return no('zip64')
    total += vista.getUint32(posicion + 24, true)
    if (total > ZIP_MAXIMO_DESCOMPRIMIDO_BYTES) return no('descomprimido demasiado grande')
    entradas.push({ metodo: vista.getUint16(posicion + 10, true), comprimido, local })
    posicion += 46 + vista.getUint16(posicion + 28, true) + vista.getUint16(posicion + 30, true) + vista.getUint16(posicion + 32, true)
  }
  if (entradas.length !== declaradas) return no('la cantidad de entradas no coincide')
  return { ok: true, entradas }
}

/**
 * LS286 · Antes de abrir un .docx: ¿lo que DICE el zip que ocupa descomprimido es razonable? Lo que miente sobre eso se mide
 * descomprimiendo, en el servidor (`revisarZipDescomprimiendo`).
 */
export function revisarZip(bytes: Uint8Array): { ok: true } | Rechazo {
  const zip = recorrerZip(bytes)
  return zip.ok ? { ok: true } : zip
}

const FIRMA_OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
/** Los flujos que abre word-extractor. */
const FLUJOS_DE_WORD = ['WordDocument', '0Table', '1Table']

/**
 * EQC10.5 · Antes de abrir un .doc (un contenedor OLE) con word-extractor: sigue las mismas cadenas de sectores que va a
 * seguir él (MSAT, tablas de sectores, directorio y sus tres flujos) y rechaza un ciclo o un índice fuera del archivo. Con un
 * ciclo, la librería pide memoria sin fin y se lleva puesto el proceso. Lineal y sin recursión.
 */
export function revisarOle(bytes: Uint8Array): { ok: true } | Rechazo {
  const no = (motivo: string): Rechazo => ({ ok: false, motivo })
  if (bytes.length < 512 || !FIRMA_OLE.every((b, i) => bytes[i] === b)) return no('no es un documento OLE')
  // Lo que cae más allá del final se lee como ceros, igual que la librería.
  const entero = (o: number) => (bytes[o] ?? 0) | ((bytes[o + 1] ?? 0) << 8) | ((bytes[o + 2] ?? 0) << 16) | ((bytes[o + 3] ?? 0) << 24)
  const corto = (o: number) => (bytes[o] ?? 0) | ((bytes[o + 1] ?? 0) << 8)

  const potencia = corto(30)
  if ((potencia !== 9 && potencia !== 12) || corto(32) !== 6) return no('tamaño de sector desconocido')
  const tamano = 1 << potencia
  const sectores = Math.ceil((bytes.length - tamano) / tamano)
  const desde = (id: number) => (id + 1) * tamano
  const existe = (id: number) => id >= 0 && id < sectores
  const porSector = tamano / 4

  const deSat = entero(44)
  const deMsat = entero(72)
  if (deSat < 0 || deSat > sectores || deMsat < 0 || deMsat > sectores) return no('tabla de sectores más grande que el archivo')
  const msat: number[] = []
  for (let i = 0; i < Math.min(deSat, 109); i++) msat.push(entero(76 + i * 4))
  if (deSat > 109 && deMsat > 0) {
    let sector = entero(68)
    for (let n = 0; n < deMsat; n++) {
      if (!existe(sector)) return no('índice fuera del archivo')
      for (let o = 0; o < tamano - 4 && msat.length < deSat; o += 4) msat.push(entero(desde(sector) + o))
      sector = entero(desde(sector) + tamano - 4)
    }
  }
  if (msat.length !== deSat || !msat.every(existe)) return no('índice fuera del archivo')

  type Tabla = (id: number) => number | undefined
  const tablaDe = (deSectores: readonly number[]): Tabla => (id) => {
    const sector = deSectores[Math.floor(id / porSector)]
    return sector === undefined ? undefined : entero(desde(sector) + (id % porSector) * 4)
  }
  /** La cadena que arma la librería (corta en un negativo, fuera de la tabla o en un sector que se apunta a sí mismo), o null si no sirve. */
  const cadena = (inicio: number, tabla: Tabla, limite: number): number[] | null => {
    const vistos = new Uint8Array(limite)
    const ids: number[] = []
    let id: number | undefined = inicio
    while (id !== undefined && id > -1) {
      if (id >= limite || vistos[id]) return null
      vistos[id] = 1
      ids.push(id)
      const siguiente: number | undefined = tabla(id)
      if (siguiente === id) break
      id = siguiente
    }
    return ids
  }
  const mala = 'cadena de sectores con un ciclo o fuera del archivo'

  const sat = tablaDe(msat)
  const deSsat = cadena(entero(60), sat, sectores)
  const directorio = cadena(entero(48), sat, sectores)
  if (!deSsat || !directorio) return no(mala)

  const porDirectorio = tamano / 128
  const cuantas = directorio.length * porDirectorio
  const entrada = (n: number) => desde(directorio[Math.floor(n / porDirectorio)]) + (n % porDirectorio) * 128
  const tipo = (n: number) => bytes[entrada(n) + 66] ?? 0
  let raiz = 0
  while (raiz < cuantas && tipo(raiz) !== 5) raiz++
  if (raiz === cuantas) return no('sin raíz')
  const cadenaRaiz = cadena(entero(entrada(raiz) + 116), sat, sectores)
  if (!cadenaRaiz) return no(mala)

  // El árbol del directorio: cada entrada se visita una sola vez (si no, recorrerlo puede no terminar nunca).
  const vistas = new Uint8Array(cuantas)
  vistas[raiz] = 1
  const pendientes: number[] = []
  const hijo = entero(entrada(raiz) + 76)
  if (hijo > -1) pendientes.push(hijo)
  const flujos: number[] = []
  while (pendientes.length > 0) {
    const n = pendientes.pop() as number
    if (n < 0 || n >= cuantas || vistas[n]) return no('árbol del directorio roto')
    vistas[n] = 1
    const o = entrada(n)
    for (const lado of [entero(o + 68), entero(o + 72)]) if (lado !== -1) pendientes.push(lado)
    if (tipo(n) === 1 && entero(o + 76) > -1) pendientes.push(entero(o + 76))
    const letras = Math.max(0, Math.min(32, Math.floor(corto(o + 64) / 2) - 1))
    const nombre = String.fromCharCode(...Array.from({ length: letras }, (_, i) => corto(o + i * 2)))
    if (tipo(n) === 2 && FLUJOS_DE_WORD.includes(nombre)) flujos.push(o)
  }

  const ssat = tablaDe(deSsat)
  for (const o of flujos) {
    const chico = entero(o + 120) < entero(56)
    const ids = chico ? cadena(entero(o + 116), ssat, (cadenaRaiz.length * tamano) / 64) : cadena(entero(o + 116), sat, sectores)
    if (!ids) return no(mala)
  }
  return { ok: true }
}

/** Una foto de iPhone (HEIC/HEIF): el modelo no la lee. */
export function esFotoDeIphone(nombre: string, tipo: string): boolean {
  return /\.(heic|heif)$/i.test(nombre) || /^image\/hei[cf]/i.test(tipo)
}

export function esImagen(mimeType: string): boolean {
  return (MIME_IMAGENES as readonly string[]).includes(mimeType)
}

/** Si el modelo puede recibir este archivo tal cual (imagen o PDF). Un Word, no. */
export function elModeloLoLee(mimeType: string): boolean {
  return mimeType === MIME_PDF || esImagen(mimeType)
}

export function comoLeerPrograma({
  mimeType,
  texto,
  paginas,
}: {
  mimeType: string
  /** El texto que se pudo extraer; vacío para una imagen o si el parser falló. */
  texto: string
  /** Páginas del PDF, o 0 si no se sabe. */
  paginas: number
}): ComoLeer {
  if (esImagen(mimeType)) return 'archivo'
  if (mimeType !== MIME_PDF) return 'texto'
  const largo = texto.trim().length
  if (largo < MINIMO_DE_TEXTO) return 'archivo'
  if (paginas > 0 && largo / paginas < MINIMO_POR_PAGINA) return 'archivo'
  return 'texto'
}

/** Si el error es que se acabó el tiempo de espera del modelo (AbortSignal.timeout). */
export function esTiempoAgotado(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const nombre = (error as { name?: unknown }).name
  if (nombre === 'TimeoutError' || nombre === 'AbortError') return true
  const causa = (error as { cause?: unknown }).cause
  return causa !== undefined && causa !== error && esTiempoAgotado(causa)
}

/** Lo que ve el docente cuando el archivo no se pudo leer (I4 lo acompaña con los otros caminos). */
export const NO_SE_PUDO_LEER =
  'No pudimos leer este archivo. Podés probar con el Word o el PDF original, o armar el temario de otra forma.'

// ─── I4: cuando algo falla, qué pasó y qué puede hacer ───────────────────────

/** El tope de la subida: 5 MB. */
export const PESO_MAXIMO_BYTES = 5 * 1024 * 1024

/** Sin un evento nuevo del servidor en este tiempo, el cliente no espera más. */
export const ESPERA_SIN_NOVEDADES_MS = 45_000

/** CA1 · Pasado este tiempo leyendo, el aviso dice «Ya casi». */
export const ESPERA_PARA_YA_CASI_MS = 5_000

/** "Tu archivo pesa 7,2 MB y el máximo es 5 MB…": con el peso de verdad, y qué hacer. */
export function mensajeDePesoExcedido(bytes: number): string {
  const mb = (bytes / (1024 * 1024)).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return `Tu archivo pesa ${mb} MB y el máximo es 5 MB. Si es un escaneo, sacale una foto sólo a la página de los contenidos.`
}

/**
 * BK1: lo que ofrece el selector de archivos al subir el programa de una materia
 * (el alumno, el selector de currículum y «Me preparo solo»): PDF, Word o una foto.
 */
export const ACEPTA_PROGRAMA =
  '.pdf,.docx,.doc,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,image/jpeg,image/png,image/webp'

/** El aviso de peso antes de subir, o null si el archivo entra en el tope de 5 MB. */
export function avisoDePesoDelPrograma(bytes: number): string | null {
  return bytes > PESO_MAXIMO_BYTES ? mensajeDePesoExcedido(bytes) : null
}
