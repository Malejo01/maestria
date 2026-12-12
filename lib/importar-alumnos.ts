import { normalizarNombre } from '@/lib/alumnos-docente'

/**
 * AP1 · Importar alumnos de una lista: la parte pura. Separa el texto pegado o
 * el CSV en nombres, marca duplicados (en la lista y contra los que ya están
 * en el grupo) y recorta por cupo y por tope. La usan la vista previa (cliente)
 * y la ruta (servidor), así los dos cuentan igual.
 */

/** Por pedido: más que esto, se pide en dos veces. */
export const TOPE_POR_PEDIDO = 200
export const LARGO_MAXIMO_NOMBRE_IMPORTADO = 80

/** Quita el BOM, los caracteres de control, las comillas de los bordes y los espacios de más. */
function limpiar(texto: string): string {
  return texto
    .replace(/^\uFEFF/, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .replace(/^"(.*)"$/, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** «Gómez, Ana» pasa a «Ana Gómez». Sin coma, tal cual. */
export function normalizarNombreImportado(texto: string): string {
  const limpio = limpiar(texto)
  const partes = limpio.split(',')
  if (partes.length === 2 && partes[0].trim() && partes[1].trim()) {
    return `${partes[1].trim()} ${partes[0].trim()}`.replace(/\s+/g, ' ')
  }
  return limpio
}

/** Una celda que parece un nombre: letras, espacios, apóstrofes, guiones y puntos; nada de números ni correos. */
const esTexto = (celda: string) => celda.trim() !== '' && !/[\d@]/.test(celda)

/** Parte una línea en celdas, respetando las comillas. */
function celdasDe(linea: string, separador: string): string[] {
  const celdas: string[] = []
  let actual = ''
  let entreComillas = false
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]
    if (c === '"') {
      if (entreComillas && linea[i + 1] === '"') {
        actual += '"'
        i++
      } else entreComillas = !entreComillas
    } else if (c === separador && !entreComillas) {
      celdas.push(actual)
      actual = ''
    } else actual += c
  }
  celdas.push(actual)
  return celdas
}

/** Tab, punto y coma o coma: el primero que aparece fuera de comillas, en ese orden. */
function separadorDe(lineas: string[]): string | null {
  for (const s of ['\t', ';', ',']) {
    if (lineas.some((l) => celdasDe(l, s).length > 1)) return s
  }
  return null
}

const ES_NOMBRE = /^(nombre|nombres|nombre y apellido|apellido y nombre|apellido y nombres|alumno|alumna|alumnos|estudiante|estudiantes)$/
const ES_APELLIDO = /^(apellido|apellidos)$/

export interface ListaLeida {
  /** Los nombres no vacíos, en el orden en que vinieron. */
  nombres: string[]
  /** Cuántas filas vacías se descartaron. */
  vacias: number
  /** Si la primera fila era un encabezado (no cuenta como alumno). */
  encabezado: boolean
}

/**
 * Lee lo pegado o el CSV. La heurística, en orden:
 * 1. Separador: tab, `;` o `,` (el primero que parte alguna línea). Sin
 *    separador, un nombre por línea.
 * 2. Encabezado: si la primera fila tiene una celda «nombre», «alumno»,
 *    «apellido y nombre»… se usa esa columna; con «apellido» y «nombre» por
 *    separado se juntan como «Nombre Apellido». La fila del encabezado no cuenta.
 * 3. Sin encabezado: se toma la PRIMERA columna. Única excepción, con coma: si
 *    las dos primeras celdas son texto puro («Gómez, Ana»), es «Apellido, Nombre»
 *    y se da vuelta.
 */
export function leerLista(texto: string): ListaLeida {
  const todas = texto.replace(/^\uFEFF/, '').split(/\r?\n/)
  const lineas = todas.filter((l) => l.trim() !== '')
  const vaciasSueltas = todas.length - lineas.length
  if (lineas.length === 0) return { nombres: [], vacias: 0, encabezado: false }
  // El último salto de línea del archivo no es una fila vacía.
  const vacias = Math.max(0, vaciasSueltas - (todas[todas.length - 1] === '' ? 1 : 0))

  const separador = separadorDe(lineas)
  if (!separador) {
    const conTitulo = ES_NOMBRE.test(limpiar(lineas[0]).toLowerCase())
    const cuerpo = conTitulo ? lineas.slice(1) : lineas
    return { nombres: cuerpo.map(normalizarNombreImportado).filter(Boolean), vacias, encabezado: conTitulo }
  }

  const filas = lineas.map((l) => celdasDe(l, separador).map(limpiar))
  const cabecera = filas[0].map((c) => c.toLowerCase())
  const colNombre = cabecera.findIndex((c) => ES_NOMBRE.test(c))
  const colApellido = cabecera.findIndex((c) => ES_APELLIDO.test(c))
  const hayEncabezado = colNombre >= 0 || colApellido >= 0
  const todoElCuerpo = hayEncabezado ? filas.slice(1) : filas
  // Una fila de puros separadores («;;») cuenta como vacía.
  const sinCeldas = todoElCuerpo.filter((celdas) => celdas.every((c) => c === '')).length
  const cuerpo = todoElCuerpo.filter((celdas) => !celdas.every((c) => c === ''))

  const nombres = cuerpo
    .map((celdas) => {
      if (hayEncabezado) {
        const nombre = colNombre >= 0 ? (celdas[colNombre] ?? '') : ''
        const apellido = colApellido >= 0 ? (celdas[colApellido] ?? '') : ''
        // «Apellido y nombre» en una columna sola puede venir con coma.
        if (colApellido < 0 || colNombre < 0) return normalizarNombreImportado(nombre || apellido)
        return `${nombre} ${apellido}`.replace(/\s+/g, ' ').trim()
      }
      if (separador === ',' && celdas.length >= 2 && esTexto(celdas[0]) && esTexto(celdas[1])) {
        return `${celdas[1]} ${celdas[0]}`.replace(/\s+/g, ' ').trim()
      }
      return normalizarNombreImportado(celdas[0] ?? '')
    })
    .filter(Boolean)
  return { nombres, vacias: vacias + sinCeldas, encabezado: hayEncabezado }
}

/** Un archivo de Excel (no se lee sin una librería): se le pide al docente que lo guarde como CSV. */
export function esArchivoDeExcel(nombreDeArchivo: string): boolean {
  return /\.(xlsx|xlsm|xls|ods)$/i.test(nombreDeArchivo.trim())
}

export type EstadoDeFila = 'nuevo' | 'repetido' | 'ya_esta' | 'largo' | 'sin_cupo' | 'sobre_el_tope'

export interface FilaDeVista {
  nombre: string
  estado: EstadoDeFila
}

export interface VistaPrevia {
  filas: FilaDeVista[]
  entran: FilaDeVista[]
  repetidos: FilaDeVista[]
  yaEstan: FilaDeVista[]
  sinCupo: FilaDeVista[]
}

/**
 * Marca cada nombre: nuevo, repetido en la lista, ya en el grupo (sin tildes ni
 * mayúsculas, y sin importar el orden de nombre y apellido), demasiado largo, y
 * lo que no entra por el cupo (`libres`, null = sin tope) o por el tope por
 * pedido. Los primeros de la lista son los que entran.
 */
export function armarVista(nombres: string[], existentes: string[], libres: number | null): VistaPrevia {
  const yaEn = new Set(existentes.map(normalizarNombre))
  const vistos = new Set<string>()
  const maximo = Math.min(TOPE_POR_PEDIDO, libres === null ? Infinity : Math.max(0, libres))
  let entraron = 0

  const filas: FilaDeVista[] = nombres.map((nombre) => {
    if (nombre.length > LARGO_MAXIMO_NOMBRE_IMPORTADO) return { nombre, estado: 'largo' }
    const clave = normalizarNombre(nombre)
    if (yaEn.has(clave)) return { nombre, estado: 'ya_esta' }
    if (vistos.has(clave)) return { nombre, estado: 'repetido' }
    vistos.add(clave)
    if (entraron >= maximo) {
      return { nombre, estado: libres !== null && entraron >= Math.max(0, libres) ? 'sin_cupo' : 'sobre_el_tope' }
    }
    entraron++
    return { nombre, estado: 'nuevo' }
  })

  const de = (estado: EstadoDeFila) => filas.filter((f) => f.estado === estado)
  return { filas, entran: de('nuevo'), repetidos: de('repetido'), yaEstan: de('ya_esta'), sinCupo: de('sin_cupo') }
}

export type MotivoDeSalto = 'repetido' | 'ya_esta' | 'largo' | 'sin_cupo' | 'sobre_el_tope'

/** Lo mismo para el servidor: qué se crea y qué se saltea, con el motivo. */
export function planearImportacion(
  nombres: string[],
  existentes: string[],
  libres: number | null,
): { crear: string[]; saltados: { nombre: string; motivo: MotivoDeSalto }[] } {
  const vista = armarVista(nombres, existentes, libres)
  return {
    crear: vista.entran.map((f) => f.nombre),
    saltados: vista.filas.filter((f) => f.estado !== 'nuevo').map((f) => ({ nombre: f.nombre, motivo: f.estado as MotivoDeSalto })),
  }
}

/** Cuántas personas hay en el curso contando por nombre: quien es miembro y además tiene su invitación ocupa un solo lugar. */
export const ocupadosPorNombre = (existentes: string[]): number => new Set(existentes.map(normalizarNombre)).size

/**
 * LS1 · Cuántos alumnos más entran a ESTE curso si el plan fija un tope por curso (el Aula: 35 por curso;
 * el número viene de `alumnosMaximosPorCurso`, acá no se decide). `null` = el plan no fija tope por curso.
 * `ocupados` sale de la regla del cupo (lugaresPorGrupo): los que entraron y las invitaciones sin usar de ESTE curso.
 */
export function lugarEnElCurso(porCurso: number | null, ocupados: number): number | null {
  if (porCurso === null) return null
  return Math.max(0, porCurso - ocupados)
}

/** Qué tope frena: el del curso (si deja menos lugar que el plan), el del plan, o ninguno. */
export function quienFrena(libresDelPlan: number | null, libresDelCurso: number | null): 'curso' | 'plan' | null {
  if (libresDelCurso !== null && (libresDelPlan === null || libresDelCurso < libresDelPlan)) return 'curso'
  return libresDelPlan !== null ? 'plan' : null
}
