/**
 * BV6 · Datos de EJEMPLO para la vista docente del instituto. Puro y determinístico: la misma semilla da siempre lo mismo.
 *
 * LA PRIVACIDAD: nada de acá viene de la base de alumnos. Los nombres salen de las listas de abajo (nombres y apellidos comunes
 * en Argentina, combinados al azar: no son personas); los números, de un generador con semilla. De la base solo llegan los
 * nombres de las materias y de sus temas, para que los temas flojos sean temas de verdad de esa materia.
 */

export type NivelDeTema = 'bien' | 'regular' | 'flojo'

export interface MateriaDeEntrada {
  nombre: string
  carrera?: string
  anio?: number | null
  /** Nombres de temas del temario (los que haya). */
  temas: readonly string[]
}

export interface TemaDeAlumno {
  tema: string
  nivel: NivelDeTema
}

export interface AlumnoEjemplo {
  id: string
  nombre: string
  practicas: number
  /** Días desde su última práctica (0 = hoy). */
  ultimaVezDias: number
  temas: TemaDeAlumno[]
  bien: number
  regular: number
  flojos: number
  /** El primer tema flojo (o regular) para «Conviene repasar», o null si todo va bien. */
  repasar: string | null
}

export interface CursoEjemplo {
  id: string
  nombre: string
  alumnos: AlumnoEjemplo[]
  /** Temas con más alumnos flojos, de más a menos (hasta 3). */
  temasFlojos: { tema: string; alumnos: number }[]
}

export interface MateriaEjemplo {
  id: string
  nombre: string
  carrera: string
  cursos: CursoEjemplo[]
  totalDeAlumnos: number
  /** Alumnos con al menos un tema flojo, en toda la materia. */
  conTemaFlojo: number
}

export const NOMBRES_DE_EJEMPLO = [
  'Valentina', 'Martina', 'Sofía', 'Camila', 'Lucía', 'Julieta', 'Agustina', 'Micaela', 'Florencia', 'Carolina', 'Brenda', 'Rocío',
  'Mateo', 'Santiago', 'Joaquín', 'Franco', 'Nicolás', 'Lautaro', 'Tomás', 'Facundo', 'Gonzalo', 'Ignacio', 'Maximiliano', 'Bruno',
] as const

export const APELLIDOS_DE_EJEMPLO = [
  'González', 'Rodríguez', 'Gómez', 'Fernández', 'López', 'Díaz', 'Martínez', 'Pérez', 'Romero', 'Sosa', 'Álvarez', 'Torres',
  'Ruiz', 'Ramírez', 'Flores', 'Acosta', 'Benítez', 'Medina', 'Herrera', 'Suárez', 'Aguirre', 'Giménez', 'Molina', 'Castro',
] as const

/** Materias inventadas para cuando no hay programas asignados que mostrar. */
export const MATERIAS_FICTICIAS: MateriaDeEntrada[] = [
  { nombre: 'Matemática I', carrera: 'Carrera de ejemplo', anio: 1, temas: ['Números enteros', 'Fracciones', 'Proporcionalidad', 'Ecuaciones de primer grado', 'Funciones lineales', 'Geometría plana', 'Porcentajes', 'Potencias y raíces'] },
  { nombre: 'Lengua y Literatura', carrera: 'Carrera de ejemplo', anio: 1, temas: ['Textos narrativos', 'Textos argumentativos', 'Comprensión lectora', 'Ortografía', 'Conectores', 'Género lírico', 'Registro formal', 'Tildación'] },
  { nombre: 'Historia', carrera: 'Carrera de ejemplo', anio: 1, temas: ['Revolución de Mayo', 'Independencia', 'Organización nacional', 'Inmigración', 'Primera Guerra Mundial', 'Economía agroexportadora', 'Constitución de 1853', 'Siglo XX'] },
]

const MAXIMO_DE_TEMAS = 10
const ALUMNOS_POR_CURSO = 8
const LETRAS = ['A', 'B'] as const

