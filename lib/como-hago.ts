/**
 * AN5 · «¿Cómo hago…?»: el índice cerrado de acciones y artículos.
 *
 * La IA nunca inventa una ruta: sólo puede elegir un `id` de acá. Cada acción
 * apunta a un `data-recorrido` que existe en la pantalla (un test lo comprueba
 * leyendo el código de los componentes) y se muestra con el recorrido guiado de
 * AM7 (lib/recorrido.ts). Nada de acá cambia datos: sólo lleva a una pantalla y
 * marca un botón.
 *
 * Todo es puro. Los artículos (content/ayuda) llegan por parámetro: los lee
 * lib/ayuda-server.ts.
 */
import { ayudaEnModalidad, esGuia, type GuiaLeida } from '@/lib/ayuda'
import type { Modalidad } from '@/lib/modalidad'
import { COMO_HAGO_POR_MODALIDAD as PM, MENSAJES_WHATSAPP, SIN_GRUPOS_PARA_ABRIR, vocabularioDe } from '@/lib/textos'
import type { PasoDelRecorrido } from '@/lib/recorrido'

export interface AccionDeAyuda {
  id: string
  ruta: string
  /** El valor de `data-recorrido` del botón a iluminar. */
  objetivo: string
  /** Cómo se llama la acción para la docente. */
  titulo: string
  /** Lo que dice el globo del recorrido. */
  texto: string
  /** Lo que dice el botón o la pestaña tal como se ve en pantalla: la respuesta lo cita. */
  boton: string
  /**
   * Algo que tiene que existir antes para que el botón aparezca (otra acción del índice). Si el botón no
   * está, el recorrido lo dice con `aviso` y ofrece ir a esa acción.
   */
  previa?: { id: string; aviso: string }
  /** Maneras de decirlo (la docente escribe como habla). */
  sinonimos: readonly string[]
}

