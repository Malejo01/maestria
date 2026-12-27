/**
 * EQC10.7 · Las tablas de texto y de formato de un .doc, leídas antes que word-extractor: la librería copia texto según lo
 * que dicen, sin tope propio. Acá se suma ese trabajo y se rechaza lo que pasa los topes. Sigue el orden y las reglas de
 * `word-ole-extractor.js`; lo que se sale de un flujo, que a la librería le daría error, se rechaza.
 */

export const TOPES_DE_WORD = {
  /** Trozos de texto: un documento guardado muchas veces llega a unos miles. */
  trozos: 20_000,
  /**
   * Caracteres copiados o recorridos en total. Medido: un programa de 181 páginas con tablas pide 700 millones; un PDF
   * convertido a Word de 85 páginas, 300 millones.
   */
  trabajo: 8_000_000_000,
  /** Lo que cuesta un reemplazo aunque el texto sea corto. */
  porReemplazo: 1_000,
}
export type TopesDeWord = typeof TOPES_DE_WORD

class Excedido extends Error {}

const u8 = (b: Uint8Array, o: number) => {
  if (o < 0 || o >= b.length) throw new Excedido('tabla fuera de rango')
  return b[o]
}
const u16 = (b: Uint8Array, o: number) => u8(b, o) | (u8(b, o + 1) << 8)
const u32 = (b: Uint8Array, o: number) => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0

/** Cuántos códigos de formato de un bloque cumplen `cuenta`: el mismo recorrido que `processSprms`. */
function codigosQue(bloque: Uint8Array, desde: number, cuenta: (codigo: number, operando: number) => boolean): number {
  let n = 0
  let o = desde
  while (o < bloque.length - 1) {
    const codigo = u16(bloque, o)
    o += 2
    if (cuenta(codigo, o)) n++
    const forma = (codigo >> 13) & 0x07
    o += forma === 6 ? u8(bloque, o) + 1 : [1, 1, 2, 4, 2, 2, 0, 3][forma]
  }
  return n
}

/**
 * EQC10.8 · Borrado con control de cambios (sprmCFRMarkDel). word-extractor mira solo los 5 bits de abajo del código, así que
 * toma por borrado cualquier formato de carácter que termine igual y tenga un valor impar (el espaciado entre letras, entre otros).
 */
const CODIGO_DE_BORRADO = 0x0800

/** Si pasa: `confundibles`, las posiciones de `word` con un código que la librería confundiría con el de borrado. */
export function revisarTablasDeWord(word: Uint8Array, tabla: Uint8Array, topes: TopesDeWord = TOPES_DE_WORD): { ok: true; confundibles: Set<number> } | { ok: false; motivo: string } {
  // Sin la marca de Word, la librería lo rechaza sin leer nada más.
  if (word.length < 2 || (word[0] | (word[1] << 8)) !== 0xa5ec) return { ok: true, confundibles: new Set() }
  try {
    return { ok: true, confundibles: revisar(word, tabla, topes) }
  } catch (error) {
    if (error instanceof Excedido) return { ok: false, motivo: error.message }
    throw error
  }
}

