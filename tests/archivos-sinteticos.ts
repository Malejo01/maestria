/**
 * EQC10.5 · Archivos .doc (OLE) y .docx (zip) mínimos, hechos a mano, para probar la lectura con entradas armadas.
 * No es un test: lo usan los de lib/lectura-programa.
 */
import { deflateRawSync } from 'node:zlib'

const SECTOR = 512
const FIN = -2

export interface OpcionesDeDoc {
  texto?: string
  /** La tabla «0Table» chica: va en el mini flujo (SSAT), como en los .doc cortos. */
  tablaChica?: boolean
  /** Toca la tabla de sectores (SAT) antes de escribirla. */
  sat?: (sat: number[]) => void
  ssat?: (ssat: number[]) => void
}

/**
 * Sectores: 0 SAT · 1 directorio · 2-9 WordDocument · y después 0Table (10-17), o bien
 * 10 SSAT y 11 mini flujo con la 0Table adentro.
 */
export function docSintetico({ texto = 'Unidad 1. Fracciones', tablaChica = false, sat: tocarSat, ssat: tocarSsat }: OpcionesDeDoc = {}): Buffer {
  const sectores = tablaChica ? 12 : 18
  const b = Buffer.alloc(SECTOR * (1 + sectores))
  const en = (sector: number) => SECTOR * (1 + sector)

  Buffer.from('D0CF11E0A1B11AE1', 'hex').copy(b, 0)
  b.writeUInt16LE(9, 30)
  b.writeUInt16LE(6, 32)
  b.writeInt32LE(1, 44) // cuántos sectores de SAT
  b.writeInt32LE(1, 48) // directorio
  b.writeInt32LE(4096, 56) // debajo de esto, mini flujo
  b.writeInt32LE(tablaChica ? 10 : FIN, 60)
  b.writeInt32LE(tablaChica ? 1 : 0, 64)
  b.writeInt32LE(FIN, 68)
  b.writeInt32LE(0, 72)
  for (let i = 0; i < 109; i++) b.writeInt32LE(i === 0 ? 0 : -1, 76 + i * 4)

  const sat = new Array<number>(128).fill(-1)
  sat[0] = -3
  sat[1] = FIN
  for (let s = 2; s <= 9; s++) sat[s] = s === 9 ? FIN : s + 1
  if (tablaChica) {
    sat[10] = FIN
    sat[11] = FIN
  } else {
    for (let s = 10; s <= 17; s++) sat[s] = s === 17 ? FIN : s + 1
  }
  tocarSat?.(sat)
  sat.forEach((v, i) => b.writeInt32LE(v, en(0) + i * 4))

  const entrada = (n: number, nombre: string, tipo: number, derecha: number, hijo: number, inicio: number, tamano: number) => {
    const o = en(1) + n * 128
    b.write(nombre, o, 'utf16le')
    b.writeInt16LE((nombre.length + 1) * 2, o + 64)
    b.writeInt8(tipo, o + 66)
    b.writeInt32LE(-1, o + 68)
    b.writeInt32LE(derecha, o + 72)
    b.writeInt32LE(hijo, o + 76)
    b.writeInt32LE(inicio, o + 116)
    b.writeInt32LE(tamano, o + 120)
  }
  entrada(0, 'Root Entry', 5, -1, 1, tablaChica ? 11 : FIN, tablaChica ? 64 : 0)
  entrada(1, 'WordDocument', 2, 2, -1, 2, 4096)
  entrada(2, '0Table', 2, -1, -1, tablaChica ? 0 : 10, tablaChica ? 64 : 4096)
  entrada(3, '', 0, -1, -1, 0, 0)

  const doc = en(2)
  b.writeUInt16LE(0xa5ec, doc)
  b.writeUInt32LE(texto.length, doc + 0x4c)
  b.write(texto, doc + 1024, 'latin1')

  const tabla = en(tablaChica ? 11 : 10)
  b.writeUInt8(2, tabla)
  b.writeUInt32LE(16, tabla + 1)
  b.writeUInt32LE(0, tabla + 5)
  b.writeUInt32LE(texto.length, tabla + 9)
  b.writeUInt32LE((0x40000000 | (1024 * 2)) >>> 0, tabla + 15)

  if (tablaChica) {
    const ssat = new Array<number>(128).fill(-1)
    ssat[0] = FIN
    tocarSsat?.(ssat)
    ssat.forEach((v, i) => b.writeInt32LE(v, en(10) + i * 4))
  }
  return b
}

/** Un directorio de Word que no es un árbol, con `k` entradas más. Los sectores nuevos van al final. */
export function conArbolExponencial(k: number): Buffer {
  const total = 3 + k
  const extra = Math.ceil((total - 4) / 4)
  const base = docSintetico({
    sat: (s) => {
      for (let i = 0; i < extra; i++) s[18 + i] = i === extra - 1 ? FIN : 19 + i
      s[1] = 18
    },
  })
  const b = Buffer.concat([base, Buffer.alloc(extra * SECTOR)])
  const en = (n: number) => (n < 4 ? SECTOR * 2 + n * 128 : base.length + (n - 4) * 128)
  b.writeInt32LE(3, en(2) + 72) // 0Table sigue en la fila
  for (let n = 3; n < total; n++) {
    const siguiente = n === total - 1 ? -1 : n + 1
    b.writeInt8(2, en(n) + 66)
    b.writeInt32LE(siguiente, en(n) + 68)
    b.writeInt32LE(siguiente, en(n) + 72)
    b.writeInt32LE(-1, en(n) + 76)
  }
  return b
}

