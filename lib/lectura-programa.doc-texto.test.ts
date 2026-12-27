import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MIME_DOC } from './lectura-programa'
import { extraerTextoDePrograma } from './lectura-programa-server'
import { docDeWord } from '@/tests/archivos-sinteticos'

/** EQC10.8 · De un .doc solo se saca lo que Word marcó como borrado. word-extractor, de verdad. */
const BORRADO = 0x0800
/** Espaciado entre letras: un formato que la librería confunde con «borrado». */
const ESPACIADO = 0x8840
/** Lo que se agregó con el control de cambios. */
const AGREGADO = 0x0801

const texto = 'Unidad espaciada borrada final\r'
const en = (palabra: string) => 1024 + texto.indexOf(palabra)

describe('EQC10.8 · un .doc no pierde texto por su formato', () => {
  const doc = docDeWord({
    texto,
    caracteres: {
      corridas: [
        { desde: en('espaciada'), hasta: en('borrada'), codigos: [ESPACIADO] },
        { desde: en('borrada'), hasta: en('final'), codigos: [BORRADO] },
      ],
    },
  })

  it('lo que tiene espaciado se lee y lo borrado no', async () => {
    expect((await extraerTextoDePrograma(doc, MIME_DOC)).texto).toBe('Unidad espaciada final')
  })

  it('lo agregado con control de cambios queda, también con espaciado', async () => {
    const conAgregado = docDeWord({ texto, caracteres: { corridas: [{ desde: en('borrada'), hasta: en('final'), codigos: [AGREGADO, ESPACIADO] }] } })
    expect((await extraerTextoDePrograma(conAgregado, MIME_DOC)).texto).toBe('Unidad espaciada borrada final')
  })

  it('el archivo que llegó no se modifica', async () => {
    const antes = Buffer.from(doc)
    await extraerTextoDePrograma(doc, MIME_DOC)
    expect(doc.equals(antes)).toBe(true)
  })
})

describe('EQC10.8 · mammoth por dentro', () => {
  const aviso = 'mammoth cambió por dentro: lib/lectura-programa-server.ts usa esta función para saber qué partes de un .docx va a leer. Revisarla antes de subir la versión.'

  it('siguen estando las dos funciones que se usan', async () => {
    const { openArrayBuffer } = await import('mammoth/lib/zipfile')
    const { _findPartPaths } = await import('mammoth/lib/docx/docx-reader')
    expect(typeof openArrayBuffer, aviso).toBe('function')
    expect(typeof _findPartPaths, aviso).toBe('function')
  })

  it('la versión está fija', () => {
    const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
    expect(dependencies.mammoth, aviso).toMatch(/^\d+\.\d+\.\d+$/)
    expect(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages[''].dependencies.mammoth).toBe(dependencies.mammoth)
  })
})
