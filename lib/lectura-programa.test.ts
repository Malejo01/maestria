import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { extraerTextoDePrograma } from './lectura-programa-server'
import {
  MINIMO_DE_TEXTO,
  mensajeDePesoExcedido,
  cabeceraCoincideConElTipo,
  normalizarMimeDePrograma,
  esFotoDeIphone,
  comoLeerPrograma,
  elModeloLoLee,
  esTiempoAgotado,
  quitarMarcasDePagina,
  revisarZip,
} from './lectura-programa'

const PDF = 'application/pdf'
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

describe('comoLeerPrograma (I1)', () => {
  it('una foto siempre va al modelo como archivo', () => {
    expect(comoLeerPrograma({ mimeType: 'image/jpeg', texto: '', paginas: 0 })).toBe('archivo')
    expect(comoLeerPrograma({ mimeType: 'image/png', texto: 'lo que sea', paginas: 1 })).toBe('archivo')
  })

  it('un PDF sin capa de texto (escaneo) va como archivo', () => {
    expect(comoLeerPrograma({ mimeType: PDF, texto: '', paginas: 3 })).toBe('archivo')
    expect(comoLeerPrograma({ mimeType: PDF, texto: '— 1 —\n— 2 —', paginas: 2 })).toBe('archivo')
  })

  it('un PDF con poco texto en total también', () => {
    expect(comoLeerPrograma({ mimeType: PDF, texto: 'x'.repeat(MINIMO_DE_TEXTO - 1), paginas: 0 })).toBe('archivo')
  })

  it('un escaneo de 10 páginas con una carátula tipeada: poco texto por página, archivo', () => {
    expect(comoLeerPrograma({ mimeType: PDF, texto: 'x'.repeat(300), paginas: 10 })).toBe('archivo')
  })

  it('un PDF digital va como texto, como siempre', () => {
    expect(comoLeerPrograma({ mimeType: PDF, texto: 'x'.repeat(5000), paginas: 6 })).toBe('texto')
    // Sin saber las páginas, alcanza con el total.
    expect(comoLeerPrograma({ mimeType: PDF, texto: 'x'.repeat(500), paginas: 0 })).toBe('texto')
  })

  it('un Word siempre por texto: el modelo no recibe .docx', () => {
    expect(comoLeerPrograma({ mimeType: DOCX, texto: '', paginas: 0 })).toBe('texto')
    expect(elModeloLoLee(DOCX)).toBe(false)
    expect(elModeloLoLee(PDF)).toBe(true)
    expect(elModeloLoLee('image/jpeg')).toBe(true)
  })
})

