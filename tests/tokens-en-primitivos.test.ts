import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Tokens tipográficos (`cuerpo*`, `nota`, `titulo-*`, `etiqueta`) puestos sobre un primitivo de shadcn que trae su propio
 * tamaño o peso: no hacen nada. `tokens.css` se importa en `layer(base)` y las utilidades de Tailwind del primitivo
 * (`text-lg font-semibold` en DialogTitle, `text-sm` en Button…) le ganan, así que la clase queda de adorno y engaña a quien
 * lee. En un primitivo, el tamaño y el peso se cambian con utilidades de Tailwind; los tokens tipográficos van sobre
 * elementos crudos (`<p>`, `<span>`, `<h2>`…). Chequeo léxico sobre `app/` y `components/` (menos `components/ui/`).
 *
 * Los primitivos de la lista son los de `components/ui/` que declaran `text-*` o `font-*` en sus clases base.
 */
const RAIZ = join(__dirname, '..')
const PRIMITIVOS = [
  'Button', 'Badge', 'AlertDialogTitle', 'AlertDialogDescription', 'CardTitle', 'CardDescription', 'DialogTitle', 'DialogDescription',
  'DropdownMenuItem', 'DropdownMenuCheckboxItem', 'DropdownMenuRadioItem', 'DropdownMenuLabel', 'DropdownMenuShortcut',
  'DropdownMenuSubTrigger', 'Input', 'TabsTrigger', 'Textarea', 'ToastAction', 'ToastTitle', 'ToastDescription',
]
const ETIQUETA_ABIERTA = new RegExp(`<(?:${PRIMITIVOS.join('|')})\\b`, 'g')
const TIPOGRAFICO = /\b(?:cuerpo-s|cuerpo-l|cuerpo|nota|titulo-m|titulo-l|titulo-xl|etiqueta)\b/

function archivos(dir: string, salida: string[] = []): string[] {
  for (const e of readdirSync(join(RAIZ, dir), { withFileTypes: true })) {
    const ruta = `${dir}/${e.name}`
    if (e.isDirectory()) {
      if (ruta !== 'components/ui' && e.name !== 'node_modules') archivos(ruta, salida)
    } else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) salida.push(ruta)
  }
  return salida
}

/** Las etiquetas de apertura de los primitivos (completas, aunque el JSX esté partido en líneas o lleve `{…}` adentro). */
export function etiquetasDePrimitivos(fuente: string): { linea: number; texto: string }[] {
  const salida: { linea: number; texto: string }[] = []
  for (const m of fuente.matchAll(ETIQUETA_ABIERTA)) {
    let llaves = 0
    let fin = -1
    for (let i = m.index; i < fuente.length; i++) {
      const c = fuente[i]
      if (c === '{') llaves++
      else if (c === '}') llaves--
      else if (c === '>' && llaves === 0 && fuente[i - 1] !== '=') {
        fin = i
        break
      }
    }
    salida.push({ linea: fuente.slice(0, m.index).split('\n').length, texto: fuente.slice(m.index, fin + 1) })
  }
  return salida
}

describe('tokens tipográficos sobre primitivos de shadcn', () => {
  it('el detector ve un JSX partido en líneas y un className con llaves', () => {
    const f = '<DialogTitle\n  ref={r}\n  className={cn("a", x && "b")}\n>\n<Button className="cuerpo-s min-h-11">'
    const e = etiquetasDePrimitivos(f)
    expect(e).toHaveLength(2)
    expect(e[1].texto).toContain('cuerpo-s')
  })

  it('ninguno lleva cuerpo*, nota, titulo-* ni etiqueta', () => {
    const faltas: string[] = []
    for (const archivo of [...archivos('app'), ...archivos('components')]) {
      for (const { linea, texto } of etiquetasDePrimitivos(readFileSync(join(RAIZ, archivo), 'utf8'))) {
        if (TIPOGRAFICO.test(texto)) faltas.push(`${relative(RAIZ, join(RAIZ, archivo))}:${linea} ${texto.replace(/\s+/g, ' ').slice(0, 100)}`)
      }
    }
    expect(faltas).toEqual([])
  })
})
