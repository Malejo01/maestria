/**
 * BV7 · El «Instituto Demo» FICTICIO en staging, para recorrer el portal (`/i/instituto-demo`) como la rectora y la
 * secretaria: dos carreras ficticias y 9 programas compartidos publicados y asignados (más de 8, para ver el buscador),
 * más un borrador asignado que NO tiene que verse. Temarios inventados para la prueba; tres salen de los programas
 * ficticios de BI (`qa-fixtures/programas-terciario/`). Nada de esto es de una institución real.
 *
 *   npx tsx scripts/seed-staging-instituto-demo.ts --env=staging
 *
 * Idempotente: borra lo sembrado antes (programas con `creado_por` = SEMBRADOR y el instituto con el slug) y lo vuelve
 * a crear con el portal PRENDIDO. Las materias de invitados que ya salieron de estos programas quedan sin programa
 * (ON DELETE SET NULL) y dejan de ser «del portal». Se niega a correr fuera de staging. Necesita la 071 y la 074.
 * Para ver el portal hace falta además MAESTRIA_PORTAL_INSTITUCION=1 en el servidor de desarrollo de staging.
 */
import { resolveDbTarget } from './lib/db-target'

const SEMBRADOR = 'seed-bv7@staging.invalid'
const SLUG = 'instituto-demo'
const PRIMARIA = 'Profesorado de Educación Primaria (ficticio)'
const MATEMATICA = 'Profesorado de Matemática (ficticio)'

type Programa = { slug: string; nombre: string; carrera: string; anio: number | null; estado?: 'borrador'; unidades: [string, string[]][] }

const PROGRAMAS: Programa[] = [
  {
    slug: 'demodidmat', nombre: 'Didáctica de la Matemática', carrera: PRIMARIA, anio: 2,
    unidades: [
      ['El número y el sistema de numeración', ['Usos sociales del número', 'Valor posicional en el sistema decimal', 'Errores frecuentes en la escritura de números']],
      ['Las operaciones con números naturales', ['Sentidos de la suma y la resta', 'Sentidos de la multiplicación', 'Sentidos de la división', 'Cálculo mental']],
      ['Fracciones y decimales', ['Fracciones como reparto y como medida', 'Equivalencia y orden de fracciones', 'Expresiones decimales']],
    ],
  },
  {
    slug: 'demoalfabe', nombre: 'Alfabetización Inicial', carrera: PRIMARIA, anio: 1,
    unidades: [
      ['La lectura y la escritura como prácticas sociales', ['Ambiente alfabetizador', 'Lectura a través del docente']],
      ['Construcción del sistema de escritura', ['Hipótesis de escritura infantil', 'Intervenciones docentes en la escritura']],
    ],
  },
  {
    slug: 'demopsicol', nombre: 'Psicología Educacional', carrera: PRIMARIA, anio: 1,
    unidades: [
      ['Aprendizaje y desarrollo', ['Teoría genética de Piaget', 'Zona de desarrollo próximo', 'Aprendizaje significativo']],
      ['El aula como espacio de aprendizaje', ['Motivación', 'Diversidad en el aula']],
    ],
  },
  {
    slug: 'democssoc', nombre: 'Ciencias Sociales y su Didáctica', carrera: PRIMARIA, anio: 2,
    unidades: [
      ['La enseñanza de las ciencias sociales', ['Sociedad, tiempo y espacio como conceptos estructurantes', 'Fuentes históricas en el aula']],
      ['Historia argentina en la escuela primaria', ['La Revolución de Mayo', 'La organización nacional', 'Inmigración y sociedad a fines del siglo XIX']],
      ['Geografía y ambiente', ['Espacios rurales y urbanos', 'Problemas ambientales y su enseñanza']],
    ],
  },
  {
    slug: 'demohisedu', nombre: 'Historia de la Educación Argentina', carrera: PRIMARIA, anio: 3,
    unidades: [
      ['La formación del sistema educativo', ['La Ley 1420', 'El normalismo']],
      ['El siglo XX', ['Las reformas educativas', 'La educación en democracia']],
    ],
  },
  {
    slug: 'demoanali1', nombre: 'Análisis Matemático I', carrera: MATEMATICA, anio: 1,
    unidades: [
      ['Funciones', ['Dominio e imagen', 'Funciones lineales y cuadráticas', 'Composición e inversa']],
      ['Límites y continuidad', ['Límite de una función', 'Límites indeterminados', 'Continuidad']],
      ['Derivadas', ['Definición de derivada', 'Reglas de derivación', 'Recta tangente']],
    ],
  },
  {
    slug: 'demoalgebr', nombre: 'Álgebra y Geometría Analítica', carrera: MATEMATICA, anio: 1,
    unidades: [
      ['Vectores', ['Operaciones con vectores', 'Producto escalar']],
      ['Sistemas de ecuaciones', ['Método de Gauss', 'Clasificación de sistemas']],
      ['Rectas y planos', ['Ecuación de la recta', 'Ecuación del plano']],
    ],
  },
  {
    slug: 'demoprobab', nombre: 'Probabilidad y Estadística', carrera: MATEMATICA, anio: 2,
    unidades: [
      ['Estadística descriptiva', ['Medidas de tendencia central', 'Medidas de dispersión']],
      ['Probabilidad', ['Espacio muestral y sucesos', 'Probabilidad condicional']],
    ],
  },
  {
    slug: 'demosujedu', nombre: 'Sujetos de la Educación', carrera: MATEMATICA, anio: 2,
    unidades: [
      ['Adolescencias', ['La adolescencia como construcción social', 'Culturas juveniles']],
      ['La escuela secundaria', ['Convivencia escolar', 'Trayectorias escolares']],
    ],
  },
  {
    slug: 'demoborrad', nombre: 'Materia en borrador (no tiene que verse)', carrera: MATEMATICA, anio: 3, estado: 'borrador',
    unidades: [['Unidad de prueba', ['Tema de prueba']]],
  },
]

