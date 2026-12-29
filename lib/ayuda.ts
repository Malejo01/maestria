/**
 * Ronda V · V6 — El centro de ayuda (`/ayuda`). Las guías son archivos
 * Markdown del repo (`content/ayuda/<slug>.md`), para que Mauro las edite sin
 * tocar código. Cada una empieza con sus datos:
 *
 *   ---
 *   titulo: Cargar el programa de tu materia
 *   resumen: Una línea que se ve en el índice.
 *   orden: 1
 *   accion: /teacher?seccion=materias
 *   accionTexto: Ir a Mis materias
 *   ---
 *
 * y sigue el texto. Una línea `![qué se ve](/ayuda/archivo.png)` sola es una
 * captura (sólo de `/ayuda/` o `/portada/`). El resto es el Markdown de las
 * explicaciones (encabezados, negrita, listas).
 *
 * Todo esto es puro.
 */
import { MIS_GRUPOS, vocabularioDe } from '@/lib/textos'
import type { Modalidad } from '@/lib/modalidad'

export const GUIAS = [
  'cargar-el-programa',
  'el-area-de-la-materia',
  'armar-una-tarea',
  'grupos-y-alumnos',
  'diagnostico',
  'exportar-a-moodle',
  'planes-y-pagos',
  'reportar-un-problema',
  'como-das-clases',
  'repartir-la-practica',
  'practicar-y-mi-progreso',
  'imprimir-una-tarea',
  'banco-de-preguntas',
  'calendario-de-examenes',
  'importar-alumnos',
  'seguimiento-en-vivo',
  'mandar-a-un-alumno',
  'corregir-respuestas',
  'cerrar-o-reabrir-una-tarea',
] as const
export type Guia = (typeof GUIAS)[number]

/** L45 (C577) · Las que van bajo «Para alumnos» en el índice sin cuenta; el resto es para docentes. */
export const GUIAS_DE_ALUMNOS: readonly Guia[] = ['practicar-y-mi-progreso']

export const esGuia = (v: unknown): v is Guia => typeof v === 'string' && (GUIAS as readonly string[]).includes(v)

export type ParteDeGuia = { tipo: 'texto'; markdown: string } | { tipo: 'imagen'; src: string; alt: string }

export interface GuiaLeida {
  slug: Guia
  titulo: string
  resumen: string
  orden: number
  accion: string | null
  accionTexto: string | null
  partes: ParteDeGuia[]
}

const IMAGEN = /^!\[([^\]]*)\]\((\/(?:ayuda|portada)\/[A-Za-z0-9._-]+\.(?:png|jpe?g|webp))\)\s*$/

/** Lee una guía. null si le faltan los datos o el título. */
export function parsearGuia(fuente: string, slug: Guia): GuiaLeida | null {
  const texto = fuente.replace(/^﻿/, '').replace(/\r\n/g, '\n')
  const m = texto.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!m) return null
  const datos = Object.fromEntries(
    m[1]
      .split('\n')
      .map((l) => l.match(/^([a-zA-Z]+):\s*(.*)$/))
      .filter((x): x is RegExpMatchArray => x !== null)
      .map(([, k, v]) => [k, v.trim()]),
  )
  if (!datos.titulo) return null
  // Los comentarios HTML (<!-- CAPTURA: ... -->) son notas para quien edita la guía: no se muestran.
  const cuerpo = m[2].replace(/<!--[\s\S]*?-->/g, '')
  const partes: ParteDeGuia[] = []
  let buffer: string[] = []
  const volcar = () => {
    const md = buffer.join('\n').trim()
    if (md) partes.push({ tipo: 'texto', markdown: md })
    buffer = []
  }
  for (const linea of cuerpo.split('\n')) {
    const img = linea.trim().match(IMAGEN)
    if (img) {
      volcar()
      partes.push({ tipo: 'imagen', alt: img[1].trim(), src: img[2] })
    } else {
      buffer.push(linea)
    }
  }
  volcar()
  const accion = datos.accion && /^\/[^/]/.test(datos.accion) ? datos.accion : null
  return {
    slug,
    titulo: datos.titulo,
    resumen: datos.resumen ?? '',
    orden: Number.isFinite(Number(datos.orden)) ? Number(datos.orden) : 99,
    accion,
    accionTexto: accion ? datos.accionTexto || null : null,
    partes,
  }
}

/** EQB29.2 · Un texto de la ayuda como lo lee quien pregunta. Los links a otras guías no se traducen. */
export function ayudaEnModalidad(texto: string, modalidad: Modalidad | null): string {
  if (modalidad === 'particular') return cambiar(texto, TEXTOS_DE_PARTICULAR)
  const v = vocabularioDe(modalidad)
  // Con un grupo de captura, `split` deja lo protegido en las posiciones impares.
  return texto
    .split(/(\/ayuda\/[\w-]+)/)
    .map((parte, i) => (i % 2 ? parte : v(parte)))
    .join('')
}

/**
 * EQB30.2 · El menú de curso no tiene «Alumnos»: a la lista se llega por «Cursos» › «Ver todos tus alumnos».
 * Se aplica en este orden y antes de pasar «grupo» a «curso».
 */
