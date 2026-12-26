import { describe, it, expect } from 'vitest'
import ts from 'typescript'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * LS474 · `autoFocus` (WCAG 2.4.3 y 3.2.1). Un campo con foco inicial en una pantalla a la que se llega navegando abre el
 * teclado del celular sin que nadie lo pida y mueve el contexto. Sólo se permite donde el foco lo pidió una acción de la
 * persona: un diálogo o un aviso que se abre por un toque, o un paso que aparece al enviar el anterior. En los diálogos
 * destructivos el foco inicial va a «Cancelar», nunca al botón que destruye (LS444). El foco al navegar lo maneja
 * `lib/foco-al-navegar.ts`.
 *
 * Cada `autoFocus` permitido: archivo -> { cuántos, motivo }. Cualquiera nuevo (o más de los anotados) falla.
 */
const RAIZ = process.cwd()
const CANCELAR = 'confirmación que se abre por un toque: el foco inicial va a «Cancelar», no al botón que destruye'

const PERMITIDOS: Record<string, { cantidad: number; motivo: string }> = {
  'components/docente/compartir-informe.tsx': { cantidad: 1, motivo: `«¿Revocar?» inline. ${CANCELAR}` },
  'components/docente/grupo/confirmar-cerrar-grupo.tsx': { cantidad: 1, motivo: `diálogo de cerrar el grupo. ${CANCELAR}` },
  'components/docente/grupo/planilla-del-grupo.tsx': { cantidad: 1, motivo: `diálogo de quitar de la planilla. ${CANCELAR}` },
  'components/docente/grupo/tareas-del-grupo.tsx': { cantidad: 1, motivo: `diálogo de quitar una tarea. ${CANCELAR}` },
  'components/docente/mis-alumnos.tsx': { cantidad: 1, motivo: `diálogo de quitar una invitación. ${CANCELAR}` },
  'components/docente/quitar-alumnos.tsx': { cantidad: 1, motivo: `diálogo de quitar alumnos. ${CANCELAR}` },
  'components/quiz-borrador.tsx': { cantidad: 1, motivo: `diálogo de «Empezar de nuevo». ${CANCELAR}` },
  'components/sistema/boton-que-espera.tsx': { cantidad: 1, motivo: 'aviso de «ya lo tenemos»: se abre porque la persona tocó el botón, y con el foco un lector de pantalla lo lee (EQC2.2)' },
  'components/teacher-quiz-review.tsx': { cantidad: 3, motivo: `salir sin revisar, salir con cambios y quitar pregunta. ${CANCELAR}` },
  'components/entrada/ingreso-con-email.tsx': {
    cantidad: 1,
    motivo: 'el campo del código aparece al enviar el email (paso pedido por la persona); el del email NO lleva autoFocus: es una pantalla a la que se llega navegando',
  },
}

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === 'node_modules' || n === '.next' ? [] : archivos(p)
    return /\.tsx$/.test(n) && !/\.test\.tsx$/.test(n) ? [p] : []
  })
}

function cuentaDeAutoFocus(ruta: string): number {
  const sf = ts.createSourceFile(ruta, readFileSync(ruta, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let n = 0
  const ver = (nodo: ts.Node) => {
    if (ts.isJsxAttribute(nodo) && ts.isIdentifier(nodo.name) && nodo.name.text === 'autoFocus') n++
    ts.forEachChild(nodo, ver)
  }
  ver(sf)
  return n
}

const hallados: Record<string, number> = {}
for (const raiz of ['app', 'components']) {
  for (const f of archivos(join(RAIZ, raiz))) {
    const n = cuentaDeAutoFocus(f)
    if (n) hallados[relative(RAIZ, f).replace(/\\/g, '/')] = n
  }
}

describe('autoFocus (LS474)', () => {
  it('no hay autoFocus fuera de la lista con motivo', () => {
    const nuevos = Object.entries(hallados).filter(([f, n]) => n > (PERMITIDOS[f]?.cantidad ?? 0))
    expect(nuevos, 'autoFocus nuevo: justificalo en PERMITIDOS (acción de la persona) o sacalo').toEqual([])
  })

  it('la lista no tiene entradas que ya no existen', () => {
    const sobran = Object.entries(PERMITIDOS).filter(([f, p]) => (hallados[f] ?? 0) !== p.cantidad)
    expect(sobran.map(([f]) => f)).toEqual([])
  })

  it('cada permitido dice por qué', () => {
    for (const p of Object.values(PERMITIDOS)) expect(p.motivo.length).toBeGreaterThan(20)
  })
})
