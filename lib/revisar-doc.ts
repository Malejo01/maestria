/**
 * EQC10.5 y EQC10.7 · La revisión de un .doc antes de dárselo a word-extractor: el contenedor OLE y, con
 * `lib/revisar-doc-tablas.ts`, las tablas de Word que lleva adentro. Puro; solo lo usa el servidor.
 */
import { revisarTablasDeWord, TOPES_DE_WORD, type TopesDeWord } from '@/lib/revisar-doc-tablas'

export { TOPES_DE_WORD }

type Rechazo = { ok: false; motivo: string }

const FIRMA_OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

/**
 * EQC10.5 · Antes de abrir un .doc (un contenedor OLE) con word-extractor: sigue las mismas cadenas de sectores que va a
 * seguir él (MSAT, tablas de sectores, directorio y los dos flujos que abre) y rechaza un ciclo o un índice fuera del archivo.
 * Acota lo que ella sigue sin tope. Lineal y sin recursión.
 */
export function revisarOle(bytes: Uint8Array, topes: TopesDeWord = TOPES_DE_WORD): { ok: true } | Rechazo {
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
  const hijoDe = (n: number) => entero(entrada(n) + 76)
  const lados = (n: number) => [entero(entrada(n) + 68), entero(entrada(n) + 72)]
  const pendientes: number[] = []
  if (hijoDe(raiz) > -1) pendientes.push(hijoDe(raiz))
  while (pendientes.length > 0) {
    const n = pendientes.pop() as number
    if (n < 0 || n >= cuantas || vistas[n]) return no('árbol del directorio roto')
    vistas[n] = 1
    for (const lado of lados(n)) if (lado !== -1) pendientes.push(lado)
    if (tipo(n) === 1 && hijoDe(n) > -1) pendientes.push(hijoDe(n))
  }

  // La librería abre solo dos flujos de la raíz (los de los objetos incrustados no): de cada nombre, el último en su orden.
  const nombreDe = (n: number) => {
    const o = entrada(n)
    const letras = Math.max(0, Math.min(32, Math.floor(corto(o + 64) / 2) - 1))
    return String.fromCharCode(...Array.from({ length: letras }, (_, i) => corto(o + i * 2)))
  }
  const deLaRaiz = new Map<string, number>()
  const porVer: { n: number; anotar: boolean }[] = hijoDe(raiz) > -1 ? [{ n: hijoDe(raiz), anotar: false }, { n: hijoDe(raiz), anotar: true }] : []
  while (porVer.length > 0) {
    const { n, anotar } = porVer.pop() as { n: number; anotar: boolean }
    if (anotar) {
      if (tipo(n) === 2) deLaRaiz.set(nombreDe(n), n)
      continue
    }
    const [izquierda, derecha] = lados(n)
    for (const lado of [derecha, izquierda]) if (lado !== -1) porVer.push({ n: lado, anotar: false }, { n: lado, anotar: true })
  }

  const ssat = tablaDe(deSsat)
  /** El contenido de un flujo, como lo arma la librería; null si su cadena no sirve. */
  const leerFlujo = (nombre: string): Uint8Array | null => {
    const n = deLaRaiz.get(nombre)
    if (n === undefined) return new Uint8Array(0)
    const o = entrada(n)
    const medida = entero(o + 120)
    const chico = medida < entero(56)
    const paso = chico ? 64 : tamano
    const ids = chico ? cadena(entero(o + 116), ssat, (cadenaRaiz.length * tamano) / 64) : cadena(entero(o + 116), sat, sectores)
    if (!ids || medida < 0) return null
    const flujo = new Uint8Array(Math.min(medida, ids.length * paso))
    const porSectorGrande = tamano / 64
    for (let i = 0; i * paso < flujo.length; i++) {
      const id = ids[i]
      const donde = chico ? desde(cadenaRaiz[Math.floor(id / porSectorGrande)]) + (id % porSectorGrande) * 64 : desde(id)
      flujo.set(bytes.subarray(donde, donde + Math.min(paso, flujo.length - i * paso)), i * paso)
    }
    return flujo
  }

  const word = leerFlujo('WordDocument')
  if (!word) return no(mala)
  const marcas = word.length > 11 ? word[10] | (word[11] << 8) : 0
  const tabla = leerFlujo(marcas & 0x0200 ? '1Table' : '0Table')
  if (!tabla) return no(mala)
  return revisarTablasDeWord(word, tabla, topes)
}
