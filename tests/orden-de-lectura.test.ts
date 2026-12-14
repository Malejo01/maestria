/**
 * LS453 · El orden del DOM (el de Tab y el del lector de pantalla) es el que se ve (WCAG 1.3.2 y 2.4.3).
 *
 * Criterio: se arregla reordenando el JSX, no con `tabIndex`, y donde el orden cambia por breakpoint manda el orden lógico del DOM.
 * Los pies de los diálogos (`flex-col-reverse … sm:flex-row`) son el caso abierto: ver PIES_DE_DIALOGO y docs/calidad/ls453-orden-de-lectura.md.
 *
 * Esta guardia busca las clases que reordenan lo visual (`tests/lib/orden-visual.ts`) y solo deja las de la lista, con su motivo.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { reordenesVisuales } from './lib/orden-visual'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const clases = (t: string) => reordenesVisuales(t).map((r) => r.clase)

describe('LS453 · analizador (autotest)', () => {
  it('ve las clases que reordenan, con o sin prefijo de breakpoint', () => {
    expect(clases('const a = <div className="flex flex-col-reverse sm:flex-row-reverse" />')).toEqual(['flex-col-reverse', 'flex-row-reverse'])
    expect(clases('const a = <i className="order-last sm:order-none md:order-3" />')).toEqual(['order-last', 'order-none', 'order-3'])
    expect(clases('const a = <i className="col-start-2 row-start-1" />')).toEqual(['col-start-2', 'row-start-1'])
  })
  it('también dentro de cn(…) y plantillas', () => {
    expect(clases('const a = cn("flex", ok && "flex-col-reverse")')).toEqual(['flex-col-reverse'])
    expect(clases('const a = `p-2 ${x} order-first`')).toEqual(['order-first'])
  })
  it('no confunde con border-*, reorder- ni flex-col', () => {
    expect(clases('const a = <i className="border-borde flex-col reorder-x order-b" />')).toEqual([])
  })
})

/** Pie de diálogo shadcn: `flex-col-reverse gap-2 sm:flex-row sm:justify-end` (o el pegajoso de «Armar diagnóstico»). */
const MOTIVO_DEL_PIE = 'pie de diálogo shadcn: Cancelar primero en el DOM, el principal arriba en celular; pendiente de decisión de Mauro (LS453)'
const PIES_DE_DIALOGO: string[] = [
  "components/docente/armar-diagnostico.tsx",
  "components/docente/como-das-clases.tsx",
  "components/docente/grupo/confirmar-cerrar-grupo.tsx",
  "components/docente/grupo/crear-grupo.tsx",
  "components/docente/grupo/diagnosticos-del-grupo.tsx",
  "components/docente/grupo/pagina-del-grupo.tsx",
  "components/docente/grupo/planilla-del-grupo.tsx",
  "components/docente/grupo/tareas-del-grupo.tsx",
  "components/docente/mis-alumnos.tsx",
  "components/docente/quitar-alumnos.tsx",
  "components/docente/seccion-diagnostico.tsx",
  "components/quiz-borrador.tsx",
  "components/sistema/aviso-de-cambios-sin-guardar.tsx",
  "components/quiz-engine.tsx",
  "components/ui/alert-dialog.tsx",
  "components/ui/dialog.tsx"
]

/** Lo que se queda, con su motivo. Cada entrada tiene que seguir haciendo falta. */
const EXCEPCIONES: Record<string, { clases: string[]; porque: string }> = {
  ...Object.fromEntries(PIES_DE_DIALOGO.map((rel) => [rel, { clases: ['flex-col-reverse'], porque: MOTIVO_DEL_PIE }])),
  'components/ui/toast.tsx': {
    clases: ['flex-col-reverse'],
    porque: 'la pila de avisos de Radix en celular: el aviso nuevo se ve arriba; es una región viva (se lee por llegada) y no hay un orden de Tab entre avisos que se contradiga con lo que se ve',
  },
  'components/ui/card.tsx': {
    clases: ['col-start-2', 'row-start-1'],
    porque: '`CardAction` va después del título y la descripción en el DOM y se dibuja arriba a la derecha: se lee título, descripción y acción, que es el orden lógico; la grilla solo lo acomoda al costado',
  },
  'components/docente/esqueletos.tsx': {
    clases: ['order-3', 'order-none'],
    porque: 'esqueleto de carga: sin foco ni texto, copia la forma de la fila de mis-alumnos',
  },
  'components/docente/mis-alumnos.tsx': {
    clases: ['order-3', 'order-last', 'order-none', 'flex-col-reverse'],
    porque:
      'fila de alumno: en celular los temas (chips, que no se enfocan) bajan a un renglón propio y el aviso del programa y «Cargar preparación» al final. Tab sigue el orden visual (enlace del alumno, quitar, avisos); solo los chips se leen antes del botón de quitar, que es lo más significativo (los datos del alumno antes de su acción). En escritorio no hay `order`',
  },
}

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) fuentes(ruta, salida)
    else if (nombre.endsWith('.tsx') && !/\.test\./.test(nombre)) salida.push(ruta)
  }
  return salida
}

describe('LS453 · el orden del DOM es el que se ve', () => {
  const hallados = new Map<string, Set<string>>()
  for (const f of [...fuentes(join(RAIZ, 'app')), ...fuentes(join(RAIZ, 'components'))]) {
    const rel = f.slice(RAIZ.length + 1).replace(/\\/g, '/')
    for (const r of reordenesVisuales(leerFuente(f), rel)) (hallados.get(rel) ?? hallados.set(rel, new Set()).get(rel)!).add(r.clase)
  }

  it('solo hay reordenes en la lista', () => {
    const sueltos: string[] = []
    for (const [rel, cs] of hallados) for (const c of cs) if (!EXCEPCIONES[rel]?.clases.includes(c)) sueltos.push(`${rel}: ${c}`)
    expect(sueltos, 'reordená el JSX (y dejá la vista siguiendo al DOM) o agregalo a EXCEPCIONES con motivo').toEqual([])
  })

  it('cada excepción sigue haciendo falta', () => {
    for (const [rel, { clases: cs }] of Object.entries(EXCEPCIONES)) for (const c of cs) expect(hallados.get(rel)?.has(c), `${rel}: ${c} ya no hace falta`).toBe(true)
  })

  it('los pies de diálogo siguen el patrón conocido: el reverso es solo de celular (sm:flex-row lo vuelve a la fila)', () => {
    for (const rel of PIES_DE_DIALOGO) {
      const fuente = leerFuente(join(RAIZ, rel))
      const conReverso = fuente.split('\n').filter((l) => l.includes('flex-col-reverse'))
      expect(conReverso.length, rel).toBeGreaterThan(0)
      for (const l of conReverso) expect(l, `${rel}: un flex-col-reverse fuera del patrón de pie de diálogo`).toMatch(/flex-col-reverse[^"']*sm:flex-row/)
    }
    for (const rel of ['components/ui/dialog.tsx', 'components/ui/alert-dialog.tsx']) expect(PIES_DE_DIALOGO).toContain(rel)
  })
})
