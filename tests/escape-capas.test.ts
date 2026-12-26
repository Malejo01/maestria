import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

/**
 * LS477 · WCAG 2.1.2 y 1.4.13: las capas hechas a mano (sin Radix) responden a Escape.
 *
 * Una capa propia es un elemento con `role="dialog"`, `alertdialog`, `listbox`, `menu` o `tooltip` dibujado en JSX fuera de
 * `components/ui/` (esos son los primitivos de Radix, que ya manejan Escape, foco e inerte). Cada archivo que dibuja una tiene que
 * mencionar `Escape` (en su propio manejador) o figurar en la lista con la razón.
 */
const RAIZ = join(__dirname, '..')
const ROLES = new Set(['dialog', 'alertdialog', 'listbox', 'menu', 'tooltip'])

const SIN_ESCAPE: Record<string, string> = {
  'components/quiz-overlay.tsx':
    'COM9b · El cuestionario a pantalla completa es una pantalla de trabajo, no una ventana descartable: se sale con su botón «Salir» (que avisa si hay algo sin guardar), y Escape no tiene que tirar el intento. Es modal: el foco entra y da la vuelta, el fondo queda inerte y al cerrar el foco vuelve al botón que lo abrió. Lo prueba quiz-overlay.test.tsx.',
  'components/quiz-borrador.tsx':
    '«Tenés un cuestionario empezado» es una decisión obligatoria (seguir o empezar de nuevo): Escape no puede descartar el borrador ni elegir por la persona. Es modal: el foco entra y el fondo queda inerte. Lo prueba quiz-borrador-capa.test.tsx.',
  'components/autodidacta/borrador-del-trabajo-practico.tsx':
    '«Tenés un trabajo práctico empezado» es la misma decisión obligatoria que la del cuestionario (seguir o empezar de nuevo): Escape no puede borrar lo escrito ni elegir por la persona. Es modal: el foco entra, el fondo queda inerte y al cerrar el foco vuelve a la página. Lo prueba borrador-del-trabajo-practico.test.tsx.',
}

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const p = join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) salida.push(p)
  }
  return salida
}

/** Los roles de capa que el archivo dibuja como atributo JSX (no los que sólo menciona en un selector). */
export function capasDibujadas(ruta: string, fuente: string): string[] {
  const sf = ts.createSourceFile(ruta, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const roles: string[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isJsxAttribute(n) && n.name.getText() === 'role' && n.initializer && ts.isStringLiteral(n.initializer) && ROLES.has(n.initializer.text)) {
      roles.push(n.initializer.text)
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return roles
}

describe('capasDibujadas', () => {
  it('ve el atributo, no un selector en un string', () => {
    expect(capasDibujadas('x.tsx', `const a = <div role="dialog" />`)).toEqual(['dialog'])
    expect(capasDibujadas('x.tsx', `const a = document.querySelector('[role="dialog"]')`)).toEqual([])
    expect(capasDibujadas('x.tsx', `const a = <ul role="list" />`)).toEqual([])
  })
})

describe('LS477 · capas propias y Escape', () => {
  const conCapa: { rel: string; fuente: string }[] = []
  for (const dir of ['app', 'components']) {
    for (const abs of archivos(join(RAIZ, dir))) {
      const rel = abs.slice(RAIZ.length + 1).replace(/\\/g, '/')
      if (rel.startsWith('components/ui/')) continue
      const fuente = leerFuente(abs)
      if (capasDibujadas(rel, fuente).length > 0) conCapa.push({ rel, fuente })
    }
  }
  it('encuentra las capas conocidas (no está mirando vacío)', () => {
    const nombres = conCapa.map((c) => c.rel)
    expect(nombres).toEqual(expect.arrayContaining(['components/feedback-button.tsx', 'components/sistema/recorrido.tsx']))
  })
  it('cada archivo con una capa propia maneja Escape, o está en la lista con su razón', () => {
    const sin = conCapa.filter((c) => !/Escape/.test(c.fuente) && !(c.rel in SIN_ESCAPE)).map((c) => c.rel)
    expect(sin).toEqual([])
  })
  it('las excepciones siguen dibujando una capa y sin Escape (si cambia, se saca de la lista)', () => {
    for (const rel of Object.keys(SIN_ESCAPE)) {
      const c = conCapa.find((x) => x.rel === rel)
      expect(c, rel).toBeTruthy()
      expect(/Escape/.test(c!.fuente), rel).toBe(false)
    }
  })
})
