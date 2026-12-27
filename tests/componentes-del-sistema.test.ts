/**
 * LS490 · Lo que ya existe en components/sistema no se rehace a mano: sin `confirm()` nativo, sin spinner propio (`Cargando`) y
 * los diálogos `AlertDialog` sueltos solo donde hay motivo (lista con el porqué, y que sigue haciendo falta).
 */
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const RAIZ = path.resolve(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) archivos(p, salida)
    else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) salida.push(p)
  }
  return salida
}

const rel = (p: string) => path.relative(RAIZ, p).replace(/\\/g, '/')
const sinComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const FUENTES = [...archivos(path.join(RAIZ, 'components')), ...archivos(path.join(RAIZ, 'app'))]
  .map((p) => ({ a: rel(p), s: sinComentarios(fs.readFileSync(p, 'utf8')) }))
  .filter(({ a }) => !a.startsWith('components/ui/') && !a.startsWith('components/sistema/'))

/** Diálogos de confirmación a mano que NO son ConfirmarAccion, con el motivo. */
const ALERT_DIALOG_SUELTO: Record<string, string> = {
  'components/cuenta/dialogo-cambiar-de-vista.tsx': 'Confirma un cambio de rol, no algo destructivo: su botón es el primario (ConfirmarAccion siempre es destructivo).',
  'components/quiz-engine.tsx': 'Cambios sin guardar de una pregunta: no es destructivo (propuesta para Mauro en ls490).',
  'components/admin/banco-del-programa.tsx': 'L9-2: «Armar banco» sin margen en el pozo de 24 h explica por qué y no ofrece confirmar (ConfirmarAccion siempre trae el botón).',
}

describe('LS490 · componentes del sistema', () => {
  it('nadie usa el confirm() nativo', () => {
    const malos = FUENTES.filter(({ s }) => /\b(?:window\.)?confirm\(/.test(s)).map(({ a }) => a)
    expect(malos, `Usá ConfirmarAccion: ${malos.join(', ')}`).toEqual([])
  })

  it('nadie dibuja su propio spinner: se usa <Cargando />', () => {
    const malos = FUENTES.filter(({ s }) => /animate-spin|\bLoader2\b|\bLoaderCircle\b/.test(s)).map(({ a }) => a)
    expect(malos, `Usá Cargando: ${malos.join(', ')}`).toEqual([])
  })

  it('un <AlertDialog> suelto solo en la lista con motivo, y la lista no tiene sobrantes', () => {
    const usan = FUENTES.filter(({ s }) => /<AlertDialog[\s>]/.test(s)).map(({ a }) => a)
    const sueltos = usan.filter((a) => !(a in ALERT_DIALOG_SUELTO))
    expect(sueltos, `Usá ConfirmarAccion: ${sueltos.join(', ')}`).toEqual([])
    for (const a of Object.keys(ALERT_DIALOG_SUELTO)) expect(usan, `${a} ya no es una excepción`).toContain(a)
  })
})