export interface EntradaDeZip {
  nombre: string
  datos: Buffer
  /** Lo que el zip DICE que ocupa descomprimida; por defecto, la verdad. */
  declarado?: number
}

export function zipSintetico(entradas: EntradaDeZip[], { cantidad = entradas.length, antepuesto = 0 } = {}): Buffer {
  const locales: Buffer[] = []
  const centrales: Buffer[] = []
  let posicion = 0
  for (const { nombre, datos, declarado = datos.length } of entradas) {
    const n = Buffer.from(nombre)
    const comprimido = deflateRawSync(datos)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(comprimido.length, 18)
    local.writeUInt32LE(declarado, 22)
    local.writeUInt16LE(n.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(comprimido.length, 20)
    central.writeUInt32LE(declarado, 24)
    central.writeUInt16LE(n.length, 28)
    central.writeUInt32LE(posicion, 42)
    locales.push(local, n, comprimido)
    centrales.push(central, n)
    posicion += 30 + n.length + comprimido.length
  }
  const directorio = Buffer.concat(centrales)
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50, 0)
  fin.writeUInt16LE(cantidad, 8)
  fin.writeUInt16LE(cantidad, 10)
  fin.writeUInt32LE(directorio.length, 12)
  fin.writeUInt32LE(posicion, 16)
  return Buffer.concat([Buffer.alloc(antepuesto), ...locales, directorio, fin])
}

/**
 * Un .doc con los dos flujos que se quieran (`WordDocument` y `0Table`), de cualquier tamaño: para probar lo que la
 * librería lee de sus tablas. Sectores: primero los de la SAT, después el directorio y los dos flujos seguidos.
 */
export function docConFlujos(word: Buffer, tabla: Buffer): Buffer {
  const enSectores = (b: Buffer) => Math.max(8, Math.ceil(b.length / SECTOR)) // nunca en el mini flujo
  const [nWord, nTabla] = [enSectores(word), enSectores(tabla)]
  let nSat = 1
  while (nSat * 128 < nSat + 1 + nWord + nTabla) nSat++
  if (nSat > 109) throw new Error('demasiado grande para este armador')
  const b = Buffer.alloc(SECTOR * (1 + nSat + 1 + nWord + nTabla))
  const en = (sector: number) => SECTOR * (1 + sector)
  const directorio = nSat
  const inicioWord = directorio + 1
  const inicioTabla = inicioWord + nWord

  Buffer.from('D0CF11E0A1B11AE1', 'hex').copy(b, 0)
  b.writeUInt16LE(9, 30)
  b.writeUInt16LE(6, 32)
  b.writeInt32LE(nSat, 44)
  b.writeInt32LE(directorio, 48)
  b.writeInt32LE(4096, 56)
  b.writeInt32LE(FIN, 60)
  b.writeInt32LE(FIN, 68)
  for (let i = 0; i < 109; i++) b.writeInt32LE(i < nSat ? i : -1, 76 + i * 4)

  const sat = new Array<number>(nSat * 128).fill(-1)
  for (let i = 0; i < nSat; i++) sat[i] = -3
  sat[directorio] = FIN
  for (const [inicio, n] of [
    [inicioWord, nWord],
    [inicioTabla, nTabla],
  ])
    for (let i = 0; i < n; i++) sat[inicio + i] = i === n - 1 ? FIN : inicio + i + 1
  sat.forEach((v, i) => b.writeInt32LE(v, en(0) + i * 4))

  const entrada = (n: number, nombre: string, tipo: number, derecha: number, hijo: number, inicio: number, tamano: number) => {
    const o = en(directorio) + n * 128
    b.write(nombre, o, 'utf16le')
    b.writeInt16LE((nombre.length + 1) * 2, o + 64)
    b.writeInt8(tipo, o + 66)
    b.writeInt32LE(-1, o + 68)
    b.writeInt32LE(derecha, o + 72)
    b.writeInt32LE(hijo, o + 76)
    b.writeInt32LE(inicio, o + 116)
    b.writeInt32LE(tamano, o + 120)
  }
  entrada(0, 'Root Entry', 5, -1, 1, FIN, 0)
  entrada(1, 'WordDocument', 2, 2, -1, inicioWord, nWord * SECTOR)
  entrada(2, '0Table', 2, -1, -1, inicioTabla, nTabla * SECTOR)

  word.copy(b, en(inicioWord))
  tabla.copy(b, en(inicioTabla))
  return b
}

export interface Trozo {
  /** Dónde empieza en WordDocument, y cuántos caracteres (de un byte). */
  desde: number
  largo: number
}
/** Una corrida de una página de formato: desde qué posición, hasta cuál, y los códigos de formato que trae. */
export interface Corrida {
  desde: number
  hasta: number
  codigos?: number[]
}

