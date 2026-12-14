/**
 * LS431 · Estabilidad visual: imágenes, videos e iframes reservan su lugar; las fuentes no mueven el texto;
 * lo que aparece después de un fetch no empuja la página.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { analizarEspacioReservado } from './lib/espacio-reservado'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) fuentes(ruta, salida)
    else if (nombre.endsWith('.tsx') && !/\.test\./.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** Imágenes que no son contenido de página: sin excepciones hoy. `icono-pwa` es una ruta que dibuja un PNG con `<img>` de tamaño fijo. */
const EXCEPCIONES: string[] = []

describe('LS431 · analizador (autotest)', () => {
  const motivos = (t: string) => analizarEspacioReservado(t).map((h) => h.motivo)
  it('marca la imagen sin tamaño', () => expect(motivos('const a = <img src="/a.png" alt="" />')).toEqual(['imagen-sin-tamano']))
  it('acepta width y height', () => expect(motivos('const a = <Image src="/a.png" alt="" width={1} height={2} />')).toEqual([]))
  it('fill dentro de una caja con aspect-ratio pasa', () =>
    expect(motivos('const a = <div className="relative aspect-[4/3] w-full"><Image src="/a.png" alt="" fill /></div>')).toEqual([]))
  it('fill sin caja que reserve alto se marca', () =>
    expect(motivos('const a = <div className="relative w-full"><Image src="/a.png" alt="" fill /></div>')).toEqual(['fill-sin-caja']))
  it('iframe en una caja aspect-video pasa; suelto se marca', () => {
    expect(motivos('const a = <div className="aspect-video"><iframe src="x" /></div>')).toEqual([])
    expect(motivos('const a = <div className="w-full"><iframe src="x" /></div>')).toEqual(['medio-sin-caja'])
  })
  it('priority con loading lazy se contradice', () =>
    expect(motivos('const a = <Image src="/a.png" alt="" width={1} height={1} priority loading="lazy" />')).toEqual(['priority-y-lazy']))
})

describe('LS431 · imágenes, videos e iframes reservan su lugar', () => {
  it('ninguno aparece sin tamaño ni caja', () => {
    const malos: string[] = []
    for (const f of [...fuentes(join(RAIZ, 'app')), ...fuentes(join(RAIZ, 'components'))]) {
      const rel = f.slice(RAIZ.length + 1).replace(/\\/g, '/')
      if (EXCEPCIONES.includes(rel)) continue
      for (const h of analizarEspacioReservado(leerFuente(f), rel)) malos.push(`${rel}:${h.linea} ${h.motivo} <${h.etiqueta}>`)
    }
    expect(malos).toEqual([])
  })
})

describe('LS431 · fuentes: sin salto de texto', () => {
  const layout = leerFuente(join(RAIZ, 'app/layout.tsx'))
  it('las dos familias usan display swap con el respaldo ajustado a su métrica', () => {
    expect(layout.match(/display: 'swap'/g)?.length).toBe(2)
    expect(layout.match(/adjustFontFallback: 'Arial'/g)?.length).toBe(2)
    expect(layout).not.toMatch(/preload:\s*false/)
  })
})

describe('LS431 · avisos que llegan después de un fetch', () => {
  // Propuesta para Mauro (docs/calidad/ls431-cls.md): superponer la franja o reservar alto fijo cuando hay un reporte pendiente. Sin decidir: el aviso sigue en el flujo.
  it.todo('el aviso de reporte no empuja la página (pendiente de decisión de Mauro)')
})