function revisar(word: Uint8Array, tabla: Uint8Array, topes: TopesDeWord): Set<number> {
  // Sin repetir: muchas corridas comparten el mismo formato, y así no pasa del tamaño del archivo.
  const confundibles = new Set<number>()
  let trabajo = 0
  const gastar = (n: number) => {
    trabajo += n
    if (trabajo > topes.trabajo) throw new Excedido('demasiado trabajo para armar el texto')
  }

  // ─── Los trozos de texto ───
  let p = u32(word, 0x01a2)
  while (u8(tabla, p) === 1) p += 3 + u16(tabla, p + 1)
  if (u8(tabla, p) !== 2) throw new Excedido('tabla de trozos ilegible')
  const medida = u32(tabla, p + 1)
  p += 5
  const cuantos = (medida - 4) / 12
  if (!Number.isInteger(cuantos) || cuantos < 0 || cuantos > topes.trozos) throw new Excedido('demasiados trozos de texto')

  const trozos: { desde: number; bytes: number; porCaracter: number }[] = []
  /** Posición final de cada trozo, en bytes y en caracteres (acumulados). */
  const finEnBytes: number[] = []
  const finEnCaracteres: number[] = []
  const antes = [0]
  let copiado = 0
  for (let i = 0; i < cuantos; i++) {
    let desde = u32(tabla, p + (cuantos + 1) * 4 + i * 8 + 2)
    const porCaracter = desde & 0x40000000 ? 1 : 2
    if (porCaracter === 1) desde = Math.floor((desde & ~0x40000000) / 2)
    const caracteres = u32(tabla, p + (i + 1) * 4) - u32(tabla, p + i * 4)
    const bytes = caracteres * porCaracter
    copiado += bytes
    if (caracteres < 0 || desde < 0 || desde + bytes > word.length || copiado > word.length * 2) throw new Excedido('trozos fuera del flujo')
    trozos.push({ desde, bytes, porCaracter })
    finEnBytes.push(desde + bytes)
    antes.push(antes[i] + caracteres)
    finEnCaracteres.push(antes[i + 1])
  }
  const total = antes[cuantos]

  /** El máximo hasta cada trozo: el primero que alcanza una posición se busca por mitades, sin recorrerlos. */
  const maximos = (fines: number[]) => fines.reduce<number[]>((m, v) => (m.push(Math.max(v, m[m.length - 1] ?? v)), m), [])
  const maximoEnBytes = maximos(finEnBytes)
  const maximoEnCaracteres = maximos(finEnCaracteres)
  const primeroQueAlcanza = (maximo: number[], posicion: number) => {
    let bajo = 0
    let alto = cuantos
    while (bajo < alto) {
      const medio = (bajo + alto) >> 1
      if (maximo[medio] < posicion) bajo = medio + 1
      else alto = medio
    }
    return bajo
  }

  let reemplazos = 0
  /** Un reemplazo de la librería: busca los dos trozos y rearma el texto de todos los que hay entre ellos. */
  const reemplazar = (maximo: number[], desde: number, hasta: number) => {
    reemplazos++
    const primero = primeroQueAlcanza(maximo, desde)
    const ultimo = primeroQueAlcanza(maximo, hasta)
    const tocados = primero < cuantos && ultimo < cuantos && ultimo >= primero ? antes[ultimo + 1] - antes[primero] : 0
    gastar(topes.porReemplazo + cuantos + 2 * tocados)
  }

  // ─── Las páginas de formato: cada una figura una sola vez ───
  const porPaginas = (fib: number, leer: (pagina: Uint8Array, donde: number) => void) => {
    const desde = u32(word, fib)
    const largo = u32(word, fib + 4)
    if (largo <= 4) return
    const n = (largo - 4) / 8
    if (!Number.isInteger(n)) throw new Excedido('índice de páginas ilegible')
    const indice = tabla.subarray(desde, desde + largo)
    const vistas = new Set<number>()
    for (let i = 0; i < n; i++) {
      const numero = u32(indice, (n + 1) * 4 + i * 4)
      if (vistas.has(numero) || (numero + 1) * 512 > word.length) throw new Excedido('páginas de formato repetidas o fuera del flujo')
      vistas.add(numero)
      leer(word.subarray(numero * 512, (numero + 1) * 512), numero * 512)
    }
  }

  porPaginas(0x00fa, (pagina, inicioDePagina) => {
    const corridas = u8(pagina, 511)
    for (let j = 0; j < corridas; j++) {
      const desde = u32(pagina, j * 4)
      const hasta = u32(pagina, (j + 1) * 4)
      const donde = u8(pagina, (corridas + 1) * 4 + j) * 2
      if (donde === 0) continue
      const bloque = pagina.subarray(donde + 1, donde + 1 + u8(pagina, donde))
      const borrados = codigosQue(bloque, 0, (codigo, o) => {
        if ((bloque[o] & 1) !== 1) return false
        if (codigo === CODIGO_DE_BORRADO) return true
        // El código está en los dos bytes de antes del valor; se anota el de abajo.
        if ((codigo & 0x1f) === 0) confundibles.add(inicioDePagina + donde + 1 + o - 2)
        return false
      })
      for (let k = 0; k < borrados; k++) reemplazar(maximoEnBytes, desde, hasta)
    }
  })

  porPaginas(0x0102, (pagina) => {
    const corridas = u8(pagina, 511)
    for (let j = 0; j < corridas; j++) {
      const desde = u32(pagina, j * 4)
      const hasta = u32(pagina, (j + 1) * 4)
      const donde = u8(pagina, (corridas + 1) * 4 + j * 13) * 2
      const medidaCorta = u8(pagina, donde)
      const bloque =
        medidaCorta !== 0
          ? pagina.subarray(donde + 1, donde + 2 * medidaCorta)
          : pagina.subarray(donde + 2, donde + 2 + 2 * u8(pagina, donde + 1))
      u16(bloque, 0)
      const fines = codigosQue(bloque, 2, (codigo) => codigo === 0x2417)
      for (let k = 0; k < fines; k++) reemplazar(maximoEnBytes, desde, hasta)
    }
  })

  // ─── Encabezados y pies ───
  const inicio = u32(word, 0x00f2)
  const largo = u32(word, 0x00f6)
  if (largo >= 8) {
    const zona = u32(word, 0x004c) + u32(word, 0x0050)
    const finDeZona = zona + u32(word, 0x0054)
    const indice = tabla.subarray(inicio, inicio + largo)
    let desde = zona + u32(indice, 0)
    let guardado = 0
    for (let i = 1; i < largo / 4; i++) {
      const hasta = Math.min(zona + u32(indice, i * 4), finDeZona)
      guardado += Math.min(Math.abs(hasta - desde), total)
      if (guardado > total * 4 + 100_000) throw new Excedido('demasiado texto de encabezados')
      reemplazar(maximoEnCaracteres, desde, hasta)
      desde = hasta
    }
  }

  // ─── Los campos (0x13 comienzo, 0x14 separador, 0x15 final), que `clean` resuelve con una expresión regular ───
  let comienzos = 0
  let finales = 0
  let hondo = 0
  let masHondo = 0
  /** Cuánto texto va desde el último comienzo sin separador ni final; -1 si no hay uno abierto así. */
  let abierto = -1
  const cerrarSinFinal = () => {
    // Lo que le cuesta a la expresión un campo mal cerrado.
    // Cada paso de la expresión cuesta unas 8 veces lo que copiar un caracter.
    if (abierto > 0) gastar(8 * abierto * abierto)
  }
  for (const { desde, bytes, porCaracter } of trozos) {
    for (let o = desde; o < desde + bytes; o += porCaracter) {
      const c = porCaracter === 1 ? word[o] : word[o] | (word[o + 1] << 8)
      if (c === 0x13) {
        cerrarSinFinal()
        abierto = 0
        comienzos++
        masHondo = Math.max(masHondo, ++hondo)
      } else if (c === 0x14 || c === 0x15) {
        abierto = -1
        if (c === 0x15) {
          finales++
          if (hondo > 0) hondo--
        }
      } else if (abierto >= 0) abierto++
    }
  }
  cerrarSinFinal()
  // Una pasada por nivel de anidamiento. Si se reemplazó texto, pudieron borrarse finales: se cuenta el máximo posible.
  gastar((reemplazos > 0 ? Math.min(comienzos, finales) : masHondo) * total)
  return confundibles
}
