import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * LS86 · Radix pide un título en cada diálogo (sin él el lector de pantalla no lo anuncia) y una descripción o un
 * `aria-describedby={undefined}` explícito (si no, avisa en consola). Se mira el código, no la consola: un diálogo
 * que arranca cerrado nunca llega a avisar en los tests de componentes.
 * Lo vendoreado de `components/ui/` queda afuera: ahí se definen las piezas, no se usan.
 */
const ETIQUETAS = ['Dialog', 'AlertDialog', 'Sheet', 'Drawer'] as const

/** Dónde termina la etiqueta de apertura: el primer `>` fuera de llaves (los atributos traen `=>` y `{…}`). */
function finDeLaApertura(fuente: string, desde: number): number {
  let profundidad = 0
  for (let i = desde; i < fuente.length; i++) {
    const c = fuente[i]
    if (c === '{') profundidad++
    else if (c === '}') profundidad--
    else if (c === '>' && profundidad === 0) return i
  }
  return -1
}

/**
 * Los faltantes de cada diálogo del texto. `hijosConTitulo`: componentes que, puestos adentro del diálogo, ponen el
 * título y la descripción por él; el diálogo que los usa no se exige acá (cualquier otro del mismo archivo, sí).
 */
export function diálogosSinTituloODescripcion(fuente: string, hijosConTitulo: string[] = []): string[] {
  const faltas: string[] = []
  for (const etiqueta of ETIQUETAS) {
    const abre = new RegExp(`<${etiqueta}Content(?![A-Za-z])`, 'g')
    const cierra = `</${etiqueta}Content>`
    let m: RegExpExecArray | null
    while ((m = abre.exec(fuente)) !== null) {
      const linea = fuente.slice(0, m.index).split('\n').length
      const finApertura = finDeLaApertura(fuente, m.index)
      const cierre = finApertura === -1 ? -1 : fuente.indexOf(cierra, finApertura)
      const siguiente = finApertura === -1 ? -1 : fuente.slice(finApertura).search(new RegExp(`<${etiqueta}Content(?![A-Za-z])`))
      // Sin cierre, o con otra apertura del mismo tipo antes del cierre: no se puede acotar el diálogo.
      if (cierre === -1 || (siguiente !== -1 && finApertura + siguiente < cierre)) {
        faltas.push(`línea ${linea}: ${etiqueta}Content sin cierre que lo acote`)
        continue
      }
      const apertura = fuente.slice(m.index, finApertura)
      const cuerpo = fuente.slice(finApertura, cierre)
      if (hijosConTitulo.some((hijo) => new RegExp(`<${hijo}(?![A-Za-z])`).test(cuerpo))) continue
      if (!new RegExp(`<${etiqueta}Title(?![A-Za-z])`).test(cuerpo)) faltas.push(`línea ${linea}: ${etiqueta}Content sin ${etiqueta}Title`)
      if (!new RegExp(`<${etiqueta}Description(?![A-Za-z])`).test(cuerpo) && !apertura.includes('aria-describedby'))
        faltas.push(`línea ${linea}: ${etiqueta}Content sin ${etiqueta}Description ni aria-describedby`)
    }
  }
  return faltas
}

describe('el detector de diálogos sin título', () => {
  it('marca el que no tiene título ni descripción', () => {
    expect(diálogosSinTituloODescripcion('<Dialog><DialogContent><p>hola</p></DialogContent></Dialog>')).toHaveLength(2)
  })
  it('deja pasar título y descripción, o un aria-describedby explícito', () => {
    const ok = '<DialogContent><DialogTitle>a</DialogTitle><DialogDescription>b</DialogDescription></DialogContent>'
    const sinDescripcion = '<AlertDialogContent aria-describedby={undefined}><AlertDialogTitle className="sr-only">a</AlertDialogTitle></AlertDialogContent>'
    expect(diálogosSinTituloODescripcion(ok)).toEqual([])
    expect(diálogosSinTituloODescripcion(sinDescripcion)).toEqual([])
  })
  it('un aria-describedby en el cuerpo (no en la etiqueta del diálogo) no alcanza', () => {
    const enElCuerpo = '<DialogContent><DialogTitle>a</DialogTitle><div aria-describedby="x" /></DialogContent>'
    expect(diálogosSinTituloODescripcion(enElCuerpo)).toEqual(['línea 1: DialogContent sin DialogDescription ni aria-describedby'])
  })
  it('un aria-describedby en la apertura vale aunque haya `=>` en otros atributos', () => {
    const conFlecha = '<DialogContent onInteractOutside={(e) => e.preventDefault()} aria-describedby={undefined}><DialogTitle>a</DialogTitle></DialogContent>'
    expect(diálogosSinTituloODescripcion(conFlecha)).toEqual([])
  })
  it('sin cierre, falla en vez de leer hasta el final del archivo', () => {
    const sinCierre = '<DialogContent><p>a</p>\n<DialogTitle>de otro lado</DialogTitle><DialogDescription>x</DialogDescription>'
    expect(diálogosSinTituloODescripcion(sinCierre)).toEqual(['línea 1: DialogContent sin cierre que lo acote'])
  })
  it('otra apertura antes del cierre tampoco se acota', () => {
    const dos = '<DialogContent><DialogContent><DialogTitle>a</DialogTitle><DialogDescription>b</DialogDescription></DialogContent>'
    expect(diálogosSinTituloODescripcion(dos)).toEqual(['línea 1: DialogContent sin cierre que lo acote'])
  })
  it('la excepción es por diálogo: el que usa el hijo con título pasa; otro del mismo archivo, no', () => {
    const fuente = '<DialogContent><Hijo /></DialogContent>\n<DialogContent><p>solo</p></DialogContent>'
    expect(diálogosSinTituloODescripcion(fuente, ['Hijo'])).toEqual([
      'línea 2: DialogContent sin DialogTitle',
      'línea 2: DialogContent sin DialogDescription ni aria-describedby',
    ])
  })
})

/** Diálogos cuyo título y descripción los pone el componente de adentro, que se monta con el diálogo abierto. */
const HIJOS_CON_TITULO: Record<string, string[]> = {
  'components/docente/muro-del-tercer-alumno.tsx': ['MuroDelTercerAlumno'],
  'components/docente/pantalla-de-limite.tsx': ['PantallaDeLimite'],
  'components/share-quiz-dialog.tsx': ['FaltaAprobar'],
}

describe('los diálogos del repo', () => {
  it('todos tienen título y descripción (o aria-describedby explícito)', () => {
    // También lo nuevo sin versionar (que no esté ignorado): se revisa antes del commit.
    const archivos = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', 'components', 'app'], { encoding: 'utf8' })
      .split('\0')
      .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f) && !f.startsWith('components/ui/'))
    const hallazgos: string[] = []
    for (const archivo of archivos) {
      let fuente: string
      try {
        fuente = readFileSync(archivo, 'utf8')
      } catch {
        continue // borrado en el árbol de trabajo
      }
      for (const falta of diálogosSinTituloODescripcion(fuente, HIJOS_CON_TITULO[archivo])) hallazgos.push(`${archivo}: ${falta}`)
    }
    expect(hallazgos).toEqual([])
  })
})