export const ACCIONES: readonly AccionDeAyuda[] = [
  {
    id: 'cargar-temario',
    boton: '«Crear materia»',
    ruta: '/teacher?seccion=materias',
    objetivo: 'temario',
    titulo: 'Crear mi materia y cargar el temario',
    texto: 'Tocá este botón para crear tu materia y cargar los temas que das.',
    sinonimos: ['crear materia', 'cargar temas', 'temario', 'unidades', 'empezar', 'nueva materia', 'agregar materia'],
  },
  {
    id: 'subir-programa',
    boton: '«Crear materia»',
    ruta: '/teacher?seccion=materias',
    objetivo: 'temario',
    titulo: 'Subir el programa de la materia (PDF o foto)',
    texto: 'Tocá este botón: al crear la materia podés subir tu programa en PDF o en foto y MaestrIA saca los temas.',
    sinonimos: ['subir programa', 'subir el temario', 'temario en pdf', 'pdf', 'foto del programa', 'planificación', 'plan de estudios', 'cargar archivo', 'adjuntar'],
  },
  {
    id: 'agregar-alumno',
    boton: '«+ Alumno»',
    previa: { id: 'cargar-temario', aviso: 'Primero cargá tu temario (paso 1). Cuando lo tengas, acá aparece el botón para agregar a tu alumno.' },
    ruta: '/teacher?seccion=alumnos&vista=alumnos',
    objetivo: 'alumno',
    titulo: 'Agregar un alumno',
    texto: 'Tocá este botón y escribí su nombre. Con eso ya queda anotado.',
    sinonimos: ['sumar alumno', 'anotar alumno', 'nuevo alumno', 'dar de alta', 'agregar chico', 'agregar estudiante', 'invitar alumno'],
  },
  {
    id: 'ver-ficha',
    boton: 'el nombre del alumno',
    previa: { id: 'agregar-alumno', aviso: 'Todavía no tenés alumnos: primero agregá uno.' },
    ruta: '/teacher?seccion=alumnos&vista=alumnos',
    objetivo: 'ficha',
    titulo: 'Ver cómo le va a un alumno (su ficha)',
    texto: 'Tocá el nombre del alumno para abrir su ficha: lo que practicó, lo que domina y lo que le falta.',
    sinonimos: ['ficha', 'progreso del alumno', 'cómo le va', 'qué sabe', 'resultados del alumno', 'diagnóstico del alumno', 'ver alumno'],
  },
  {
    id: 'informe-familia',
    boton: '«Compartir informe» (dentro de la ficha del alumno)',
    previa: { id: 'agregar-alumno', aviso: 'Todavía no tenés alumnos: primero agregá uno.' },
    ruta: '/teacher?seccion=alumnos&vista=alumnos',
    objetivo: 'ficha',
    titulo: 'Mandarle un informe a la familia',
    texto: 'Abrí la ficha del alumno tocando su nombre. Arriba a la derecha está «Compartir informe», que arma el link para la familia.',
    sinonimos: ['informe a la familia', 'informe para los padres', 'compartir informe', 'mandar informe', 'boletín', 'link para la familia', 'padres'],
  },
  {
    id: 'crear-grupo',
    // EQB28.3b · Se escribe solo con «grupo»: al mostrar, `vocabularioDe` lo pasa a «curso» (si nombrara los dos, se duplicaría).
    boton: '«Crear grupo»',
    previa: { id: 'cargar-temario', aviso: 'Cada grupo trabaja con una materia: primero creá una.' },
    ruta: '/teacher?seccion=alumnos&vista=grupos',
    objetivo: 'crear-grupo',
    titulo: 'Crear un grupo',
    texto: 'Tocá este botón, elegí la materia y ponele un nombre: te damos el link para pasarles.',
    sinonimos: ['crear curso', 'nuevo grupo', 'nuevo curso', 'armar grupo', 'agregar curso', 'link del grupo', 'compartir link con alumnos', 'aula'],
  },
  {
    id: 'mis-tareas',
    boton: '«Guardadas»',
    ruta: '/teacher?seccion=tareas',
    objetivo: 'tareas-guardadas',
    titulo: 'Ver mis tareas guardadas',
    texto: 'Acá están las tareas que ya armaste, para mirarlas, mandarlas o volver a usarlas.',
    sinonimos: ['mis tareas', 'tareas guardadas', 'cuestionarios guardados', 'lo que armé', 'ver tareas', 'tareas anteriores'],
  },
  {
    id: 'armar-tarea',
    boton: '«Armar»',
    ruta: '/teacher?seccion=tareas',
    objetivo: 'tareas-armar',
    titulo: 'Armar una tarea nueva',
    texto: 'Tocá «Armar»: elegís los temas y MaestrIA arma las preguntas para que las revises.',
    sinonimos: ['crear tarea', 'hacer una tarea', 'nueva tarea', 'armar cuestionario', 'hacer un examen', 'preparar ejercicios', 'evaluación', 'prueba'],
  },
  {
    id: 'generar-cuestionario',
    boton: '«Generar la tarea»',
    previa: { id: 'cargar-temario', aviso: 'Primero cargá tu temario y marcá algunos temas: recién ahí aparece el botón.' },
    ruta: '/teacher?seccion=tareas&armar=1',
    objetivo: 'cuestionario',
    titulo: 'Generar las preguntas de un cuestionario',
    texto: 'Marcá los temas y tocá este botón: MaestrIA arma las preguntas para que las mires.',
    sinonimos: ['generar preguntas', 'generar cuestionario', 'que la IA haga preguntas', 'crear preguntas', 'sacar preguntas de un tema', 'ejercicios de un tema'],
  },
  {
    id: 'mandar-tarea',
    boton: '«Mandar a mi curso» (o «Mandar a mis alumnos», si das clases particulares)',
    previa: { id: 'armar-tarea', aviso: 'Todavía no tenés tareas guardadas: primero armá una.' },
    ruta: '/teacher?seccion=tareas',
    objetivo: 'asignar',
    titulo: 'Mandar una tarea a un grupo',
    texto: 'Tocá este botón para mandarle la tarea a tus alumnos.',
    sinonimos: ['asignar tarea', 'enviar tarea', 'mandar cuestionario', 'pasar la tarea a los alumnos', 'dar tarea', 'compartir tarea', 'mandar ejercicios'],
  },
  // AT1 · Lo de AO, AP y AS. Donde el botón vive adentro de otra pantalla (la ficha, el grupo), el recorrido
  // marca la puerta de entrada que sí existe (`ficha`, `crear-grupo`, las pestañas de Tareas) y el texto dice el resto.
  {
    id: 'imprimir-tarea',
    boton: '«Imprimir para los alumnos»',
    ruta: '/teacher?seccion=tareas',
    objetivo: 'tareas-guardadas',
    titulo: 'Imprimir una tarea en papel',
    texto: 'Abrí «Guardadas»: en cada tarea está «Imprimir para los alumnos». Sale la hoja del alumno y, aparte, la clave de respuestas. Si todavía no armaste ninguna, tocá «Armar».',
    sinonimos: ['imprimir', 'imprimir tarea', 'pasar a papel', 'sacar copias', 'hoja para los alumnos', 'en papel', 'guardar en pdf', 'examen impreso', 'examen con dos temas', 'tema a y b', 'fotocopias'],
  },
  // EQB33.3 · Las dos salidas en papel o planilla viven en la página del grupo: se entra por la misma puerta.
  {
    id: 'descargar-notas',
    boton: '«Descargar notas» (en la pestaña Alumnos de tu grupo)',
    ruta: '/teacher?seccion=alumnos&vista=grupos',
    objetivo: 'lista-de-grupos',
    previa: { id: 'crear-grupo', aviso: SIN_GRUPOS_PARA_ABRIR },
    titulo: 'Descargar las notas del grupo',
    texto: 'Abrí tu grupo tocando su nombre. En la pestaña «Alumnos» está «Descargar notas»: baja un archivo CSV que se abre en Excel o Google Sheets.',
    sinonimos: ['descargar notas', 'bajar las notas', 'planilla de notas', 'exportar notas', 'notas en excel', 'csv', 'excel', 'planilla'],
  },
  {
    id: 'imprimir-informe',
    boton: '«Imprimir informe» (en el botón de los tres puntos de tu grupo)',
    ruta: '/teacher?seccion=alumnos&vista=grupos',
    objetivo: 'lista-de-grupos',
    previa: { id: 'crear-grupo', aviso: SIN_GRUPOS_PARA_ABRIR },
    titulo: 'Imprimir el informe del grupo',
    texto: 'Abrí tu grupo tocando su nombre. En el botón de los tres puntos está «Imprimir informe»: podés imprimirlo o guardarlo como PDF. Viene con un plan pago.',
    sinonimos: ['imprimir informe', 'informe del grupo', 'informe del curso', 'informe en pdf', 'informe para dirección', 'informe para la escuela', 'imprimir las notas'],
  },
  {
    id: 'banco-de-preguntas',
    boton: '«Banco»',
    ruta: '/teacher/banco',
    objetivo: 'tareas-banco',
    titulo: 'Usar mi banco de preguntas',
    texto: 'Tocá «Banco»: ahí están las preguntas de tus tareas, sin repetidas. Para sumarlas a una tarea nueva, usá «Sumar del banco» al armarla.',
    sinonimos: ['banco', 'banco de preguntas', 'preguntas guardadas', 'reusar preguntas', 'guardar una pregunta', 'preguntas que me gustaron', 'sumar preguntas', 'mis preguntas'],
  },
  {
    id: 'calendario-examenes',
    boton: '«Calendario de exámenes» (arriba de la lista de alumnos)',
    previa: { id: 'agregar-alumno', aviso: 'Todavía no tenés alumnos: primero agregá uno y cargale la fecha de su examen.' },
    ruta: '/teacher?seccion=alumnos&vista=alumnos',
    objetivo: 'ficha',
    titulo: 'Ver el calendario de exámenes',
    texto: 'Arriba de la lista está «Calendario de exámenes», con todas las fechas juntas. Cada fecha se carga desde la ficha del alumno: tocá su nombre.',
    sinonimos: ['calendario', 'fechas de examen', 'cuándo rinde', 'examen de mi alumno', 'próximos exámenes', 'agenda de exámenes', 'cargar la fecha de un examen', 'cuándo es el examen'],
  },
  {
    id: 'importar-alumnos',
    boton: '«Importar una lista» (dentro del grupo)',
    ruta: '/teacher?seccion=alumnos&vista=grupos',
    objetivo: 'crear-grupo',
    titulo: 'Importar una lista de alumnos',
    texto: 'Primero abrí tu grupo tocando su nombre (o creá uno con este botón). Adentro, en la lista de alumnos, está «Importar una lista»: pegás los nombres o subís un CSV.',
    sinonimos: ['importar alumnos', 'importar lista', 'pegar lista de alumnos', 'subir csv', 'subir planilla', 'cargar muchos alumnos', 'lista del curso', 'excel de alumnos', 'agregar todos los alumnos juntos'],
  },
  {
    id: 'en-vivo',
    boton: '«rindiendo ahora» (en la tarea abierta de tu grupo, pestaña Tareas)',
    ruta: '/teacher?seccion=alumnos&vista=grupos',
    objetivo: 'lista-de-grupos',
    previa: { id: 'crear-grupo', aviso: SIN_GRUPOS_PARA_ABRIR },
    titulo: 'Ver en vivo quién está rindiendo una tarea',
    texto: 'Abrí tu grupo tocando su nombre y entrá a la pestaña «Tareas»: en la tarea abierta, «rindiendo ahora» te muestra a cada alumno pregunta por pregunta.',
    sinonimos: ['en vivo', 'seguimiento en vivo', 'quién está rindiendo', 'quién está haciendo la tarea', 'tiempo real', 'ahora mismo', 'mientras rinden', 'rindiendo ahora', 'ver cómo van mientras hacen la tarea'],
  },
  {
    id: 'mandar-a-un-alumno',
    boton: '«Mandarle una tarea» (dentro de la ficha del alumno)',
    previa: { id: 'agregar-alumno', aviso: 'Todavía no tenés alumnos: primero agregá uno.' },
    ruta: '/teacher?seccion=alumnos&vista=alumnos',
    objetivo: 'ficha',
    titulo: 'Mandarle una tarea a un solo alumno',
    texto: 'Tocá el nombre del alumno para abrir su ficha. Ahí está «Mandarle una tarea»: la recibe sólo esa persona.',
    sinonimos: ['mandar a un alumno', 'tarea solo para uno', 'tarea a un alumno', 'mandarle una tarea', 'elegir alumnos', 'tarea para algunos alumnos', 'asignar a un alumno', 'sólo a algunos', 'a uno solo', 'mandarle a un alumno', 'mandarle a una alumna', 'tarea para una alumna'],
  },
  {
    id: 'ver-pistas',
    boton: 'el nombre del alumno (en su ficha, cada tarea dice en cuántas preguntas pidió pista)',
    previa: { id: 'agregar-alumno', aviso: 'Todavía no tenés alumnos: primero agregá uno.' },
    ruta: '/teacher?seccion=alumnos&vista=alumnos',
    objetivo: 'ficha',
    titulo: 'Ver en qué preguntas pidió pista un alumno',
    texto: 'Tocá el nombre del alumno para abrir su ficha: en cada tarea dice en cuántas preguntas pidió pista, que es donde se trabó.',
    sinonimos: ['pista', 'pistas', 'pidió pista', 'pidieron pista', 'quién pidió pista', 'ver quién pidió pista', 'ayuda del alumno', 'dónde se trabó', 'preguntas donde dudó', 'cuándo pidió ayuda'],
  },
  // AT6a · Lo que la gente pregunta y el índice no tenía.
  {
    id: 'quien-falta',
    boton: '«Quién falta» (en la tarea de tu grupo, pestaña Tareas)',
    ruta: '/teacher?seccion=alumnos&vista=grupos',
    objetivo: 'lista-de-grupos',
    previa: { id: 'crear-grupo', aviso: SIN_GRUPOS_PARA_ABRIR },
    titulo: 'Ver quién no hizo la tarea y recordárselo',
    texto: `Abrí tu grupo tocando su nombre y entrá a la pestaña «Tareas»: en la tarea, «Quién falta» lista a los que no la hicieron y «${MENSAJES_WHATSAPP.botones.recordarATodos}» arma el mensaje para mandarlo por WhatsApp.`,
    sinonimos: ['quién falta', 'quién no entregó', 'no entregaron', 'no la hizo', 'quién no la hizo', 'recordar', 'recordarles', 'recordatorio', 'avisarles', 'avisar a los que no la hicieron', 'whatsapp al curso', 'entregas pendientes'],
  },
  {
    id: 'importar-preguntas',
    boton: '«Importar preguntas (Moodle)»',
    ruta: '/teacher/importar',
    objetivo: 'tareas-importar',
    titulo: 'Importar preguntas de Moodle',
    texto: 'Tocá «Importar preguntas (Moodle)»: subís el archivo GIFT o XML y las preguntas quedan como una tarea tuya.',
    sinonimos: ['importar preguntas', 'subir preguntas', 'traer preguntas', 'gift', 'xml', 'moodle', 'archivo de moodle', 'preguntas de otro lado'],
  },
  {
    id: 'corregir-respuestas',
    boton: '«Corregir respuestas»',
    ruta: '/teacher/correcciones',
    objetivo: 'tareas-corregir',
    titulo: 'Corregir respuestas largas',
    texto: 'Tocá «Corregir respuestas»: ahí están las respuestas largas que esperan tu nota, de a una.',
    sinonimos: ['corregir', 'corrección', 'respuestas largas', 'ensayos', 'poner nota', 'poner la nota', 'calificar', 'respuestas para corregir', 'desarrollar'],
  },
  {
    id: 'mails-que-recibis',
    boton: '«Mails que recibís» (en «Mi cuenta»)',
    ruta: '/cuenta',
    objetivo: 'cuenta-avisos',
    titulo: 'Elegir qué mails y avisos recibís',
    texto: 'Tocá «Mails que recibís» y elegí cuáles te llegan.',
    sinonimos: ['avisos', 'mails', 'notificaciones', 'correo', 'emails', 'dejar de recibir mails', 'me llegan muchos mails', 'recordatorios por mail'],
  },
  {
    id: 'mi-cuenta',
    boton: '«Mi cuenta» (en el menú de arriba a la derecha)',
    ruta: '/cuenta',
    objetivo: 'cuenta-titulo',
    titulo: 'Ver mi cuenta y mis datos',
    texto: 'Esta es «Mi cuenta»: Cómo das clases, Mails que recibís y Novedades. Se abre desde el menú de arriba a la derecha, tocando tu nombre.',
    sinonimos: ['mi cuenta', 'mis datos', 'perfil', 'mi perfil', 'cambiar mis datos', 'mi usuario', 'cuenta'],
  },
  {
    id: 'algo-no-anduvo',
    boton: '«Algo no anduvo»',
    ruta: '/teacher',
    objetivo: 'reportar',
    titulo: 'Avisarnos que algo no anduvo',
    texto: 'Este botón es para contarnos qué pasó. Lo leemos nosotros.',
    sinonimos: ['reportar', 'problema', 'error', 'no anda', 'falla', 'se rompió', 'queja', 'sugerencia', 'contactar', 'soporte'],
  },
]