const MENU_DE_CURSO: readonly (readonly [string, string])[] = [
  [', en la lista de **Alumnos**', ''],
  ['**Alumnos** o **Grupos**', '**Grupos**'],
  ['**Alumnos**', '**Grupos** › **Ver todos tus alumnos**'],
  // EQD8.2 · Los primeros pasos de curso (lib/onboarding-docente.ts): el 2 es crear el curso y no se habla de particulares.
  ['**Agregá un alumno.**', '**Creá tu curso.**'],
  ['**Mandáselo a un grupo** (o **Mandáselo a tu alumno**, si das clases particulares).', '**Mandáselo a un grupo**.'],
]

/** La página de su materia (el grupo oculto): desde «Alumnos», por el link. */
const ABRIR_MATERIA = `En **Alumnos**, tocá **${MIS_GRUPOS.verLink}**, abrí tu materia`

/**
 * EQB31.2 y EQB32.1 · La particular no tiene «Grupos» en su menú ni ve «grupos»: ve alumnos y materias.
 * Son frases exactas de `content/ayuda`: un test falla si alguna guía le sigue diciendo «grupo».
 */
const TEXTOS_DE_PARTICULAR: readonly (readonly [string, string])[] = [
  ['Abrí tu grupo desde **Grupos**, en la lista de **Alumnos**.', `En **Alumnos**, tocá **${MIS_GRUPOS.verLink}** y abrí tu materia.`],
  ['Abrí tu grupo y entrá', `${ABRIR_MATERIA} y entrá`],
  ['**Alumnos** o **Grupos**', '**Alumnos**'],
  [' al grupo como invitaciones', ' como invitaciones'],
  ['quién ya está en el grupo', 'quién ya está'],
  // armar-una-tarea y cargar-el-programa
  ['Se manda al grupo de la materia.', 'La reciben tus alumnos de la materia.'],
  ['el link del grupo', 'el link de la materia'],
  ['**Mandáselo a un grupo** (o **Mandáselo a tu alumno**, si das clases particulares).', '**Mandáselo a tu alumno**.'],
  // como-das-clases: lo que se ve en un curso se llama como en ese menú
  ['ves **Grupos**, con', 'ves **Cursos**, con'],
  // diagnostico, repartir-la-practica y reportar-un-problema
  ['En la página del grupo, tocá', `${ABRIR_MATERIA} y tocá`],
  ['En la página del grupo, abrí', `${ABRIR_MATERIA} y entrá a`],
  ['en la página del grupo', 'en la página de la materia'],
  ['**Diagnósticos** del grupo', '**Diagnósticos** de la materia'],
  ['El diagnóstico de un grupo', 'El diagnóstico de una materia'],
  ['Cuando un grupo rindió', 'Cuando tus alumnos rindieron'],
  // grupos-y-alumnos
  ['Grupos y alumnos', 'Tus alumnos'],
  ['Un **grupo** reúne a los alumnos de una materia, con su código y su link.', 'Cada materia tiene su código y su link.'],
  ['los últimos 7 días en tus grupos.', 'los últimos 7 días.'],
  ['el código del grupo', 'el código de la materia'],
  ['El grupo, con la planilla', 'La materia, con la planilla'],
  // mandar-a-un-alumno
  ['el resto del grupo no la ve', 'tus otros alumnos no la ven'],
  ['para todo el grupo', 'para todos'],
  ['Elegí el grupo y la tarea.', 'Elegí la materia y la tarea.'],
  ['Nadie más del grupo la ve.', 'Nadie más la ve.'],
  // planes-y-pagos y practicar-y-mi-progreso
  ['tus materias, tus grupos y cómo', 'tus materias y cómo'],
  ['el temario de tu grupo', 'el temario de tu materia'],
]

const cambiar = (texto: string, cambios: readonly (readonly [string, string])[]) => cambios.reduce((s, [de, a]) => s.replaceAll(de, a), texto)

function guiaDeParticular(guia: GuiaLeida): GuiaLeida {
  const t = (texto: string) => ayudaEnModalidad(texto, 'particular')
  const vaAGrupos = guia.accionTexto === 'Ir a Grupos'
  return {
    ...guia,
    titulo: t(guia.titulo),
    resumen: t(guia.resumen),
    accion: vaAGrupos ? '/teacher?seccion=alumnos&vista=alumnos' : guia.accion,
    accionTexto: vaAGrupos ? 'Ir a Alumnos' : guia.accionTexto,
    partes: guia.partes.map((p) => (p.tipo === 'texto' ? { ...p, markdown: t(p.markdown) } : { ...p, alt: t(p.alt) })),
  }
}

