/**
 * LS451 · Cada diálogo, hoja y capa se anuncia con nombre y descripción, y se cierra con un botón que dice qué es.
 * Radix (Dialog, AlertDialog) ya está cubierto por `tests/dialogos-con-titulo.test.ts` (LS86: título y descripción o
 * `aria-describedby={undefined}`); y la X de `DialogContent` siempre lleva texto (`etiquetaDeCierre`, «Cerrar» por defecto).
 * Esta guardia suma lo que ésa no mira: las capas propias con `role="dialog"`/`"alertdialog"`, el `PopoverContent` (Radix lo monta
 * como diálogo) y el botón de cierre. Fuente: `tests/lib/dialogos.ts`.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { analizarDialogos } from './lib/dialogos'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const m = (t: string) => analizarDialogos(t).map((h) => h.motivo)

describe('LS451 · analizador (autotest)', () => {
  it('capa propia: pide nombre y descripción (vale aria-describedby={undefined})', () => {
    expect(m('const a = <div role="dialog">x</div>')).toEqual(['capa-sin-nombre', 'capa-sin-descripcion'])
    expect(m('const a = <div role="alertdialog" aria-label="Revocar" aria-describedby="d">x</div>')).toEqual([])
    expect(m('const a = <div role="dialog" aria-labelledby="t" aria-describedby={undefined}>x</div>')).toEqual([])
    expect(m('const a = <div role="dialog" aria-label="" aria-describedby={undefined}>x</div>')).toEqual(['capa-sin-nombre'])
  })
  it('PopoverContent cuenta como diálogo', () => {
    expect(m('const a = <PopoverContent>x</PopoverContent>')).toEqual(['capa-sin-nombre', 'capa-sin-descripcion'])
    expect(m('const a = <PopoverContent aria-labelledby="t" aria-describedby={undefined}>x</PopoverContent>')).toEqual([])
    expect(m('const a = <AlertDialogCancel asChild><Boton>{texto}</Boton></AlertDialogCancel>')).toEqual([])
  })
  it('el botón de cierre necesita texto o nombre', () => {
    expect(m('const a = <DialogClose><X /></DialogClose>')).toEqual(['cierre-solo-icono'])
    expect(m('const a = <DialogClose aria-label="Cerrar la ayuda"><X /></DialogClose>')).toEqual([])
    expect(m('const a = <DialogClose><X /><span className="sr-only">Cerrar</span></DialogClose>')).toEqual([])
    expect(m('const a = <AlertDialogCancel>Cancelar</AlertDialogCancel>')).toEqual([])
  })
  it('el título no va vacío ni oculto (sr-only sí)', () => {
    expect(m('const a = <DialogTitle />')).toEqual(['titulo-vacio'])
    expect(m('const a = <DialogTitle className="hidden">x</DialogTitle>')).toEqual(['titulo-oculto'])
    expect(m('const a = <DialogTitle className="sr-only">x</DialogTitle>')).toEqual([])
  })
})

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) fuentes(ruta, salida)
    else if (nombre.endsWith('.tsx') && !/\.test\./.test(nombre)) salida.push(ruta)
  }
  return salida
}

describe('LS451 · los diálogos del repo', () => {
  it('toda capa con rol de diálogo tiene nombre y descripción, y todo cierre y título dicen algo', () => {
    const malos = [...fuentes(join(RAIZ, 'app')), ...fuentes(join(RAIZ, 'components'))].flatMap((f) => {
      const rel = f.slice(RAIZ.length + 1).replace(/\\/g, '/')
      return analizarDialogos(leerFuente(f), rel).map((h) => `${rel}:${h.linea} ${h.motivo} <${h.etiqueta}>`)
    })
    expect(malos).toEqual([])
  })

  it('la X de DialogContent lleva texto, con «Cerrar» por defecto', () => {
    const dialogo = leerFuente(join(RAIZ, 'components/ui/dialog.tsx'))
    expect(dialogo).toContain("etiquetaDeCierre = 'Cerrar'")
    expect(dialogo).toMatch(/<span className="sr-only">\{etiquetaDeCierre\}<\/span>/)
  })
})
