import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { analizar, arbolDeTextos } from './ayudas/textos-sin-uso'

/**
 * LS467 · Ninguna clave de `lib/textos.ts` queda sin uso. «Uso» = lo alcanza algún archivo de `app/`, `components/`, `lib/`, `hooks/`
 * o `scripts/` (por la cadena `T.sub.clave`, por un alias o desestructurado) o lo arma otra clave del propio `textos.ts`.
 * Un objeto que se pasa entero o se indexa con una variable (`T.tipos[x]`) da por usado todo lo de adentro: se informa, no se borra.
 *
 * La lista de excepciones SOLO SE ACHICA: una clave nueva sin uso rompe este test, y una excepción que ya se usa (o ya no existe)
 * también, para que se saque de la lista.
 */
const RAIZ = path.resolve(__dirname, '..')

/** Con motivo. Sale de acá apenas la clave se use o se borre. */
const EXCEPCIONES: Record<string, string> = {
  'PASES_DEL_INSTITUTO.descripciones.mesa_materia': 'COM4c la deja escrita; COM4d la dibuja en la caja del pase de la materia.',
  'PASES_DEL_INSTITUTO.descripciones.mesa_todas': 'COM4c la deja escrita; COM4d la dibuja en la caja del pase de la materia.',
  'PASES_DEL_INSTITUTO.descripciones.cuatrimestral': 'COM4c la deja escrita; COM4d la dibuja en la caja del pase de la materia.',
  'VOCABULARIO.temario': 'Glosario del producto (qué palabra va y cuál no): documenta el vocabulario, no se consume.',
  'VOCABULARIO.tarea': 'Glosario del producto.',
  'VOCABULARIO.desde': 'Glosario del producto.',
  'VOCABULARIO.hasta': 'Glosario del producto.',
  'VOCABULARIO.planOficial': 'Glosario del producto.',
  'VOCABULARIO.comoDasLaMateria': 'Glosario del producto.',
  'PRIMEROS_PASOS.progreso': 'Solo lo lee un test; la pantalla ya no lo muestra. Revisar si el test sigue haciendo falta.',
  'PAGINA_DEL_GRUPO.planilla.verFicha': 'Solo lo lee un test.',
  'PAGINA_DEL_GRUPO.tareas.pendientes': 'Solo lo lee un test.',
  'MI_PROGRESO.temasDeLaMateria': 'Solo lo lee un test.',
  'AUTODIDACTA.guardado': 'Solo lo lee un test.',
  'PREPARAR.programa.entrar': 'Solo lo lee un test.',
  'BANCO_GUARDADAS.guardarAria': 'Solo lo lee un test.',
  'REPARTO.sinActualizar': 'Solo lo lee un test.',
  'PRACTICA_SIN_CUENTA.invitado.practicaDetalle': 'Solo lo lee un test.',
  'PRACTICA_SIN_CUENTA.invitado.crearCuenta': 'Solo lo lee un test.',
  'PRACTICA_SIN_CUENTA.muestra.nivelInvalido': 'Solo lo lee un test.',
  'ERRORES.guardarCuestionario.detalle': 'Solo lo lee un test.',
  'ERRORES.leerArchivo': 'Solo lo lee un test.',
  'ERRORES.guiarLectura.titulo': 'Solo lo lee un test.',
  'ERRORES.guiarLectura.detalle': 'Solo lo lee un test.',
  'COMO_HAGO.menu': 'El ítem «¿Cómo hago…?» salió del menú; un test comprueba que no esté.',
  'TITULOS.progresoPorTema': 'Solo lo lee un test.',
}

const temporales: string[] = []
afterAll(() => temporales.forEach((d) => rmSync(d, { recursive: true, force: true })))

function proyecto(textos: string, archivos: Record<string, string>): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'textos-'))
  temporales.push(dir)
  mkdirSync(path.join(dir, 'lib'), { recursive: true })
  writeFileSync(path.join(dir, 'lib/textos.ts'), textos)
  for (const [nombre, fuente] of Object.entries(archivos)) {
    mkdirSync(path.dirname(path.join(dir, nombre)), { recursive: true })
    writeFileSync(path.join(dir, nombre), fuente)
  }
  return dir
}