/** EQB29.2 · La guía que se muestra: en curso, «curso» donde el archivo dice «grupo»; en particular, sus alumnos y materias. */
export function guiaEnModalidad(guia: GuiaLeida, modalidad: Modalidad | null): GuiaLeida {
  if (modalidad === 'particular') return guiaDeParticular(guia)
  if (modalidad !== 'curso') return guia
  const t = (texto: string) => ayudaEnModalidad(cambiar(texto, MENU_DE_CURSO), modalidad)
  const vaAAlumnos = guia.accionTexto === 'Ir a Alumnos'
  return {
    ...guia,
    titulo: t(guia.titulo),
    resumen: t(guia.resumen),
    accion: vaAAlumnos ? '/teacher?seccion=alumnos&vista=grupos' : guia.accion,
    accionTexto: vaAAlumnos ? t('Ir a Grupos') : guia.accionTexto && t(guia.accionTexto),
    partes: guia.partes.map((p) => (p.tipo === 'texto' ? { ...p, markdown: t(p.markdown) } : { ...p, alt: t(p.alt) })),
  }
}

/** El índice, en el orden de cada guía. */
export function ordenarGuias(guias: (GuiaLeida | null)[]): GuiaLeida[] {
  return guias.filter((g): g is GuiaLeida => g !== null).sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo, 'es'))
}

/**
 * AT1 · Título y resumen de cada guía, para el buscador de la barra (que corre en el navegador y no lee content/ayuda).
 * Un test compara esta lista con los archivos: si se cambia un título en el .md, falla hasta actualizarla acá.
 */
export const GUIAS_PARA_BUSCAR: readonly { slug: Guia; titulo: string; resumen: string }[] = [
  {
    slug: "cargar-el-programa",
    titulo: "Cargar el programa de tu materia",
    resumen: "Subí el archivo que ya tenés y MaestrIA arma el temario por unidades."
  },
  {
    slug: "el-area-de-la-materia",
    titulo: "El área de la materia",
    resumen: "Por qué importa y cómo la cambiás si no es la que corresponde."
  },
  {
    slug: "armar-una-tarea",
    titulo: "Armar una tarea",
    resumen: "Elegí los temas, el tipo de preguntas y a quién se la mandás."
  },
  {
    slug: "grupos-y-alumnos",
    titulo: "Grupos y alumnos",
    resumen: "Cómo sumás a tus alumnos, qué ves de cada uno y cómo seguir tu semana."
  },
  {
    slug: "diagnostico",
    titulo: "El diagnóstico",
    resumen: "Para saber de dónde parte cada alumno antes de empezar."
  },
  {
    slug: "exportar-a-moodle",
    titulo: "Exportar a Moodle",
    resumen: "Llevá tus cuestionarios al aula virtual de tu institución."
  },
  {
    slug: "planes-y-pagos",
    titulo: "Planes y pagos",
    resumen: "Qué incluye cada plan y cómo se paga."
  },
  {
    slug: "reportar-un-problema",
    titulo: "Reportar un problema",
    resumen: "Si una pregunta está mal o algo no anda, avisanos desde ahí mismo."
  },
  {
    slug: "como-das-clases",
    titulo: "Cómo das clases",
    resumen: "Clases particulares o un curso: qué cambia en tu plan gratis y en tus pantallas."
  },
  {
    slug: "repartir-la-practica",
    titulo: "Mandar la práctica que le corresponde a cada uno",
    resumen: "Después de un diagnóstico, una práctica por unidad sólo para quienes la necesitan."
  },
  {
    slug: "practicar-y-mi-progreso",
    titulo: "Practicar y Mi progreso",
    resumen: "Para alumnos: cómo practicás por tu cuenta y dónde ves cómo te va."
  },
  {
    slug: "imprimir-una-tarea",
    titulo: "Imprimir una tarea o un examen en papel",
    resumen: "La hoja para los alumnos, con la clave de respuestas aparte, o un examen con dos temas."
  },
  {
    slug: "banco-de-preguntas",
    titulo: "Usar tu banco de preguntas",
    resumen: "Todas las preguntas de tus tareas, sin repetidas, para sumarlas a una tarea nueva."
  },
  {
    slug: "calendario-de-examenes",
    titulo: "Ver las fechas de examen de tus alumnos",
    resumen: "El calendario junta las fechas que cargaste y te deja mandar práctica de lo que flojea."
  },
  {
    slug: "importar-alumnos",
    titulo: "Importar una lista de alumnos",
    resumen: "Pegá los nombres o subí un CSV y se suman al grupo como invitaciones."
  },
  {
    slug: "seguimiento-en-vivo",
    titulo: "Ver en vivo cómo rinden y dónde piden pista",
    resumen: "Quién está haciendo la tarea ahora, pregunta por pregunta, y en cuáles pidió una pista."
  },
  {
    slug: "mandar-a-un-alumno",
    titulo: "Mandarle una tarea a un solo alumno",
    resumen: "La recibe sólo quien elegiste; el resto del grupo no la ve."
  },
  {
    slug: "corregir-respuestas",
    titulo: "Corregir respuestas largas",
    resumen: "Poné la nota de las respuestas largas y revisá las cortas que corrigió la IA."
  },
  {
    slug: "cerrar-o-reabrir-una-tarea",
    titulo: "Cerrar o reabrir una tarea",
    resumen: "Cortá las entregas de una tarea cuando quieras, o volvé a abrirla."
  },
]
