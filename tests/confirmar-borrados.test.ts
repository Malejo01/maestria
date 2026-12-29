import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * LS444 · Lo que no tiene vuelta atrás se confirma, con nombre, con el foco en «Cancelar».
 *
 *  1. Todo botón destructivo (`variante="destructivo"`, o `variant="destructive"` de `Button`) está en un archivo que lo
 *     confirma: un `ConfirmarAccion` / `AlertDialog`, o un `Dialog` con `autoFocus` en «Cancelar». Las excepciones
 *     tienen motivo (por ejemplo: ya tiene «Deshacer»).
 *  2. Todo archivo que manda un `DELETE` desde un componente confirma antes, o está en la lista con su motivo.
 *  3. El `ConfirmarAccion` pide un título que se arma con el nombre (una llamada con argumento), nunca un texto fijo.
 *  4. Nadie arma «el botón rojo» a mano con `border-flojo text-flojo hover:…` sobre un `Boton`: existe la variante.
 */
const RAIZ = path.resolve(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx?$/.test(nombre) && !/\.test\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}
const rel = (ruta: string) => path.relative(RAIZ, ruta).split(path.sep).join('/')
const FUENTES = [...archivos(path.join(RAIZ, 'components')), ...archivos(path.join(RAIZ, 'app'))]
const leer = (ruta: string) => readFileSync(ruta, 'utf8')

interface Hallazgos {
  destructivos: number
  confirma: boolean
  delete: boolean
  titulosFijos: number
  botonRojoAMano: number
}

function mirar(fuente: string, nombre = 'x.tsx'): Hallazgos {
  const sf = ts.createSourceFile(nombre, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const h: Hallazgos = { destructivos: 0, confirma: false, delete: false, titulosFijos: 0, botonRojoAMano: 0 }
  let hayDialog = false
  let hayAutoFocus = false
  const visitar = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const tag = n.tagName.getText(sf)
      if (tag === 'ConfirmarAccion' || tag === 'AlertDialog') h.confirma = true
      if (tag === 'Dialog') hayDialog = true
      for (const a of n.attributes.properties) {
        if (!ts.isJsxAttribute(a)) continue
        const nom = a.name.getText(sf)
        const valor = a.initializer && ts.isStringLiteral(a.initializer) ? a.initializer.text : null
        if (nom === 'autoFocus') hayAutoFocus = true
        if ((nom === 'variante' && valor === 'destructivo') || (nom === 'variant' && valor === 'destructive' && tag === 'Button')) h.destructivos++
        if (tag === 'ConfirmarAccion' && nom === 'titulo') {
          const e = a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined
          const conNombre = !!e && ((ts.isCallExpression(e) && e.arguments.length > 0) || ts.isTemplateExpression(e))
          if (!conNombre) h.titulosFijos++
        }
        if (tag === 'Boton' && nom === 'className' && valor && /border-flojo/.test(valor) && /hover:border-flojo/.test(valor)) h.botonRojoAMano++
      }
    }
    if (ts.isPropertyAssignment(n) && n.name.getText(sf) === 'method' && ts.isStringLiteral(n.initializer) && n.initializer.text === 'DELETE') h.delete = true
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  if (hayDialog && hayAutoFocus) h.confirma = true
  return h
}

/** Con motivo. Cada entrada tiene que seguir siendo necesaria (sin sobrantes). */
const DESTRUCTIVOS_SIN_DIALOGO: Record<string, string> = {
  'components/docente/revisar-cuestionario.tsx': 'Quitar una pregunta del borrador tiene «Deshacer» en el lugar (con el foco en él): no hace falta confirmar.',
}
const DELETE_SIN_CONFIRMAR_ACA: Record<string, string> = {
  'components/docente/grupo/planilla-de-tarea.tsx': 'EQE6.1 · «Quitarle el plazo» no borra nada de nadie: lo entregado queda, y se le vuelve a dar desde el mismo menú.',
  'components/docente/use-panel-docente.ts': 'Borra la materia y la tarea, pero la confirmación vive en quien lo llama: mis-materias.tsx y mis-tareas.tsx (los tests de abajo lo exigen).',
  'components/institucion/seguimiento/sugerir-al-curso.tsx': 'CI3 · «Quitar» la sugerencia no borra nada de nadie: son tres temas que la docente vuelve a marcar en segundos, vence sola a los 7 días y no hay datos de alumnos en juego.',
}

/** Un `Boton` con borde «flojo» que NO es destructivo: es un aviso de atención. */
const BORDE_FLOJO_QUE_NO_BORRA: Record<string, string> = {
  'components/docente/mis-tareas.tsx': '«Corregir tipos» marca preguntas que necesitan atención; no borra nada.',
}

const POR_ARCHIVO = new Map(FUENTES.map((f) => [rel(f), mirar(leer(f), f)]))