export const ID_DE_ACCIONES: readonly string[] = ACCIONES.map((a) => a.id)

/**
 * EQB32.2 · La particular no tiene «Grupos»: estas acciones arrancan en «Alumnos», en el link que abre la página de
 * su materia. Los id no cambian: la IA, los atajos y los sinónimos siguen valiendo.
 */
function deParticular(accion: AccionDeAyuda): AccionDeAyuda {
  if (!(accion.id in PM.particular)) return accion
  const propia: { titulo?: string; boton: string; texto: string; aviso?: string } = PM.particular[accion.id as keyof typeof PM.particular]
  const { aviso, ...textos } = propia
  return {
    ...accion,
    ...textos,
    ruta: '/teacher?seccion=alumnos&vista=alumnos',
    objetivo: 'link-materia',
    // EQB34.2 · Sin aviso propio no hereda la `previa`: en particular el link de la materia no depende de un grupo.
    previa: accion.previa && aviso ? { ...accion.previa, aviso } : undefined,
  }
}

/** EQB28.3 · La acción como la ve quien da clases así: los botones que tiene en pantalla y «curso» donde corresponde. */
function enModalidad(accion: AccionDeAyuda, modalidad: Modalidad | null): AccionDeAyuda {
  const v = vocabularioDe(modalidad)
  let propia = modalidad === 'particular' ? deParticular(accion) : accion
  if (accion.id === 'mandar-tarea') {
    const { titulo, boton, texto } = modalidad === 'particular' ? PM.mandarTarea.particular : PM.mandarTarea
    propia = { ...accion, titulo, boton, texto }
  }
  return {
    ...propia,
    titulo: v(propia.titulo),
    texto: v(propia.texto),
    boton: v(propia.boton),
    ...(propia.previa ? { previa: { ...propia.previa, aviso: v(propia.previa.aviso) } } : {}),
  }
}

