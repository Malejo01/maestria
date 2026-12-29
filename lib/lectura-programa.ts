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

import { LECTURA_DE_PROGRAMA } from '@/lib/textos'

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
/**
 * EQC10.7 · Lo que puede pedir el XML de un .docx (las imágenes no cuentan: no se leen). La medida que importa es la de un PDF
 * convertido a Word, con una corrida por palabra y tablas:
 *   - 60 páginas: 9,5 MB, 530.000 etiquetas, peso 2,4 millones, 790 MB de memoria;
 *   - 100 páginas: 16 MB, 880.000 etiquetas, peso 4 millones, 1,1 GB.
 * El «peso» suma 3 por etiqueta y 1 por cada palabra que puede ser un atributo. El peor XML que entra en estos topes se lee
 * con menos de 2 GB.
 */
export const ZIP_MAXIMO_DE_XML_BYTES = 24 * 1024 * 1024
export const ZIP_MAXIMO_DE_ETIQUETAS = 900_000
export const ZIP_MAXIMO_DE_PESO = 4_500_000

export type EntradaDeZip = { nombre: Uint8Array; metodo: number; comprimido: number; local: number }
type Rechazo = { ok: false; motivo: string }

/**
 * LS286 y EQC10.5 · El directorio central de un zip, recorrido como lo recorre JSZip (la que usa mammoth): desde donde dice el
 * final y mientras siga la firma, sin fiarse de la cantidad declarada. Si la cantidad no coincide, hay bytes antepuestos o el
 * zip es zip64 (un .docx de 5 MB no lo necesita), se rechaza. También los nombres repetidos o que no son los que va a usar
 * JSZip. Sin descomprimir nada.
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
  const nombres = new Set<string>()
  let total = 0
  while (posicion + 4 <= bytes.length && vista.getUint32(posicion, true) === 0x02014b50) {
    if (posicion + 46 > bytes.length) return no('entrada ilegible')
    if (entradas.length >= ZIP_MAXIMO_DE_ENTRADAS) return no('demasiadas entradas')
    const comprimido = vista.getUint32(posicion + 20, true)
    const local = vista.getUint32(posicion + 42, true)
    if (comprimido === 0xffffffff || local === 0xffffffff) return no('zip64')
    total += vista.getUint32(posicion + 24, true)
    if (total > ZIP_MAXIMO_DESCOMPRIMIDO_BYTES) return no('descomprimido demasiado grande')
    const largoDelNombre = vista.getUint16(posicion + 28, true)
    const largoDelExtra = vista.getUint16(posicion + 30, true)
    const inicioDelNombre = posicion + 46
    const nombre = bytes.subarray(inicioDelNombre, inicioDelNombre + largoDelNombre)
    const texto = String.fromCharCode(...nombre)
    // Un nombre con «.», «..» o barras de más, JSZip lo cambia: podría terminar siendo el de otra entrada.
    if (texto && texto.split('/').some((parte, i, partes) => parte === '.' || parte === '..' || (parte === '' && i < partes.length - 1))) return no('nombre de entrada raro')
    if (texto && nombres.has(texto)) return no('nombre de entrada repetido')
    nombres.add(texto)
    // El campo «nombre Unicode» reemplaza al nombre: se admite solo si dice lo mismo.
    const finDelExtra = Math.min(inicioDelNombre + largoDelNombre + largoDelExtra, bytes.length)
    for (let o = inicioDelNombre + largoDelNombre; o + 4 <= finDelExtra; o += 4 + vista.getUint16(o + 2, true)) {
      if (vista.getUint16(o, true) !== 0x7075) continue
      if (String.fromCharCode(...bytes.subarray(o + 9, o + 4 + vista.getUint16(o + 2, true))) !== texto) return no('dos nombres para una entrada')
    }
    entradas.push({ nombre, metodo: vista.getUint16(posicion + 10, true), comprimido, local })
    posicion += 46 + largoDelNombre + largoDelExtra + vista.getUint16(posicion + 32, true)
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

/** EQC14.5 · Páginas que se leen como mucho: el doble de un diseño curricular largo (300). */
export const PDF_MAXIMO_DE_PAGINAS = 600

/**
 * EQC14.5 · Un PDF que pasa los topes de lectura (lib/pdf-texto). No se lee ninguna parte: quien llama responde con
 * `mensajeDePdfGrande` y NO se lo manda entero al modelo, como sí hace con un PDF que el lector no puede abrir.
 */
export class PdfDemasiadoGrande extends Error {
  constructor(
    readonly motivo: 'paginas' | 'tiempo' | 'contenido',
    readonly paginas = 0,
  ) {
    super(`PDF demasiado grande: ${motivo}`)
    this.name = 'PdfDemasiadoGrande'
  }
}

/** Qué decirle a quien subió el archivo, o null si el error es de otra cosa. `comoSeguir`: lo que su pantalla permite hacer. */
export function mensajeDePdfGrande(error: unknown, comoSeguir: string = LECTURA_DE_PROGRAMA.seguirPegando): string | null {
  if (!(error instanceof PdfDemasiadoGrande)) return null
  return error.motivo === 'paginas'
    ? LECTURA_DE_PROGRAMA.pdfConDemasiadasPaginas(error.paginas, PDF_MAXIMO_DE_PAGINAS, comoSeguir)
    : LECTURA_DE_PROGRAMA.pdfDemasiadoPesado(comoSeguir)
}

// ─── I4: cuando algo falla, qué pasó y qué puede hacer ───────────────────────

/** El tope de la subida: 5 MB. */
export const PESO_MAXIMO_BYTES = 5 * 1024 * 1024

/** Sin un evento nuevo del servidor en este tiempo, el cliente no espera más. */
export const ESPERA_SIN_NOVEDADES_MS = 45_000
/** EQE3 · Hasta la primera novedad entran la subida y la lectura del archivo (hasta 20 s en un PDF), que va antes de abrir el cupo. */
export const ESPERA_DE_LA_PRIMERA_NOVEDAD_MS = ESPERA_SIN_NOVEDADES_MS + 20_000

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
