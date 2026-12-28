import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { leerFuente, veredictos } from './lib/fuente'

const RAIZ = join(__dirname, '..')
/**
 * CM5 · Filtro previo: el analizador solo mira `input`, `textarea`, `select`, `Input` y `Textarea`; sin ninguno de esos como etiqueta en
 * el texto no puede decir nada, así que no se arma el AST. Un test comprueba que todo lo que el analizador encuentra tiene su pista.
 * Los veredictos: un archivo que ya pasó sin campos sin declarar (mismo tamaño y fecha, y la misma regla: este archivo entra en el
 * nombre del caché) no se vuelve a abrir.
 */
const PISTA = /<(?:input|textarea|select|Input|Textarea)\b/
const yaBien = veredictos('campos-con-error', __filename)

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** Tipos de `<input>` que no escriben texto: no tienen un «error de validación» que anunciar. */
const TIPOS_SIN_TEXTO = new Set(['checkbox', 'radio', 'file', 'range', 'hidden', 'submit', 'button', 'color'])

/** Los campos de texto (input, textarea, select) de un archivo que no declaran `aria-invalid` ni lo reciben por un spread. */
export function camposSinAriaInvalid(texto: string, nombre = 'x.tsx'): string[] {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const faltan: string[] = []
  const visitar = (nodo: ts.Node) => {
    if (ts.isJsxOpeningElement(nodo) || ts.isJsxSelfClosingElement(nodo)) {
      const etiqueta = nodo.tagName.getText(fuente)
      if (['input', 'textarea', 'select', 'Input', 'Textarea'].includes(etiqueta)) {
        const atributos = nodo.attributes.properties
        const nombres = atributos.filter(ts.isJsxAttribute).map((a) => a.name.getText(fuente))
        const tipo = atributos.filter(ts.isJsxAttribute).find((a) => a.name.getText(fuente) === 'type')
        const valorDelTipo = tipo?.initializer && ts.isStringLiteral(tipo.initializer) ? tipo.initializer.text : null
        const conSpread = atributos.some(ts.isJsxSpreadAttribute)
        const sinTexto = (etiqueta === 'input' || etiqueta === 'Input') && valorDelTipo !== null && TIPOS_SIN_TEXTO.has(valorDelTipo)
        if (!sinTexto && !conSpread && !nombres.includes('aria-invalid')) {
          const { line } = fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente))
          faltan.push(`${etiqueta}:${line + 1}`)
        }
      }
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(fuente)
  return faltan
}

/**
 * LS412 · Los campos que tienen alguna validación declaran `aria-invalid` (a mano o con `propsDeError` / `Campo`).
 * Un campo de texto nuevo sin `aria-invalid` hace fallar esta prueba: hay que declararlo, o anotarlo acá con el motivo
 * por el que no tiene mensaje de error propio. (Se detecta estáticamente que el atributo esté; que el error se muestre
 * bien lo prueba cada formulario.)
 */