describe('esTiempoAgotado', () => {
  it('reconoce el corte de AbortSignal.timeout, también envuelto', () => {
    expect(esTiempoAgotado(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe(true)
    expect(esTiempoAgotado(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(true)
    expect(esTiempoAgotado(Object.assign(new Error('envuelto'), { cause: Object.assign(new Error('x'), { name: 'TimeoutError' }) }))).toBe(true)
  })
  it('no confunde otro error con un tiempo agotado', () => {
    expect(esTiempoAgotado(new Error('schema'))).toBe(false)
    expect(esTiempoAgotado(null)).toBe(false)
  })
})

describe('mensajeDePesoExcedido (I4)', () => {
  it('dice cuánto pesa, en MB con coma, y qué hacer', () => {
    expect(mensajeDePesoExcedido(7.2 * 1024 * 1024)).toBe(
      'Tu archivo pesa 7,2 MB y el máximo es 5 MB. Si es un escaneo, sacale una foto sólo a la página de los contenidos.',
    )
  })
})

describe('BK1 · quitarMarcasDePagina', () => {
  it('un escaneo de 6 páginas (solo marcas «-- N of M --») queda sin texto', () => {
    const marcas = Array.from({ length: 6 }, (_, i) => `-- ${i + 1} of 6 --`).join('\n\n\n')
    expect(quitarMarcasDePagina(marcas)).toBe('')
  })
  it('no toca el texto de verdad ni una línea que solo menciona «of»', () => {
    const texto = 'UNIDAD I\nNúmeros y operaciones\n\n-- 1 of 6 --\n\nUNIDAD II\nOne of the units -- 2 of 3 elementos'
    expect(quitarMarcasDePagina(texto)).toBe('UNIDAD I\nNúmeros y operaciones\n\nUNIDAD II\nOne of the units -- 2 of 3 elementos')
  })
})

describe('BK1 · imágenes que lee el modelo', () => {
  it('JPG, PNG y WEBP son imágenes y van enteras al modelo', () => {
    for (const m of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(elModeloLoLee(m)).toBe(true)
      expect(comoLeerPrograma({ mimeType: m, texto: '', paginas: 0 })).toBe('archivo')
    }
  })
})

describe('BK1 · cabecera y tipo del programa', () => {
  const bytes = (...b: number[]) => new Uint8Array(b)
  it('cada tipo reconoce su cabecera y rechaza la de otro', () => {
    expect(cabeceraCoincideConElTipo('image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true)
    expect(cabeceraCoincideConElTipo('image/png', bytes(0x89, 0x50, 0x4e, 0x47, 13, 10))).toBe(true)
    expect(cabeceraCoincideConElTipo('image/webp', new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe(true)
    expect(cabeceraCoincideConElTipo('application/pdf', new TextEncoder().encode('%PDF-1.7'))).toBe(true)
    expect(cabeceraCoincideConElTipo('application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes(0x50, 0x4b, 3, 4))).toBe(true)
    expect(cabeceraCoincideConElTipo('application/msword', bytes(0xd0, 0xcf, 0x11, 0xe0))).toBe(true)
    expect(cabeceraCoincideConElTipo('image/png', bytes(0xff, 0xd8, 0xff))).toBe(false)
    expect(cabeceraCoincideConElTipo('image/webp', new TextEncoder().encode('RIFF\0\0\0\0WAVEfmt '))).toBe(false)
    expect(cabeceraCoincideConElTipo('application/pdf', bytes())).toBe(false)
  })
  it('normalizarMimeDePrograma conoce .webp', () => {
    expect(normalizarMimeDePrograma('a.webp', '')).toBe('image/webp')
    expect(normalizarMimeDePrograma('a.PNG', '')).toBe('image/png')
    expect(normalizarMimeDePrograma('a.docx', 'application/octet-stream')).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  })
  it('esFotoDeIphone', () => {
    expect(esFotoDeIphone('IMG_1.HEIC', '')).toBe(true)
    expect(esFotoDeIphone('x.jpg', 'image/heif')).toBe(true)
    expect(esFotoDeIphone('x.jpg', 'image/jpeg')).toBe(false)
  })
})

describe('LS286 · revisarZip (zip bomb en un .docx)', () => {
  /** Un zip mínimo con SOLO el directorio central (lo único que mira revisarZip): una entrada por tamaño declarado. */
  function zipDeclarando(entradas: { comprimido: number; descomprimido: number }[]): Uint8Array {
    const centrales = entradas.map(({ comprimido, descomprimido }) => {
      const e = new DataView(new ArrayBuffer(46))
      e.setUint32(0, 0x02014b50, true)
      e.setUint32(20, comprimido, true)
      e.setUint32(24, descomprimido, true)
      return new Uint8Array(e.buffer)
    })
    const tamano = centrales.reduce((a, c) => a + c.length, 0)
    const fin = new DataView(new ArrayBuffer(22))
    fin.setUint32(0, 0x06054b50, true)
    fin.setUint16(8, entradas.length, true)
    fin.setUint16(10, entradas.length, true)
    fin.setUint32(12, tamano, true)
    fin.setUint32(16, 0, true)
    return Uint8Array.from([...centrales.flatMap((c) => [...c]), ...new Uint8Array(fin.buffer)])
  }

  it('un docx normal (pocos MB descomprimidos) pasa', () => {
    expect(revisarZip(zipDeclarando([{ comprimido: 20_000, descomprimido: 90_000 }, { comprimido: 2_000_000, descomprimido: 2_100_000 }]))).toEqual({ ok: true })
  })

  it('una entrada que declara cientos de MB descomprimidos (bomba) se rechaza', () => {
    const r = revisarZip(zipDeclarando([{ comprimido: 4_000, descomprimido: 900 * 1024 * 1024 }]))
    expect(r).toMatchObject({ ok: false })
  })

  it('muchas entradas chicas que sumadas pasan el tope también se rechazan', () => {
    const entradas = Array.from({ length: 30 }, () => ({ comprimido: 1_000, descomprimido: 10 * 1024 * 1024 }))
    expect(revisarZip(zipDeclarando(entradas))).toMatchObject({ ok: false })
  })

  it('un directorio central roto o ausente se rechaza (mammoth no lo habría abierto igual)', () => {
    expect(revisarZip(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).toMatchObject({ ok: false })
  })

  it('los .docx reales del repo (fixtures) pasan', () => {
    for (const ruta of ['qa-fixtures/bb1/examen-biologia.docx', 'qa-fixtures/programas-terciario/didactica-de-la-matematica.docx', 'qa-fixtures/programas-terciario/psicologia-educacional.docx']) {
      expect(revisarZip(new Uint8Array(readFileSync(ruta)))).toEqual({ ok: true })
    }
  })

  it('extraerTextoDePrograma no abre una bomba: rechaza antes de llamar a mammoth', async () => {
    const bomba = Buffer.from(zipDeclarando([{ comprimido: 4_000, descomprimido: 900 * 1024 * 1024 }]))
    await expect(extraerTextoDePrograma(bomba, DOCX)).rejects.toThrow(/docx no seguro/)
  })
})