/** Hash de texto a entero de 32 bits (FNV-1a). */
function hash(texto: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Generador con semilla (mulberry32): devuelve números en [0, 1). */
function azar(semilla: string): () => number {
  let a = hash(semilla)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const entre = (r: () => number, desde: number, hasta: number) => desde + Math.floor(r() * (hasta - desde + 1))

/** Hasta 10 temas, repartidos parejo a lo largo del temario; sin repetir. */
export function elegirTemas(temas: readonly string[]): string[] {
  const unicos = [...new Set(temas.map((t) => t.trim()).filter(Boolean))]
  if (unicos.length <= MAXIMO_DE_TEMAS) return unicos
  return Array.from({ length: MAXIMO_DE_TEMAS }, (_, i) => unicos[Math.floor((i * unicos.length) / MAXIMO_DE_TEMAS)])
}

function nivelDe(puntaje: number): NivelDeTema {
  if (puntaje >= 0.6) return 'bien'
  if (puntaje >= 0.38) return 'regular'
  return 'flojo'
}

function armarCurso(semilla: string, nombre: string, temas: readonly string[]): CursoEjemplo {
  const r = azar(semilla)
  // Dos temas «duros» por curso: ahí es donde se juntan los flojos.
  const duros = new Set<number>()
  while (duros.size < Math.min(2, temas.length)) duros.add(Math.floor(r() * temas.length))
  const dificultad = temas.map((_, i) => (duros.has(i) ? -0.22 : (r() - 0.5) * 0.2))

  const usados = new Set<string>()
  const alumnos: AlumnoEjemplo[] = []
  for (let n = 0; n < ALUMNOS_POR_CURSO; n++) {
    let nombreCompleto = ''
    do {
      nombreCompleto = `${NOMBRES_DE_EJEMPLO[Math.floor(r() * NOMBRES_DE_EJEMPLO.length)]} ${APELLIDOS_DE_EJEMPLO[Math.floor(r() * APELLIDOS_DE_EJEMPLO.length)]}`
    } while (usados.has(nombreCompleto))
    usados.add(nombreCompleto)

    const habilidad = 0.42 + r() * 0.5
    const practicas = Math.max(1, Math.round(2 + habilidad * 20 + (r() - 0.5) * 8))
    const ultimaVezDias = Math.min(30, Math.max(0, Math.round((1 - habilidad) * 14 * r() * 2 + r() * 3)))
    const detalle: TemaDeAlumno[] = temas.map((tema, i) => ({ tema, nivel: nivelDe(habilidad + dificultad[i] + (r() - 0.5) * 0.3) }))
    const bien = detalle.filter((t) => t.nivel === 'bien').length
    const regular = detalle.filter((t) => t.nivel === 'regular').length
    const flojos = detalle.filter((t) => t.nivel === 'flojo').length
    const repasar = detalle.find((t) => t.nivel === 'flojo')?.tema ?? detalle.find((t) => t.nivel === 'regular')?.tema ?? null
    alumnos.push({ id: `${semilla}/${n}`, nombre: nombreCompleto, practicas, ultimaVezDias, temas: detalle, bien, regular, flojos, repasar })
  }

  const porTema = new Map<string, number>()
  for (const a of alumnos) for (const t of a.temas) if (t.nivel === 'flojo') porTema.set(t.tema, (porTema.get(t.tema) ?? 0) + 1)
  const temasFlojos = [...porTema.entries()]
    .map(([tema, cuantos]) => ({ tema, alumnos: cuantos }))
    .sort((x, y) => y.alumnos - x.alumnos || x.tema.localeCompare(y.tema, 'es'))
    .slice(0, 3)
  return { id: semilla, nombre, alumnos: ordenarAlumnos(alumnos, 'ayuda', 'desc'), temasFlojos }
}

/**
 * Las materias de ejemplo de un instituto: dos cursos por materia, ocho alumnos por curso. La semilla es el instituto
 * (su slug) más la materia: recargar la página muestra lo mismo.
 */
export function generarSeguimiento(semilla: string, materias: readonly MateriaDeEntrada[]): MateriaEjemplo[] {
  return materias.map((m, indice) => {
    const base = `${semilla}|${m.nombre}|${indice}`
    const temas = elegirTemas(m.temas)
    const temasUsados = temas.length > 0 ? temas : elegirTemas(MATERIAS_FICTICIAS[0].temas)
    const anio = m.anio && m.anio > 0 && m.anio < 10 ? m.anio : 1
    const cursos = LETRAS.map((letra) => armarCurso(`${base}|${letra}`, `${anio}.º año ${letra}`, temasUsados))
    const todos = cursos.flatMap((c) => c.alumnos)
    return {
      id: base,
      nombre: m.nombre,
      carrera: m.carrera ?? '',
      cursos,
      totalDeAlumnos: todos.length,
      conTemaFlojo: todos.filter((a) => a.flojos > 0).length,
    }
  })
}

export type ClaveDeOrden = 'ayuda' | 'alumno' | 'practicas' | 'ultima'
export type SentidoDeOrden = 'asc' | 'desc'

/**
 * El orden de la tabla. «ayuda» (el que más necesita ayuda primero) es el de por defecto: más flojos, después más regulares,
 * después hace más que no practica. Siempre con desempate por nombre, para que no baile.
 */
export function ordenarAlumnos(alumnos: readonly AlumnoEjemplo[], clave: ClaveDeOrden, sentido: SentidoDeOrden): AlumnoEjemplo[] {
  const valor = (a: AlumnoEjemplo): number =>
    clave === 'ayuda' ? a.flojos * 1000 + a.regular * 10 + a.ultimaVezDias / 100 : clave === 'practicas' ? a.practicas : clave === 'ultima' ? a.ultimaVezDias : 0
  const signo = sentido === 'asc' ? 1 : -1
  return [...alumnos].sort((a, b) => {
    const d = clave === 'alumno' ? a.nombre.localeCompare(b.nombre, 'es') : valor(a) - valor(b)
    return d !== 0 ? d * signo : a.nombre.localeCompare(b.nombre, 'es')
  })
}