/** EQB34.1 · «grupo» es masculino y «materia» femenino: lo que va delante también cambia. */
const EN_FEMENINO: Record<string, string> = {
  el: 'la', los: 'las', un: 'una', unos: 'unas', al: 'a la', del: 'de la', este: 'esta', ese: 'esa', estos: 'estas',
  esos: 'esas', todos: 'todas', nuevo: 'nueva', nuevos: 'nuevas', otro: 'otra', otros: 'otras', mismo: 'misma',
  ningún: 'ninguna', algún: 'alguna', primer: 'primera', tu: 'tu', tus: 'tus', su: 'su', sus: 'sus', cada: 'cada',
}
/**
 * EQB34.1c · Lo que, detrás de «grupo», dice que se habla de otra cosa o de algo en masculino («de preguntas»,
 * «con 3 alumnos», «nuevo», «ya está cerrado»). Ante la duda queda «grupo».
 */
const NO_ES_LA_MATERIA = `(?! (?:(?:ya|no|fue|fueron|está|están|quedó|queda|sigue) )*(?:del?|con|(?:oculto|cerrado|abierto|creado|archivado|nuevo)s?)(?![\\p{L}]))`
/** EQB34.1b · Solo con un determinante delante. */
const GRUPO_CON_LO_DE_ADELANTE = new RegExp(
  `(?<![\\p{L}])((?:(?:${Object.keys(EN_FEMENINO).join('|')}) )+)(grupos?)(?![\\p{L}])` +
    NO_ES_LA_MATERIA,
  'giu',
)
/** «crear un grupo» es, en lo que ella ve, pasar el link: «materia» la mandaría a crear otra. */
const CREAR_UN_GRUPO = new RegExp(`(?<![\\p{L}])(crear|creá) (?:un|el|tu) (?:nuevo )?grupo(?: nuevo)?(?![\\p{L}])${NO_ES_LA_MATERIA}`, 'giu')
/** «No hace falta crear un grupo»: la negación en el mismo tramo de la frase. */
const VIENE_NEGADA = /(?<![\p{L}])(?:no|nunca|sin|tampoco)(?![\p{L}])[^.,;:!?]*$/iu
/** «Grupos» es el menú solo cuando se lo nombra como tal. */
const MENU_GRUPOS = /(?<=(?<![\p{L}])[Ee]n |[Pp]estaña )Grupos(?![\p{L}])|(?<=«)Grupos(?=»)/gu