const SIN_ERROR_PROPIO: Record<string, { campos: number; motivo: string }> = {
  'app/(app)/teacher/diagnostico/vista.tsx': { campos: 1, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'app/admin/embudo/page.tsx': { campos: 2, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/admin/acreditar-plan.tsx': { campos: 6, motivo: 'Formulario del panel de admin: los errores del servidor salen en un aviso general del formulario (no hay validación de un campo).' },
  'components/admin/buzon-de-reportes.tsx': { campos: 1, motivo: 'Formulario del panel de admin: los errores del servidor salen en un aviso general del formulario (no hay validación de un campo).' },
  'components/admin/codigos.tsx': { campos: 8, motivo: 'Formulario del panel de admin: los errores del servidor salen en un aviso general del formulario (no hay validación de un campo).' },
  'components/admin/compartir-programa.tsx': { campos: 1, motivo: 'Campo de solo lectura (link para copiar): no se edita.' },
  'components/admin/editor-de-programa.tsx': { campos: 2, motivo: 'Formulario del panel de admin: los errores del servidor salen en un aviso general del formulario (no hay validación de un campo).' },
  'components/admin/gasto-anuncios.tsx': { campos: 3, motivo: 'Formulario del panel de admin: los errores del servidor salen en un aviso general del formulario; el único campo que se valida en el navegador (el monto) lleva aria-invalid.' },
  'components/admin/links-por-canal.tsx': { campos: 1, motivo: 'Campo de solo lectura (link para copiar): no se edita.' },
  'components/alumno/progreso/filtros-del-historial.tsx': { campos: 1, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/caparazon/buscador-de-la-barra.tsx': { campos: 1, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/institucion/cursos-de-la-coordinacion.tsx': { campos: 1, motivo: 'CP2 · «Buscar un curso» es una búsqueda: no tiene validación ni mensaje de error propio (sin resultados es un aviso de la lista, no un error del campo).' },
  'components/institucion/cursos-docente.tsx': { campos: 1, motivo: 'Campo de solo lectura (link del curso para copiar): no se edita. El nombre y el programa llevan aria-invalid.' },
  'components/institucion/seguimiento/seguimiento-del-curso.tsx': { campos: 3, motivo: 'BZ3 · Campo de solo lectura (el link nuevo del curso, para copiar): no se edita ni se valida. CM2 · «Ordenar por» es un filtro: no tiene validación ni mensaje de error propio. CN2 · «Buscar por nombre» es una búsqueda: no tiene validación ni mensaje de error propio (sin resultados es un aviso de la lista, no un error del campo).' },
  'components/docente/grupo/tarjetas-de-planilla.tsx': { campos: 1, motivo: 'EQB2.2 · «Ordenar por» en celular: un select de orden, sin validación ni error propio.' },
  'components/curriculum-selector.tsx': { campos: 2, motivo: '«Año de la carrera» es opcional y sin validación; el nombre de la carrera (obligatorio) lleva aria-required y no se puede enviar vacío (el botón queda apagado).' },
  'components/docente/agregar-alumno.tsx': { campos: 2, motivo: 'El link para copiar (solo lectura) y el tipo de preparación (opcional, sin error propio): los campos con validación del formulario ya llevan aria-invalid.' },
  'components/docente/armar-diagnostico.tsx': { campos: 1, motivo: 'Título propio opcional: no se valida.' },
  'components/docente/banco-con-armado.tsx': { campos: 1, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/docente/banco-de-preguntas.tsx': { campos: 2, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/docente/buscador-de-alumnos.tsx': { campos: 1, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/docente/compartir-informe.tsx': { campos: 1, motivo: 'Mensaje opcional para el informe: no se valida.' },
  'components/docente/contar-como-le-fue.tsx': { campos: 1, motivo: 'Texto libre opcional: no se valida.' },
  'components/docente/correcciones.tsx': { campos: 3, motivo: 'Las dos devoluciones son texto libre y el selector es un filtro: nada de eso se valida en el navegador; la nota (con su rango de 0 a 10) ya lleva aria-invalid.' },
  'components/docente/cortas-para-revisar.tsx': { campos: 1, motivo: 'Comentario opcional del docente: no se valida.' },
  'components/docente/editar-guardada.tsx': { campos: 4, motivo: 'Edición de texto de la tarea: no tiene validación propia en el navegador, el error de guardar es del pedido entero.' },
  'components/docente/elegir-alumnos.tsx': { campos: 1, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/docente/ficha-pedagogica.tsx': { campos: 6, motivo: 'Ficha opcional: todos los campos se pueden dejar vacíos; el que tiene validación (el nombre) lleva aria-invalid. La edad fuera de rango (1 a 119) se descarta sin avisar, sin mensaje de error propio.' },
  'components/docente/grupo/controles-de-planilla.tsx': { campos: 1, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/docente/grupo/traer-alumnos.tsx': { campos: 1, motivo: 'Elegir de qué grupo traer alumnos: el botón queda apagado hasta elegir.' },
  'components/docente/importar-alumnos.tsx': { campos: 2, motivo: 'El grupo de destino (siempre tiene uno) y el texto pegado, que se lee en vivo: lo que no sirve se dice en la vista previa. El selector de archivo sí lleva aria-invalid.' },
  'components/docente/importar-de-moodle.tsx': { campos: 2, motivo: 'Sin validación en el navegador: el botón queda apagado hasta que se puede, o el error es del pedido entero (no de un campo).' },
  'components/docente/mis-grupos.tsx': { campos: 2, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/docente/mis-materias.tsx': { campos: 5, motivo: 'Filtro o búsqueda: no tiene validación ni mensaje de error propio.' },
  'components/docente/separar-tema.tsx': { campos: 1, motivo: 'Cada pedazo es texto libre: «Guardar» queda apagado con menos de dos.' },
  'components/docente/traer-de-examen-viejo.tsx': { campos: 7, motivo: 'El resto de los campos de cada pregunta no tiene validación propia (el botón queda apagado hasta que se puede, o el error es del pedido entero); los dos que sí se validan al guardar, la respuesta esperada de la abierta y el número de la numérica, llevan aria-invalid.' },
  'components/institucion/invitar-docente.tsx': { campos: 1, motivo: 'Campo de solo lectura (link para copiar): no se edita.' },
  'components/admin/banco-del-programa.tsx': { campos: 2, motivo: 'L12.2: los dos filtros (tipo y tema) del banco: toda opción es válida, no tienen error.' },
  'components/quiz-answer-inputs/essay-input.tsx': { campos: 1, motivo: 'Respuesta del alumno: no se valida, se corrige.' },
  'components/quiz-answer-inputs/gaps-input.tsx': { campos: 1, motivo: 'Respuesta del alumno: no se valida, se corrige.' },
  'components/quiz-answer-inputs/matching-input.tsx': { campos: 1, motivo: 'Respuesta del alumno: no se valida, se corrige.' },
  'components/quiz-answer-inputs/multiple-choice-input.tsx': { campos: 1, motivo: 'Respuesta del alumno: no se valida, se corrige.' },
  'components/quiz-answer-inputs/short-answer-input.tsx': { campos: 1, motivo: 'Respuesta del alumno: no se valida, se corrige.' },
  'components/quiz-engine.tsx': { campos: 2, motivo: 'Respuesta del alumno: no se valida, se corrige.' },
  'components/share-quiz-dialog.tsx': { campos: 3, motivo: 'Desde (opcional; «Hasta» está en campo-de-cierre), el link de solo lectura y el mensaje de WhatsApp (texto libre). «Intentos», el único con validación, lleva aria-invalid.' },
  'components/teacher-quiz-review.tsx': { campos: 17, motivo: 'Edición de las preguntas de la tarea: los errores se dicen por pregunta y al guardar.' },
}

describe('campos de texto con aria-invalid · LS412', () => {
  it('detecta un campo sin aria-invalid, y acepta el que lo declara o lo recibe por spread', () => {
    expect(camposSinAriaInvalid('const a = <input value={v} />')).toEqual(['input:1'])
    expect(camposSinAriaInvalid('const a = <textarea aria-invalid={e} />')).toEqual([])
    expect(camposSinAriaInvalid('const a = <input {...propsDeError(id, e)} />')).toEqual([])
    expect(camposSinAriaInvalid('const a = <input type="checkbox" />')).toEqual([])
    expect(camposSinAriaInvalid('const a = <input type="text" />')).toEqual(['input:1'])
    expect(camposSinAriaInvalid('const a = <select><option /></select>')).toEqual(['select:1'])
  })

  it('el filtro previo no esconde nada: todo lo que detecta el analizador tiene una pista en el texto', () => {
    for (const malo of [
      'const a = <input value={v} />',
      'const a = <textarea />',
      'const a = <select><option /></select>',
      'const a = <Input value={v} />',
      'const a = <Textarea value={v} />',
      'const a = <input type="text" />',
    ]) {
      expect(camposSinAriaInvalid(malo), malo).not.toEqual([])
      expect(PISTA.test(malo), malo).toBe(true)
    }
  })

  it('todo campo de texto de app/ y components/ declara aria-invalid o está anotado con su motivo', () => {
    const sinDeclarar: Record<string, string[]> = {}
    for (const ruta of [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))]) {
      const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
      if (rel.startsWith('components/ui/')) continue
      const firma = yaBien.medir(rel) // antes de leer
      if (yaBien.pasoYa(rel, firma)) continue
      const texto = leerFuente(ruta, 'utf8')
      const faltan = PISTA.test(texto) ? camposSinAriaInvalid(texto, rel) : []
      if (faltan.length > 0) sinDeclarar[rel] = faltan
      else yaBien.anotar(rel, firma)
    }
    // Un archivo anotado no puede sumar campos sin declarar: el número es el que había al anotarlo.
    const de_mas = Object.entries(sinDeclarar)
      .filter(([f, faltan]) => !(f in SIN_ERROR_PROPIO) || faltan.length > SIN_ERROR_PROPIO[f].campos)
      .map(([f, faltan]) => `${f} ${faltan.join(',')} (anotados: ${SIN_ERROR_PROPIO[f]?.campos ?? 0})`)
    expect(de_mas).toEqual([])
    // Si un archivo anotado ya cumple (o tiene menos), se baja o se saca de la lista.
    const sobran = Object.entries(SIN_ERROR_PROPIO)
      .filter(([f, { campos }]) => (sinDeclarar[f]?.length ?? 0) < campos)
      .map(([f]) => f)
    expect(sobran).toEqual([])
  })
})
