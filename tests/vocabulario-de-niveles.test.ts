import { describe, expect, it } from 'vitest'
import * as textos from '@/lib/textos'

/**
 * Trinquete de CU3 (C150, C163): «cómo le va a alguien en un tema» se nombra con un solo vocabulario,
 * «Bien / Regular / Flojo / Sin datos» (opción A, decisión E9 de Mauro del 22/12). La guardia falla si vuelve
 * una etiqueta vieja, si un mapa usa otra palabra o si aparece un mapa nuevo.
 * Tabla y opciones: docs/calidad/vocabulario-cu3-2026-12-21.md.
 * F3 (C382, A; EQD1.1, B): el alumno lee «A reforzar» donde la docente lee «Flojo». Solo en `MAPAS_DEL_ALUMNO`.
 *
 * LAS LISTAS DE ABAJO SOLO PUEDEN ACHICARSE. Para agregar una ruta no se edita
 * la lista: se usa uno de los mapas existentes. Corre en milisegundos: recorre
 * el objeto ya importado, sin leer archivos.
 */
const VOCABULARIO = ['Bien', 'Regular', 'Flojo', 'Sin datos']
/** F3 · Los mapas que lee el alumno: el mismo vocabulario, con «A reforzar» en lugar de «Flojo». */
const MAPAS_DEL_ALUMNO: readonly string[] = ['AUTODIDACTA_PROGRESO.niveles', 'PROGRESO_POR_TEMA.estados', 'RESULTADO_DEL_DIAGNOSTICO']
const VOCABULARIO_DEL_ALUMNO = ['Bien', 'Regular', 'A reforzar', 'Sin datos']
/** Las que E9 sacó: ningún texto puede ser exactamente una de estas («A reforzar», solo en los mapas del alumno). */
const ETIQUETAS_VIEJAS = ['Dominado', 'A reforzar', 'Poca práctica']
/** Las viejas siguen acá para que un mapa nuevo armado con ellas también se detecte. */
const ETIQUETAS = new Set([...VOCABULARIO, ...ETIQUETAS_VIEJAS])

/** Rutas (dentro de `lib/textos.ts`) de los mapas de niveles que existen hoy. */
const MAPAS_DE_NIVELES: readonly string[] = [
  'CHIP_TEMA',
  'PROGRESO_POR_TEMA.estados',
  'AUTODIDACTA_PROGRESO.niveles',
  'ALUMNOS_DEL_PROGRAMA.nivel',
  'PROFES.ejemplo.niveles',
  'SEGUIMIENTO_EJEMPLO.ficha.nivel',
  'SEGUIMIENTO_CURSO.nivel',
  // Pareja de marcas del resultado del diagnóstico (alumno): «Bien» / «A reforzar» en un mismo objeto.
  'RESULTADO_DEL_DIAGNOSTICO',
]

/**
 * Excepciones: rutas de `lib/textos.ts` con 2 o más etiquetas de la lista que NO son un mapa de niveles
 * (por ejemplo, un texto legítimo que menciona «Bien» y «Regular» en otro sentido). Está vacía a propósito.
 * Cada ruta que se sume lleva un comentario que diga por qué no es un mapa de niveles. No cuenta como mapa
 * congelado: no entra en la guardia de «solo puede achicarse».
 */
const EXCEPCIONES: readonly string[] = []

/** Rutas cuyo valor es exactamente «Mis cursos». */
const MIS_CURSOS: readonly string[] = [
  'MIS_GRUPOS.titulo',
  'MI_INICIO.opciones.cursos',
  'ACCESOS_GRANDES.misCursos',
  'TITULOS.cursos',
]

export function mapasConNiveles(raiz: Record<string, unknown>): string[] {
  const rutas: string[] = []
  const ir = (valor: unknown, ruta: string) => {
    if (!valor || typeof valor !== 'object') return
    const hijos = Object.entries(valor as Record<string, unknown>)
    const propios = hijos.filter(([, v]) => typeof v === 'string' && ETIQUETAS.has(v as string))
    if (propios.length >= 2) rutas.push(ruta)
    for (const [k, v] of hijos) ir(v, `${ruta}.${k}`)
  }
  for (const [k, v] of Object.entries(raiz)) ir(v, k)
  return rutas.sort()
}