const conMayusculaDe = (original: string, nueva: string) => (original[0] === original[0].toUpperCase() ? nueva[0].toUpperCase() + nueva.slice(1) : nueva)

/**
 * EQB34.1 · El texto libre de la IA para la particular: los botones que tiene en pantalla (los de EQB32.2), las frases
 * de la ayuda y, donde es seguro, «materia» por «grupo» y «Alumnos» por el menú «Grupos».
 */
function textoDeParticular(texto: string): string {
  const boton = PM.particular['crear-grupo'].boton
  // Las negadas se apartan para que ninguna traducción las toque, y vuelven al final.
  const negadas: string[] = []
  const conBotones = texto
    .replace(CREAR_UN_GRUPO, (frase: string, verbo: string, donde: number, todo: string) => {
      if (VIENE_NEGADA.test(todo.slice(0, donde))) return `\u0001${negadas.push(frase) - 1}\u0001`
      return `${conMayusculaDe(verbo, verbo.toLowerCase() === 'creá' ? 'usá' : 'usar')} ${boton}`
    })
    .replace(/«(?:Crear (?:grupo|curso)|\+ (?:Grupo|Curso))»|(?<![\p{L}])Crear (?:grupo|curso)(?![\p{L}])/gu, () => boton)
    .replace(/«?Mandar a mi (?:curso|grupo)»?/g, '«Mandar a mis alumnos»')
  const conMenu = ayudaEnModalidad(conBotones, 'particular').replace(MENU_GRUPOS, 'Alumnos')
  const traducido = conMenu.replace(GRUPO_CON_LO_DE_ADELANTE, (_, antes: string, grupo: string) => {
    const delante = antes.replace(/\p{L}+/gu, (p) => conMayusculaDe(p, EN_FEMENINO[p.toLowerCase()]))
    return delante + conMayusculaDe(grupo, grupo.toLowerCase() === 'grupos' ? 'materias' : 'materia')
  })
  return traducido.replace(/\u0001(\d+)\u0001/g, (_, i: string) => negadas[Number(i)])
}

