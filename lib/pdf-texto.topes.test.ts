import { describe, expect, it } from 'vitest'
import { extraerTextoDePdf, TOPES_DE_PDF } from './pdf-texto'
import { extraerTextoDePrograma } from './lectura-programa-server'
import { MIME_PDF, mensajeDePdfGrande, PdfDemasiadoGrande } from './lectura-programa'
import { pdfDePrueba } from '@/tests/pdf-sintetico'
import { LECTURA_DE_PROGRAMA } from './textos'

const rechazo = (promesa: Promise<unknown>) => promesa.then(() => null, (e: unknown) => e as PdfDemasiadoGrande)

describe('EQC14.5 · topes al leer un PDF', () => {
  it('quedan muy por encima de un diseño curricular de 300 páginas', () => {
    expect(TOPES_DE_PDF.paginas).toBeGreaterThanOrEqual(600)
    expect(TOPES_DE_PDF.ms).toBeGreaterThanOrEqual(20_000)
  })

  it('300 páginas se leen enteras, hasta la última', async () => {
    const leido = await extraerTextoDePdf(pdfDePrueba({ paginas: 300, comprimido: true }))
    expect(leido.paginas).toBe(300)
    expect(leido.texto.match(/Unidad 1/g)).toHaveLength(300)
  })

  it('con más páginas que el tope no se lee ninguna parte: falla y dice cuántas tiene', async () => {
    const error = await rechazo(extraerTextoDePdf(pdfDePrueba({ paginas: TOPES_DE_PDF.paginas + 1 }), TOPES_DE_PDF))
    expect(error).toBeInstanceOf(PdfDemasiadoGrande)
    expect(error).toMatchObject({ motivo: 'paginas', paginas: TOPES_DE_PDF.paginas + 1 })
  })

  it('pasado el tiempo corta, y la lectura siguiente anda', async () => {
    let ahora = 0
    const reloj = () => (ahora += 10)
    const error = await rechazo(extraerTextoDePdf(pdfDePrueba({ paginas: 50 }), { ...TOPES_DE_PDF, ms: 40 }, reloj))
    expect(error).toMatchObject({ motivo: 'tiempo' })
    // Cortó de verdad: no siguió recorriendo las 50 páginas.
    expect(ahora).toBeLessThan(200)
    expect((await extraerTextoDePdf(pdfDePrueba())).texto).toContain('Unidad 1')
  })

  it('una página con demasiado contenido adentro se rechaza antes de abrirla', async () => {
    const pdf = pdfDePrueba({ contenido: ' '.repeat(TOPES_DE_PDF.bytesDeUnFlujo + 1), comprimido: true })
    expect(await rechazo(extraerTextoDePdf(pdf, TOPES_DE_PDF))).toMatchObject({ motivo: 'contenido' })
  })

  it('las imágenes no cuentan como contenido', async () => {
    const pdf = pdfDePrueba({ contenido: ' '.repeat(2000), comprimido: true, diccionario: '/Subtype /Image ' })
    await expect(extraerTextoDePdf(pdf, { ...TOPES_DE_PDF, bytesDeUnFlujo: 1000 })).resolves.toMatchObject({ paginas: 1 })
  })

  it('EQC14.5 · también mira el reloj después de la última tanda', async () => {
    let llamadas = 0
    // Arranque, comienzo de la página y su única tanda dentro del tiempo; después, pasado.
    const reloj = () => (++llamadas <= 3 ? 0 : 1_000_000)
    expect(await rechazo(extraerTextoDePdf(pdfDePrueba(), TOPES_DE_PDF, reloj))).toMatchObject({ motivo: 'tiempo' })
  })

  it('donde no hay dónde pegar, el mensaje no lo ofrece', () => {
    for (const error of [new PdfDemasiadoGrande('paginas', 812), new PdfDemasiadoGrande('tiempo')]) {
      expect(mensajeDePdfGrande(error, LECTURA_DE_PROGRAMA.seguirAMano)).toContain('Subí solo las páginas del programa o escribí los temas a mano.')
      const solo = mensajeDePdfGrande(error, LECTURA_DE_PROGRAMA.seguirConMenos)!
      expect(solo).toContain('Subí solo las páginas del programa.')
      expect(solo).not.toMatch(/pegá|a mano/)
    }
  })

  it('el mensaje dice qué hacer', () => {
    const porPaginas = mensajeDePdfGrande(new PdfDemasiadoGrande('paginas', 812))
    expect(porPaginas).toContain('812 páginas')
    expect(porPaginas).toContain('Subí solo las páginas del programa o pegá el texto.')
    expect(mensajeDePdfGrande(new PdfDemasiadoGrande('tiempo'))).toContain('Subí solo las páginas del programa o pegá el texto.')
    expect(mensajeDePdfGrande(new Error('otra cosa'))).toBeNull()
  })
})

describe('EQC14.5 · los topes se piden', () => {
  const largo = pdfDePrueba({ paginas: TOPES_DE_PDF.paginas + 1 })
  const pesado = pdfDePrueba({ contenido: ' '.repeat(TOPES_DE_PDF.bytesDeUnFlujo + 1), comprimido: true })

  it('sin pedirlos, lee como hasta ahora: entero y sin rechazar', async () => {
    await expect(extraerTextoDePrograma(largo, MIME_PDF)).resolves.toMatchObject({ paginas: TOPES_DE_PDF.paginas + 1 })
    await expect(extraerTextoDePrograma(pesado, MIME_PDF)).resolves.toMatchObject({ paginas: 1 })
  })

  it('pidiéndolos, se aplican', async () => {
    expect(await rechazo(extraerTextoDePrograma(largo, MIME_PDF, { conTopes: true }))).toMatchObject({ motivo: 'paginas' })
    expect(await rechazo(extraerTextoDePrograma(pesado, MIME_PDF, { conTopes: true }))).toMatchObject({ motivo: 'contenido' })
  })
})
