import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import * as textos from '@/lib/textos'
import { leerFuente, veredictos } from './lib/fuente'

const RAIZ = join(__dirname, '..')
/**
 * CM5 · Filtro previo: el analizador solo mira etiquetas `EstadoVacio`; sin esa palabra en el texto no puede decir nada, así que no se
 * arma el AST. Un test comprueba que todo lo que el analizador encuentra tiene su pista. Los veredictos: un archivo que ya pasó (mismo
 * tamaño y fecha, y la misma regla: este archivo entra en el nombre del caché) no se vuelve a abrir.
 */
const PISTA = /EstadoVacio/
const yaBien = veredictos('estados-vacios', __filename)

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** Los `<EstadoVacio>` de un archivo que no dicen qué hacer ni explican nada más que el título. */
export function vaciosSinDetalleNiAccion(texto: string, nombre = 'x.tsx'): string[] {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const faltan: string[] = []
  const visitar = (nodo: ts.Node) => {
    if ((ts.isJsxOpeningElement(nodo) || ts.isJsxSelfClosingElement(nodo)) && nodo.tagName.getText(fuente) === 'EstadoVacio') {
      const nombres = nodo.attributes.properties.filter(ts.isJsxAttribute).map((a) => a.name.getText(fuente))
      const conSpread = nodo.attributes.properties.some(ts.isJsxSpreadAttribute)
      if (!conSpread && !(nombres.includes('titulo') && (nombres.includes('detalle') || nombres.includes('accion')))) {
        faltan.push(`línea ${fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line + 1}`)
      }
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(fuente)
  return faltan
}

/** El valor de un texto de `lib/textos.ts` a partir de su ruta («MIS_TAREAS.vacio.titulo»). */
function texto(ruta: string): string {
  const [nombre, ...camino] = ruta.split('.')
  let valor: unknown = (textos as Record<string, unknown>)[nombre]
  for (const parte of camino) valor = (valor as Record<string, unknown> | undefined)?.[parte]
  if (typeof valor !== 'string') throw new Error(`«${ruta}» no es un texto de lib/textos.ts`)
  return valor
}

/**
 * LS425 · Las pantallas que pueden quedar vacías, con el texto de su vacío y el test que lo prueba. Cada una tiene que decir
 * qué pasa y, si hay algo para hacer, ofrecerlo. Una pantalla nueva con lista se suma acá, con su test.
 */
const PANTALLAS: { pantalla: string; componente: string; textos: string[]; test: string }[] = [
  { pantalla: 'Docente · Mis materias', componente: 'components/docente/mis-materias.tsx', textos: ['MIS_MATERIAS.vacio.titulo', 'MIS_MATERIAS.vacio.crear'], test: 'components/docente/mis-materias.test.tsx' },
  { pantalla: 'Docente · Mis alumnos', componente: 'components/docente/mis-alumnos.tsx', textos: ['MIS_ALUMNOS.vacio.titulo', 'MIS_ALUMNOS.sinMateria.titulo'], test: 'components/docente/mis-alumnos.test.tsx' },
  { pantalla: 'Docente · Mis cursos', componente: 'components/docente/mis-grupos.tsx', textos: ['MIS_GRUPOS.vacio.titulo', 'MIS_GRUPOS.particular.vacio.titulo'], test: 'components/docente/mis-grupos.test.tsx' },
  { pantalla: 'Docente · Mis tareas', componente: 'components/docente/mis-tareas.tsx', textos: ['MIS_TAREAS.vacio.titulo', 'MIS_TAREAS.sinHechas.titulo', 'MIS_TAREAS.sinDelTipo', 'MIS_TAREAS.verTodas'], test: 'components/docente/mis-tareas.test.tsx' },
  { pantalla: 'Docente · Banco', componente: 'components/docente/banco-de-preguntas.tsx', textos: ['BANCO.sinPreguntas.titulo', 'BANCO.vacio.titulo', 'BANCO.vacio.limpiar'], test: 'components/estados-vacios-ls425.test.tsx' },
  { pantalla: 'Docente · Buzón de reportes (admin)', componente: 'components/admin/buzon-de-reportes.tsx', textos: ['BUZON.vacio'], test: 'components/estados-vacios-ls425.test.tsx' },
  { pantalla: 'Docente · Planilla del grupo', componente: 'components/docente/grupo/planilla-del-grupo.tsx', textos: ['PAGINA_DEL_GRUPO.planilla.vacio.copiar', 'PAGINA_DEL_GRUPO.planilla.vacio.cerrado'], test: 'components/docente/grupo/planilla-del-grupo.test.tsx' },
  { pantalla: 'Docente · Tareas del grupo', componente: 'components/docente/grupo/tareas-del-grupo.tsx', textos: ['PAGINA_DEL_GRUPO.tareas.vacio.titulo'], test: 'components/docente/grupo/tareas-del-grupo.test.tsx' },
  { pantalla: 'Docente · Diagnósticos del grupo', componente: 'components/docente/grupo/diagnosticos-del-grupo.tsx', textos: ['PAGINA_DEL_GRUPO.diagnosticos.vacio.titulo', 'PAGINA_DEL_GRUPO.diagnosticos.vacio.armar'], test: 'components/estados-vacios-ls425.test.tsx' },
  { pantalla: 'Docente · Diagnóstico de la ficha', componente: 'components/docente/seccion-diagnostico.tsx', textos: ['DIAGNOSTICO.vacio', 'DIAGNOSTICO.armar'], test: 'components/estados-vacios-ls425.test.tsx' },
  { pantalla: 'Docente · Esta semana', componente: 'components/docente/esta-semana.tsx', textos: ['ESTA_SEMANA.vacio.detalle'], test: 'components/docente/esta-semana.test.tsx' },
  { pantalla: 'Alumno · Mis tareas', componente: 'components/alumno/mis-aulas.tsx', textos: ['MIS_TAREAS_ALUMNO.sinGrupo.titulo', 'MIS_TAREAS_ALUMNO.sinGrupo.accion'], test: 'components/alumno/mis-aulas-codigo.test.tsx' },
  { pantalla: 'Alumno · Historial', componente: 'app/(app)/history/historial-cliente.tsx', textos: ['MI_PROGRESO.sinIntentos', 'MI_PROGRESO.empezar'], test: 'app/(app)/history/historial-cliente.test.tsx' },
  { pantalla: 'Alumno · Errores que se repiten', componente: 'app/(app)/history/historial-cliente.tsx', textos: ['MI_PROGRESO.sinPendientes.titulo', 'MI_PROGRESO.sinPendientes.detalle'], test: 'app/(app)/history/historial-cliente.test.tsx' },
  { pantalla: 'Alumno · Mis materias (autodidacta)', componente: 'app/(app)/autodidacta/autodidacta-cliente.tsx', textos: ['AUTODIDACTA.entradaDetalle', 'AUTODIDACTA.ninguna'], test: 'app/(app)/autodidacta/page.test.tsx' },
  { pantalla: 'Alumno · Avisos', componente: 'components/sistema/campanita.tsx', textos: [], test: 'components/sistema/campanita.test.tsx' },
]

describe('estados vacíos · LS425', () => {
  it('detecta un estado vacío sin detalle ni acción', () => {
    expect(vaciosSinDetalleNiAccion('const a = <EstadoVacio titulo="x" />')).toEqual(['línea 1'])
    expect(vaciosSinDetalleNiAccion('const a = <EstadoVacio titulo="x" detalle="y" />')).toEqual([])
    expect(vaciosSinDetalleNiAccion('const a = <EstadoVacio titulo="x" accion={b} />')).toEqual([])
  })

  it('el filtro previo no esconde nada: todo lo que detecta el analizador tiene una pista en el texto', () => {
    for (const malo of ['const a = <EstadoVacio titulo="x" />', 'const a = <EstadoVacio />', 'const a = <EstadoVacio titulo="x"></EstadoVacio>']) {
      expect(vaciosSinDetalleNiAccion(malo), malo).not.toEqual([])
      expect(PISTA.test(malo), malo).toBe(true)
    }
  })

  it('todo <EstadoVacio> de la app tiene título y, además, un detalle o una acción: nada de «No hay datos» a secas', () => {
    const mal: string[] = []
    for (const ruta of [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))]) {
      const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
      const firma = yaBien.medir(rel) // antes de leer
      if (yaBien.pasoYa(rel, firma)) continue
      const fuente = leerFuente(ruta, 'utf8')
      const faltan = PISTA.test(fuente) ? vaciosSinDetalleNiAccion(fuente, rel) : []
      if (faltan.length > 0) mal.push(`${rel} ${faltan.join(', ')}`)
      else yaBien.anotar(rel, firma)
    }
    expect(mal).toEqual([])
  })

  for (const p of PANTALLAS) {
    it(`${p.pantalla}: el componente existe, su vacío tiene texto y el test lo prueba`, () => {
      expect(existsSync(join(RAIZ, p.componente)), p.componente).toBe(true)
      expect(existsSync(join(RAIZ, p.test)), p.test).toBe(true)
      const prueba = readFileSync(join(RAIZ, p.test), 'utf8')
      for (const ruta of p.textos) {
        const valor = texto(ruta)
        expect(valor.trim().length, ruta).toBeGreaterThan(8)
        // El test nombra el texto por su ruta (con cualquier alias del objeto) o por su valor literal.
        const cola = ruta.split('.').slice(-2).join('.')
        const ultimo = ruta.split('.').slice(-1)[0]
        expect(prueba.includes(valor) || prueba.includes(cola) || (ruta.split('.').length === 2 && prueba.includes(`.${ultimo}`)), `${p.test} no prueba «${ruta}»`).toBe(true)
      }
    })
  }
})