/** EQB28.3b · La respuesta de la IA como la lee quien pregunta. Los títulos de guía se traducen como se ven en `/ayuda` (EQB29.2). */
export function respuestaEnModalidad(respuesta: string, modalidad: Modalidad | null): string {
  if (!modalidad) return respuesta
  const traducida =
    modalidad === 'curso'
      ? ayudaEnModalidad(respuesta, modalidad)
      : // EQB29.2: los links a las guías quedan como son.
        respuesta
          .split(/(\/ayuda\/[\w-]+)/)
          .map((parte, i) => (i % 2 ? parte : textoDeParticular(parte)))
          .join('')
  return (
    traducida
      // La IA puede nombrar las dos formas por su cuenta: al traducir quedan repetidas.
      .replace(/(«[^»]+»)(?: \(o \1[^)]*\)| o \1)/g, '$1')
      .replace(/(?<![\p{L}])([Cc]ursos?) o \1(?![\p{L}])/giu, '$1')
  )
}

/** El índice para mostrar en pantalla (`null`: sin dato, habla de «grupo» como el resto de la app). */
export function accionesPara(modalidad: Modalidad | null): readonly AccionDeAyuda[] {
  return ACCIONES.map((a) => enModalidad(a, modalidad))
}

/** Sin `modalidad`, la del índice (la que lee la IA). */
export function accionPorId(id: string | null | undefined, modalidad?: Modalidad | null): AccionDeAyuda | null {
  const accion = ACCIONES.find((a) => a.id === id)
  if (!accion) return null
  return modalidad === undefined ? accion : enModalidad(accion, modalidad)
}