export interface PartesDeWord {
  texto?: string
  trozos?: Trozo[]
  /** Páginas de formato de párrafo y de carácter; `repetir`, cuántas veces figura cada una en el índice. */
  parrafos?: { corridas: Corrida[]; repetir?: number; copias?: number }
  caracteres?: { corridas: Corrida[]; repetir?: number; copias?: number }
  /** Posiciones de los encabezados y pies, relativas a su zona. */
  encabezados?: number[]
  largoDelWord?: number
  /** Lo que el archivo dice que mide el texto principal. */
  ccpText?: number
}

/** Un .doc con el texto en la posición 1024 y las tablas de Word que se pidan. */
export function docDeWord({ texto = 'Unidad 1. Fracciones\r', trozos, parrafos, caracteres, encabezados, largoDelWord = 8192, ccpText }: PartesDeWord = {}): Buffer {
  const word = Buffer.alloc(largoDelWord)
  const piezas = trozos ?? [{ desde: 1024, largo: texto.length }]
  word.writeUInt16LE(0xa5ec, 0)
  word.writeUInt32LE(ccpText ?? texto.length, 0x4c)
  word.write(texto, 1024, 'latin1')

  const partes: Buffer[] = []
  let posicion = 0
  const agregar = (b: Buffer) => {
    partes.push(b)
    posicion += b.length
    return posicion - b.length
  }

  const n = piezas.length
  const clx = Buffer.alloc(5 + 4 + n * 12)
  clx.writeUInt8(2, 0)
  clx.writeUInt32LE(4 + n * 12, 1)
  let cp = 0
  piezas.forEach((p, i) => {
    cp += p.largo
    clx.writeUInt32LE(cp >>> 0, 5 + (i + 1) * 4)
    clx.writeUInt32LE((0x40000000 | (p.desde * 2)) >>> 0, 5 + (n + 1) * 4 + i * 8 + 2)
  })
  word.writeUInt32LE(agregar(clx), 0x01a2)

  /** La página de formato (512 bytes al final de WordDocument) y su índice en la tabla. */
  let pagina = largoDelWord / 512
  const paginas: Buffer[] = []
  const formato = (spec: { corridas: Corrida[]; repetir?: number; copias?: number }, esParrafo: boolean, fib: number) => {
    const b = Buffer.alloc(512)
    const c = spec.corridas
    b.writeUInt8(c.length, 511)
    c.forEach((x, i) => b.writeUInt32LE(x.desde >>> 0, i * 4))
    b.writeUInt32LE(c[c.length - 1].hasta >>> 0, c.length * 4)
    let libre = 510
    c.forEach((x, i) => {
      const codigos = x.codigos ?? []
      const grpprl = Buffer.alloc(codigos.length * 3)
      codigos.forEach((codigo, k) => {
        grpprl.writeUInt16LE(codigo, k * 3)
        grpprl.writeUInt8(1, k * 3 + 2)
      })
      // Párrafo: largo en palabras, estilo (2 bytes) y códigos. Carácter: largo en bytes y códigos.
      const cuerpo = esParrafo ? Buffer.concat([Buffer.from([0, 0]), grpprl]) : grpprl
      const bloque = esParrafo
        ? cuerpo.length % 2 === 1
          ? Buffer.concat([Buffer.from([(cuerpo.length + 1) / 2]), cuerpo])
          : Buffer.concat([Buffer.from([0, cuerpo.length / 2]), cuerpo])
        : Buffer.concat([Buffer.from([cuerpo.length]), cuerpo])
      libre -= bloque.length + (bloque.length % 2)
      libre -= libre % 2
      bloque.copy(b, libre)
      const indice = esParrafo ? (c.length + 1) * 4 + i * 13 : (c.length + 1) * 4 + i
      b.writeUInt8(libre / 2, indice)
    })
    // `copias`: esa cantidad de páginas iguales, cada una con su número.
    const copias = spec.copias ?? 1
    const primera = pagina
    for (let i = 0; i < copias; i++, pagina++) paginas.push(b)
    const veces = spec.repetir ?? copias
    const plc = Buffer.alloc(4 + veces * 8)
    for (let i = 0; i < veces; i++) plc.writeUInt32LE(primera + (i % copias), (veces + 1) * 4 + i * 4)
    word.writeUInt32LE(agregar(plc), fib)
    word.writeUInt32LE(plc.length, fib + 4)
  }
  if (caracteres) formato(caracteres, false, 0x00fa)
  if (parrafos) formato(parrafos, true, 0x0102)

  if (encabezados) {
    const plc = Buffer.alloc(encabezados.length * 4)
    encabezados.forEach((v, i) => plc.writeUInt32LE(v >>> 0, i * 4))
    word.writeUInt32LE(agregar(plc), 0x00f2)
    word.writeUInt32LE(plc.length, 0x00f6)
    word.writeUInt32LE(texto.length, 0x54)
  }

  return docConFlujos(Buffer.concat([word, ...paginas]), Buffer.concat(partes))
}