describe('LS467 · textos sin uso', () => {
  it('autotest: sigue accesos directos, alias, desestructurado, prefijos y escapes', () => {
    const textos = `
export const A = { usada: 'x', muerta: 'y', sub: { uno: 'a', dos: 'b', tres: 'c' }, lista: ['a', 'b'], mapa: { p: 'p', q: 'q' }, otra: { z: 'z', w: 'w' } } as const
export const B = { nunca: 'n' } as const
export const C = { t: 'cinco', armada: \`\${'x'} y\` } as const
export const D = { base: 'b', derivada: C.t } as const
`
    const dir = proyecto(textos, {
      'components/a.tsx': `
import { A as T, C } from '@/lib/textos'
import { A as Otro } from '@/lib/textos'
export function F(x: string) {
  const S = T.sub
  const { dos } = T.sub
  const todo = Object.keys(T.mapa)
  return [T.usada, S.uno, dos, T.lista.map((l) => l), T.mapa[x as 'p'], C.t, todo, Otro.otra['z']]
}`,
    })
    const r = analizar(dir)
    expect(r.sinUso.sort()).toEqual(['A.muerta', 'A.otra.w', 'A.sub.tres', 'B.nunca', 'C.armada', 'D.base', 'D.derivada'].sort())
    expect(r.dinamicas).toContain('A.mapa')
    expect(r.exportacionesSinImportar).toContain('B')
  })

  it('LS482 · un texto que cita la ayuda (negrita o «cita») cuenta como usado; la clave que nadie cita sigue sin uso', () => {
    const textos = `
export const A = { soloLaAyuda: 'Mandar la tarea', conCita: 'Ver el grupo', nadie: 'Texto huérfano', otraClave: 'Mandar la tareas' } as const
`
    const dir = proyecto(textos, {
      'content/ayuda/mandar.md': 'Tocá **Mandar la tarea** y después «Ver el grupo». Nada de «Mandar la tare».',
    })
    const r = analizar(dir)
    expect(r.sinUso.sort()).toEqual(['A.nadie', 'A.otraClave'])
  })

  it('LS482 · sin content/ayuda el resultado es el de siempre', () => {
    const dir = proyecto("export const A = { x: 'Hola' } as const", {})
    expect(analizar(dir).sinUso).toEqual(['A.x'])
  })

  it('autotest: el árbol incluye las claves anidadas', () => {
    const arbol = arbolDeTextos("export const X = { a: { b: { c: 'x' } }, f: (n: number) => 'y' } as const")
    const rutas: string[] = []
    const ir = (n: { ruta: string; hoja: boolean; hijos: never[] }) => (n.hoja ? rutas.push(n.ruta) : (n.hijos as unknown as (typeof n)[]).forEach(ir))
    ir(arbol.get('X') as never)
    expect(rutas).toEqual(['X.a.b.c', 'X.f'])
  })

  const real = analizar(RAIZ)

  it('el análisis ve la aplicación real', () => {
    expect(real.totalHojas).toBeGreaterThan(3000)
    expect(real.dinamicas.length).toBeGreaterThan(20)
  })

  it('ninguna clave de textos.ts queda sin uso (fuera de la lista con motivo)', () => {
    const nuevas = real.sinUso.filter((r) => !(r in EXCEPCIONES))
    expect(nuevas, `Claves de lib/textos.ts que nadie usa (borralas, o ponelas en EXCEPCIONES con motivo):\n${nuevas.join('\n')}`).toEqual([])
  })

  it('la lista de excepciones no tiene sobrantes: cada una sigue sin uso', () => {
    const sobrantes = Object.keys(EXCEPCIONES).filter((r) => !real.sinUso.includes(r))
    expect(sobrantes, `Ya se usan o ya no existen (sacalas de EXCEPCIONES): ${sobrantes.join(', ')}`).toEqual([])
  })
})