/**
 * El paso del recorrido de AM7 para una acción. Si la acción depende de otra (`previa`), el paso trae qué
 * decir cuando el botón no está (cuenta vacía) y un botón que lleva al paso previo.
 */
export function pasoDeLaAccion(accion: AccionDeAyuda, conPrevia = true): PasoDelRecorrido {
  const base: PasoDelRecorrido = { ruta: accion.ruta, objetivo: accion.objetivo, texto: accion.texto }
  const previa = conPrevia && accion.previa ? accionPorId(accion.previa.id) : null
  if (!accion.previa || !previa) return base
  return {
    ...base,
    sinObjetivo: { texto: accion.previa.aviso, accion: { texto: `Ir a: ${previa.titulo}`, paso: pasoDeLaAccion(previa, false) } },
  }
}

export interface ArticuloDeAyuda {
  slug: string
  titulo: string
  resumen: string
}

export function articulosDeAyuda(guias: readonly GuiaLeida[]): ArticuloDeAyuda[] {
  return guias.filter((g) => esGuia(g.slug)).map((g) => ({ slug: g.slug, titulo: g.titulo, resumen: g.resumen }))
}

/** El índice como lo lee la IA: una línea por acción y por artículo. */
export function indiceEnTexto(acciones: readonly AccionDeAyuda[], articulos: readonly ArticuloDeAyuda[]): string {
  const a = acciones.map((x) => `- ${x.id}: ${x.titulo} (botón: ${x.boton}; también: ${x.sinonimos.join(', ')})`)
  const g = articulos.map((x) => `- ${x.slug}: ${x.titulo}. ${x.resumen}`)
  return `ACCIONES (botones que se pueden mostrar):\n${a.join('\n')}\n\nARTÍCULOS DE LA AYUDA:\n${g.join('\n') || '(ninguno)'}`
}
