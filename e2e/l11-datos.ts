/**
 * L11-4 / L12.2 · Los datos ficticios que comparten `l11-banco-en-armar.spec.ts` y `l12-2-revision-banco.spec.ts`: un instituto, un
 * programa publicado de 2 temas y 12 preguntas del banco escritas a mano (`origen 'lote'`, `modelo 'eqa-manual'`, verificación 'ok'),
 * 8 de opción múltiple y 4 de verdadero o falso. Sin IA.
 *
 * Todo lleva prefijo `eqa` (el slug de un programa no admite guiones: `eqal11…` / `eqal122…`) y se borra por esos prefijos, así que
 * no alcanza datos de otros equipos.
 */
import type { sqlDeStaging } from './ayudas'
import { huellaDePregunta } from '../lib/banco-huella'
import { claveDeTema } from '../lib/programas-compartidos-banco'

export type Sql = Awaited<ReturnType<typeof sqlDeStaging>>

export const MODELO = 'eqa-manual'
export const UNIDAD = 'eqa- Estadística descriptiva'
export const TEMA_CENTRO = 'eqa- Medidas de centro'
export const TEMA_DISPERSION = 'eqa- Medidas de dispersión'

type PreguntaDePrueba =
  | { type: 'multiple_choice'; question: string; options: string[]; correctAnswer: number; explanation: string }
  | { type: 'true_false'; question: string; correctAnswer: boolean; explanation: string }

const opcion = (question: string, options: string[], correctAnswer: number, explanation: string): PreguntaDePrueba => ({
  type: 'multiple_choice',
  question,
  options,
  correctAnswer,
  explanation,
})
const vf = (question: string, correctAnswer: boolean, explanation: string): PreguntaDePrueba => ({ type: 'true_false', question, correctAnswer, explanation })

export const PREGUNTAS: { tema: string; pregunta: PreguntaDePrueba }[] = [
  ...[
    opcion('¿Qué medida deja la mitad de los datos ordenados a cada lado?', ['La media', 'La mediana', 'La moda', 'El rango'], 1, 'La mediana es el valor central de los datos ordenados.'),
    opcion('¿Cómo se llama el valor que aparece con mayor frecuencia en una muestra?', ['Mediana', 'Promedio', 'Moda', 'Cuartil'], 2, 'La moda es el dato más repetido.'),
    opcion('Al sumar la misma constante a todos los datos, ¿qué le ocurre al promedio?', ['Queda igual', 'Sube en esa constante', 'Se multiplica por ella', 'Se anula'], 1, 'El promedio se desplaza junto con los datos.'),
    opcion('Para una variable cualitativa como el color favorito, ¿qué resumen tiene sentido?', ['La media', 'La mediana', 'La moda', 'La varianza'], 2, 'Sin orden ni número solo se puede identificar lo más frecuente.'),
    vf('Un valor extremo muy alejado arrastra más al promedio que a la mediana.', true, 'El promedio usa el tamaño de cada dato.'),
    vf('Toda muestra tiene obligatoriamente una única moda.', false, 'Puede haber varias modas o ninguna.'),
  ].map((pregunta) => ({ tema: TEMA_CENTRO, pregunta })),
  ...[
    opcion('¿Qué medida es la diferencia entre el dato más grande y el más chico?', ['El rango', 'La varianza', 'El desvío', 'La mediana'], 0, 'El rango usa solamente los dos extremos.'),
    opcion('¿En qué unidades queda expresado el desvío estándar?', ['Unidades al cuadrado', 'Sin unidades', 'Las mismas de los datos', 'Porcentaje'], 2, 'Es la raíz de la varianza, por eso recupera la unidad original.'),
    opcion('Si todos los datos de una muestra son iguales, ¿cuánto vale la dispersión?', ['Vale cero', 'Vale uno', 'Vale el promedio', 'No se puede saber'], 0, 'No hay ninguna distancia respecto del centro.'),
    opcion('¿Qué permite comparar el coeficiente de variación entre dos conjuntos?', ['Sus tamaños', 'Su dispersión relativa', 'Sus modas', 'Sus máximos'], 1, 'Divide el desvío por la media y quita la escala.'),
    vf('La varianza de una muestra nunca puede resultar negativa.', true, 'Es un promedio de cuadrados.'),
    vf('El rango intercuartílico se calcula usando los dos valores extremos de la muestra.', false, 'Usa el primer y el tercer cuartil.'),
  ].map((pregunta) => ({ tema: TEMA_DISPERSION, pregunta })),
]

export const TEMARIO = [
  {
    id: 'u-1',
    name: UNIDAD,
    topics: [
      { id: 'u-1-t-1', name: TEMA_CENTRO },
      { id: 'u-1-t-2', name: TEMA_DISPERSION },
    ],
  },
]

export interface Prefijos {
  /** `eqa-l11-`: ids de usuario y slug del instituto. */
  guion: string
  /** `eqal11`: slug del programa. */
  slug: string
}

/** Borra lo de esos prefijos (también lo que haya quedado de una corrida cortada). */
export async function limpiarEqa(sql: Sql, p: Prefijos) {
  const usuarios = `${p.guion}%`
  await sql`DELETE FROM teacher_quizzes WHERE user_id LIKE ${usuarios}`
  await sql`DELETE FROM teacher_programs WHERE user_id LIKE ${usuarios}`
  await sql`DELETE FROM cursos_institucion WHERE institucion_id IN (SELECT id FROM instituciones WHERE slug LIKE ${usuarios})`
  // El banco se va en cascada con el programa.
  await sql`DELETE FROM programas_compartidos WHERE slug LIKE ${`${p.slug}%`} AND nombre LIKE 'eqa-%'`
  await sql`DELETE FROM instituciones WHERE slug LIKE ${usuarios}`
  await sql`DELETE FROM users WHERE id LIKE ${usuarios}`
}

/** El instituto con portal, el programa publicado y sus 12 preguntas en el banco. */
export async function sembrarPrograma(sql: Sql, p: Prefijos, sufijo: string) {
  const slug = `${p.slug}${sufijo}`.slice(0, 16)
  const nombre = `eqa- Estadística ${sufijo}`
  const [inst] = (await sql`
    INSERT INTO instituciones (nombre, slug, descripcion, portal_activo)
    VALUES (${`eqa- Instituto ${sufijo}`}, ${`${p.guion}${sufijo}`}, 'Instituto ficticio de prueba.', TRUE)
    RETURNING id
  `) as { id: number }[]
  const [programa] = (await sql`
    INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
    VALUES (${slug}, ${nombre}, 'eqa- Profesorado ficticio', 2, 'Superior', ${JSON.stringify(TEMARIO)}::jsonb, 'publicado', 'eqa-seed@staging.invalid', NOW(), ${inst.id})
    RETURNING id
  `) as { id: number }[]
  const programaId = Number(programa.id)
  for (const { tema, pregunta } of PREGUNTAS) {
    await sql`
      INSERT INTO banco_programa_preguntas (programa_id, unidad_clave, tema_clave, tema_nombre, tipo, pregunta, huella, verificacion, origen, modelo)
      VALUES (${programaId}, ${claveDeTema(UNIDAD)}, ${claveDeTema(tema)}, ${tema}, ${pregunta.type}, ${JSON.stringify(pregunta)}::jsonb,
              ${huellaDePregunta(pregunta)}, 'ok', 'lote', ${MODELO})
    `
  }
  return { institucionId: Number(inst.id), programaId, slug, nombre }
}
