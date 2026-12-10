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

export function diálogosSinTituloODescripcion(fuente: string): string[] {
  const faltas: string[] = []
  for (const etiqueta of ETIQUETAS) {
    const abre = new RegExp(`<${etiqueta}Content(?![A-Za-z])`, 'g')
    let m: RegExpExecArray | null
    while ((m = abre.exec(fuente)) !== null) {
      const cierre = fuente.indexOf(`</${etiqueta}Content>`, m.index)
      const tramo = fuente.slice(m.index, cierre === -1 ? undefined : cierre)
      const linea = fuente.slice(0, m.index).split('\n').length
      if (!new RegExp(`<${etiqueta}Title(?![A-Za-z])`).test(tramo)) faltas.push(`línea ${linea}: ${etiqueta}Content sin ${etiqueta}Title`)
      if (!new RegExp(`<${etiqueta}Description(?![A-Za-z])`).test(tramo) && !tramo.includes('aria-describedby'))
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
})

/** El título y la descripción los pone el componente de adentro (`MuroDelTercerAlumno`, `PantallaDeLimite`), que se monta con el diálogo abierto. */
const CON_EL_TITULO_ADENTRO = new Set(['components/docente/muro-del-tercer-alumno.tsx', 'components/docente/pantalla-de-limite.tsx'])

describe('los diálogos del repo', () => {
  it('todos tienen título y descripción (o aria-describedby explícito)', () => {
    const archivos = execFileSync('git', ['ls-files', '-z', 'components', 'app'], { encoding: 'utf8' })
      .split('\0')
      .filter((f) => /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f) && !f.startsWith('components/ui/'))
    const hallazgos: string[] = []
    for (const archivo of archivos) {
      if (CON_EL_TITULO_ADENTRO.has(archivo)) continue
      const fuente = readFileSync(archivo, 'utf8')
      if (!/Content\b/.test(fuente)) continue
      for (const falta of diálogosSinTituloODescripcion(fuente)) hallazgos.push(`${archivo}: ${falta}`)
    }
    expect(hallazgos).toEqual([])
  })
})