function temario(unidades: Programa['unidades']) {
  return unidades.map(([nombre, temas], i) => ({
    id: `u-${i + 1}`,
    name: nombre,
    topics: temas.map((t, j) => ({ id: `u-${i + 1}-t-${j + 1}`, name: t })),
  }))
}

async function main() {
  if (!process.argv.includes('--env=staging')) throw new Error('Sólo corre contra staging: agregá --env=staging.')
  const target = await resolveDbTarget({ action: 'siembra del Instituto Demo ficticio en staging' })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)
  const { sql } = target

  const col = (await sql`SELECT 1 FROM information_schema.columns WHERE table_name = 'programas_compartidos' AND column_name = 'institucion_id'`) as unknown[]
  if (col.length === 0) throw new Error('Falta la migración 074 en staging: npx tsx scripts/run-migration-074.ts --env=staging')

  await sql`DELETE FROM programas_compartidos WHERE creado_por = ${SEMBRADOR}`
  await sql`DELETE FROM instituciones WHERE slug = ${SLUG}`

  const [inst] = (await sql`
    INSERT INTO instituciones (nombre, slug, descripcion, carreras, portal_activo)
    VALUES ('Instituto Demo', ${SLUG},
            'Instituto de formación docente ficticio para probar el portal. Elegí tu carrera y tu materia, y practicá con el programa.',
            ${JSON.stringify([PRIMARIA, MATEMATICA])}::jsonb, TRUE)
    RETURNING id
  `) as { id: number }[]

  for (const p of PROGRAMAS) {
    const estado = p.estado ?? 'publicado'
    await sql`
      INSERT INTO programas_compartidos (slug, nombre, carrera, anio, nivel, temario, estado, creado_por, publicado_el, institucion_id)
      VALUES (${p.slug}, ${p.nombre}, ${p.carrera}, ${p.anio}, 'Superior', ${JSON.stringify(temario(p.unidades))}::jsonb, ${estado}, ${SEMBRADOR},
              ${estado === 'publicado' ? new Date().toISOString() : null}, ${inst.id})
    `
  }
  console.log(`✔ Instituto Demo (id ${inst.id}) con ${PROGRAMAS.length} programas (${PROGRAMAS.filter((p) => !p.estado).length} publicados). Portal: /i/${SLUG}`)
}

main().catch((error) => {
  console.error('❌', error instanceof Error ? error.message : error)
  process.exit(1)
})