describe('LS444 · confirmar lo que no tiene vuelta atrás', () => {
  it('autotest: el mirador distingue lo que debe', () => {
    expect(mirar('export const a = <Boton variante="destructivo">x</Boton>').destructivos).toBe(1)
    expect(mirar('export const a = <Button variant="destructive">x</Button>').destructivos).toBe(1)
    expect(mirar('export const a = <Toast variant="destructive">x</Toast>').destructivos).toBe(0)
    expect(mirar('export const a = <ConfirmarAccion titulo="¿Seguro?" />').titulosFijos).toBe(1)
    expect(mirar('export const a = <ConfirmarAccion titulo={T.titulo(nombre)} />').titulosFijos).toBe(0)
    expect(mirar('export const a = <ConfirmarAccion titulo={T.titulo} />').titulosFijos).toBe(1)
    expect(mirar('export const a = <Dialog><Boton autoFocus>No</Boton></Dialog>').confirma).toBe(true)
    expect(mirar('export const a = <Dialog><Boton>No</Boton></Dialog>').confirma).toBe(false)
    expect(mirar("export const a = fetch('/x', { method: 'DELETE' })").delete).toBe(true)
    expect(mirar('export const a = <Boton className="border-flojo text-flojo hover:border-flojo">x</Boton>').botonRojoAMano).toBe(1)
  })

  it('todo botón destructivo está en un archivo que confirma (o en la lista con motivo)', () => {
    const sueltos = [...POR_ARCHIVO].filter(([a, h]) => h.destructivos > 0 && !h.confirma && !(a in DESTRUCTIVOS_SIN_DIALOGO)).map(([a]) => a)
    expect(sueltos, `Botón destructivo sin confirmación: ${sueltos.join(', ')}`).toEqual([])
  })

  it('la lista de destructivos sin diálogo no tiene sobrantes', () => {
    for (const a of Object.keys(DESTRUCTIVOS_SIN_DIALOGO)) {
      const h = POR_ARCHIVO.get(a)
      expect(h && h.destructivos > 0 && !h.confirma, `${a} ya no es una excepción`).toBe(true)
    }
  })

  it('todo componente que manda un DELETE confirma antes (o está en la lista con motivo)', () => {
    const sueltos = [...POR_ARCHIVO]
      .filter(([a, h]) => h.delete && !h.confirma && !(a in DELETE_SIN_CONFIRMAR_ACA))
      .map(([a]) => a)
    expect(sueltos, `DELETE sin confirmación: ${sueltos.join(', ')}`).toEqual([])
    for (const a of Object.keys(DELETE_SIN_CONFIRMAR_ACA)) {
      const h = POR_ARCHIVO.get(a)
      expect(h && h.delete && !h.confirma, `${a} ya no es una excepción`).toBe(true)
    }
  })

  it('quien llama a borrar materia y tarea (use-panel-docente) las confirma con ConfirmarAccion', () => {
    for (const a of ['components/docente/mis-materias.tsx', 'components/docente/mis-tareas.tsx']) {
      expect(POR_ARCHIVO.get(a)?.confirma, a).toBe(true)
    }
  })

  it('el título de cada ConfirmarAccion se arma con el nombre de lo que se pierde', () => {
    const fijos = [...POR_ARCHIVO].filter(([, h]) => h.titulosFijos > 0).map(([a]) => a)
    expect(fijos, `Título sin nombre: ${fijos.join(', ')}`).toEqual([])
    const usan = [...POR_ARCHIVO].filter(([, h]) => h.confirma).length
    expect(usan).toBeGreaterThan(8)
  })

  it('nadie arma el botón destructivo a mano sobre un Boton', () => {
    const manos = [...POR_ARCHIVO].filter(([a, h]) => h.botonRojoAMano > 0 && !(a in BORDE_FLOJO_QUE_NO_BORRA)).map(([a]) => a)
    for (const a of Object.keys(BORDE_FLOJO_QUE_NO_BORRA)) expect((POR_ARCHIVO.get(a)?.botonRojoAMano ?? 0) > 0, `${a} ya no es una excepción`).toBe(true)
    expect(manos, `Usá variante="destructivo": ${manos.join(', ')}`).toEqual([])
  })

  it('la variante destructiva sale de los tokens (color «flojo»), sin hexadecimales ni rojo literal', () => {
    const boton = leer(path.join(RAIZ, 'components/sistema/boton.tsx'))
    const linea = boton.split('\n').find((l) => /^\s*destructivo:\s*$/.test(l)) ? boton.split('\n')[boton.split('\n').findIndex((l) => /^\s*destructivo:\s*$/.test(l)) + 1] : ''
    expect(linea).toContain('text-flojo')
    expect(linea).toContain('border-flojo')
    expect(linea).not.toMatch(/#[0-9a-f]{3,8}\b|\bred-|rgb\(/i)
  })

  it('los diálogos de confirmación que no son ConfirmarAccion dejan el foco inicial en «Cancelar»', () => {
    for (const a of [
      'components/docente/grupo/planilla-del-grupo.tsx',
      'components/docente/mis-alumnos.tsx',
      'components/docente/quitar-alumnos.tsx',
      'components/docente/grupo/tareas-del-grupo.tsx',
      'components/quiz-borrador.tsx',
      'components/teacher-quiz-review.tsx',
      'components/docente/compartir-informe.tsx',
    ]) {
      expect(leer(path.join(RAIZ, a)), a).toMatch(/autoFocus/)
    }
    // LS490 · Gestión de la institución y archivar un programa ya usan ConfirmarAccion (foco inicial en «Cancelar» incluido).
    for (const a of ['components/institucion/gestion-de-la-institucion.tsx', 'components/admin/editor-de-programa.tsx']) {
      expect(POR_ARCHIVO.get(a)?.confirma, a).toBe(true)
    }
  })
})