export function rutasConValor(raiz: Record<string, unknown>, buscado: string): string[] {
  const rutas: string[] = []
  const ir = (valor: unknown, ruta: string) => {
    if (typeof valor === 'string') { if (valor === buscado) rutas.push(ruta); return }
    if (!valor || typeof valor !== 'object') return
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) ir(v, `${ruta}.${k}`)
  }
  for (const [k, v] of Object.entries(raiz)) ir(v, k)
  return rutas.sort()
}

describe('vocabulario de niveles (CU3, C150)', () => {
  const t = textos as unknown as Record<string, unknown>

  it('no hay mapas de niveles fuera de la lista congelada', () => {
    const nuevos = mapasConNiveles(t).filter((r) => !MAPAS_DE_NIVELES.includes(r) && !EXCEPCIONES.includes(r))
    expect(
      nuevos,
      `vocabulario de niveles pendiente de Mauro (C150): usá uno de los mapas existentes (${MAPAS_DE_NIVELES.join(', ')}). Mapas nuevos: ${nuevos.join(', ')}. Si es un texto legítimo que no es un mapa de niveles, sumalo a la lista de excepciones (EXCEPCIONES) con un comentario.`,
    ).toEqual([])
  })

  it('la lista de mapas solo puede achicarse: no quedan rutas que ya no existen', () => {
    const hoy = mapasConNiveles(t)
    const sobran = MAPAS_DE_NIVELES.filter((r) => !hoy.includes(r))
    expect(sobran, 'Un mapa unificado o borrado: sacalo de MAPAS_DE_NIVELES (la lista solo se achica)').toEqual([])
  })

  it('cada mapa usa solo «Bien», «Regular», «Flojo» (el alumno, «A reforzar») y «Sin datos»', () => {
    const ajenas = MAPAS_DE_NIVELES.flatMap((ruta) => {
      const mapa = ruta.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], t) as Record<string, unknown>
      // El resultado del diagnóstico tiene además títulos y botones: solo sus marcas son etiquetas de nivel.
      const claves = ruta === 'RESULTADO_DEL_DIAGNOSTICO' ? ['marcaBien', 'marcaReforzar'] : Object.keys(mapa)
      // Solo los textos son etiquetas: una función del mapa (p. ej. `CHIP_TEMA.conNivel`, EQB, «nivel: tema») arma un texto con la etiqueta que recibe.
      return claves.filter((k) => typeof mapa[k] === 'string' && !(MAPAS_DEL_ALUMNO.includes(ruta) ? VOCABULARIO_DEL_ALUMNO : VOCABULARIO).includes(mapa[k] as string)).map((k) => `${ruta}.${k}: «${String(mapa[k])}»`)
    })
    expect(ajenas).toEqual([])
  })

  it('ningún texto es «Dominado», «A reforzar» ni «Poca práctica» (salvo «A reforzar» en lo que lee el alumno)', () => {
    const delAlumno = (ruta: string) => MAPAS_DEL_ALUMNO.some((mapa) => ruta.startsWith(`${mapa}.`))
    expect(ETIQUETAS_VIEJAS.flatMap((vieja) => rutasConValor(t, vieja).filter((ruta) => !(vieja === 'A reforzar' && delAlumno(ruta))))).toEqual([])
  })

  it('«Mis cursos» está solo en las cuatro rutas conocidas', () => {
    const hoy = rutasConValor(t, 'Mis cursos')
    expect(hoy.filter((r) => !MIS_CURSOS.includes(r)), 'vocabulario de cursos pendiente de Mauro (C150)').toEqual([])
    expect(MIS_CURSOS.filter((r) => !hoy.includes(r)), 'sacá de MIS_CURSOS lo que ya no existe').toEqual([])
  })
})
