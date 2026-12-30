import { TOPE_DE_MATERIAS } from '@/lib/tope-de-materias'
import { DEFAULT_JURISDICTION } from '@/lib/curriculum-config'
import { UMBRAL_TEMA_FLOJO_DEL_GRUPO } from '@/lib/origen-del-tema'

/**
 * Los textos de la interfaz, en un solo lugar.
 *
 * Reglas, que salen de design-reference/sistema/voz-y-textos.md:
 *  - Castellano rioplatense con voseo. "Elegí", "armá", "entrás".
 *  - Como un colega, no como un sistema. Decí qué pasó, no qué falló.
 *  - Botones: un verbo y un objeto. Nunca "Aceptar", nunca "Enviar" solo.
 *  - Sin signos de exclamación salvo para confirmar que algo salió bien.
 *  - Nunca emojis.
 *
 * El vocabulario de abajo es la tabla de equivalencias de ese documento. Las
 * pantallas usan estas palabras y no las del modelo de datos: en la base un
 * grupo se llama `classroom` y una tarea `classroom_assignment`, y eso no tiene
 * por qué llegar a la pantalla. Más adelante el vocabulario puede variar según
 * el tipo de cuenta sin tocar un componente.
 *
 * Los bloques del rediseño van sumando secciones acá a medida que rehacen cada
 * pantalla. Las pantallas todavía no rediseñadas conservan sus textos viejos.
 */

export const VOCABULARIO = {
  /** No "programa de materia". */
  temario: 'temario',
  /** No "aula": suena institucional, y además se crea solo. */
  grupo: 'grupo',
  /** No "asignación". */
  tarea: 'tarea',
  /** No "ventana de disponibilidad". */
  desde: 'Desde',
  hasta: 'Hasta',
  /** No "diseño curricular". La provincia sale de `DEFAULT_JURISDICTION`. */
  planOficial: `plan oficial de ${DEFAULT_JURISDICTION}`,
  /** No "perfil pedagógico". */
  comoDasLaMateria: 'cómo das la materia',
} as const

export const MARCA = {
  nombre: 'MaestrIA',
} as const

export const NAVEGACION = {
  etiquetaNav: 'Principal',
  /** LS5: la barra de abajo del celular; con etiqueta distinta a la de arriba, aunque solo una se ve por ancho. */
  etiquetaNavInferior: 'Principal, barra de abajo',
  /** AG · El primer foco de cada pantalla con caparazón. */
  saltar: 'Saltar al contenido',
  /** BJ3: «Mis materias» reemplaza a «Mis tareas» para quien no tiene grupos y sí materias para el examen. */
  alumno: { tareas: 'Mis tareas', materias: 'Mis materias', practicar: 'Practicar', progreso: 'Mi progreso' },
  docente: { hoy: 'Hoy', alumnos: 'Alumnos', grupos: 'Cursos', materias: 'Materias', tareas: 'Tareas' },
  ingresar: 'Ingresar',
} as const

export const MODO = {
  aOscuro: 'Cambiar a modo oscuro',
  aClaro: 'Cambiar a modo claro',
} as const

export const ENTRADA = {
  titulo: '¿Cómo entrás?',
  bajada: 'Elegí una vez. Después lo podés cambiar desde tu perfil.',
  docente: { titulo: 'Soy docente', detalle: 'Armo temarios y mando tareas' },
  alumno: { titulo: 'Soy alumno', detalle: 'Practico y rindo mis tareas' },
  separador: 'o',
  codigo: {
    etiqueta: 'Tu profe te pasó un código',
    ejemplo: '7K4P2M',
    ir: 'Ir',
    irAccesible: 'Ir al grupo',
    incompleto: (largo: number) => `El código tiene ${contar(largo, 'carácter', 'caracteres')}. Fijate si te falta alguno.`,
  },
} as const

export const INGRESO = {
  docente: {
    titulo: 'Entrá como docente',
    bajada: 'Con tu cuenta guardamos tus materias, tus alumnos y sus tareas.',
    volver: 'No soy docente: volver',
  },
  alumno: {
    titulo: 'Entrá como alumno',
    bajada: 'Con tu cuenta guardamos tus tareas y tu progreso.',
    /** Borrador L62 · Con vuelta a /preparar: quien se prepara solo no tiene tareas ni profe. */
    bajadaParaPreparar: 'Con tu cuenta guardamos tu materia y tu avance.',
    volver: 'No soy alumno: volver',
    tengoCodigo: 'Tengo un código de mi profe: entrar sin cuenta',
  },
  /** Quien llega a /sign-in sin haber pasado por la entrada (un link viejo, el rebote del proxy). */
  sinRol: {
    titulo: 'Entrá a MaestrIA',
    bajada: 'Usá tu cuenta de Google. Si es tu primera vez, la cuenta se crea sola.',
    bajadaConEmail: 'Entrá con Google o con tu email. Si es tu primera vez, la cuenta se crea sola.',
    volver: 'Volver al inicio',
  },
  /** El rebote desde /practicar: decir por qué se pide la cuenta. */
  paraPracticar: 'Para practicar por tu cuenta necesitás una cuenta. Es gratis.',
  conGoogle: 'Continuar con Google',
  /** Borrador L60 · Adentro de la app de Instagram o Facebook, donde Google no deja entrar. */
  googleNoAbre: 'Si Google no abre, entrá con tu email o abrí esta página en tu navegador.',
  /** Borrador L60 · Lo mismo cuando no hay ingreso por email. */
  googleNoAbreSinEmail: 'Si Google no abre, abrí esta página en tu navegador: tocá los tres puntos y elegí «Abrir en el navegador».',
  abriendoGoogle: 'Abriendo Google…',
  /** AQ4: lo que dice /sign-in cuando Auth.js lo vuelve a abrir con `?error=`. */
  errores: {
    cuentaDistinta: 'Ese email ya tiene una cuenta. Entrá con Google o con tu email, como la hiciste la primera vez.',
    sinPermiso: 'No pudimos darte acceso con esa cuenta. Probá con otra o pedí un código por email.',
    /** Borrador L45 (C576) · Sin el ingreso por email prendido. */
    sinPermisoSinEmail: 'No pudimos darte acceso con esa cuenta. Probá con otra cuenta.',
    configuracion: 'El ingreso no está andando bien ahora. Probá de nuevo en unos minutos.',
    enlaceVencido: 'Ese enlace ya no sirve. Pedí uno nuevo.',
    generico: 'No pudimos completar el ingreso. Probá de nuevo.',
  },
  /** AH1: entrar con email y código de 6 dígitos. */
  email: {
    abrir: 'Entrar con mi email',
    separador: 'o',
    etiquetaEmail: 'Tu email',
    ejemploEmail: 'nombre@ejemplo.com',
    pedirCodigo: 'Te mandamos un código',
    enviando: 'Enviando…',
    etiquetaCodigo: 'Código que te llegó por mail (6 números)',
    otroCodigoListo: 'Listo, te mandamos otro código.',
    otroCodigoEn: (segundos: number) => `Pedir otro código (${segundos} s)`,
    revisaSpam: 'Si no lo ves, mirá en Spam o en Promociones.',
    volver: 'Volver',
    enviadoA: (email: string) => `Te mandamos un código a ${email}. Vence en 10 minutos.`,
    entrar: 'Entrar',
    entrando: 'Entrando…',
    pedirOtro: 'Pedir otro código',
    cambiarEmail: 'Usar otro email',
    emailInvalido: 'Ese email no parece correcto. Revisalo.',
    codigoInvalido: 'El código tiene 6 números.',
    vencido: 'El código venció. Pedí uno nuevo.',
    incorrecto: 'Ese código no es. Revisalo o pedí otro.',
    sinIntentos: 'Probaste muchas veces. Pedí un código nuevo.',
    limite: 'Pediste muchos códigos. Probá de nuevo en una hora.',
    noSePudoEnviar: 'No pudimos mandar el mail. Probá de nuevo en un momento.',
    sinConexion: 'No pudimos conectarnos. Probá de nuevo en un momento.',
  },
} as const

export const BIENVENIDA = {
  guardando: 'Preparando tu cuenta…',
  noSeGuardo: 'No pudimos guardar tu elección. Probá de nuevo.',
} as const

export const GRUPO = {
  buscando: 'Buscando el grupo…',
  teInvito: (docente: string) => `Te invitó ${docente}`,
  bajadaInvitado: 'Entrás con tu nombre. No necesitás cuenta; para volver, abrí este mismo link desde este mismo dispositivo.',
  nombre: { etiqueta: '¿Cómo te llamás?', ejemplo: 'Nombre y apellido', vacio: 'Escribí tu nombre.' },
  entrar: 'Entrar al grupo',
  entrarComo: (nombre: string) => `Entrar al grupo como ${nombre}`,
  entrando: 'Entrando…',
  yaTengoCuenta: 'Ya tengo cuenta: entrar con Google',
  codigoInvalido: 'Ese código no parece correcto. Tiene que tener 6 caracteres.',
  noEncontrado: 'No encontramos ningún grupo con ese código.',
  queRevisar: 'Fijate que el código esté bien escrito o pedile el link de nuevo a tu profe.',
  sinConexion: 'No pudimos conectarnos. Probá de nuevo en un momento.',
  noPudimosSumarte: 'No pudimos sumarte al grupo. Probá de nuevo.',
  volverAlInicio: 'Volver al inicio',
  /** K5: el docente ya sumó alumnos por nombre y todavía no entraron. */
  sosAlguno: '¿Sos alguno de estos?',
  /** EQC1.7 · Con un solo nombre anotado. */
  sosVos: '¿Sos vos?',
  sosVosDetalle: 'Tu docente ya te anotó con tu nombre.',
  /** EQC1.7 · Quien ya entró y vuelve a abrir el link. */
  /** EQD8.1 · Debajo de «está cerrado», solo para quien era parte. */
  cerradoEraParte: 'Tus tareas de este grupo siguen en Mis tareas.',
  yaEstas: {
    aviso: (nombre: string | null) => (nombre ? `Ya estás en el grupo, como ${nombre}.` : 'Ya estás en el grupo.'),
    boton: 'Ir a mis tareas',
  },
  sosAlgunoDetalle: 'Tu docente ya te anotó con tu nombre. Tocá el tuyo para entrar.',
  soyYo: (nombre: string) => `Soy ${nombre}`,
  soyOtraPersona: 'No, soy otra persona',
} as const

/** EQC6.1 · En el link del grupo, quien usa el mismo aparato que un invitado y no es esa persona. */
export const OTRA_PERSONA = {
  enlace: (nombre: string) => `¿No sos ${nombre}? Entrar con otro nombre`,
  titulo: (nombre: string) => `¿No sos ${nombre}?`,
  detalle: (nombre: string) => `Lo de ${nombre} no se borra. Para volver a entrar como ${nombre} hace falta su link personal, que le da su docente.`,
  detalleSinGrupo: (nombre: string) => `Lo de ${nombre} no se borra, pero no vas a poder volver a entrar como ${nombre}.`,
  rechazado: (nombre: string, motivo: string) =>
    `No se pudo guardar un resultado de ${nombre}: ${motivo.replace(/\.$/, '')}. Si igual querés cambiar, tocá «Entrar con otro nombre» de nuevo.`,
  seguir: 'Entrar con otro nombre',
  volver: (nombre: string) => `Soy ${nombre}`,
  cambiando: 'Un momento…',
  sinEnviar: (nombre: string) => `Hay un resultado de ${nombre} que todavía no se pudo enviar. Revisá la conexión y probá de nuevo: hasta entonces no cambiamos de persona.`,
  noSePudo: 'No pudimos cambiar de persona. Revisá la conexión y probá de nuevo.',
} as const

/** EQC7.3 · La pantalla quedó abierta y en el aparato ahora está otra persona. */
export const PANTALLA_DE_ANTES = {
  titulo: 'Esta pantalla quedó de antes',
  texto: 'En este dispositivo ahora entró otra persona. Lo último que hiciste acá no se envió.',
  irAMisTareas: 'Ir a mis tareas',
} as const

/** EQC15.1 · La misma tarea abierta en dos pestañas. */
export const OTRA_PESTANA = {
  sumadas: 'Sumamos lo que respondiste en la otra pestaña. De cada pregunta vale tu primera respuesta.',
  todas: {
    titulo: 'Ya respondiste todo en la otra pestaña',
    texto: 'No se perdió nada. Podés ver los resultados desde acá.',
    ver: 'Ver los resultados',
  },
  entregada: {
    titulo: 'Ya la entregaste en otra pestaña',
    texto: 'Desde acá no se vuelve a entregar. En Mis tareas ves cómo quedó.',
  },
} as const

/** L0: en el seguimiento de un grupo, lo armado para un solo alumno. */
export const ASIGNACIONES_INDIVIDUALES = {
  titulo: 'Solo para un alumno',
  detalle: 'Lo que le mandaste a un solo alumno. No cuenta para el promedio ni para los pendientes.',
  para: (nombre: string) => `Para ${nombre}`,
  sinNombre: 'un alumno que todavía no entró',
  entregado: 'Entregado',
  pendiente: 'Pendiente',
} as const

/** BD5 · El cartel que se muestra solo si se pasó algo de un invitado a la cuenta. */
export const TRASPASO_DE_INVITADO = {
  titulo: 'Progreso recuperado',
  detalle: 'Lo que practicaste como invitado quedó en tu cuenta.',
} as const

/**
 * Borrador (CZ1): para que Mauro lo apruebe.
 * La pregunta que ve quien entra con Google en una compu donde practicó otra persona como invitada, cuando el nombre no coincide con
 * el de la cuenta (C203). Solo dice el nombre que ya ve quien está en ese navegador.
 */
export const TRASPASO_COMPARTIDO = {
  sinNombre: 'otra persona',
  pregunta: (nombre: string) => `En este navegador hay práctica de ${nombre}. ¿Es tuya?`,
  si: 'Sí, es mía',
  no: (nombre: string) => `No soy ${nombre}`,
} as const

export const INVITADO = {
  aviso: 'Estás como invitado. Creá tu cuenta para no perder tu progreso.',
  conCuenta: 'Con tu cuenta también vas a poder practicar por tu cuenta y ver cómo te va en cada tema.',
  crearCuenta: 'Crear mi cuenta',
  /** Nombre de la franja, para que el aviso quede dentro de un punto de referencia. */
  regionAria: 'Aviso para invitados',
} as const

export const CUENTA = {
  abrirMenu: 'Abrir el menú de tu cuenta',
  estasComo: { DOCENTE: 'Estás como docente', ALUMNO: 'Estás como alumno' },
  cerrarSesion: 'Cerrar sesión',
  /** AG2: el plan, en un solo lugar del menú. */
  miPlan: 'Mi plan',
  miPlanVer: 'Ver planes y precios',
  ayuda: 'Ayuda',
  /** Docente: mirar la app como la ve un alumno, sin dejar de ser docente. */
  verComoAlumno: 'Ver como alumno',
  verComoAlumnoDetalle: 'Se abre en otra pestaña',
  vistaAlumno: {
    aviso: 'Estás viendo la vista de alumno. Tu cuenta sigue siendo de docente.',
    regionAria: 'Aviso de vista previa',
    volver: 'Volver a mi panel',
  },
  cambiar: {
    aAlumno: {
      item: 'Usar mi cuenta como alumno',
      titulo: '¿Usar tu cuenta como alumno?',
      detalle: 'Tu cuenta pasa a ser de alumno: no es una vista previa. Tus materias y alumnos siguen donde están.',
    },
    aDocente: {
      item: 'Cambiar mi cuenta a docente',
      titulo: '¿Cambiar tu cuenta a docente?',
      detalle: 'Tu cuenta pasa a ser de docente: no es una vista previa. Tus tareas y tu progreso siguen donde están.',
    },
    confirmar: 'Cambiar mi cuenta',
    cancelar: 'Quedarme acá',
    cambiando: 'Cambiando…',
    fallo: 'No pudimos cambiar tu cuenta. Probá de nuevo.',
  },
} as const

export const LEGALES = {
  terminos: 'Términos y condiciones',
  privacidad: 'Política de privacidad',
  /** `accion` completa "Al ___ aceptás…": "ingresar", "entrar al grupo". */
  aviso: (accion: string) => ({ antes: `Al ${accion} aceptás los `, medio: ' y la ', despues: '.' }),
} as const

export const PANEL_DOCENTE = {
  /** Sub-entradas de "Mis tareas" hasta que el bloque 3 parta el panel. */
  tareas: {
    armar: 'Armar tarea',
    /** AG2 · Las pestañas de Tareas, siempre visibles. */
    etiqueta: 'Tareas',
    pestanas: { guardadas: 'Guardadas', armar: 'Armar', banco: 'Banco', importar: 'Traer preguntas de Moodle', corregir: (n: number) => (n === 0 ? 'Corregir respuestas' : `Corregir respuestas (${n})`) },
  },
  /** Lo que escucha un lector de pantalla mientras se ve el esqueleto. */
  cargando: {
    alumnos: 'Cargando tus alumnos…',
    materias: 'Cargando tus materias…',
    tareas: 'Cargando tus tareas…',
    hoy: 'Cargando tu inicio…',
    paraHoy: 'Cargando lo de hoy…',
  },
} as const

/**
 * Tanda AM · AM7: «Tus primeros pasos». Cinco pasos que se tildan solos
 * (lib/onboarding-docente.ts), cada uno con «Mostrame dónde» (components/sistema/recorrido.tsx).
 * Escrito para una docente que nunca usó nada parecido: sin jerga.
 */
export const PRIMEROS_PASOS = {
  etiqueta: 'Tus primeros pasos',
  /** El nombre accesible de la lista y del ítem del menú de la cuenta. */
  menu: 'Tus primeros pasos',
  menuDetalle: 'Una guía para empezar',
  titulo: 'Cinco pasos para empezar',
  progreso: (hechos: number, total: number) => `${hechos} de ${total}`,
  progresoAria: (hechos: number, total: number) => `Hiciste ${hechos} de ${contar(total, 'paso', 'pasos')}`,
  hecho: 'Hecho',
  pendiente: 'Falta',
  /** El botón de cada paso: lleva a la pantalla y marca el botón exacto. */
  mostrarDonde: 'Mostrame dónde',
  cerrarLista: 'Cerrar la lista',
  /** Después de cerrarla: dónde se vuelve a abrir. */
  cerrada: 'Cerraste la lista. La volvés a abrir desde el menú de tu cuenta, en «Tus primeros pasos».',
  queCargamos: 'tus primeros pasos',
  /** EQD7.2 · La tarea ya se mandó y todavía no hay nadie. */
  esperandoAlumnos: {
    titulo: 'Ya la mandaste: falta que entre alguien',
    detalle: 'Pasales el link para entrar. Cuando entre el primero, este paso se marca solo.',
    boton: 'Ver el link para entrar',
  },
  pasos: {
    temario: {
      /** Borrador L35 (C498) · El paso dice lo que se hace: crear la materia. */
      titulo: 'Creá tu materia con su temario',
      detalle: 'Escribí o subí la lista de temas que das. Con eso MaestrIA sabe sobre qué hacer las preguntas.',
      globo: 'Tocá este botón para crear tu materia y cargar los temas que das.',
      sinObjetivo: 'No vemos el botón para cargar el temario en esta pantalla. Entrá a «Mis materias» y buscalo ahí.',
    },
    alumno: {
      titulo: 'Agregá un alumno',
      detalle: 'Alcanza con su nombre. Pasale el link; cuando entre vas a ver cómo le va.',
      globo: 'Tocá este botón y escribí su nombre. Con eso ya queda anotado.',
      sinObjetivo: 'Primero cargá tu temario (paso 1). Cuando lo tengas, acá aparece el botón para agregar a tu alumno.',
    },
    cuestionario: {
      titulo: 'Armá y revisá una tarea',
      /** Borrador L60 (la última oración). */
      detalle: 'Elegís los temas, MaestrIA arma las preguntas y vos las mirás antes de aprobarlas. Las tareas salen solo con tu OK.',
      globo: 'Marcá los temas y tocá este botón: MaestrIA arma las preguntas para que las mires.',
      sinObjetivo: 'Primero elegí tu materia y marcá algunos temas. Cuando los marques, acá aparece «Generar la tarea». Si todavía no cargaste tu temario, empezá por el paso 1.',
    },
    asignar: {
      titulo: 'Mandáselo a un grupo',
      detalle: 'Elegí la tarea que aprobaste y mandala. Tus alumnos la reciben y la resuelven desde su celular.',
      globo: 'Tocá este botón para mandarle la tarea a tu grupo.',
      /** AT6b · Con modalidad particular no hay grupo: es un alumno. */
      particular: {
        titulo: 'Mandáselo a tu alumno',
        detalle: 'Elegí la tarea que aprobaste y mandásela. Tu alumno la recibe y la resuelve desde su celular.',
        globo: 'Tocá este botón para mandarle la tarea a tu alumno.',
        /** EQB23.2 · Sin grupo ni «Mandar a mi grupo»: el botón dice otra cosa según cuántos alumnos haya. */
        sinObjetivo: 'Primero tenés que armar y guardar una tarea (paso 3). Cuando la tengas, acá aparece el botón para mandársela a tu alumno.',
      },
      sinObjetivo: 'Primero tenés que armar y guardar una tarea (paso 3). Cuando la tengas, acá aparece «Mandar a mi grupo».',
    },
    ficha: {
      titulo: 'Mirá cómo le fue a un alumno',
      detalle: 'Cuando un alumno resuelva la tarea, abrí su ficha: ahí ves en qué acertó y en qué se equivocó.',
      globo: 'Tocá el nombre de un alumno para abrir su ficha y ver cómo le fue.',
      sinObjetivo: 'Todavía ningún alumno entró. Cuando resuelva una tarea, tocá su nombre acá para ver cómo le fue.',
    },
  },
  /** El botón del globo que lleva al paso que falta. */
  irAlPaso: (numero: number) => `Ir al paso ${numero}`,
  felicitacion: {
    titulo: '¡Listo! Ya hiciste los cinco primeros pasos.',
    detalle: 'Desde acá sos vos: armá más tareas y mirá cómo le va a cada alumno.',
    boton: 'Gracias',
  },
} as const

/** AM7 · El globo del recorrido guiado (lo reusan la demo guiada y «¿Cómo hago…?»). */
export const RECORRIDO = {
  etiquetaDelGlobo: 'Guía paso a paso',
  entendido: 'Entendido',
  siguiente: 'Siguiente',
  listo: 'Listo',
  paso: (n: number, total: number) => `Paso ${n} de ${total}`,
  noEncontrado: {
    titulo: 'No vemos ese botón en esta pantalla',
    detalle: 'Puede que primero haga falta elegir algo, o que ahora no esté disponible. Podés seguir sin la guía.',
    seguir: 'Seguir',
  },
} as const

/** El link del grupo que se le pasa a un alumno (lo usa «Agregar alumno»). */
export const ONBOARDING_DOCENTE = {
  /** Borrador L62 (ux71-2) · En «Hoy», con una tarea mandada y sin que haya entrado nadie. */
  nadieEntro: {
    particular: 'Todavía no entró nadie. Pasale el link a tu alumno.',
    curso: 'Todavía no entró nadie. Pasales el link a tus alumnos.',
  },
  link: {
    /** AR0 · Para un alumno particular el link es suyo, no de un grupo. */
    etiquetaLinkDe: (nombre: string) => `Link de ${nombre}`,
    /** AR0 · El mensaje armado para WhatsApp. */
    mensajeWhatsApp: (nombre: string, link: string) => `Hola ${nombre}, entrá acá para practicar: ${link}`,
    whatsApp: 'Mandarle el link',
    copiar: 'Copiar el link',
    copiado: 'Link copiado',
    recordatorio: 'Entra con su nombre. No necesita cuenta.',
    codigo: (codigo: string) => `También puede escribir el código ${codigo} en la pantalla de inicio.`,
    noSeCopio: 'No pudimos copiarlo. Seleccioná el link y copialo a mano.',
  },
} as const

export const CAMINOS_TEMARIO = {
  titulo: '¿Cómo querés armar tu temario?',
  detalle: 'Elegí el camino que te quede más cómodo. Después lo podés editar.',
  queSigue: 'Qué pasa después',
  import: {
    titulo: 'Subir el archivo que ya tengo',
    para: 'Tenés el temario en PDF, Word o una foto.',
    despues: 'MaestrIA lo lee y arma las unidades por vos.',
    boton: 'Subir un archivo',
  },
  curriculum: {
    titulo: `Usar el plan oficial de ${DEFAULT_JURISDICTION}`,
    para: 'Preferís partir de los contenidos oficiales.',
    despues: 'Cargamos los ejes y temas de tu nivel y año.',
    boton: 'Ver el plan oficial',
  },
  manual: {
    titulo: 'Escribirlo yo',
    para: 'Tenés tu propio recorte y lo querés a tu manera.',
    despues: 'Escribís las unidades a mano.',
    boton: 'Empezar en blanco',
  },
  masTarde: 'Decidir más tarde',
} as const

/** AO3 · De dónde sale el estado de un tema: tareas y práctica mezcladas, con fechas. */
const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const diaCorto = (iso: string) => `${Number(iso.slice(8, 10))} ${meses[Number(iso.slice(5, 7)) - 1] ?? ''}`
export const ORIGEN_DEL_TEMA = {
  tareas: (n: number) => (n === 1 ? '1 tarea' : `${n} tareas`),
  practicas: (n: number) => (n === 1 ? '1 práctica' : `${n} prácticas`),
  /** «3 tareas, 12 prácticas»; AO7: siempre los dos números («1 tarea, 0 prácticas»). */
  resumen: (tareas: number, practicas: number) => `${ORIGEN_DEL_TEMA.tareas(tareas)}, ${ORIGEN_DEL_TEMA.practicas(practicas)}`,
  comoSeCuenta: 'Cómo se cuenta',
  boton: (estado: string) => `${estado}: de dónde sale`,
  titulo: 'De dónde sale este estado',
  nota: 'Cuenta tareas y práctica juntas. Una tarea se cuenta una vez aunque la haya repetido; cada práctica, una por vez que practicó.',
  fechas: (lista: string[]) => `Fechas: ${lista.map(diaCorto).join(', ')}`,
  rango: (primera: string, ultima: string) => `Del ${diaCorto(primera)} al ${diaCorto(ultima)}`,
  sinFechas: 'Sin fechas registradas.',
  estadoDelGrupo: { sinMarca: 'Sin alerta' },
} as const

export const CHIP_TEMA = {
  dominado: 'Bien',
  flojo: 'Flojo',
  sin_datos: 'Sin datos',
  /** EQB15.3 (N10): el nivel escrito junto al tema, para que no lo diga solo el color. */
  conNivel: (nivel: string, tema: string) => `${nivel}: ${tema}`,
} as const

/** Tanda AB · AB5: «Esta semana», quién practicó y qué le falta (lib/esta-semana.ts). */
export const ESTA_SEMANA = {
  /** Borrador L62 (ux73-1) · En la fila del alumno, al lado de «Le falta». */
  armarRepaso: 'Armar un repaso',
  titulo: 'Esta semana',
  /** AT2 · Cuando hubo tareas entregadas pero nadie practicó por su cuenta. */
  entregaronNadiePractico: (n: number) => (n === 1 ? '1 entregó la tarea; nadie practicó por su cuenta.' : `${n} entregaron la tarea; nadie practicó por su cuenta.`),
  /** AT2 · Con alumnos particulares y de curso, dos pestañas; con una sola clase, sin pestañas. */
  pestanas: {
    etiqueta: 'Ver la semana de',
    particulares: (n: number) => `Particulares (${n === 1 ? '1 alumno' : `${n} alumnos`})`,
    cursos: (n: number) => `Cursos (${n === 1 ? '1 curso' : `${n} cursos`})`,
  },
  /** AT2 · Hubo tareas entregadas, pero nadie hizo práctica propia. */
  nadiePracticoPorSuCuenta: 'Nadie practicó por su cuenta esta semana.',
  /**
   * LS153 · Nadie practicó todavía, y no es lo mismo que no hayan entrado a que hayan entrado y no practiquen.
   * (Si ninguno entró, la frase es `REPORTE_DOS.todaviaNoEntro`.)
   */
  nadiePractico: {
    /** Entraron todos, ninguno practicó: lo que sirve es recordárselo. */
    entraron: {
      uno: 'Tu alumno ya entró, pero todavía no practicó. ¿Se lo recordás?',
      varios: (n: number) => `Tus ${n} alumnos ya entraron, pero nadie practicó todavía. ¿Se lo recordás?`,
    },
    /** Unos no entraron y los otros entraron y no practicaron: lo urgente son los links de los que no entraron. */
    algunosSinEntrar: (sinEntrar: number, total: number) =>
      `Nadie practicó todavía: ${sinEntrar} de tus ${contar(total, 'alumno', 'alumnos')} todavía no ${sinEntrar === 1 ? 'entró' : 'entraron'}.`,
  },
  /** LS153 · El botón cuando ya entraron y no practicaron: el mismo mensaje con el link, dicho como recordatorio. */
  recordar: 'Copiar el recordatorio para WhatsApp',
  cursos: {
    lista: 'Cursos esta semana',
    /** EQB4.1 · «3.º B · 12 de 30 entregaron» (sobre cuántos, no «12 entregaron · 18 no»). */
    fila: (nombre: string, entregaron: number, no: number) => `${nombre} · ${entregaron} de ${entregaron + no} ${entregaron === 1 ? 'entregó' : 'entregaron'}`,
    tarea: (titulo: string) => `Última tarea: ${titulo}`,
    sinTarea: (nombre: string) => `${nombre} · sin tareas a la vista esta semana`,
    /** Lleva a los que faltan (`faltan=<tarea>`). */
    verQuien: 'Ver quién falta',
    recordarles: 'Recordarles',
    /** Para «Copiar resumen». */
    renglon: (nombre: string, entregaron: number, no: number, tarea: string) =>
      `${nombre}: ${entregaron} de ${entregaron + no} ${entregaron === 1 ? 'entregó' : 'entregaron'} ${tarea}.`,
  },
  /** C493 · Dice lo que cuenta: las entregas de la última tarea no se filtran por fecha. Borrador (L35) */
  detalle: 'La última tarea de cada grupo y la práctica de los últimos 7 días.',
  /** AR0 · Con alumnos solo particulares, sin grupos. */
  detalleSinGrupos: 'Los últimos 7 días de tus alumnos.',
  /** AR0 · Si nadie entró todavía: el link está en la ficha de la invitación. */
  verSuLink: 'Ver su link',
  verSusLinks: 'Ver sus links',
  /** AE4 · Nombre accesible de la lista de exámenes que se acercan. */
  examenes: 'Exámenes que se acercan',
  /** AG · En el celular el detalle por alumno va plegado. */
  verDetalle: (n: number) => (n === 1 ? 'Ver el detalle de 1 alumno' : `Ver el detalle de ${n} alumnos`),
  ocultarDetalle: 'Ocultar el detalle',
  /** AG4 · Sin alumnos todavía. */
  vacio: {
    detalle: 'Acá vas a ver quién practicó en los últimos 7 días y qué le falta a cada uno. Empieza a llenarse cuando sumás a tu primer alumno.',
    /** Borrador L62 (ux71-2) · Ya mandó una tarea y falta que entren: arriba está el link. */
    conTarea: { particular: 'Acá vas a ver cómo le va cuando entre con el link.', curso: 'Acá vas a ver cómo les va cuando entren con el link.' },
    agregar: 'Agregar alumno',
  },
  fallo: {
    detalle: 'No pudimos leer la semana de tus alumnos. Probá de nuevo en un momento.',
    reintentar: 'Reintentar',
  },
  practico: 'Practicó',
  noPractico: 'No practicó',
  /** AM7c · Para quien el docente agregó y todavía no entró con su link. */
  todaviaNoEntro: (nombre: string) => `${nombre} todavía no entró`,
  leFalta: 'Le falta',
  copiar: 'Copiar resumen',
  copiado: 'Copiado',
  noSeCopio: 'No se pudo copiar. Probá de nuevo.',
  abrirWhatsApp: 'Abrir WhatsApp',
  irATareas: 'Ir a Tareas',
} as const

/** AN0 · Encontrar a un alumno: filtros de la lista y buscador por nombre. */
export const BUSCAR_ALUMNO = {
  /** EQD5.2 · Junto al nombre de un curso plegado. */
  cuantos: (n: number) => (n === 1 ? '1 alumno' : `${n} alumnos`),
  particular: 'Particular',
  particulares: 'Particulares',
  filtro: {
    etiqueta: 'Mostrar',
    todos: 'Todos',
    particulares: 'Particulares',
    /** Los chips de grupo llevan «Materia · Grupo». */
    sinResultados: 'Ningún alumno en este filtro.',
  },
  buscador: {
    etiqueta: 'Buscar alumno',
    placeholder: 'Buscar un alumno por nombre',
    lista: 'Alumnos encontrados',
    ninguno: 'No encontramos a nadie con ese nombre.',
    cantidad: (n: number) => (n === 1 ? '1 alumno encontrado' : `${n} alumnos encontrados`),
    todaviaNoEntro: 'Todavía no entró',
  },
}

export const MIS_ALUMNOS = {
  /** P5: en la barra, mientras el docente no tenga una materia. */
  crearMateriaPrimero: 'Primero creá una materia',
  crearMateriaCorto: '+ Materia',
  titulo: 'Mis alumnos',
  agregar: 'Agregar alumno',
  /** CA2 · Con alumnos en el listado, el botón para sumar a otro queda a la vista. */
  agregarOtro: 'Agregar otro alumno',
  agregarCorto: '+ Alumno',
  queCargamos: 'tus alumnos',
  vacio: {
    titulo: 'Todavía no agregaste alumnos',
    detalle: 'Cuando sumes al primero, acá vas a ver cómo le va: qué temas domina, cuáles le cuestan y cuándo tuvo su última actividad.',
  },
  /** AE4 · El orden del listado. «Examen más cercano» solo aparece con fechas por venir. */
  orden: {
    etiqueta: 'Ordenar por',
    reciente: 'Reciente',
    examen: 'Examen',
    /** El nombre completo, para el lector de pantalla (empieza por lo que se ve). */
    completo: { reciente: 'Reciente, por última actividad', examen: 'Examen más cercano' },
  },
  /** AE4 · La fila sin «qué prepara» (con la 051) invita a cargarlo en la ficha. */
  cargarPreparacion: 'Cargar qué prepara y para cuándo',
  /** AE3 · La ficha de una invitación que ya se usó: el alumno entró. */
  invitacionUsada: {
    titulo: 'Este alumno ya entró',
    detalle: 'Abrí su ficha desde Alumnos.',
    ir: 'Volver a Alumnos',
  },
  /** AE3 · La materia sin programa, en el listado y en la ficha. */
  programaPendiente: {
    aviso: (materia: string) => `Falta el programa de ${materia}`,
    subir: 'Subir',
    subirDe: (materia: string) => `Subir el programa de ${materia}`,
  },
  sinMateria: {
    titulo: 'Primero armá tu materia',
    detalle: 'Para sumar alumnos necesitás al menos una materia con su temario.',
    crear: 'Armar mi primera materia',
  },
  /** AE2 · Con la 051 y sin materias: el primer alumno se carga con «Otra materia». */
  primerAlumno: {
    titulo: 'Agregá a tu primer alumno',
    detalle: 'Escribí su nombre y qué materia prepara. Si todavía no la cargaste, la dejamos creada y el programa lo subís después.',
  },
  vista: { etiqueta: 'Cómo ver el listado', lista: 'Lista', planilla: 'Planilla' },
  todaviaNoEntro: 'Todavía no entró',
  /** EQB23.1 · En la ficha de quien todavía no entregó nada. */
  tareasQueEsperan: (n: number) =>
    n === 1 ? 'Ya le mandaste 1 tarea. La va a ver cuando entre.' : `Ya le mandaste ${n} tareas. Las va a ver cuando entre.`,
  /** EQB23.1b · Para quien ya tiene cuenta y entró: lo que falta es que la entregue. */
  tareasSinEntregar: (n: number) =>
    n === 1 ? 'Ya le mandaste 1 tarea. Todavía no la entregó.' : `Ya le mandaste ${n} tareas. Todavía no entregó ninguna.`,
  quitar: (nombre: string) => `Quitar a ${nombre} del listado`,
  /** O17: va como texto oculto delante del nombre, para que lo que se lee esté en el nombre accesible. */
  verFichaDe: 'Ver la ficha de',
  sugerencia: {
    /** CE1 · «Actividad» = tareas entregadas + práctica libre (de ahí sale la última vez). */
    inactivo: (nombre: string, dias: number) => `${nombre} sin actividad hace ${contar(dias, 'día', 'días')}`,
    conTema: (tema: string) => `Le sigue costando el tema ${tema}. ¿Le mandamos una tarea corta?`,
    sinTema: '¿Le mandamos una tarea corta para que retome?',
    leCuesta: (nombre: string, tema: string) => `A ${nombre} le cuesta el tema ${tema}`,
    reforzar: '¿Le mandamos una tarea corta para reforzarlo?',
    boton: 'Armar tarea',
  },
  resumen: {
    estaSemana: 'Esta semana',
    tareasEntregadas: (n: number) => (n === 1 ? 'tarea entregada' : 'tareas entregadas'),
    temaMasFlojo: 'Tema más flojo',
    deAlumnos: (n: number, total: number) => `${n} de ${total} ${total === 1 ? 'alumno' : 'alumnos'}`,
    sinTemaFlojo: 'Ninguno por ahora',
    sinTemaFlojoDetalle: 'Aparece cuando un tema le cuesta a alguien.',
  },
  planilla: {
    titulo: 'Planilla de alumnos',
    alumno: 'Alumno',
    prepara: 'Qué prepara',
    ultima: 'Última actividad',
    practicas: 'Prácticas',
    tareas: 'Tareas entregadas',
    aciertos: 'Aciertos en práctica',
    notaDeTareas: 'Nota de tareas',
    flojo: 'Tema más flojo',
    sinDato: 'Sin datos',
  },
  /** J1: quitar alumnos sin borrar su historia. */
  quitarAlumno: {
    boton: 'Quitar de mis grupos',
    /** EQB18.3 · La particular no tiene grupos. */
    botonParticular: 'Quitar de mis alumnos',
    /** CE6 · El texto visible del botón de cada fila (a 390 era solo un ícono). */
    corto: 'Quitar',
    /** EQB20.3b · El vocabulario toca solo la frase, nunca el nombre del alumno. */
    aria: (nombre: string, v: Vocabulario = vocabularioDe(null)) => `Quitar a ${nombre} ${v('de mis grupos')}`,
    ariaParticular: (nombre: string) => `Quitar a ${nombre} de mis alumnos`,
    titulo: (nombre: string, v: Vocabulario = vocabularioDe(null)) => `¿Quitar a ${nombre} ${v('de tus grupos')}?`,
    tituloParticular: (nombre: string) => `¿Quitar a ${nombre} de tus alumnos?`,
    detalle: 'Deja de aparecer en tu listado y de ocupar un lugar en tu plan. No se borra nada de lo que respondió: si vuelve, vuelve con su historia.',
    /** Borrador L43 (C558). */
    confirmar: 'Sí, quitar',
    quitando: 'Quitando…',
    cancelar: 'No quitar',
    fallo: 'No se pudo quitar. Probá de nuevo.',
  },
  sinRespuestas: {
    boton: (n: number) => `Quitar a los que nunca respondieron (${n})`,
    titulo: (n: number) => (n === 1 ? '¿Quitar al alumno que nunca respondió?' : `¿Quitar a los ${n} alumnos que nunca respondieron?`),
    detalle: 'Entraron a tu grupo y no respondieron ninguna tarea ni práctica. No se borra nada: podés volver a sumarlos cuando quieras.',
    detalleParticular: 'Entraron y no respondieron ninguna tarea ni práctica. No se borra nada: podés volver a sumarlos cuando quieras.',
    lista: 'Se quitan',
    confirmar: (n: number) => (n === 1 ? 'Quitar a 1 alumno' : `Quitar a ${n} alumnos`),
    /** K8: para confirmar el de uno. */
    ultimaActividad: (actividad: string) => `Última actividad en tus grupos: ${actividad}.`,
    ultimaActividadParticular: (actividad: string) => `Última actividad: ${actividad}.`,
  },
  quitados: {
    titulo: (n: number) => `Quitados (${n})`,
    mostrar: (n: number) => `Ver quitados (${n})`,
    ocultar: 'Ocultar quitados',
    detalle: 'No ocupan lugar en tu plan. Si vuelven, vuelven con todo lo que respondieron.',
    volver: 'Volver a sumar',
    volverAria: (nombre: string) => `Volver a sumar a ${nombre}`,
    volviendo: 'Sumando…',
    quitadoEl: (fecha: string) => `Quitado el ${fecha}`,
    sinLugar: 'No tenés lugar en tu plan para sumarlo de nuevo.',
    fallo: 'No se pudo volver a sumar. Probá de nuevo.',
  },
} as const

/** Tanda AB · AB6: el muro del 3.er alumno, con la evidencia primero (lib/evidencia-del-muro.ts). */
export const MURO = {
  titulo: (cupoGratis: number) => `Tu plan gratis llega hasta ${contar(cupoGratis, 'alumno', 'alumnos')}`,
  evidencia: 'Lo que ya pasó',
  /** Borrador L63 (§36 de B) · En el muro del gratis: qué se puede seguir haciendo sin pagar. */
  seguirGratis: (cupo: number) => (cupo === 1 ? 'Podés seguir gratis con tu alumno.' : `Podés seguir gratis con tus ${contar(cupo, 'alumno', 'alumnos')}.`),
  /** Borrador L63 (§36 de B) · Practicó uno solo y tiene más: «Tu alumno hizo…» hablaba como si tuviera uno. */
  hizoUnoDeVarios: (total: number) => `Uno de tus ${contar(total, 'alumno', 'alumnos')} hizo`,
  oferta: (monto: string | null, alumnosPorBloque: number) =>
    monto ? `Sumá hasta ${contar(alumnosPorBloque, 'alumno', 'alumnos')} por ${monto} al mes.` : `Sumá hasta ${contar(alumnosPorBloque, 'alumno', 'alumnos')} con el plan Particular.`,
  garantia: 'Si en 14 días ninguno de tus alumnos practicó, te devuelvo el pago.',
  sinDebito: 'Sin débito automático: si no renovás, tus fichas quedan guardadas.',
  cargando: 'Mirando lo que practicaron…',
} as const

/** L59 (K9) · Borrador L59 (K9). El grupo de un curso del instituto no recibe a quien trae solo el código. */
export const CURSO_DEL_INSTITUTO = {
  /** Borrador L63 (ux74). El servidor, al querer crear un grupo aparte en la materia de un curso. */
  sinGrupoAparte: 'Esta materia es de un curso del instituto: mandales el link del curso.',
  /** Borrador L63 (ux74). Mandar a un grupo que ya tenía alumnos, en esa materia: el título y los textos del link. */
  aUnGrupo: {
    titulo: (grupo: string) => `La tarea ya está en ${grupo}.`,
    detalle: (alumnos: number) => (alumnos === 1 ? 'Pasale el link: entra con la cuenta con la que ya está adentro.' : 'Pasales el link: entran con la cuenta con la que ya están adentro.'),
    pie: 'Entrá con la cuenta de siempre.',
  },
  /** Borrador L59 (K9). La docente, donde antes copiaba `/aula/<código>`. */
  mandarElLinkDelCurso: 'Este grupo es de un curso del instituto: mandales el link del curso.',
  soloPorElInstituto:
    'Este grupo es de un curso de un instituto y no se entra solo con el código. Pedile a tu docente el link del curso.',
  /** Borrador L59 (K9). Al mandar una tarea: el link lleva a la tarea en Mis tareas, para quien ya está en el curso. */
  porLaTarea: {
    link: 'Link de la tarea',
    detalle: (alumnos: number) => (alumnos === 1 ? 'Pasale el link: entra con la cuenta con la que se sumó al curso.' : 'Pasales el link: entran con la cuenta con la que se sumaron al curso.'),
    pie: 'Entrá con la cuenta con la que te sumaste al curso.',
  },
}

/**
 * EQB27.1 · Docente de curso en el plan gratis: lo que tiene tope es la carga por nombre; el curso entra completo por su link.
 * Lo dicen la vista previa de importar y el muro del tercer alumno, en lugar de ofrecer el plan Particular.
 */
export const CURSO_POR_LINK = {
  titulo: 'Para tu curso, pasales el link',
  texto: (porNombre: number, porCurso: number) =>
    `Con el plan gratis podés cargar ${contar(porNombre, 'alumno', 'alumnos')} por nombre. Tu curso entra completo, hasta ${porCurso}, si les pasás el link: cada uno escribe su nombre.`,
  copiar: 'Copiar el link del curso',
  /** Con más de un curso abierto se dice de cuál es cada link: no se elige por ella. */
  copiarDe: (curso: string) => `Copiar el link de ${curso}`,
  soloPorNombre: (n: number) => `Cargar solo ${n} por nombre`,
  /** EQB28.2 · Con más de un curso abierto, cuál recibe (o cuál va a recibir). */
  unSoloCurso: (curso: string) => `El plan gratis recibe por link en un solo curso: ${curso}.`,
  unSoloCursoElPrimero: 'El plan gratis recibe por link en un solo curso: el primero donde entre un alumno.',
  /** EQB28.2 · El curso que no recibe. El nombre entra después del vocabulario: un curso «Grupo A» no se toca. */
  noRecibe: (curso: string, v: Vocabulario) =>
    v('Con el plan gratis, el link recibe alumnos en un solo grupo: \u0000. Para sumar este grupo, mirá los planes.').replace('\u0000', () => curso),
  /** EQB28.2b · Se suma cuando el curso que no recibe ya tiene alumnos cargados por nombre. */
  porNombreSiEntran: 'Los que cargaste por nombre sí entran.',
  /** EQB28.2b · Al mandar la tarea a un curso vacío que no recibe: sin prometer un link. */
  sinAlumnosAlMandar: (v: Vocabulario) => v('Este grupo todavía no tiene alumnos.'),
  /** EQB28.2 · Lo que lee el alumno en /aula cuando el curso no está lleno sino que no recibe. */
  alumnoSinLink: 'Este curso todavía no recibe alumnos por link. Avisale a tu docente.',
  noSeLeyo: 'No pudimos traer el link del curso. Lo encontrás en Cursos.',
  sinCurso: 'Primero creá tu curso: ahí te damos el link.',
} as const

/** EQD5.1 · Al recuperar lo escrito en «Revisá y aprobá», las preguntas que cambiaron mientras tanto. */
export const BORRADOR_DE_REVISION = {
  titulo: 'Lo que escribiste y no se puso solo',
  cambio: 'Esta pregunta cambió mientras tanto. Lo que habías escrito:',
  yaNoEsta: 'Esta pregunta ya no está. Lo que habías escrito:',
  usarLoMio: 'Poner lo mío',
  dejarLaDeAhora: 'Dejar la de ahora',
  descartar: 'Descartar',
} as const

export const AGREGAR_ALUMNO = {
  titulo: 'Agregar alumno',
  /** Borrador L66 · Bajo el muro del tope: el alta de alguien que ya está no cuenta contra el cupo; se lo invita desde la lista. */
  volverAInvitar: '¿Querés volver a invitar a alguien que ya tenés? Buscalo en tu lista',
  detalle: 'Escribí su nombre y te damos el link para pasarle. Entra con su nombre, sin crear una cuenta.',
  nombre: { etiqueta: 'Nombre y apellido', ejemplo: 'Sofía Ramírez' },
  materia: {
    etiqueta: 'Materia',
    elegir: 'Elegí la materia',
    otra: 'Otra materia (todavía no la cargué)',
    otraNombre: { etiqueta: 'Nombre de la materia', ejemplo: 'Física' },
    otraAyuda: 'La dejamos creada sin programa. Después lo subís.',
  },
  /** EQB28.1 · Sólo cuando la materia tiene dos o más cursos abiertos. */
  curso: { etiqueta: 'Curso', elegir: 'Elegí el curso' },
  nivel: { etiqueta: 'Nivel' },
  grado: { etiqueta: 'Año', elegir: 'Elegí el año' },
  /** AE2 · Los errores del formulario, cada uno en su campo. */
  errores: {
    nombre: 'Escribí el nombre del alumno.',
    nivel: 'Elegí el nivel.',
    grado: 'Elegí el año.',
    materia: 'Elegí la materia.',
    curso: 'Elegí el curso.',
    cursoNoDisponible: 'Ese curso no está disponible. Elegí otro.',
    materiaNombre: 'Escribí el nombre de la materia.',
    materiaNombreLargo: (max: number) => `El nombre de la materia puede tener hasta ${contar(max, 'carácter', 'caracteres')}.`,
    preparacionOtro: 'Contanos qué prepara.',
    fecha: 'La fecha no es válida.',
  },
  /** AE1 · Qué prepara: la lista cerrada de Mauro (28/11). */
  preparacion: {
    etiqueta: 'Qué prepara',
    opciones: {
      mesa: 'Mesa de examen',
      parcial_final: 'Parcial o final',
      ingreso: 'Ingreso',
      apoyo: 'Apoyo durante el año',
      otro: 'Otro',
    },
    /** Lo corto, para la línea debajo del nombre en Mis alumnos. */
    cortas: {
      mesa: 'Mesa',
      parcial_final: 'Parcial o final',
      ingreso: 'Ingreso',
      apoyo: 'Apoyo durante el año',
      otro: 'Otro',
    },
    /** Cómo se nombra el examen en una frase: «para la mesa de Física». */
    enFrase: {
      mesa: 'la mesa',
      parcial_final: 'el examen',
      ingreso: 'el ingreso',
      apoyo: 'el examen',
      otro: 'el examen',
    },
    elegir: 'Elegí una opción (opcional)',
    otro: { etiqueta: 'Contanos qué prepara', ejemplo: 'Recuperatorio de julio' },
    /** AE4 · Las frases de «Esta semana». */
    examenGenerico: 'el examen',
    frases: {
      hoy: (nombre: string, examen: string) => `${nombre} rinde hoy ${examen}.`,
      manana: (nombre: string, examen: string) => `${nombre} rinde mañana ${examen}.`,
      quedan: (nombre: string, dias: number, examen: string) => `A ${nombre} ${dias === 1 ? 'le queda 1 día' : `le quedan ${dias} días`} para ${examen}.`,
    },
  },
  fecha: { etiqueta: 'Para cuándo', ayuda: 'El día del examen, si lo sabe. Opcional.' },
  masDatos: 'Más datos (opcional)',
  masDatosCompletados: (n: number) => `Más datos (${n} ${n === 1 ? 'completado' : 'completados'})`,
  boton: 'Agregar alumno',
  agregando: 'Agregando…',
  fallo: 'No pudimos agregarlo. Probá de nuevo.',
  /** EQD5.1 · Un reintento sin respuesta, o dos personas con el mismo nombre. */
  repetido: {
    pregunta: (nombre: string) => `Ya hay un alumno que se llama ${nombre} en ese curso. ¿Es el mismo?`,
    ayuda: 'Si se cortó la señal al agregarlo, es el mismo y no hace falta sumarlo de nuevo.',
    esElMismo: 'Es el mismo',
    esOtro: 'Es otro: sumarlo igual',
  },
  listo: {
    titulo: (nombre: string) => `Listo. Pasale este link a ${nombre}`,
    detalle: 'Hasta que entre, lo vas a ver en el listado como "Todavía no entró".',
    cerrar: 'Volver al listado',
    /** AE3 · «Otra materia»: lo que sigue después del link. */
    programa: {
      subir: (materia: string) => `Subí el programa de ${materia} que te pasó`,
      masTarde: 'Lo subo más tarde',
      detalle: 'Mientras tanto, el alumno ve que estás preparando su material.',
    },
  },
} as const

/** AG2 · Las migas: dónde estás y cómo volver a cada nivel. */
export const MIGAS = {
  etiqueta: 'Dónde estás',
  alumnos: 'Alumnos',
  grupos: 'Cursos',
  grupo: 'Grupo',
  /** La miga del grupo del docente particular (su grupo es su link). */
  /** Borrador L63 (ux73): antes «Tu link»; lleva al listado, que en la barra se llama Alumnos. */
  link: 'Alumnos',
  /** EQB35.2 · Mientras no se conoce la modalidad. */
  sinModalidad: 'Volver al listado',
  /** Mientras la ficha todavía no trajo el nombre. */
  ficha: 'Ficha',
} as const

export const FICHA_ALUMNO = {
  queCargamos: 'la ficha',
  /** AR0 · El formulario de la ficha, plegado debajo de lo que más se mira. */
  completarLaFicha: 'Completar la ficha',
  sinCuenta: 'Entra con su nombre, sin cuenta',
  /** LS170 · La fecha cuenta cualquier intento (tarea o práctica): se llama «actividad», para no contradecir «Sin práctica todavía». */
  ultimaPractica: (cuando: string) => `Última actividad: ${cuando}`,
  nuncaPractico: 'Todavía sin actividad',
  /** LS163b: para la columna de 72 px de la lista de escritorio. */
  nuncaPracticoCorto: 'Nunca',
  contexto: {
    etiqueta: 'Qué prepara y para cuándo',
    ejemplo: 'Análisis I · rinde el 12/12',
    guardar: 'Guardar',
    guardando: 'Guardando…',
    guardado: 'Guardado',
    fallo: 'No se pudo guardar. Probá de nuevo.',
  },
  /** AS3b · En cada tarea de la ficha, en cuántas preguntas pidió pista. */
  pistas: (pidio: number, preguntas: number) =>
    `Pidió pista en ${pidio} de ${preguntas} ${preguntas === 1 ? 'pregunta' : 'preguntas'}`,
  /** AO7 · El grupo de acciones bajo el nombre (para el lector de pantalla). */
  acciones: 'Acciones con este alumno',
  /** AO7 · «Qué prepara» sin nada cargado va plegado. */
  cargarPreparacion: 'Cargar qué prepara y para cuándo',
  cargarPreparacionDe: (materia: string) => `Cargar qué prepara en ${materia}`,
  /** LS158 · Junto al nombre: qué prepara y para cuándo (con varios grupos, en cuál). */
  prepara: (que: string) => `Prepara: ${que}`,
  preparaEn: (materia: string, que: string) => `Prepara en ${materia}: ${que}`,
  /** AN4 · Sin respuestas, errores ni prácticas: una sola explicación y el primer paso. */
  sinActividad: {
    titulo: 'Todavía no hay actividad de este alumno',
    detalle: 'Acá vas a ver cómo le va en cada tema, los errores que se le repiten y lo que hizo. Aparece apenas resuelva su primera tarea.',
    accion: 'Armarle una tarea nueva',
  },
  temas: {
    titulo: 'Cómo le va en cada tema',
    /** CE7b · El número sale de `lib/alumnos-docente.ts`: el texto no puede decir otra cosa que la regla. */
    detalle: (paraFlojo: number, paraDominado: number) =>
      `Con ${contar(paraFlojo, 'respuesta', 'respuestas')} ya se ve el nivel (${paraDominado} para «Dominado»). Si empieza con muchos errores, lo marcamos antes.`,
    vacio: 'Todavía no respondió nada. Cuando resuelva su primera tarea, acá vas a ver tema por tema.',
    aciertos: (correctas: number, calificadas: number) => `${correctas} de ${calificadas} bien`,
    /** CE2 · Menos de 5 respuestas y menos de la mitad bien: no es «Sin datos». */
    empiezaFlojo: (correctas: number, calificadas: number) => `Empieza flojo · ${correctas} de ${calificadas} bien`,
    porcentaje: (p: number) => `${p} %`,
    grafico: 'Aciertos por tema',
    /** EQC8.3 · Bajo cada tema, de qué respuestas sale el nivel. */
    fuente: { diagnostico: 'Diagnóstico', tareas: 'Tareas', practica: 'Práctica' },
    deUnTotal: (nombre: string, correctas: number, calificadas: number) => `${nombre} ${correctas} de ${calificadas}`,
    deDondeSale: (partes: { nombre: string; correctas: number; calificadas: number }[]) =>
      `De dónde sale: ${partes.map((p) => `en ${p.nombre.toLowerCase()}, ${p.correctas} de ${p.calificadas} bien`).join('; ')}.`,
    /** LS159 · A 390 los temas van plegados detrás de un resumen que se lee sin abrirlos. */
    resumen: (total: number, flojos: number, dominados: number) => {
      const partes = [`${total} ${total === 1 ? 'tema' : 'temas'}`]
      if (flojos > 0) partes.push(flojos === 1 ? '1 flojo' : `${flojos} flojos`)
      if (dominados > 0) partes.push(`${dominados} bien`)
      return partes.join(' · ')
    },
    mostrarTemas: 'Ver cómo le va en cada tema',
    ocultarTemas: 'Ocultar los temas',
    /** BM2e · Los temas sin datos van plegados, no en la lista. */
    verSinDatos: (n: number) => (n === 1 ? 'Ver el tema sin datos' : `Ver los ${n} temas sin datos`),
    ocultarSinDatos: (n: number) => (n === 1 ? 'Ocultar el tema sin datos' : `Ocultar los ${n} temas sin datos`),
    sinDatosTodos: 'Todavía ningún tema tiene datos suficientes.',
  },
  errores: {
    titulo: 'Errores que se le repiten',
    detalle: 'Lo que detectó MaestrIA en sus respuestas. Habla del razonamiento, no de la nota.',
    vacio: 'Todavía no detectamos ninguno.',
    /** AQ4: «Ya lo superó» en la ficha. */
    ayudaSuperar: 'Si ya lo superó, marcalo y sale de «Errores que se le repiten». También sale solo con 3 aciertos seguidos en ese tema.',
    marcarEtiqueta: (tema: string) => `Ya lo superó: ${tema}`,
    volverEtiqueta: (tema: string) => `Todavía se repite: ${tema}`,
    /** AR0 · Cuando el error no trae enunciado propio («Error en la práctica»), se dice con el tema. */
    sinEnunciado: (tema: string) => `Se equivocó en ${tema}.`,
    noSePudo: 'No se pudo guardar el cambio. Probá de nuevo.',
    /** BD15 · Filas iguales juntas. */
    veces: (n: number) => contar(n, 'vez', 'veces'),
  },
  planilla: {
    titulo: 'Lo que hizo',
    detalle: 'Las últimas 50, de la más reciente a la más vieja.',
    /** Nombre de la región que se desplaza (la tabla es más ancha que el celular). */
    regionAria: 'Tabla de lo que hizo, se desplaza hacia los costados',
    vacio: 'Todavía no hizo ninguna.',
    fecha: 'Fecha',
    que: 'Tarea o práctica',
    temas: 'Temas',
    resultado: 'Resultado',
    practicaLibre: 'Práctica libre',
    /** EQD1.4 · Un diagnóstico cuyo cuestionario ya no está. */
    diagnostico: 'Diagnóstico',
    /** BM2e · Una fila por tarea; el botón abre cada intento. */
    detalleAgrupado: 'Una fila por tarea, con su último intento.',
    intentos: (n: number) => contar(n, 'intento', 'intentos'),
    verTodo: (n: number) => `Ver todo (${contar(n, 'intento', 'intentos')})`,
    /** CE5 · La fila de una tarea es un enlace a las respuestas de ese alumno en esa tarea. */
    verRespuestas: (tarea: string) => `Ver las respuestas en ${tarea}`,
    /** Borrador (L27) · Junto al resultado de una tarea con erradas; la etiqueta dice cuál. */
    verLoQueErro: { boton: 'Ver lo que erró', etiqueta: (tarea: string) => `Ver lo que erró en «${tarea}»` },
    verAgrupado: 'Ver una fila por tarea',
    sinCalificar: (n: number) => `${n} sin calificar`,
    masTemas: (n: number) => (n === 1 ? 'y 1 tema más' : `y ${n} temas más`),
    /** LS170 · En el celular la columna Temas no entra: va como «N temas» bajo la tarea. */
    cuantosTemas: (n: number) => (n === 1 ? '1 tema' : `${n} temas`),
  },
} as const

/** J2: la ficha del alumno, por secciones. Todo opcional salvo el nombre. */
export const FICHA_PEDAGOGICA = {
  titulo: 'Ficha',
  detalle: 'Completá lo que sepas. Nada es obligatorio salvo el nombre, y lo podés cambiar cuando quieras.',
  queCargamos: 'la ficha',
  secciones: {
    alumno: 'El alumno',
    donde: 'Dónde estudia',
    rinde: 'Qué rinde',
    /** AQ4: con la 051 qué prepara y para cuándo se cargan arriba; acá queda solo la materia de los temas. */
    rindeSinPreparacion: 'Materia de los temas',
    evalua: 'Cómo lo evalúan',
    cuesta: 'Qué le cuesta',
    observaciones: 'Observaciones',
  },
  campos: {
    nombre: { etiqueta: 'Nombre y apellido', ayuda: 'Corregilo si entró con otro nombre.' },
    edad: { etiqueta: 'Edad' },
    contacto: { etiqueta: 'Contacto', ejemplo: 'Teléfono o mail' },
    responsable: { etiqueta: 'Adulto responsable', ejemplo: 'Nombre y teléfono', ayuda: 'Porque es menor de 18.' },
    institucion: { etiqueta: 'Institución', ejemplo: 'Colegio, instituto o universidad' },
    anioCursa: { etiqueta: 'Año que cursa', ejemplo: '3er año, 1er año de la carrera' },
    orientacion: { etiqueta: 'Orientación', ejemplo: 'Técnica en electrónica, bachiller en economía' },
    materia: { etiqueta: 'Materia', ninguna: 'Sin elegir', ayuda: 'Una de tus materias.' },
    fechaExamen: { etiqueta: 'Fecha del examen o de la mesa' },
    comoEvalua: {
      etiqueta: 'Cómo toma examen su profesor',
      ejemplo: 'Su profe toma 4 ejercicios de desarrollo, sin calculadora, uno de demostración',
    },
    observaciones: { etiqueta: 'Observaciones', ejemplo: 'Lo que quieras recordar de este alumno' },
  },
  cuesta: {
    sinMateria: 'Elegí la materia arriba para marcar los temas que le cuestan.',
    materiaAyuda: 'Qué prepara y para cuándo se carga más arriba, en «Qué prepara y para cuándo».',
    sinTemas: 'Esa materia todavía no tiene temas cargados.',
    marcados: (n: number) => (n === 1 ? '1 tema marcado' : `${n} temas marcados`),
  },
  privacidad: 'Para armarle tareas y diagnósticos, MaestrIA usa la edad, el año, la orientación, cómo lo evalúan y lo que le cuesta. Nunca el nombre, el contacto, el responsable ni la institución.',
  guardar: 'Guardar la ficha',
  guardando: 'Guardando…',
  guardado: 'Guardado',
  fallo: 'No se pudo guardar. Probá de nuevo.',
  sinNombre: 'El nombre no puede quedar vacío.',
  todaviaNoEntro: 'Todavía no entró',
  /** EQB1.4 · Con el nombre de pila; sin nombre, «Cuando entre con su link…». */
  pasaleElLink: (nombre?: string | null) => {
    const de = nombre?.trim()
    return de ? `Cuando ${de} entre con su link, vas a ver acá cómo le va.` : 'Cuando entre con su link, vas a ver acá cómo le va.'
  },
  /** EQB1.4 · Lo que todavía no está en la ficha de quien no entró. */
  aparecenCuando: () => `Cuando haga una tarea, acá van a aparecer «${MENSAJES_WHATSAPP.botones.contarComoLeFue}» y «${INFORME_FAMILIA.compartir}».`,
  rinde: { hoy: 'Rinde hoy', manana: 'Rinde mañana', en: (dias: number) => `Rinde en ${contar(dias, 'día', 'días')}` },
} as const

/** J4 a J7: el diagnóstico inicial. */
export const DIAGNOSTICO = {
  titulo: 'Diagnóstico',
  /** LS95 · «No pudimos cargar el diagnóstico.» (`CargaFallida`). */
  queCargamos: 'el diagnóstico',
  detalle: 'Para saber dónde está antes de empezar: una o dos preguntas por tema, sin ayuda y sin ver si acertó hasta el final.',
  armar: 'Armar diagnóstico',
  armarOtro: 'Armar otro diagnóstico',
  vacio: 'Todavía no le armaste un diagnóstico.',
  /** L0: sin la migración 028 no se puede guardar que un diagnóstico es solo para un alumno. */
  faltaActualizacion: 'Falta una actualización de la base para armar diagnósticos individuales',
  dialogo: {
    titulo: 'Armar diagnóstico',
    // K6: la etiqueta puede terminar en punto ("Matemática · 3.º Sec."): no se duplica.
    detalle: (materia: string, deGrupo = false) =>
      `Sobre el temario de ${materia.replace(/\.$/, '')}. ${deGrupo ? 'Lo ven todos los alumnos del grupo' : 'Lo ve solo este alumno'}, con un intento por cuestionario.`,
    /** EQB19.1c · La particular arma para todos los de su materia. */
    detalleParticular: (materia: string) => `Sobre el temario de ${materia.replace(/\.$/, '')}. Lo ven todos tus alumnos de esta materia, con un intento por cuestionario.`,
    modo: 'Cómo lo querés',
    porUnidad: { titulo: 'Por unidad', detalle: 'Un cuestionario por unidad. Se pueden rendir en días distintos.' },
    integral: { titulo: 'Integral', detalle: 'Un solo examen con todo el temario, hasta 40 preguntas.' },
    unidades: 'Qué temas entran',
    /** AD1: el mismo diálogo arma las dos cosas. */
    sirveParaAmbos: 'Sirve para un diagnóstico y para una práctica: para una práctica, ponele un título propio abajo.',
    unidadesAyuda: 'Abrí cada unidad para destildar los temas que todavía no vieron.',
    temasDe: (incluidos: number, total: number) => (incluidos === total ? (total === 1 ? '1 tema' : `${total} temas`) : `${incluidos} de ${contar(total, 'tema', 'temas')}`),
    hastaEsteTema: 'Hasta este tema',
    hastaEsteTemaAria: (tema: string) => `Hasta este tema: ${tema}. Tildar lo anterior y destildar lo que sigue`,
    tituloPropio: 'Título (opcional)',
    tituloEjemplo: 'Por ejemplo: Práctica parcial',
    tituloAyuda: {
      por_unidad: 'Por unidad, cada cuestionario suma el nombre de la unidad: "Práctica parcial · Unidad III".',
      integral: 'Integral es un solo cuestionario: el título queda como "Práctica parcial · Matemática".',
    },
    resumen: (cuestionarios: number, preguntas: number, minutos: number) =>
      `${contar(cuestionarios, 'cuestionario', 'cuestionarios')} · ${contar(preguntas, 'pregunta', 'preguntas')} · ${minutos === 1 ? 'un minuto' : `unos ${minutos} minutos`} en total`,
    nada: 'Elegí al menos una unidad con temas.',
    tipos: 'Sobre todo opción múltiple y numéricas, de dificultad pareja y sin pistas.',
    generar: 'Generar',
    cancelar: 'Cancelar',
    generando: (n: number, total: number) => `Generando ${n} de ${total}…`,
    /** BM2h: cada cuestionario tarda; se dice cuánto para que no parezca colgado. */
    tardaHasta: 'Suele tardar hasta 1 minuto',
    /** LS353 · La materia no tiene temas: no hay de dónde armar el diagnóstico. */
    sinTemas: 'Esta materia todavía no tiene temas cargados, así que no hay de dónde armar el diagnóstico. Cargá el temario y volvé a probar.',
    /** L1: ya quedó guardado; no hace falta un botón de guardar. Sin nombre, es del grupo. */
    listo: (nombre: string | null) =>
      nombre ? `Listo. Quedaron armados para ${nombre}, falta que los apruebes.` : 'Listo. Quedaron armados, falta que los apruebes.',
    listoDetalle: 'Hasta que apruebes cada uno, no le llega a nadie. Un intento por cuestionario.',
    fallaron: (n: number) => (n === 1 ? 'Un cuestionario no se pudo generar.' : `${n} cuestionarios no se pudieron generar.`),
    reintentar: 'Reintentar los que fallaron',
    cerrar: 'Cerrar',
    /** AG · Nombre accesible de la X (el pie ya dice «Cerrar»). */
    cerrarSinArmar: 'Cerrar sin armar el diagnóstico',
    cerrarVentana: 'Cerrar la ventana',
    fallo: 'No se pudo armar el diagnóstico. Probá de nuevo.',
  },
  armado: (fecha: string, modo: 'por_unidad' | 'integral') => `${modo === 'integral' ? 'Integral' : 'Por unidad'}, armado el ${fecha}`,
  preguntas: (n: number) => (n === 1 ? '1 pregunta' : `${n} preguntas`),
  /** AD1: «Revisá y aprobá» del diagnóstico: nada le llega al alumno sin tu OK. */
  aprobar: {
    boton: 'Revisá y aprobá',
    botonAria: (titulo: string) => `Revisá y aprobá ${titulo}`,
    titulo: 'Revisá y aprobá',
    detalle: (titulo: string) => `${titulo}. Leé las preguntas, corregí lo que haga falta y aprobalas: recién ahí se manda.`,
    noSeAbrio: 'No se pudo abrir el cuestionario. Probá de nuevo.',
    noSeMando: 'Quedó aprobado, pero no se pudo mandar. Volvé a aprobarlo para mandarlo.',
    mandado: 'Aprobado y mandado.',
  },
  /** J6: el resultado. */
  resultado: {
    porUnidad: 'Por unidad',
    porTema: 'Por tema',
    unidad: (nombre: string, bien: number, total: number) => `${nombre} — ${bien} de ${total}`,
    estado: { acerto: 'Acertó', fallo: 'Falló', no_respondio: 'No respondió' },
    deTema: (bien: number, total: number) => (total > 1 ? `${bien} de ${total}` : ''),
    errorDetectado: 'Lo que detectó MaestrIA:',
    noRindio: 'Todavía no lo rindió',
    sinAprobar: 'Sin aprobar: todavía no le llegó',
    enLaApp: (fecha: string) => `Rendido en la app el ${fecha}`,
    impreso: (fecha: string) => `Cargado del impreso el ${fecha}`,
    sinResultados: 'Cuando lo rinda (en la app o en papel), acá vas a ver tema por tema dónde está.',
    nota: 'Una foto del punto de partida: no usa los umbrales de "Cómo le va en cada tema".',
    marcar: (n: number) => (n === 1 ? 'Marcar el tema que falló como tema que le cuesta' : `Marcar los ${n} temas que falló como temas que le cuestan`),
    marcarTitulo: '¿Sumarlos a "Qué le cuesta"?',
    marcarDetalle: 'Se suman a los temas que ya tenía marcados en su ficha. Después los podés destildar.',
    marcarConfirmar: 'Sumarlos',
    marcando: 'Sumando…',
    marcados: 'Listo, quedaron en su ficha.',
    marcarFallo: 'No se pudieron sumar. Probá de nuevo.',
    cancelar: 'Cancelar',
  },
  /** J7: la versión en papel y la carga a mano. */
  impreso: {
    queCargamos: 'el cuestionario',
    volver: 'Volver a la ficha',
    volverAGrupos: 'Volver a Grupos',
    imprimirAhora: 'Imprimir o guardar en PDF',
    ayudaImprimir: 'Salen dos hojas: la del alumno, sin respuestas, y la tuya con las correctas, en una página aparte.',
    alumno: 'Alumno',
    fecha: 'Fecha',
    respuesta: 'Respuesta:',
    hojaDocente: 'Hoja del docente — respuestas correctas',
    noEntregar: 'No entregar al alumno.',
    verdaderoFalso: 'Verdadero / Falso',
    cargaTitulo: 'Cargar resultados del impreso',
    cargaDetalle: 'Marcá cada pregunta como la corregiste en papel. Lo que no marques queda como sin responder.',
    cargaNota: 'Esto queda solo en el resultado del diagnóstico: no suma a "Cómo le va en cada tema", porque no hay una respuesta para analizar el error.',
    marcas: { bien: 'Bien', mal: 'Mal', sin_responder: 'Sin responder' },
    pregunta: (n: number) => `Pregunta ${n}`,
    correcta: 'Correcta:',
    guardar: 'Guardar resultados',
    guardando: 'Guardando…',
    guardado: 'Guardado. Ya se ve en la ficha.',
    fallo: 'No se pudo guardar. Probá de nuevo.',
    resumen: (bien: number, mal: number, sin: number) => `${bien} bien · ${mal} mal · ${sin} sin responder`,
  },
  /** J5: del lado del alumno. */
  alumno: {
    titulo: 'Diagnóstico',
    aviso: 'Esto es un diagnóstico: respondé lo que sepas, sin ayuda. Al final ves cómo te fue.',
    /** EQC7.2 · El de un docente: el resultado se ve recién cuando lo cierra. */
    avisoAlCierre: 'Esto es un diagnóstico: respondé lo que sepas, sin ayuda. No lleva nota.',
    empezar: 'Empezar',
    siguiente: 'Siguiente',
    terminar: 'Terminar',
    guardando: 'Guardando tu respuesta',
    etiqueta: 'Diagnóstico',
  },
  /** El reporte del diagnóstico del 10/08 a nivel curso (`DiagnosticCourseReport`). */
  informeDelCurso: {
    noDice: 'Qué no dice este reporte',
    escritasAfuera: (n: number) => (n === 1 ? 'La respuesta escrita quedó afuera.' : `Las ${n} respuestas escritas quedaron afuera.`),
    escritasMalGuardadas: (n: number) =>
      n === 1
        ? '1 se guardó como incorrecta sin que el corrector llegara a leerla, y no hay forma de distinguirla de un error real. Ningún número de acá la usa.'
        : `${n} se guardaron como incorrectas sin que el corrector llegara a leerlas, y no hay forma de distinguirlas de un error real. Ningún número de acá las usa.`,
    noComparables: 'Los porcentajes no son comparables entre sí.',
    pisos: (multiple: string, verdaderoFalso: string) =>
      `Cada tipo tiene su piso de azar: ${multiple} en múltiple choice de 4 opciones, ${verdaderoFalso} en verdadero/falso, 0% en numérica. La columna numérica es la única que retrata lo que el curso puede producir.`,
    faltanUnidades: 'Faltan 5 de las 7 unidades del temario.',
    faltanUnidadesDetalle: 'El diagnóstico midió el currículum de Secundario 4to, así que no dice nada sobre lógica, conjuntos, matrices, límites ni derivadas.',
    sinAsignar: (n: number, total: number) =>
      `${n} de ${contar(total, 'cuestionario', 'cuestionarios')} ${
        n === 1
          ? 'mezclaba temas de varias unidades y no se puede asignar a una sola: quedó fuera del corte.'
          : 'mezclaban temas de varias unidades y no se pueden asignar a una sola: quedaron fuera del corte.'
      }`,
    enElTemario: 'Entra en el temario — esto es lo que hay que nivelar',
    fueraDelTemario: 'No se dicta en la materia',
    prerrequisito: (unidad: string, porque: string) => `Prerrequisito de ${unidad}. ${porque}`,
    columnas: { tipo: 'Tipo · piso de azar', respuestas: 'Resp.', acierto: 'Acierto', lectura: 'Lectura' },
    piso: (porcentaje: string) => `· ${porcentaje}`,
    sinPiso: '· sin piso',
    reparto: 'Cómo está repartido el curso',
    alumnos: 'Alumnos',
    promedio: 'Promedio',
    desvio: 'Desvío',
    mediana: 'Mediana',
    rango: (min: string, max: string) => `Rango: ${min} a ${max}. Sobre los tres tipos confiables juntos, contando a cada alumno una vez.`,
    escritasExcluidas: (n: number) => `${contar(n, 'respuesta escrita excluida', 'respuestas escritas excluidas')} en esta unidad.`,
  },
  /** El mismo diagnóstico como lo ve el alumno en Mi progreso (`DiagnosticReportCard`). */
  informeDelAlumno: {
    fecha: (dia: number, mes: string, anio: number) => `${dia} de ${mes} de ${anio}`,
    titulo: (fecha: string) => `Tu diagnóstico del ${fecha}`,
    resumen: (temas: number, cuestionarios: number) => `${contar(temas, 'tema', 'temas')} · ${contar(cuestionarios, 'cuestionario', 'cuestionarios')}`,
    noSePudoCargar: (motivo: string) => `No pudimos cargar tu reporte del diagnóstico. ${motivo.replace(/\.?\s*$/, '.')} Recargá la página para reintentar.`,
    aciertos: (bien: number, total: number) => `${bien} de ${total}`,
    porAzar: (n: number) => `azar ≈ ${n}`,
    sinAzar: 'sin azar posible',
    problema: 'Hubo un problema técnico con las preguntas de respuesta escrita',
    /** Va partido en tres: en el medio, `noContadas` va en negrita. */
    problemaAntes: (n: number) =>
      `Ese día, un error nuestro hizo que el corrector automático no llegara a revisar las respuestas escritas y quedaran marcadas como incorrectas sin haber sido leídas. ${n === 1 ? 'Te tocó 1 de esas preguntas' : `Te tocaron ${n} de esas preguntas`} y`,
    noContadas: (n: number) => (n === 1 ? 'no está contada acá' : 'no están contadas acá'),
    problemaDespues: ': si respondiste bien, el sistema no lo registró, y no es tu error. Lo de abajo sólo usa las preguntas que sí se corrigieron bien.',
    enElTemario: 'Entra en el temario de la materia',
    enElTemarioDetalle: 'Esto es lo que conviene repasar.',
    fueraDelTemario: 'No se va a dictar en la materia',
    fueraDelTemarioDetalle: 'Te lo mostramos para que sepas de dónde salió, pero no tenés que preocuparte por estos números.',
    sinAsignar: (n: number) =>
      n === 1
        ? 'Otra respuesta tuya fue de cuestionarios que mezclaban temas de varias unidades, así que no se puede asignar a una sola y quedó fuera de este corte.'
        : `Otras ${n} respuestas tuyas fueron de cuestionarios que mezclaban temas de varias unidades, así que no se pueden asignar a una sola y quedaron fuera de este corte.`,
    prepara: (unidad: string) => `Prepara: ${unidad}`,
    escritasSinContar: (n: number) => `+ ${n} de respuesta escrita, sin contar por el problema técnico.`,
  },
  /** EQB22.3 · Las etiquetas y los motivos que arma `lib/diagnostic-report.ts` y muestran los dos informes. */
  lectura: {
    tipoDePregunta: {
      multiple_choice: 'Múltiple choice',
      true_false: 'Verdadero / Falso',
      numeric: 'Numérica',
    },
    veredicto: {
      sin_datos: 'Sin datos',
      sin_piso: 'Sin piso de azar',
      azar: 'Indistinguible del azar',
      sobre_azar: 'Por encima del azar',
      bajo_azar: 'Por debajo del azar',
    },
    estrategia: {
      pares: 'Trabajo entre pares — hay alumnos que pueden explicar',
      frontal: 'Re-enseñanza frontal — casi nadie llega al 60%',
      repaso_puntual: 'Repaso puntual — el curso lo tiene',
      sin_datos: 'Sin datos suficientes',
    },
    /** Por qué cada unidad del 10/08 entra o no en el temario (el mapa escrito a mano). */
    motivo: {
      numerosYOperaciones: 'Números reales y sus propiedades son la base sobre la que se apoya el álgebra de la Unidad 3.',
      algebraYFunciones: 'Función, dominio, imagen y tipos de función se retoman y extienden en la Unidad 5.',
      geometriaYMedida: 'Cónicas y geometría analítica no forman parte del temario de la materia. No se va a dictar.',
      probabilidadYEstadistica: 'Combinatoria y probabilidad no forman parte del temario de la materia. No se va a dictar.',
      sinMapear: 'Esta unidad no está mapeada contra el temario de la materia.',
      /** O6: contra un temario cualquiera. */
      sinTemasEnComun: (materia: string) =>
        `Los temas de esta unidad no aparecen en el temario de ${materia}. No hace falta nivelarlos para la materia.`,
      mismoNombre: (materia: string) => `El temario de ${materia} tiene una unidad con el mismo nombre.`,
      temasEnComun: (comunes: number, total: number, unidad: string) => {
        if (total === 1) return `El único tema de esta unidad está en ${unidad}.`
        return comunes === 1
          ? `1 de los ${total} temas de esta unidad está en ${unidad}.`
          : `${comunes} de los ${total} temas de esta unidad están en ${unidad}.`
      },
    },
  },
} as const

export const WIZARD_TEMARIO = {
  tituloCrear: 'Crear materia',
  tituloEditar: 'Editar materia',
  detalle: `Armá el temario de tu materia: subí el archivo que ya tenés, partí del plan oficial de ${DEFAULT_JURISDICTION} o escribilo.`,
  pasos: { 1: 'Nivel y año', 2: 'Materia', 3: 'Temario', 4: 'Cómo das la materia' },
  /** BM2f · En el celular, una sola línea en vez de la barra de pasos: «Paso 3 de 4 · Temario». */
  pasoDe: (actual: number, total: number, nombre: string) => `Paso ${actual} de ${total} · ${nombre}`,
  /** BM2f · La línea fija del pie del paso del temario: se ve que cada clic sumó algo. */
  tuTemario: (unidades: number, temas: number) =>
    `Tu temario: ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'} · ${temas} ${temas === 1 ? 'tema' : 'temas'}`,
  pasoListo: 'listo',
  leidoDelArchivo: 'Esto lo leímos de tu archivo. Confirmalo o cambialo.',
  cancelar: 'Cancelar',
  atras: 'Atrás',
  continuar: 'Continuar',
  guardar: 'Guardar cambios',
  crear: 'Crear materia',
  /** AF2: lo que dice cada paso por dentro. */
  nivel: {
    etiqueta: 'Nivel educativo',
    anio: 'Año / grado',
    buscandoAnios: (nivel: string) => `Buscando años de ${nivel}…`,
    sinAnios:
      'No hay años cargados en el plan oficial para este nivel. Escribilo a mano y después armá el temario con tus propios temas.',
    escribirlo: 'O escribilo si no está en la lista',
    escribirloSolo: 'Año o grado',
    ejemploAnio: 'Ej: 3er Año',
  },
  materia: {
    nombre: 'Nombre de la materia',
    ejemplo: 'Ej: Matemática',
    delPlan: (nivel: string, grado: string) =>
      `Materias del plan oficial para ${nivel} · ${grado}. Elegí una para partir de su temario.`,
    icono: 'Ícono',
  },
  /** AS4 · Lo primero del temario al crear una materia: ¿hay un archivo? */
  pregunta: {
    titulo: '¿Tenés tu programa en un archivo?',
    detalle: `Si lo tenés, MaestrIA lo lee y arma las unidades. Si no, partís del plan oficial de ${DEFAULT_JURISDICTION}.`,
    si: 'Sí, subirlo (PDF, Word o foto)',
    no: `No, elegir del plan oficial de ${DEFAULT_JURISDICTION}`,
    noSinPlan: 'No hay plan oficial cargado para tu nivel y año: armá tu temario con temas propios.',
    volver: '← Volver a la pregunta',
    cambiarAArchivo: '← Cambiar: subir un archivo',
    cambiarAPlan: `← Cambiar: elegir del plan oficial de ${DEFAULT_JURISDICTION}`,
    /** AS8b · Sin plan oficial para el nivel y el año, la segunda opción es escribir. */
    noSinPlanBoton: 'No, escribir los temas a mano',
    escribirAMano: 'O escribir los temas a mano',
  },
  plan: {
    titulo: `Elegir del plan oficial de ${DEFAULT_JURISDICTION}`,
    buscar: 'Buscar tema…',
    cargando: 'Cargando temas…',
    sinResultados: 'No se encontraron temas para esa búsqueda.',
    // Borrador (L17): el nombre de la materia no está entre las del plan de ese año.
    noEsta: (materia: string, anio: string) =>
      `${materia} no está en el plan oficial de ${anio}. Elegí la más parecida o escribí tus temas.`,
    // Borrador (L17): la materia está en el plan, pero no trajo temas (sin ejes o falló la lectura).
    sinEjes: (materia: string) => `No encontramos temas del plan para ${materia}. Podés escribirlos vos.`,
    sinMaterias: (nivel: string, grado: string) =>
      `No hay materias cargadas para ${nivel} · ${grado}. Podés armar el temario con tus propios temas en "Agregar temas personalizados" o importarlo desde un archivo.`,
    todoElEje: 'Sumar toda la unidad',
    elegiste: (materia: string) => `Elegiste ${materia}: tocá "Sumar toda la unidad" para sumar sus temas.`,
    unidadDelEje: (eje: string) => `Sumar toda la unidad: ${eje}`,
    temasDelEje: (n: number) => `(${n} ${n === 1 ? 'tema' : 'temas'})`,
    yaEsta: (tema: string) => `${tema} ya está en tu temario`,
    agregar: (tema: string) => `Agregar ${tema}`,
  },
  propios: {
    titulo: 'Agregar temas personalizados',
    detalle: 'Creá una unidad a mano o importá un archivo',
    unidadNueva: 'Unidad nueva',
    mostrarArchivo: 'Importar desde un archivo (PDF, Word)',
    ocultarArchivo: 'Ocultar importación desde archivo',
    nota: 'Las unidades que encontremos se agregan a tu temario, no lo reemplazan.',
  },
  panel: {
    titulo: 'Tu temario',
    vacio:
      `Todavía no armaste unidades. Abrí "Elegir del plan oficial de ${DEFAULT_JURISDICTION}" o "Agregar temas personalizados" para empezar.`,
    /** BM2j · El plan oficial ya está desplegado: no se manda a abrir lo que está abierto. */
    vacioConPlanAbierto: 'Todavía no armaste unidades. Elegí temas del plan oficial o agregá temas personalizados.',
    nombreUnidad: 'Nombre de la unidad',
    escribirTema: 'Escribí un tema propio',
    agregarTema: 'Agregar tema',
    subir: 'Subir unidad',
    bajar: 'Bajar unidad',
    eliminar: 'Eliminar unidad',
    quitar: (tema: string) => `Quitar ${tema}`,
    caenAca: 'Los temas que agregues caen en esta unidad.',
    sinTemas: 'Sin temas.',
    curriculo: 'Plan oficial',
    propio: 'Propio',
  },
  comoDas: {
    aviso: 'Estos datos no los ve el alumno: orientan a MaestrIA cuando arma las tareas de la materia.',
    carrera: 'Carrera',
    ejemploCarrera: 'Ej: Profesorado en Matemática',
    complejidad: 'Complejidad',
    complejidades: ['Básica', 'Intermedia', 'Avanzada'],
    enfoque: 'Enfoque',
    enfoques: { teorico: 'Teoría', practico: 'Ejercicios', mixto: 'Teoría y ejercicios' },
    metodologia: 'Tu metodología de enseñanza (opcional)',
    ejemplosTitulo: 'Tocá un ejemplo para completarlo',
    ejemplos: [
      'Explico con ejemplos y después practicamos.',
      'Trabajo por problemas y los resolvemos juntos.',
      'Clases cortas y mucha práctica con corrección.',
    ],
    metodologiaAyuda:
      'Si nos contás cómo te gusta enseñar esta materia, las tareas se parecen a tus clases. Podés dejarlo vacío y completarlo después.',
    ejemploMetodologia:
      'Ej: Arranco con un problema de la vida real, resolvemos juntos un ejemplo en el pizarrón y recién después practican solos con dificultad creciente.',
    resumen: 'Resumen',
  },
  /** Lo que frena el avance de cada paso, y los avisos del guardado. */
  bloqueos: {
    nivel: 'Elegí un nivel.',
    grado: 'Elegí el año o grado.',
    materia: 'Escribí el nombre de la materia.',
    sinUnidades: 'Armá al menos una unidad con nombre y un tema adentro.',
    /** AS8b · Mientras se ve «¿Tenés tu programa en un archivo?». */
    elegiUnaOpcion: 'Elegí una opción para seguir.',
    unidadSinNombre: 'Hay unidades sin nombre.',
    unidadSinTemas: 'Hay unidades sin temas.',
    carrera: 'Indicá la carrera.',
    complejidad: 'Elegí la complejidad.',
  },
  avisos: {
    sinTemasNuevosTitulo: 'Sin temas nuevos',
    sinTemasNuevos: (eje: string) => `Ya agregaste todos los temas de "${eje}".`,
    temaRepetidoTitulo: 'Tema repetido',
    temaRepetido: (tema: string) => `"${tema}" ya está en tu temario.`,
    faltaPasoTitulo: 'Falta completar un paso',
    faltaPaso: 'Revisá los pasos anteriores.',
    noSeGuardaTitulo: 'No se puede guardar todavía',
    errorGenerico: 'No se pudo guardar la materia',
    actualizada: 'Materia actualizada',
    creada: 'Materia creada',
    /** AQ2 · Corto: el aviso no tiene que tapar lo que viene (en el celular va sobre la barra, no sobre los botones de arriba). */
    creadaDetalle: (materia: string, unidades: string) => `${materia} · ${unidades}. Ya podés armar tareas.`,
    /** LS449 · Al editar una materia: el mismo formato que al crearla, sin la invitación a armar tareas. */
    actualizadaDetalle: (materia: string, unidades: string) => `${materia} · ${unidades}.`,
  },
} as const

export const LECTURA_DE_ARCHIVO = {
  boton: 'Leer el archivo',
  subiendo: 'Subiendo el archivo…',
  leyendo: 'Leyendo el archivo…',
  /** CA1 · El aviso fijo mientras dura la lectura, y el que lo reemplaza pasados unos segundos. */
  leyendoPrograma: 'Leyendo tu programa…',
  yaCasi: 'Ya casi: estamos armando las unidades',
  leido: 'Ya lo leí. Busco dónde están los contenidos.',
  /** I1: una imagen o un escaneo van enteros al modelo, y tardan más. */
  leyendoConIA: 'Es una imagen: la estoy leyendo. Puede tardar un poco.',
  ordenando: 'Separando las unidades y sus temas…',
  listo: (unidades: number, temas: number) =>
    `Listo: ${unidades} ${unidades === 1 ? 'unidad' : 'unidades'} y ${temas} ${temas === 1 ? 'tema' : 'temas'}.`,
  /** AS8b · Ya leído, el mismo botón pasa a ser secundario. */
  leerDeNuevo: 'Leer de nuevo',
  /** AS8b · Mientras no hay archivo, el botón está apagado: se dice qué hacer. */
  pistaElegir: 'Elegí el archivo y tocá «Leer el archivo».',
  fallo: 'No pudimos leer el archivo. Probá con otro.',
  progreso: 'Qué está pasando con tu archivo',
  /** I4: los otros dos caminos, ofrecidos ahí mismo cuando la lectura falla. */
  alternativas: { escribirlo: 'Escribirlo yo', planOficial: 'Usar el plan oficial' },
  /** AF2: lo que queda dentro del lector de archivos. */
  etiquetaArchivo: 'Tu temario (PDF, Word o una foto, hasta 5 MB)',
  avisos: {
    faltaArchivoTitulo: 'Falta archivo',
    faltaArchivo: 'Elegí un PDF, DOCX, DOC o imagen para autocompletar.',
    faltaFuenteTitulo: 'Falta el archivo',
    faltaFuente: 'Volvé a subir el archivo para que te guiemos.',
    pocosDatosTitulo: 'Faltan datos',
    pocosDatos: 'Para guiar, completá 1 unidad y al menos 2 temas.',
    vistaPreviaTitulo: 'Vista previa lista',
    vistaPrevia: (unidades: number, temas: number) => `${contar(unidades, 'unidad', 'unidades')} y ${contar(temas, 'tema', 'temas')} listos para revisar.`,
    noGuioTitulo: 'No pudimos guiar la lectura',
    errorDesconocido: 'Probá de nuevo en un momento.',
    sinVistaTitulo: 'Sin vista previa',
    sinVista: 'Generá una vista previa antes de aplicar cambios.',
    aplicadaTitulo: 'Sugerencia aplicada',
    aplicada: 'Lo que sugerimos se agregó a tu temario y lo podés editar.',
  },
  resultado: {
    procesado: (nombre: string) => `Leímos ${nombre}. Lo guardamos 24 horas.`,
    bajaConfianza: 'Revisalo con cuidado: puede que no hayamos leído bien todo.',
  },
  guia: {
    titulo: 'Guiar autocompletado',
    explicacion:
      'Completá una unidad y dos temas de referencia. Se busca en el documento y se sugieren los contenidos siguientes.',
    unidad: 'Unidad de referencia',
    tema1: 'Tema de referencia 1',
    tema2: 'Tema de referencia 2',
    notaEtiqueta: 'Qué salió mal (opcional)',
    notaEjemplo: 'Opcional: indicá qué partes salieron mal o qué querés que busque distinto',
    analizando: 'Leyendo el documento…',
    actualizar: 'Actualizar vista previa con correcciones',
    generar: 'Generar vista previa guiada',
    resumen: (unidades: number, temas: number) => `Vista previa: ${contar(unidades, 'unidad', 'unidades')} y ${contar(temas, 'tema', 'temas')}. Revisala antes de aplicar.`,
    previa: 'Vista previa antes de aplicar',
    unidadMarcada: 'Unidad marcada como incorrecta',
    unidadMal: 'Esta unidad está mal',
    temaMarcado: 'Tema incorrecto',
    temaMal: 'Este tema está mal',
    aplicar: 'Aplicar sugerencia',
  },
} as const

/** AO5 · Mensajes de WhatsApp que el docente manda a mano. Nada sale solo. */
export const MENSAJES_WHATSAPP = {
  botones: {
    recordarle: 'Recordarle',
    recordarATodos: 'Recordarle a todos',
    contarComoLeFue: 'Contarle cómo le fue',
    whatsapp: 'WhatsApp',
    copiar: 'Copiar el mensaje',
    /** AO7 · El ícono solo (44 px) lleva este nombre accesible. */
    copiarAria: 'Copiar lo que le cuento',
    copiado: 'Mensaje copiado',
    noSePudoCopiar: 'No se pudo copiar. Probá de nuevo.',
    de: (accion: string, nombre: string) => `${accion}: ${nombre}`,
  },
  saludo: (nombre: string | null) => (nombre ? `Hola ${nombre}` : 'Hola'),
  recordatorio: (tarea: string, fecha: string | null) => `te recuerdo la tarea de ${tarea}${fecha ? ` para ${fecha}` : ''}:`,
  /** EQC9.3 y EQC10.4 · Con pendientes en dos materias o más: títulos entre comillas y, si vencen el mismo día, la fecha una sola vez. */
  recordatorioDeVarias: (tareas: readonly { tarea: string; fecha: string | null }[]) => {
    const comun = tareas.every((t) => t.fecha === tareas[0].fecha) ? tareas[0].fecha : null
    const partes = tareas.map((t) => `«${t.tarea}»${!comun && t.fecha ? ` (para ${t.fecha})` : ''}`)
    const lista = `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
    return `te recuerdo las tareas ${lista}${comun ? `, ${tareas.length === 2 ? 'las dos' : 'todas'} para ${comun}` : ''}:`
  },
  recordatorioGrupo: (tarea: string, fecha: string | null) => `les recuerdo la tarea de ${tarea}${fecha ? ` para ${fecha}` : ''}.`,
  faltan: (nombres: string) => `Todavía no la hicieron: ${nombres}.`,
  faltaUno: (nombres: string) => `Todavía no la hizo: ${nombres}.`,
  yMas: (n: number) => `y ${n} más`,
  y: 'y',
  comoLeFue: (tarea: string, nota: string | null, paraRepasar = false) =>
    paraRepasar ? `hiciste la tarea «${tarea}» y hay temas para repasar.` : nota ? `hiciste la tarea «${tarea}»: tu mejor nota fue ${nota}.` : `hiciste la tarea «${tarea}».`,
  reforzar: (temas: string) => `Para reforzar: ${temas}.`,
  seguiAsi: 'Muy bien, seguí así.',
  seguimos: 'Seguimos practicando.',
  /** BM2b: el diálogo con el mensaje editable, antes de abrir WhatsApp. */
  dialogo: {
    titulo: 'Contarle cómo le fue',
    detalle: 'Lo podés editar antes de mandarlo. Nada se manda solo.',
    mensaje: 'Mensaje para WhatsApp',
    copiar: 'Copiar',
    copiado: 'Copiado',
    abrir: 'Abrir WhatsApp',
    noSeCopio: 'No pudimos copiarlo. Seleccioná el texto y copialo a mano.',
    cerrar: 'Cerrar',
  },
} as const

/** EQC12.1 · El «Hasta» de una tarea ya mandada. */
export const FECHA_DE_LA_TAREA = {
  yaPaso: 'Esa fecha ya pasó. Elegí una de ahora en adelante.',
  cambiar: 'Cambiar la fecha',
  titulo: (tarea: string) => `Hasta cuándo se puede entregar «${tarea}»`,
  detalle: 'Lo que ya hicieron y lo que alguien tenga empezado queda como está.',
  seReabre: 'Está cerrada: con una fecha nueva se vuelve a abrir para el grupo.',
  seReabreParticular: 'Está cerrada: con una fecha nueva se vuelve a abrir para tus alumnos.',
  guardar: 'Guardar la fecha',
  cancelar: 'Cancelar',
  guardando: 'Guardando…',
  noSePudo: 'No pudimos cambiar la fecha. Probá de nuevo.',
  cambiada: (tarea: string, hasta: string) => `Listo: «${tarea}» ahora es hasta el ${hasta}.`,
  reabierta: (tarea: string, hasta: string) => `Volviste a abrir «${tarea}» hasta el ${hasta}.`,
} as const

export const COMPARTIR_TAREA = {
  /** EQB19.3 · El nombre de la X del diálogo de mandar. */
  cerrarDialogo: 'Cerrar',
  mandar: {
    titulo: 'Mandar la tarea',
    /** `modalidad` null: todavía no se sabe cuál es y no se nombra ni «grupo» ni «materia». */
    /** EQB26.2 · La particular habla en singular salvo que se sepa que hay varios (`varios`). */
    detalle: (materia: string, modalidad: 'particular' | 'curso' | null | undefined = 'curso', soloAlumno: string | null = null, varios = false) =>
      modalidad === 'particular' && soloAlumno
        ? `Va para ${soloAlumno}. Después te damos el link y un mensaje para pasarle.`
        : `Va para ${modalidad === null ? '' : modalidad === 'particular' ? 'tu materia ' : 'tu grupo de '}${materia}. Después te damos el link y un mensaje para ${modalidad === 'particular' && !varios ? 'pasarle' : 'pasarles'}.`,
    /** AS8: la materia todavía no tiene a nadie: se entra por el link. */
    detalleSinAlumnos: 'Todavía no tenés alumnos en esta materia. Te damos un link para que entren con su nombre.',
    /** Borrador (L28, L63 ux74), C447: la materia es de un curso del instituto: la tarea no llega ahí y no se ofrece mandar. */
    cursoDelInstituto: 'No les llega a los alumnos de tu curso del instituto. Podés exportarla a Moodle o imprimirla.',
    /** Borrador L63 (ux74): la materia ya tiene un grupo con alumnos. */
    cursoDelInstitutoAUnGrupo: (grupo: string, alumnos: number) => `Va a ${grupo} (${contar(alumnos, 'alumno', 'alumnos')}), no a los de tu curso del instituto.`,
    cursoDelInstitutoElegir: 'Va al grupo que elijas, no a los de tu curso del instituto.',
    preparando: 'Preparando el grupo…',
    /** EQB28.1 · Con dos o más abiertos no se elige solo: el botón espera. */
    elegirGrupo: 'Elegí el grupo',
    /** EQB26.2 · Todavía no llegó el plan: no se sabe si es un grupo o una materia. */
    preparandoSinModalidad: 'Preparando el envío…',
    /** EQB16.2 · Decisión 20: lo mismo para la docente particular. */
    preparandoParticular: 'Preparando la materia…',
    /** CG6 · Mandarla de nuevo a un grupo que ya la tiene no la duplica: cambian sus fechas y su máximo de intentos. `hasta` es la fecha real (hora de Argentina, 24 h) o null si no tiene. */
    yaEsta: (grupo: string, hasta: string | null) =>
      `Ya está en ${grupo}${hasta ? ` (hasta el ${hasta})` : ' (sin fecha límite)'}. Si la mandás de nuevo no se duplica: cambian sus fechas y su máximo de intentos.`,
    /** CG7c · El botón cuando el grupo elegido ya tiene la tarea. */
    volverAMandar: 'Volver a mandar la tarea',
    /** EQB18.2b: hoy es individual y se está por mandar a todos. */
    eraIndividual: 'Hoy la tiene un solo alumno. Al mandarla, la va a ver todo el grupo.',
    eraIndividualParticular: 'Hoy la tiene un solo alumno. Al mandarla, la van a ver todos tus alumnos.',
    grupo: 'A qué grupo',
    alumnos: (n: number) => (n === 1 ? '1 alumno' : `${n} alumnos`),
    opciones: { mostrar: 'Poner fechas o límite de intentos', ocultar: 'Sin fechas ni límite' },
    desde: 'Desde',
    hasta: 'Hasta',
    /** CE4 · Atajos para la fecha límite (a las 23:59, hora de Argentina). */
    atajos: {
      grupo: 'Fecha límite rápida',
      /** CE7b · «El viernes 25/12»: el atajo dice su fecha. */
      conFecha: (nombre: string, fecha: string) => `${nombre} ${fecha}`,
      hoy: 'Hoy',
      en3dias: 'En 3 días',
      viernes: 'El viernes',
      enUnaSemana: 'En una semana',
      ayuda: 'Queda hasta las 23:59.',
    },
    intentos: 'Cuántas veces la pueden hacer',
    intentosAyuda: 'Vacío: las veces que quieran.',
    boton: 'Mandar la tarea',
    mandando: 'Mandando…',
    fallo: 'No pudimos mandarla. Probá de nuevo.',
    /** Borrador L66 (C596). */
    intentosInvalidos: 'Escribí un número entero, de 1 a 1000.',
    /** C595: se dice debajo de «Desde», antes de mandar. */
    /** Borrador L51 (C641). */
    desdeAntesDeHasta: '«Desde» tiene que ser antes que «Hasta».',
    /** EQB15.2 · Al volver a mandar, antes de pisar el límite de intentos hay que leer el vigente. */
    leyendoIntentos: 'Un momento, viendo cómo la mandaste.',
    noSeLeyeronIntentos: 'No pudimos ver cuántas veces la pueden hacer. Volvé a leerlo o escribí el número.',
    reintentarIntentos: 'Volver a leer',
    /** EQB16.2 · Desde la página del grupo, antes de mandar se mira si ya la tiene (reenviar pisa fechas e intentos). */
    leyendoSiYaEsta: 'Un momento, viendo si ya la mandaste.',
    noSeLeyoSiYaEsta: 'No pudimos ver si ya la mandaste. Volvé a leerlo.',
    /** EQB15.2 · Volver a mandar una tarea cerrada con el mismo cierre no la reabre. */
    yaCerro: 'Ya cerró: elegí un nuevo «Hasta» para volver a mandarla.',
  },
  /** EQB20.2 · El mensaje de WhatsApp de una tarea programada. `dia` sale de `fechaParaMensaje` («el martes 29/12»). */
  seAbre: (dia: string, hora: string) => `Se abre ${dia} a las ${hora}.`,
  lista: {
    /** EQB20.2 · La confirmación de una tarea que todavía no abrió. */
    programada: {
      uno: (dia: string, hora: string) => `Todavía no la ve: le aparece en Mis tareas el ${dia} a las ${hora}.`,
      varios: (dia: string, hora: string) => `Todavía no la ven: les aparece en Mis tareas el ${dia} a las ${hora}.`,
      pasarElLink: 'Pasales el link para que entren.',
      pasarElLinkAUno: 'Pasale el link para que entre.',
    },
    titulo: 'La tarea ya está en el grupo.',
    detalle: 'Pasales el link para que entren. Quien ya está en el grupo la ve en Mis tareas.',
    /** EQB16.2 · Decisión 20: la docente particular. */
    tituloParticular: 'La tarea ya está en la materia.',
    detalleParticular: 'Pasales el link para que entren. Quien ya está en la materia la ve en Mis tareas.',
    link: 'Link del grupo',
    /** EQB15.2 · Decisión 20: la docente particular no tiene «grupo», tiene la materia. */
    linkDeMateria: 'Link de la materia',
    /** AU6c · Docente particular con un solo alumno: no hay «grupo», hay una persona. */
    paraUno: {
      titulo: (nombre: string) => `La tarea ya está para ${nombre}.`,
      detalle: 'Pasale el link para que entre. Si ya entró, la ve en Mis tareas.',
      link: (nombre: string) => `Link de ${nombre}`,
    },
    copiarLink: 'Copiar el link',
    linkCopiado: 'Link copiado',
    /** EQB23.2 (H2) · La particular mandó una tarea sin ningún alumno ni invitación en la materia. */
    sinAlumnos: {
      detalle: 'Pasale este link a tu alumno: entra con su nombre y la ve.',
      agregar: 'Agregar alumno',
    },
    mensaje: 'Mensaje para WhatsApp',
    mensajeAyuda: 'Lo podés editar antes de mandarlo.',
    copiarMensaje: 'Copiar el mensaje',
    mensajeCopiado: 'Mensaje copiado',
    abrirWhatsApp: 'Abrir WhatsApp',
    recordatorio: 'Tu alumno entra con su nombre. No necesita cuenta.',
    /** Borrador L66 · Todos a quienes se mandó ya entraron: no hace falta decirles cómo entrar. */
    yaAdentro: (n: number) => (n === 1 ? 'Ya está adentro: le aparece cuando entra.' : 'Ya están adentro: les aparece cuando entran.'),
    /** EQB27.1 (H12) · En curso son muchos. */
    recordatorioEnCurso: 'Cada alumno entra con su nombre. No necesita cuenta.',
    noSeCopio: 'No pudimos copiarlo. Seleccioná el texto y copialo a mano.',
    cerrar: 'Cerrar',
  },
} as const

/** CG7c · «3 grupos» nombra los dos primeros y cuenta el resto: «3 grupos: 3.º B, 2.º A y +1». */
function listaDeGrupos(grupos: string[], v: Vocabulario): string {
  const resto = grupos.length - 2
  // EQB29.2 · El vocabulario va solo sobre el conteo, nunca sobre los nombres.
  return `${v(contar(grupos.length, 'grupo', 'grupos'))}: ${grupos.slice(0, 2).join(', ')}${resto > 0 ? ` y +${resto}` : ''}`
}

export const MIS_TAREAS = {
  titulo: 'Mis tareas',
  filtro: 'Filtrar por materia',
  todas: 'Todas las materias',
  /** EQB30.2b · Incluye las ya mandadas y no repite «Guardadas», la pestaña de Tareas. */
  guardadas: (n: number) => `Las que armé (${n})`,
  hechas: (n: number) => `Las que probé yo (${n})`,
  /** Mientras se lee: sin número. "(0)" sería afirmar algo que todavía no se sabe. */
  guardadasSinContar: 'Las que armé',
  /** EQC12.2 · Va después del título de la tarea que se corrigió guardando una copia. Solo la ve la docente. */
  versionAnterior: '(versión anterior)',
  /** EQB17.3 · La tarea cerró en todos los grupos a los que fue entera: los nombra igual que «Mandada a…». */
  cerradaEn: (grupos: string[], v: Vocabulario = vocabularioDe(null)) => `Cerrada en ${grupos.length === 1 ? grupos[0] : listaDeGrupos(grupos, v)}`,
  /** EQB17.3 · Cerrada y mandada a algunos alumnos: «en» no va con personas, se conserva a quiénes. */
  cerradaMandada: (mandada: string) => `Cerrada · ${mandada.charAt(0).toLowerCase()}${mandada.slice(1)}`,
  /** EQB26.2 · Particular: la tarea está en la materia y todavía no hay ningún alumno ni invitación que la reciba. */
  listaSinAlumnos: (materia: string) => `Lista en ${materia} · todavía sin alumnos`,
  /** CG6 · A quién se mandó la tarea, en una línea (sin contar entregas ni intentos). Nada si nunca se mandó. */
  mandadaA: (grupos: string[], alumnos: number, programadaPara: string | null = null, deLaMateria: { total: number; nombres: string[] } | null = null, v: Vocabulario = vocabularioDe(null), ausentes = 0): string | null => {
    const partes: string[] = []
    if (grupos.length === 1) partes.push(grupos[0])
    else if (grupos.length > 1) partes.push(listaDeGrupos(grupos, v))
    if (alumnos > 0) partes.push(contar(alumnos, 'alumno', 'alumnos'))
    // EQB1.3 · En la materia de una docente particular el grupo es oculto (se llama como la materia): con 1 o 2 destinatarios
    // se los nombra; con 3 o más se dice el total exacto (los nombres que llegan son pocos, no alcanzan para contar).
    if (deLaMateria && deLaMateria.total > 0) {
      const { total, nombres: quienes } = deLaMateria
      if (total === 1 && quienes.length === 1) partes.push(quienes[0])
      else if (total === 2 && quienes.length === 2) partes.push(`${quienes[0]} y ${quienes[1]}`)
      else partes.push(contar(total, 'alumno', 'alumnos'))
    }
    // EQB38.1 · Los que ya no están en el grupo no se cuentan como si la fueran a ver.
    const soloAusentes = partes.length === 0 && ausentes > 0
    if (ausentes > 0) partes.push(ausentes === 1 ? 'un alumno que ya no está' : `${ausentes} alumnos que ya no están`)
    if (partes.length === 0) return null
    const destino = partes.join(' y a ')
    // CG7c · Una tarea que todavía no abre no está «mandada» a nadie que la pueda ver: se dice cuándo abre.
    return programadaPara ? `Programada para el ${programadaPara}, ${soloAusentes ? 'para' : 'en'} ${destino}` : `Mandada a ${destino}`
  },
  hechasSinContar: 'Las que probé yo',
  /** EQB1.2 · En la tarjeta de una tarea mandada: lleva a la planilla «Quién hizo». */
  verQuienLaHizo: 'Ver quién la hizo',
  /** EQB1.3 · Los borradores (tareas a medio armar) van juntos al final, plegados, para que no se confundan con las listas. */
  sinTerminar: {
    titulo: (n: number) => `Sin terminar (${n})`,
    abrir: (n: number) => `Mostrar las tareas sin terminar (${n})`,
    cerrar: (n: number) => `Ocultar las tareas sin terminar (${n})`,
    borrarTodos: 'Borrar los borradores',
    dialogo: {
      titulo: (n: number) => `¿Borrar ${n === 1 ? 'el borrador' : `los ${n} borradores`}?`,
      detalle: 'Se borran con sus preguntas. Las tareas listas para mandar no se tocan. No se puede deshacer.',
    },
    confirmar: 'Sí, borrarlos',
    noBorrar: 'No borrar',
    borrados: (n: number) => (n === 1 ? 'Listo, borraste 1 borrador.' : `Listo, borraste ${n} borradores.`),
  },
  masTemas: (n: number) => (n === 1 ? 'y 1 tema más' : `y ${n} temas más`),
  sinHechas: {
    titulo: 'Todavía no probaste ninguna tarea',
    detalle: 'Cuando resuelvas una de tus tareas como si fueras alumno, queda acá con tu nota. Sirve para ver cómo la va a vivir tu grupo antes de mandarla.',
    armar: 'Armar una tarea',
  },
  vacio: {
    titulo: 'Todavía no armaste ninguna tarea',
    detalle: 'Elegís los temas y MaestrIA arma las preguntas. Las revisás antes de mandarlas.',
  },
  preguntas: (n: number) => (n === 1 ? '1 pregunta' : `${n} preguntas`),
  modo: { teorico: 'Teoría', practico: 'Ejercicios', mixto: 'Teoría y ejercicios' },
  /** BM2b: la tarjeta de la tarea según la modalidad y cuántos alumnos tiene (`null` = todavía no se sabe). */
  mandarSegun: (modalidad: 'particular' | 'curso' | null, alumnos: number) =>
    modalidad === null ? 'Mandar la tarea' : modalidad === 'curso' ? 'Mandar a mi curso' : alumnos === 1 ? 'Mandar a mi alumno' : alumnos > 1 ? 'Mandar a mis alumnos' : 'Mandar la tarea',
  /** EQB4.3 · Una tarea que ya se mandó al grupo: el botón dice lo que hace ahora. */
  mandarDeNuevo: 'Mandar de nuevo',
  /** Borrador L63 (ux79): en la materia de un curso del instituto sin grupo con miembros. El botón, el de después de guardar y el título del diálogo. */
  imprimirOExportar: 'Imprimir o exportar',
  /** AB7: el paso de revisión se llama como lo que hace. */
  revisar: 'Revisá y aprobá',
  /** Borrador L35 · C496: una tarea ya mandada a algún grupo se edita, no se aprueba. */
  editarPreguntas: 'Editar preguntas',
  /** Borrador L35 · C499: «y 2 más» en el nombre que se arma solo para la tarea. */
  masEnElNombre: (n: number) => `y ${n} más`,
  /** Borrador L63 · La fecha del nombre automático es la de armado; sin el «del» se leía como vencimiento. */
  fechaEnElNombre: (dia: string) => `del ${dia}`,
  verComoAlumno: 'Ver como alumno',
  probar: 'Probarla yo',
  borrar: 'Borrar tarea',
  mas: 'Más',
  masAria: (titulo: string) => `Más acciones de ${titulo}`,
  confirmarBorrado: 'Sí, borrarla',
  noBorrar: 'No borrar',
  /** LS444 · Borrar una tarea: dice cuál y qué se pierde. */
  borrarDialogo: {
    titulo: (nombre: string) => `¿Borrar la tarea "${nombre}"?`,
    detalle: 'Se borra con sus preguntas. Si ya la mandaste a un grupo, ahí sigue. No se puede deshacer.',
  },
  nota: (nota: string) => `Nota ${nota}`,
  /** L1: los cuestionarios del diagnóstico, marcados y filtrables. */
  diagnostico: 'Diagnóstico',
  tipos: { etiqueta: 'Qué mostrar', todas: 'Todas', tarea: 'Tareas', diagnostico: 'Diagnósticos' },
  sinDelTipo: 'No hay ninguna de este tipo con este filtro.',
  /** EQB15.2 · `?revisar=` de una tarea que no existe o no es de la docente. */
  noEncontrada: 'No encontramos esa tarea.',
  /** LS425 · La acción del vacío del filtro: sacarlo. */
  verTodas: 'Ver todas',
} as const

/** L1: las acciones de un cuestionario del diagnóstico, en la ficha y al terminar de armarlo. */
export const ACCIONES_DE_CUESTIONARIO = {
  nombre: {
    /** Borrador L35 · C496: solo se ofrece sobre un cuestionario ya mandado. */
    revisar: 'Editar preguntas',
    verComoAlumno: 'Ver como alumno',
    hacerlo: 'Hacerlo yo',
    imprimir: 'Imprimir',
    cargar: 'Cargar resultados del impreso',
  },
  aria: {
    revisar: (titulo: string) => `Editar preguntas de ${titulo}`,
    verComoAlumno: (titulo: string) => `Ver ${titulo} como alumno`,
    hacerlo: (titulo: string) => `Hacer ${titulo} vos`,
    imprimir: (titulo: string) => `Imprimir ${titulo}`,
    cargar: (titulo: string) => `Cargar los resultados de ${titulo} desde el papel`,
  },
  menu: (titulo: string) => `Qué hacer con ${titulo}`,
  noSeAbrio: 'No se pudo abrir la tarea',
} as const

/** L1: la ruta que monta la revisión de una tarea fuera de Mis tareas. */
export const REVISAR_TAREA = {
  cargando: 'Buscando la tarea…',
  queCargamos: 'la tarea',
} as const

/** L5: cuántas preguntas y cuánto tiempo lleva una tarea. Los minutos salen de minutosEstimados (lib/diagnostico.ts). */
/** M2: en *Revisar y editar*, una consigna que no encaja con su tipo. */
/** Tanda AB · AB7: «Revisá y aprobá» en la revisión del cuestionario (lib/revisa-y-aproba.ts). */
export const REVISA_Y_APROBA = {
  titulo: 'Revisá y aprobá',
  /** Borrador L62 (ux71): junto a «Listo: guardar», tras el contador. */
  opcional: 'es opcional',
  /** Borrador L35 · C496: el título cuando la tarea ya se mandó. */
  tituloMandada: 'Editar preguntas',
  aprobar: 'Aprobar',
  aprobada: 'Aprobada',
  aprobarTitulo: 'Aprobar esta pregunta: la leíste y está bien',
  desaprobar: 'Sacarle la aprobación',
  /** LS195 · El nombre accesible empieza con el texto visible del botón («Aprobar» / «Aprobada»). */
  aprobarEtiqueta: (n: number, aprobada = false) => (aprobada ? `Aprobada: pregunta ${n}` : `Aprobar la pregunta ${n}`),
  /** LS195 · Visible: «Quitar». */
  quitarEtiqueta: (n: number) => `Quitar la pregunta ${n}`,
  /** LS195 · Visible: «Listo». */
  terminarEdicionEtiqueta: (n: number) => `Listo: terminar de editar la pregunta ${n}`,
  /** LS201 · el texto visible («Editar», «Rehacer») va al principio del nombre accesible. */
  editarEtiqueta: (n: number) => `Editar la pregunta ${n}`,
  regenerarEtiqueta: (n: number) => `Rehacer la pregunta ${n}`,
  /** EQB3.5 · Mismo verbo en las dos pantallas: «Aprobar y mandar». */
  aprobarYMandar: 'Aprobar y mandar',
  /** EQB3.5 · En una tarea ya mandada no se ofrece «mandar»: se guardan los cambios. */
  guardarCambios: 'Guardar cambios',
  /** AG · «Aprobar todas y mandar» sin haber revisado ninguna: se pide confirmación. */
  sinRevisar: {
    /** EQB2.3 · Con revisadas parciales: dice cuántas faltan. */
    parcial: (hechas: number, total: number) => `Revisaste ${hechas} de ${total}. ¿Aprobar igual ${total - hechas === 1 ? 'la que falta' : `las ${total - hechas} que faltan`}?`,
    aprobarIgual: 'Aprobar y mandar igual',
    pregunta: (n: number) => `No revisaste ninguna. ¿Aprobar ${n === 1 ? 'la pregunta' : `las ${n}`} igual?`,
    aprobar: (n: number) => (n === 1 ? 'Aprobar y mandar igual' : `Aprobar las ${n} y mandar`),
    volver: 'Volver a revisar',
  },
  /** AC2: el diálogo de mandar con una tarea sin aprobar. */
  faltaAprobar: {
    titulo: 'Antes de mandarla, revisala',
    detalle: 'Nada le llega a tu alumno sin tu OK. Revisá las preguntas y aprobalas; después la mandás.',
  },
  /** LS229c · Lo que dice el servidor si le llega a asignar algo sin aprobar (la pantalla ya lo frena antes). */
  noSeManda: 'Antes de mandarla, revisala y aprobala.',
  revisarParaMandar: 'Revisá y aprobá para mandar',
  editadas: (n: number) => (n === 1 ? '1 editada' : `${n} editadas`),
} as const

export const TIPO_INCOHERENTE = {
  aviso: 'Conviene reescribir esta pregunta',
  detalle: {
    'vf-pregunta-si-no': 'Es verdadero o falso, pero está escrita como pregunta. Conviene una afirmación que se pueda juzgar.',
    'vf-pregunta-abierta': 'Es verdadero o falso, pero pregunta algo que no se contesta con Verdadero o Falso.',
    'numerica-conceptual': 'Es numérica, pero la respuesta es un concepto o un nombre, no un número.',
    'inecuacion-como-valor': 'Pide "el valor" y la respuesta es un conjunto: conviene pedir el conjunto solución.',
    'inecuacion-formas': '',
  },
  pasarAOpcionMultiple: 'Pasar a opción múltiple',
  editar: 'Editar',
  convirtiendo: 'Armando las opciones…',
} as const

/** CL4 · Lo que se nota en una clave sin saber el tema. Una frase por regla de `REGLAS_DE_CLAVE` (lib/validar-claves.ts). Avisa, no bloquea. */
export const AVISOS_DE_CLAVE = {
  titulo: 'Conviene revisar las opciones',
  /** Borrador (L13.3) · Título en las preguntas sin opciones (corta, numérica, V/F). */
  tituloSinOpciones: 'Conviene revisar la respuesta correcta',
  editar: 'Editar',
  /** Nombre accesible del «Editar» del aviso: no se confunde con el «Editar» de la tarjeta. */
  editarEnAviso: 'Editar las opciones',
  /** Borrador (L13.3) · El mismo nombre accesible, en las preguntas sin opciones. */
  editarEnAvisoSinOpciones: 'Editar la respuesta correcta',
  /** CM6a · Cierre común de todos los avisos: no bloquean. */
  podesGuardar: 'Podés guardar igual.',
  reglas: {
    clave_fuera_de_opciones: 'La respuesta correcta no coincide con ninguna de las opciones. Elegí cuál es la correcta.',
    clave_no_unica: 'No hay una sola respuesta correcta marcada. Marcá la que corresponde.',
    opciones_duplicadas: 'Hay dos opciones iguales. Cambiá una para que cada opción diga algo distinto.',
    opciones_casi_duplicadas: 'Hay dos opciones casi iguales: un alumno no las va a poder distinguir. Cambiá una.',
    distractor_igual_a_clave: 'Una de las opciones incorrectas es igual a la correcta. Cambiala por otra.',
    ninguna_o_todas_con_otra_correcta: 'Hay una opción «ninguna» o «todas» junto a otra correcta, y las dos no pueden valer. Sacala o ajustala.',
    verdadero_falso_clave_no_booleana: 'La respuesta de este verdadero o falso no es ni verdadero ni falso. Marcá una de las dos.',
    /** Borrador (L31) */
    verdadero_falso_explicacion_contradice: 'La explicación dice lo contrario de la respuesta marcada. Revisá si es verdadero o falso.',
    /** Borrador (L31) */
    verdadero_falso_dos_afirmaciones: 'Parece que hay dos afirmaciones juntas y una puede ser verdadera y la otra no. Dejá una sola.',
    /** Borrador (L31) */
    verdadero_falso_doble_negacion: 'La afirmación tiene dos negaciones y se presta a confusión. Escribila en positivo.',
    numerica_sin_numero: 'La respuesta correcta no es un número que se pueda leer. Escribila como número.',
    numerica_tolerancia_absurda: 'La tolerancia es tan grande que aceptaría respuestas muy lejanas. Achicala.',
    explicacion_nombra_otra_opcion: 'La explicación nombra como correcta a otra opción distinta de la marcada. Revisá cuál es.',
    /** Borrador (L13.3) */
    corta_aceptadas_distintas: 'Entre las respuestas aceptadas hay dos números distintos: solo uno puede ser el correcto. Dejá el que corresponde.',
    /** Borrador (L13.3) */
    explicacion_da_otro_numero: 'La explicación llega a un número distinto de la respuesta marcada. Revisá cuál es el correcto.',
    sesgo_de_longitud: 'La correcta es mucho más larga que las otras: un alumno la puede elegir sin saber el tema. Acortala o alargá las otras.',
  },
} as const

/** N2: corregir en lote las preguntas cuyo tipo no encaja con la consigna. */
export const CORREGIR_TIPOS = {
  boton: (n: number) => (n === 1 ? 'Corregir 1 pregunta' : `Corregir ${n} preguntas`),
  /** `numeros` son las posiciones (1, 2, 3…) de las preguntas: «la 2 y la 3». */
  resumen: (n: number, numeros?: readonly number[]) => {
    const base = n === 1 ? 'Hay 1 pregunta que conviene reescribir' : `Hay ${n} preguntas que conviene reescribir`
    if (!numeros || numeros.length === 0) return `${base} para que se puedan contestar bien.`
    const lista = numeros.map((x) => `la ${x}`)
    const dicha = lista.length === 1 ? lista[0] : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`
    return `${base}: ${dicha}.`
  },
  titulo: 'Corregir las preguntas marcadas',
  /** `guarda`: en Mis tareas, Aplicar guarda la tarea; en Revisar, los cambios quedan en pantalla. */
  detalle: (guarda: boolean) =>
    `Son preguntas que conviene reescribir para que se puedan contestar bien. Mirá cada cambio y destildá los que no quieras. ${
      guarda ? 'Al tocar Aplicar se guarda la tarea.' : 'Al tocar Aplicar los cambios quedan en pantalla; guardás vos después.'
    }`,
  buscando: 'Armando las correcciones… Las que reescribe MaestrIA pueden tardar unos segundos.',
  /** EQB11.1 · Píldora de cada propuesta: el cambio mecánico y el que reescribió la IA (neutra, decisión 15). */
  pildoraRegla: 'Cambio simple',
  pildoraIa: 'Reescrita con IA · revisala',
  /** EQB11.1 · Nombre accesible de la casilla de cada propuesta. */
  casilla: (n: number, enunciado: string) => {
    const corto = enunciado.length > 80 ? `${enunciado.slice(0, 80).trimEnd()}…` : enunciado
    return `Aplicar el cambio de la pregunta ${n}: ${corto}`
  },
  /** EQB11.1 · Con la carga fallida el botón no cancela nada: cierra. */
  cerrar: 'Cerrar',
  /** EQB11b · Nombre de la X, para no repetir «Cerrar» con el botón del pie. */
  cerrarVentana: 'Cerrar ventana',
  pregunta: (n: number) => `Pregunta ${n}`,
  antes: 'Antes',
  despues: 'Después',
  noSePudo: 'Queda como está',
  aplicar: (n: number) => (n === 1 ? 'Aplicar 1 cambio' : `Aplicar ${n} cambios`),
  aplicando: (guarda: boolean) => (guarda ? 'Guardando…' : 'Aplicando…'),
  cancelar: 'Cancelar',
  /** EQB13.4 · Si ninguna se pudo corregir (la IA no respondió), el pie ofrece volver a pedirlas; mismo verbo que el aviso de carga fallida. */
  reintentar: 'Reintentar',
  sinCambios: 'No hay nada para corregir.',
  queCargamos: 'las correcciones',
  correcta: 'Correcta',
  verdadero: 'Verdadero',
  falso: 'Falso',
  aplicado: (n: number) => (n === 1 ? 'Se corrigió 1 pregunta' : `Se corrigieron ${n} preguntas`),
  aplicadoCopia: 'Ya tenía intentos: se guardó como copia y las tareas pasaron a la versión corregida. Las respuestas que ya estaban no cambian.',
  aplicadoSinGuardar: 'Quedaron en la pantalla sin guardar: tocá Guardar para que las vean tus alumnos.',
  noSeGuardo: 'No se pudo guardar',
  /** EQB11.2 · Nota de la tarjeta de Mis tareas: qué pasa y que se puede mandar igual. */
  pistaTarjeta: 'Hay preguntas que conviene reescribir para que se puedan contestar bien. Podés mandar la tarea igual, pero conviene corregirlas.',
} as const

export const TAMANO_DE_TAREA = (preguntas: number, minutos: number) =>
  `${preguntas === 1 ? '1 pregunta' : `${preguntas} preguntas`} · unos ${minutos} min`

/** L3: la barra de símbolos debajo de una respuesta escrita. */
export const TECLADO_MATEMATICO = {
  etiqueta: 'Símbolos matemáticos',
  /** LS17 · En una respuesta sin cuentas la barra queda detrás de este botón. */
  mostrar: 'Insertar símbolos matemáticos',
  vistaPrevia: 'Se ve así:',
  nombres: {
    producto: 'Por (producto)',
    potencia: 'Potencia: escribí después el exponente',
    raiz: 'Raíz: escribí adentro el radicando',
    fraccion: 'Fracción',
    parentesis: 'Paréntesis',
    pi: 'Pi',
    menos: 'Menos',
    menorIgual: 'Menor o igual',
    mayorIgual: 'Mayor o igual',
    distinto: 'Distinto',
  },
  /** Para una factorización. */
  factorizacion: {
    placeholder: 'Tu respuesta (como 2^2·3·5)',
    ayuda: 'Escribí el producto de primos: · o x entre los factores y ^ para las potencias, por ejemplo 2^2·3·5.',
  },
  editor: {
    factorizacion: 'Se responde como producto de primos (por ejemplo 2^2·3·5), no con el número',
  },
} as const

/** L2: los atajos de teclado del cuestionario, en escritorio. */
export const ATAJOS = {
  pista: '↑↓ elegir · Espacio marcar · Enter siguiente · ? atajos',
  ocultar: 'Ocultar',
  ayudaTitulo: 'Atajos de teclado',
  cerrarAyuda: 'Cerrar',
  opciones: 'Opciones',
  lista: [
    ['↑ ↓', 'Moverte entre las opciones'],
    ['Espacio', 'Elegir la opción en la que estás'],
    ['1 a 9, A a D', 'Elegir esa opción'],
    ['V, F', 'Verdadero o falso'],
    ['Enter', 'Confirmar, o pasar a la siguiente'],
    ['← →', 'Pregunta anterior o siguiente, cuando se puede'],
    ['?', 'Mostrar u ocultar esta ayuda'],
    ['Esc', 'Salir del cuestionario'],
  ] as const,
  salir: {
    titulo: '¿Salís del cuestionario?',
    /** EQC1.4 · Qué pasa con lo respondido: `detalle` cuando no queda guardado (simulacro, o el dispositivo no deja). */
    detalle: 'Se pierde lo que respondiste hasta ahora.',
    quedaGuardado: 'Lo que respondiste queda guardado en este dispositivo y podés seguir después.',
    valeLaPrimera: 'En las tareas vale tu primera respuesta.',
    sinRespuestas: 'Todavía no respondiste ninguna pregunta.',
    corrigiendo: 'Estamos corrigiendo tu respuesta.',
    confirmar: 'Salir',
    quedarme: 'Seguir respondiendo',
  },
} as const

/** AT3: los contadores de alumnos dicen lo mismo en la barra, el menú, la tarjeta y la página del grupo, e incluyen a los invitados. */
export const CONTADORES = {
  /** «1 invitado, todavía no entró»: al lado de un total que ya lo incluye. */
  invitadosSinEntrar: (n: number) => (n === 1 ? '1 invitado, todavía no entró' : `${n} invitados, todavía no entraron`),
  /** Como oración, tras «Entraron 3 alumnos.». */
  invitadosSinEntrarFrase: (n: number) => (n === 1 ? 'Hay 1 invitado que todavía no entró.' : `Hay ${n} invitados que todavía no entraron.`),
  /** «Quién falta»: la marca de quien sumaste con su nombre y no abrió su link. */
  invitadoNoEntro: 'invitado, todavía no entró',
} as const

/** L4: la pestaña Mis grupos, al lado de Mis alumnos. */
export const MIS_GRUPOS = {
  cargando: 'Buscando tus grupos…',
  /** EQB35.2 · Mientras no se conoce la modalidad. */
  cargandoSinModalidad: 'Buscando tu listado…',
  queCargamos: 'tus grupos',
  /** AG2 · La acción de la barra del docente de curso. */
  agregarCorto: '+ Grupo',
  /** AG2 · «Copiar tu link» en la cabecera de Alumnos (particular) y los pasos entre las dos listas. */
  copiarTuLink: 'Copiar link de la materia (para todos)',
  /** EQC9.3 · Con dos grupos o más: el título del menú de ese botón, y después, cuál se copió. */
  linkDeCual: '¿De cuál es el link?',
  copiadoDe: (grupo: string) => `Copiado: ${grupo}`,
  noSeCopio: 'No se pudo copiar. Probá de nuevo.',
  titulo: 'Mis cursos',
  tituloParticular: 'Tu link para alumnos',
  verAlumnos: 'Ver todos tus alumnos',
  verGrupos: 'Ver tus grupos',
  verLink: 'Ver link de la materia (para todos)',
  /** AG · búsqueda y filtro cuando hay muchos grupos. */
  busqueda: {
    buscar: 'Buscar un grupo por nombre o materia',
    materia: 'Materia',
    todasLasMaterias: 'Todas las materias',
    ningunoCoincide: 'Ningún grupo coincide',
    ningunoDetalle: 'Probá con otro nombre o cambiá la materia.',
    limpiar: 'Limpiar búsqueda',
    resultado: (n: number) => (n === 1 ? '1 grupo' : `${n} grupos`),
  },
  vacio: {
    titulo: 'Todavía no tenés grupos abiertos',
    detalle: 'Un grupo se crea solo cuando sumás un alumno o mandás una tarea desde una materia.',
    agregar: 'Agregar alumno',
  },
  /** AT3: `alumnos` ya incluye a los invitados que no entraron; `invitados` los aclara. */
  /** EQB28.2c · `codigo` null: el curso no recibe y no tiene a nadie, así que no se le da un código que dictar. */
  resumen: (codigo: string | null, alumnos: number, tareas: number, invitados = 0) =>
    `${codigo === null ? '' : `Código ${codigo} · `}${alumnos === 1 ? '1 alumno' : `${alumnos} alumnos`}${invitados > 0 ? ` (${CONTADORES.invitadosSinEntrar(invitados)})` : ''} · ${tareas === 1 ? '1 tarea mandada' : `${tareas} tareas mandadas`}`,
  armar: 'Armar diagnóstico',
  cerrar: 'Cerrar grupo',
  copiar: 'Copiar link',
  copiado: 'Copiado',
  /** AF1: al docente particular el grupo no se le presenta como un curso, sino como su link. */
  particular: {
    /** EQB23.2 (H5) · La particular no tiene grupos: lo que se busca es su link. */
    cargando: 'Buscando tu link…',
    titulo: 'Tu link para alumnos',
    /** EQB19.1b · La cabecera de la página del grupo. */
    cerrar: 'Cerrar materia',
    copiarLink: (materia: string) => `Copiar link de la materia ${materia}`,
    /** EQB1.4 · Rótulo de la tarjeta en la pantalla del link: el título de la pantalla ya dice «Tu link para alumnos». */
    rotuloTarjeta: 'Link de la materia (para todos)',
    vacio: {
      titulo: 'Todavía no tenés un link para tus alumnos',
      detalle: 'Se arma solo cuando sumás un alumno o mandás una tarea desde una materia.',
    },
    /** El particular no «cierra un grupo»: ve cuántos alumnos entraron con su link. */
    entraron: (n: number, invitados = 0, unico: string | null = null) => {
      const entraron = n === 0 ? 'Todavía no entró nadie.' : n === 1 ? 'Entró 1 alumno.' : `Entraron ${n} alumnos.`
      if (invitados === 0) return entraron
      // EQB23.1 · Con invitados, «no entró nadie» y «hay 1 que no entró» decían lo mismo dos veces.
      const faltan = invitados === 1 && unico ? `${unico} todavía no entró.` : CONTADORES.invitadosSinEntrarFrase(invitados)
      return n === 0 ? faltan : `${entraron} ${faltan}`
    },
    explicacion: (codigo: string) => `Quien entre con este link queda como alumno tuyo en esta materia. También sirve el código ${codigo}.`,
  },
  /** O17: empieza por lo que dice el botón ("Copiar link"), para que coincida con el nombre accesible. */
  copiarLink: (grupo: string) => `Copiar link del grupo ${grupo}`,
  copiarLinkCurso: (curso: string) => `Copiar link del curso ${curso}`,
  reabrir: 'Reabrir',
  borrar: 'Borrar',
  cerrados: {
    titulo: (n: number) => `Cerrados (${n})`,
    detalle: 'Sus alumnos ya no ven las tareas. La materia sigue en Materias.',
  },
  borrarDialogo: {
    titulo: (grupo: string) => `¿Borrar el grupo ${grupo}?`,
    detalle: (alumnos: number, tareas: number) =>
      `Se pierden ${alumnos === 1 ? '1 alumno' : `${alumnos} alumnos`} del grupo y ${tareas === 1 ? '1 tarea mandada' : `${tareas} tareas mandadas`}. No se puede deshacer.`,
    materia: 'La materia no se borra: si la volvés a usar, se arma un grupo nuevo.',
    cancelar: 'No borrar',
    confirmar: 'Sí, borrar el grupo',
    /** LS444 · Aviso al terminar. */
    listo: (grupo: string) => `Listo, borraste el grupo ${grupo}.`,
  },
  seguimiento: {
    armado: (fecha: string, modo: 'por_unidad' | 'integral') => `${modo === 'integral' ? 'Integral' : 'Por unidad'}, armado el ${fecha}`,
    hicieron: (preguntas: number, hicieron: number, total: number) =>
      `${preguntas === 1 ? '1 pregunta' : `${preguntas} preguntas`} · ${hicieron} de ${total} lo ${hicieron === 1 ? 'hizo' : 'hicieron'}`,
    porTema: 'Por tema',
    tema: (nombre: string, acertaron: number, rindieron: number) => `${nombre}: ${acertaron} de ${rindieron} la acertaron`,
    sinRespuestas: 'Cuando lo hagan, acá vas a ver tema por tema cuántos lo acertaron.',
    /** AD1: en qué está cada diagnóstico. */
    estado: { por_aprobar: 'Por aprobar', abierto: 'Abierto', cerrado: 'Cerrado' },
    tipo: { diagnostico: 'Diagnóstico', practica: 'Práctica' },
    cargando: 'Buscando tus diagnósticos…',
    cuestionarioSinAprobar: (preguntas: number) => `${preguntas === 1 ? '1 pregunta' : `${preguntas} preguntas`} · sin aprobar: todavía no le llegó a nadie`,
    /** AD1: el alumno intenta entregar pasado el margen. */
    cerradoParaEntregar: 'Tu profe cerró este diagnóstico, así que ya no se puede entregar.',
    cerrado: 'Cerrado: ya nadie puede empezarlo. Cuenta lo que entreguen; quien lo tenía abierto al cerrarse tiene 2 horas. Lo que quede a la mitad no aparece.',
    cerrar: {
      boton: 'Cerrar diagnóstico',
      titulo: '¿Cerrar este diagnóstico?',
      detalle: 'Nadie más va a poder empezarlo. Cuenta lo que entreguen: quien lo tiene abierto puede hacerlo hasta 2 horas después. Quien lo deje a la mitad no aparece.',
      confirmar: 'Sí, cerrarlo',
      cancelar: 'Todavía no',
      cerrando: 'Cerrando…',
      fallo: 'No se pudo cerrar. Probá de nuevo.',
    },
    /** AD1: el reporte alumno por alumno. */
    alumnos: {
      titulo: 'Por alumno',
      resumen: (rindieron: number, total: number) => `${rindieron} de ${total} ${total === 1 ? 'lo rindió' : 'lo rindieron'}`,
      aMedias: 'A medias',
      invitado: 'Sin cuenta',
      invitadoAyuda: 'Entró con su nombre, sin cuenta de Google. Cuenta igual que los demás.',
      desplegar: 'Tocá un nombre para ver tema por tema.',
      noRindieron: (n: number) => (n === 1 ? 'No lo rindió (1)' : `No lo rindieron (${n})`),
      sinAlumnos: 'Todavía no hay alumnos en el grupo.',
      sinAlumnosParticular: 'Todavía no hay alumnos.',
      temaPendiente: 'Todavía no lo rindió',
      estadoTema: { acerto: 'Acertó', fallo: 'Falló', no_respondio: 'No respondió' },
    },
  },
  /** M3: abrir la página del grupo tocando la tarjeta. */
  abrir: (grupo: string) => `${grupo}: abrir el grupo`,
  abrirCurso: (curso: string) => `${curso}: abrir el curso`,
  diagnosticoAgosto: {
    titulo: 'Diagnóstico del 10 de agosto',
    detalle: 'Qué nivelar antes de avanzar, por unidad y con los pisos de azar a la vista',
  },
} as const

/** M6: el botón de reportar y el buzón. */
export const REPORTAR = {
  /** AM6: la píldora de la primera vez y la etiqueta que se despliega después. */
  pildora: '¿Algo no anduvo? Contanos acá',
  etiqueta: 'Algo no anduvo',
  abrir: 'Reportar un problema',
  cerrar: 'Cerrar el formulario de reporte',
  sobreLaPregunta: (n: number, cuestionario?: string) =>
    cuestionario ? `Sobre la pregunta ${n} de «${cuestionario}»` : `Sobre la pregunta ${n} de este cuestionario`,
} as const

export const BUZON = {
  titulo: 'Reportes',
  detalle: 'Lo que reportan docentes y alumnos desde el botón de reportar. Se leen a mano.',
  menuNuevos: (n: number) => (n === 1 ? '1 nuevo' : `${n} nuevos`),
  filtros: { etiqueta: 'Estado', todos: 'Todos', nuevo: 'Nuevos', visto: 'Vistos', resuelto: 'Resueltos' },
  estado: { nuevo: 'Nuevo', visto: 'Visto', resuelto: 'Resuelto' },
  marcarComo: { visto: 'Marcar como visto', resuelto: 'Marcar como resuelto', nuevo: 'Volver a nuevo' },
  vacio: 'No hay reportes en este estado.',
  cargando: 'Buscando reportes…',
  queCargamos: 'los reportes',
  invitado: 'invitado',
  sinNombre: 'Sin nombre',
  rol: { DOCENTE: 'docente', ALUMNO: 'alumno' } as Record<string, string>,
  ruta: (ruta: string) => `En ${ruta}`,
  grupo: (grupo: string) => `Grupo «${grupo}»`,
  pregunta: (n: number, cuestionario: string) => `Pregunta ${n} de «${cuestionario}»`,
  preguntaSinCuestionario: (id: string) => `Pregunta ${id} (sin contexto: el reporte es de antes)`,
  laPregunta: 'La pregunta, como está guardada',
  respuestaCorrecta: 'Respuesta correcta',
  revisar: 'Revisar y editar la tarea',
  abrir: 'Ver la pregunta',
  cerrar: 'Ocultar la pregunta',
  // N1: al resolver, un mensaje opcional para quien reportó.
  mensajeEtiqueta: 'Mensaje para quien lo reportó',
  mensajeAyuda: 'Opcional. Si lo dejás vacío, el aviso dice que ya está corregido.',
  confirmarResuelto: 'Marcar como resuelto',
  cancelar: 'Cancelar',
  avisoVisto: (fecha: string) => `Lo vio el ${fecha}`,
  avisoPendiente: 'Aviso pendiente: lo va a ver la próxima vez que entre',
  avisoDelAdmin: 'Sin aviso: lo reportó un admin',
  avisoSinQuien: 'Sin aviso: la cuenta de quien lo reportó ya no existe',
  avisoSinLa030: 'Sin aviso: falta la migración 030',
  /** EQC15.2 · Para no mandarle un segundo aviso sin saberlo. */
  revisadoPorDocente: (fecha: string) => `Su docente ya lo revisó el ${fecha}.`,
  tuMensaje: 'Tu mensaje',
} as const

/** LS195 · Las tablas de /admin/ai-usage que scrollean de costado son una región con nombre y se llegan con el teclado. */
export const COSTO_DE_IA_TABLAS = {
  region: (titulo: string) => `Tabla: ${titulo}`,
} as const

/** Borrador L42 · /admin/ai-usage (C544, C545 y C552). */
export const USO_DE_IA = {
  /** Borrador L51 (C644). */
  detalle: 'Gasto de los últimos 30 días, estimado con la tarifa de cada modelo. La factura de cada proveedor puede diferir.',
  topeAlcanzado: (variable: string) => `Se alcanzó el tope de hoy: la IA no responde hasta que pasen 24 h desde el gasto. Para subirlo, cambiá ${variable}.`,
  sinCosto: (n: number) => (n === 1 ? '1 llamada sin costo medido' : `${n.toLocaleString('es-AR')} llamadas sin costo medido`),
  porFuncion: 'Por función',
  porModelo: 'Por modelo',
  funcion: 'Función',
  modelo: 'Modelo',
  /** Lo que se guarda en `ai_usage_log.endpoint`. Uno sin nombre acá se muestra con su id. */
  funciones: {
    quiz_generation: 'Generar preguntas',
    verificar_pregunta: 'Verificar preguntas',
    feedback: 'Devoluciones',
    grading: 'Corrección',
    hint: 'Pistas',
    autodidacta: 'Me preparo solo',
    program_extraction: 'Leer programas',
    program_upload: 'Subir programas',
    ayuda: 'Ayuda',
    extraccion_examen: 'Leer exámenes viejos',
    importar_banco: 'Importar preguntas al banco',
    banco_programa: 'Banco de preguntas',
  } as Record<string, string>,
} as const

/** CC3 · La región de una tabla que scrollea no puede llamarse igual que la sección que la contiene (axe `landmark-unique`). */
export const etiquetaDeTabla = COSTO_DE_IA_TABLAS.region

/** O8: pulgar arriba / abajo del docente en cada pregunta. */
export const VALORACIONES = {
  arriba: 'Está bien',
  abajo: 'Está mal',
  porQue: '¿Qué tiene?',
  motivos: {
    fuera_del_programa: 'Fuera del temario',
    mal_redactada: 'Mal redactada',
    respuesta_incorrecta: 'Respuesta incorrecta',
    muy_facil: 'Muy fácil',
    muy_dificil: 'Muy difícil',
    tipo_equivocado: 'Tipo equivocado',
  },
  guardada: 'Gracias: la próxima generación de esta materia lo tiene en cuenta.',
  guardaPrimero: 'Guardá los cambios para valorar las preguntas',
  noSeGuardo: 'No se pudo guardar la valoración.',
  // /admin/ai-usage
  titulo: 'Valoraciones de los docentes',
  detalle: 'Pulgares abajo por motivo, en toda la app. MaestrIA las tiene en cuenta en esa materia como «Evitá esto».',
  arribaTotal: (n: number) => (n === 1 ? '1 pulgar arriba' : `${n} pulgares arriba`),
} as const

/** O9: el informe del grupo para imprimir. */
export const INFORME_IMPRESO = {
  boton: 'Imprimir informe',
  imprimir: 'Imprimir',
  volver: 'Volver al grupo',
  /** EQB20.1 · Docente particular: el grupo es la materia. */
  volverParticular: 'Volver a la materia',
  /** EQB6.1 (H01) · Nombre de la región que se desplaza a los costados, para quien navega con teclado. */
  tablaDesplazable: (nombre: string) => `${nombre} (se desplaza a los costados)`,
  ayuda: 'Se imprime en A4. Para guardarlo como PDF, elegí "Guardar como PDF" en la impresora.',
  // EQB20.1: el vocabulario (curso) va solo sobre la frase, nunca sobre el nombre que puso el docente.
  titulo: (nombre: string, v: Vocabulario = vocabularioDe(null)) => `${v('Informe del grupo')} ${nombre}`,
  tituloParticular: (nombre: string) => `Informe de la materia ${nombre}`,
  fecha: (fecha: string) => `Al ${fecha}`,
  // AK3: la nota es solo de tareas; la práctica no se promedia con ellas.
  resumen: (alumnos: number, nota: string, tareas: number) =>
    `${alumnos === 1 ? '1 alumno' : `${alumnos} alumnos`} · nota de tareas ${nota} · ${tareas === 1 ? '1 tarea entregada' : `${tareas} tareas entregadas`}`,
  planilla: 'Planilla',
  temas: 'Temas flojos del grupo',
  temasParticular: 'Temas flojos de la materia',
  temasColumnas: ['Tema', 'Aciertos', 'Alumnos'],
  /** EQB34.3 · Con qué vara un tema es «flojo». */
  umbral: (porciento: number) => `Temas con menos de ${porciento} % de aciertos.`,
  sinTemas: 'Ningún tema flojo.',
  /** EQB33.2b · Sin respuestas todavía no se puede decir que no hay temas flojos. */
  sinDatosDeTemas: 'Todavía no hay respuestas para ver los temas.',
  tareas: 'Tareas',
  tareasColumnas: ['Tarea', 'La hicieron'],
  sinTareas: 'Todavía no hay tareas mandadas.',
  hicieron: (n: number, de: number) => `${n} de ${de}`,
  /** EQC10.4 · La cuenta y, al lado, quiénes llegaron después del vencimiento (la frase de la tarjeta, sin su punto). */
  conTardios: (cuenta: string, tardios: string) => `${cuenta} · ${tardios.replace(/\.$/, '')}`,
  /** EQB33.2 · La tarea que todavía no abrió: en lugar de «0 de N». */
  abreEl: (fecha: string) => `Abre el ${fecha}`,
  sinAlumnos: 'Nadie coincide con el filtro.',
  cargando: 'Armando el informe…',
  queCargamos: 'el informe',
  ordenadaPor: (columna: string, sentido: string) => `Ordenada por ${columna.toLowerCase()}, ${sentido}`,
  ascendente: 'de menor a mayor',
  descendente: 'de mayor a menor',
  columnas: {
    alumno: 'Alumno',
    resueltos: 'Resueltos',
    promedio: 'Promedio',
    mejor: 'Mejor nota',
    actividad: 'Última actividad',
    temas: 'Temas flojos',
  } as Record<string, string>,
  filtro: { nada: 'Solo los que no respondieron nada', debajo: 'Solo los que están debajo de 6', flojos: 'Solo los que tienen temas flojos' } as Record<string, string>,
  busqueda: (texto: string) => `Buscando «${texto}»`,
} as const

/** O10: la campanita de avisos del docente. */
/** P2: lo común de las dos campanitas (docente y alumno). */
export const AVISOS = {
  // Con más de 9 el globo dice "9+": el nombre lo contiene (axe, label-in-name). El número exacto lo dice `contador`.
  boton: (n: number) => (n === 0 ? 'Avisos' : n === 1 ? 'Avisos: 1 sin leer' : n > 9 ? 'Avisos: 9+ sin leer' : `Avisos: ${n} sin leer`),
  contador: (n: number) => (n === 0 ? 'No tenés avisos sin leer' : n === 1 ? '1 aviso sin leer' : `${n} avisos sin leer`),
  titulo: 'Avisos',
  cargando: 'Buscando avisos…',
  marcarTodo: 'Marcar todo como leído',
  sinLeer: 'Sin leer',
  grupos: { hoy: 'Hoy', ayer: 'Ayer', antes: 'Antes' },
  relativa: {
    recien: 'hace un momento',
    minutos: (n: number) => `hace ${n} min`,
    horas: (n: number) => `hace ${n} h`,
    ayer: 'ayer',
    dias: (n: number) => `hace ${contar(n, 'día', 'días')}`,
  },
} as const

/** P3: los avisos del alumno (con cuenta o invitado). */
export const AVISOS_ALUMNO = {
  vacio: 'No tenés avisos nuevos.',
  vacioDetalle: 'Cuando tu docente te mande una tarea o se acerque una fecha, te avisamos acá.',
  vacioAccion: { texto: 'Ver mis tareas', href: '/aulas' },
  tareaNueva: 'Tarea nueva',
  /** EQD6.2 · Llegó mientras no miraba y ya no se puede hacer. */
  tareaNuevaCerrada: 'Tarea nueva, ya cerrada',
  vencePronto: (horas: number) => (horas < 1 ? 'Vence en menos de 1 h' : `Vence en ${horas} h`),
  detalleTarea: (grupo: string, tarea: string) => `${grupo} · ${tarea}`,
  /** EQD2.1 · Sin la nota. */
  tareaCorregida: 'Tenés una corrección de tu docente',
  notaDelIntento: (nota: string) => `Ese intento quedó en ${nota}`,
  diagnosticoNuevo: 'Diagnóstico nuevo',
  diagnosticoNuevoCerrado: 'Diagnóstico nuevo, ya cerrado',
  detalleDiagnostico: (grupo: string, n: number) => `${grupo} · ${n === 1 ? '1 cuestionario' : `${n} cuestionarios`}`,
  reporteResuelto: 'Tu reporte se resolvió',
  /** EQC13.2 */
  reporteRevisado: 'Tu docente revisó tu reporte',
  detalleRevisado: 'Gracias por avisar.',
  detalleReporte: (quien: string | null, conMensaje: boolean) =>
    conMensaje ? `${quien ?? 'Tu docente'} te dejó un mensaje` : 'Ya está corregido. Gracias por avisar.',
  temaSuperado: 'Tema superado',
  detalleTema: (tema: string, porDocente: boolean) => (porDocente ? `${tema} · lo marcó tu docente` : `${tema} · pasó a "Ya lo dominás"`),
  /** BY4 · La cuenta regresiva de «Me preparo solo»: 7, 3 y 1 días antes, el día y el día después. */
  examenCerca: (dias: number, materia: string) =>
    dias === 0
      ? `${materia}: hoy es el examen`
      : dias === 1
        ? `${materia}: el examen es mañana`
        : dias < 0
          ? `¿Cómo te fue en ${materia}?`
          : `${materia}: faltan ${dias} días`,
  detalleExamenCerca: (dias: number) => (dias < 0 ? 'Contanos cómo salió y seguí con tu materia' : dias === 0 ? 'Un último repaso y listo' : 'Entrá a practicar lo que te falta'),
} as const

/** P3: la página de un reporte propio, a la que lleva "Tu reporte se resolvió". */
export const REPORTE_PROPIO = {
  titulo: 'Tu reporte',
  loQueReportaste: 'Lo que reportaste',
  cuestionario: (titulo: string) => `En «${titulo}»`,
  reportadoEl: (fecha: string) => `Lo mandaste el ${fecha}`,
  resueltoEl: (fecha: string) => `Se resolvió el ${fecha}`,
  pendiente: 'Todavía lo estamos revisando.',
  mensajeDe: (quien: string | null) => `Mensaje de ${quien ?? 'tu docente'}`,
  sinMensaje: 'Ya está corregido. Gracias por avisar: así la tarea queda mejor para todos.',
  /** EQC13.2 */
  revisadoEl: (fecha: string) => `Tu docente lo revisó el ${fecha}`,
  graciasPorAvisar: 'Gracias por avisar.',
  volver: 'Volver a mis tareas',
} as const

/** O10/P2: los avisos del docente. Título corto + una línea de detalle. */
export const AVISOS_DOCENTE = {
  vacio: 'Nada nuevo en las últimas dos semanas.',
  vacioDetalle: 'Cuando tus alumnos terminen una tarea o entren a un grupo, te avisamos acá.',
  vacioAccion: { texto: 'Ver mis grupos', href: '/teacher?seccion=alumnos&vista=grupos' },
  terminaron: (n: number) => (n === 1 ? '1 alumno terminó la tarea' : `${n} terminaron la tarea`),
  nuevos: (n: number) => (n === 1 ? '1 alumno nuevo' : `${n} alumnos nuevos`),
  nuevosDetalle: (n: number, grupo: string) => `${n === 1 ? 'Entró' : 'Entraron'} a ${grupo}`,
  reportes: (n: number) => (n === 1 ? 'Reportaron un problema' : `Reportaron ${n} problemas`),
  reportesDetalle: (grupo: string | null) => (grupo ? `En ${grupo}` : 'En una tarea tuya'),
  detalleTarea: (grupo: string, tarea: string) => `${grupo} · ${tarea}`,
} as const

/** O6: el reporte del diagnóstico del 10/08, leído contra un programa. */
export const DIAGNOSTICO_DEL_CURSO = {
  leerContra: 'Leer contra el temario de',
  mapaOriginal: 'Análisis de Sistemas (el mapa con que se armó el 10/08)',
  /** LS76b · Qué falló, para el estado de error («No pudimos cargar el reporte.»). */
  queReporte: 'el reporte',
  noSePudoCargar: 'No se pudo cargar el reporte.',
  sinDatos: 'Sin datos.',
  volverAlPanel: 'Volver al panel',
  titulo: 'Diagnóstico del 10 de agosto de 2026',
  sinNombres: 'Sin nombres: esto es para planificar el curso.',
} as const

/** LS15 · La sección «Errores para practicar» (la pestaña de Mi progreso y su vista previa): el mismo nombre en todos lados.
 *  EQD6.2: un error que pasó una sola vez también entra, así que no se dice que «se repite». */
export const ERRORES_QUE_SE_REPITEN = {
  temas: (n: number) => `${n} ${n === 1 ? 'tema' : 'temas'} con errores para practicar`,
  dialogo: (materia: string) => `Errores para practicar — ${materia}`,
  sacar: 'Sacar de errores para practicar',
  practicar: 'Practicar los temas con errores',
  practicarDetalle: 'Elegí sobre qué querés que sean las preguntas.',
  verTodos: 'Ver todos',
  ver: 'Ver',
  dialogoDetalle: 'Elegí un tema para practicar un ratito.',
  practicarLosTemas: (n: number) => `Practicar todos los temas de esta materia (${n})`,
  practicarTodo: 'Practicar todo',
  sinMotivo: 'Necesita refuerzo conceptual',
  fallas: (n: number) => contar(n, 'falla', 'fallas'),
  entrenar: 'Entrenar (3 preguntas)',
  /** LS336 · La práctica no se armó (falló el pedido): el aviso va dentro del diálogo del que se pidió. */
  noSePudoArmar: 'No pudimos armar la práctica. Probá de nuevo en un rato.',
} as const

/** BL2 · Lo que se le devuelve al cliente cuando una ruta falla: nunca el mensaje del error (puede traer el pedido). */
export const ERRORES_DE_RUTA = {
  corregir: 'No se pudo corregir la respuesta',
  revancha: 'Error al generar pregunta de revancha',
  apunte: 'Error al guardar apunte',
} as const

/** O2: "A reforzar" se cierra (3 aciertos seguidos) o lo cierra el docente. */
export const A_REFORZAR = {
  superado: 'superado',
  marcarSuperado: 'Ya lo superó',
  volverAReforzar: 'Todavía se repite',
  yaLoDominas: 'Ya lo dominás',
  yaLoDominasDetalle: (n: number) =>
    n === 1 ? '1 error que se repetía y ya superaste.' : `${n} errores que se repetían y ya superaste.`,
  superadoEl: (fecha: string) => `Superado el ${fecha}`,
} as const

/** N1: el aviso a quien reportó, cuando su reporte se resolvió. */
export const AVISO_DE_REPORTE = {
  etiqueta: 'Tu reporte',
  uno: (fecha: string, cuestionario: string | null) =>
    cuestionario
      ? `Gracias por avisarnos. Lo que reportaste el ${fecha} sobre una pregunta de «${cuestionario}» ya está corregido.`
      : `Gracias por avisarnos. Lo que reportaste el ${fecha} ya está corregido.`,
  varios: (n: number) => `Gracias por avisarnos. Ya corregimos los ${n} problemas que reportaste:`,
  /** EQC13.2 · Cuando lo cerró la docente con «Ya la revisé»: no promete que esté corregido. */
  unoRevisado: (fecha: string, cuestionario: string | null) =>
    cuestionario
      ? `Gracias por avisarnos. Tu docente ya revisó lo que reportaste el ${fecha} sobre una pregunta de «${cuestionario}».`
      : `Gracias por avisarnos. Tu docente ya revisó lo que reportaste el ${fecha}.`,
  variosRevisados: (n: number) =>
    n === 1 ? 'Gracias por avisarnos. Ya se revisó el problema que reportaste:' : `Gracias por avisarnos. Ya se revisaron los ${n} problemas que reportaste:`,
  renglon: (fecha: string, cuestionario: string | null) =>
    cuestionario ? `El del ${fecha}, sobre una pregunta de «${cuestionario}».` : `El del ${fecha}.`,
  mensaje: (quien: string | null, texto: string) =>
    quien ? `${quien} te dejó un mensaje: ${texto}` : `Te dejamos un mensaje: ${texto}`,
  entendido: 'Entendido',
} as const

/** M6: en la página del grupo, lo que reportaron sus alumnos. */
export const REPORTES_DEL_GRUPO = {
  titulo: (n: number) =>
    n === 1 ? 'Tus alumnos reportaron 1 problema en las tareas de este grupo' : `Tus alumnos reportaron ${n} problemas en las tareas de este grupo`,
  /** EQB19.1 · La particular no tiene grupos. */
  tituloParticular: (n: number) =>
    n === 1 ? 'Tus alumnos reportaron 1 problema en las tareas de esta materia' : `Tus alumnos reportaron ${n} problemas en las tareas de esta materia`,
  pregunta: (n: number, cuestionario: string) => `Pregunta ${n} de «${cuestionario}»`,
  revisar: 'Revisar y editar',
  /** EQC13.2 */
  yaLaRevise: 'Ya la revisé',
  reintentar: 'Reintentar',
  noSePudo: 'No pudimos marcarlo. Probá de nuevo.',
  yaNoEsta: 'Ese reporte ya no está.',
  revisado: 'Listo, lo marcaste como revisado.',
  sinPendientes: 'No quedan reportes para revisar.',
} as const

/** M3: la página de un grupo (`/teacher/grupos/[id]`). */
export const PAGINA_DEL_GRUPO = {
  /** AG · El menú de lo que se usa poco: informe, regenerar el código y cerrar el grupo. */
  mas: 'Más acciones del grupo',
  /** EQB19.1b · La cabecera de la particular, que no tiene grupos. */
  masParticular: 'Más acciones de la materia',
  /** EQB35.2 · Mientras no se conoce la modalidad: ni «grupo», ni «curso», ni «materia». */
  sinModalidad: {
    mas: 'Más acciones',
    cargando: 'Buscando el seguimiento…',
    queCargamos: 'el seguimiento',
    pestanas: 'Secciones',
  },
  cargandoParticular: 'Buscando el seguimiento de tus alumnos…',
  queCargamosParticular: 'el seguimiento de tus alumnos',
  cerradoParticular: 'Materia cerrada: tus alumnos ya no ven las tareas.',
  reabrirParticular: 'Reabrir materia',
  nuevoParticular: 'Listo. Copiá el link y mandáselo a tus alumnos.',
  cargando: 'Buscando el seguimiento del grupo…',
  queCargamos: 'el seguimiento del grupo',
  cerrado: 'Grupo cerrado: sus alumnos ya no ven las tareas.',
  alumnos: (n: number) => (n === 1 ? '1 alumno' : `${n} alumnos`),
  alumnosSinDato: '… alumnos',
  /** EQB33.3 · Las pestañas mientras carga, sin la cantidad. */
  pestanasSinDato: { alumnos: 'Alumnos', tareas: 'Tareas', temas: 'Temas', diagnosticos: 'Diagnósticos', practica: 'Práctica' },
  codigo: (codigo: string) => `Código ${codigo}`,
  mandarTarea: 'Mandar tarea',
  reabrir: 'Reabrir grupo',
  regenerarCodigo: 'Regenerar código',
  regenerarDialogo: {
    titulo: '¿Cambiás el código del grupo?',
    tituloParticular: '¿Cambiás el código de la materia?',
    detalleParticular: 'El código y el link de ahora dejan de servir. Los alumnos que ya entraron siguen con vos.',
    detalle: 'El código y el link de ahora dejan de servir. Los alumnos que ya entraron siguen en el grupo.',
    cancelar: 'No cambiar',
    confirmar: 'Sí, cambiar el código',
  },
  codigoNuevo: 'Listo: el código cambió.',
  nuevo: 'Grupo creado. Copiá el link y mandáselo a tus alumnos.',
  pestanas: {
    etiqueta: 'Secciones del grupo',
    etiquetaParticular: 'Secciones de la materia',
    alumnos: (n: number) => `Alumnos (${n})`,
    tareas: (n: number) => `Tareas (${n})`,
    temas: (n: number) => `Temas (${n})`,
    diagnosticos: (n: number) => `Diagnósticos (${n})`,
    /** AQ2 · Los temas que el grupo puede practicar; sin cantidad: lo que importa está adentro. */
    practica: () => 'Práctica',
  },
  resumen: {
    /** AR0 · Nombre de la fila de números que se desplaza a 390 px. */
    regionAria: 'Resumen del grupo, se desplaza hacia los costados',
    regionAriaParticular: 'Resumen de la materia, se desplaza hacia los costados',
    alumnos: 'alumnos',
    promedio: 'nota de tareas del grupo',
    /** EQB17.3 · Decisión 20: la docente particular. */
    promedioParticular: 'nota de tareas de la materia',
    resueltos: 'tareas entregadas',
    practica: 'ejercicios de práctica',
    sinActividad: 'sin actividad',
  },
  planilla: {
    titulo: 'Seguimiento por alumno',
    /** AG2 · De la planilla del grupo a la ficha del alumno. */
    /** El nombre accesible empieza con el texto visible («Ver ficha»): WCAG 2.5.3. */
    verFicha: (nombre: string) => `Ver ficha de ${nombre}`,
    verFichaCorto: 'Ver ficha',
    deAlumno: (nombre: string) => `de ${nombre}`,
    vacio: {
      titulo: 'Todavía no entró ningún alumno',
      detalle: (codigo: string) =>
        `Acá vas a ver cómo le va a cada uno: cuántas tareas resolvió y qué nota sacó. Para que entren, compartí el link o el código ${codigo}.`,
      /** EQB28.2 · Sin pedirle que comparta un link que no recibe. */
      detalleSinLink: 'Acá vas a ver cómo le va a cada uno: cuántas tareas resolvió y qué nota sacó.',
      copiar: 'Copiar el link',
      copiado: 'Link copiado',
      /** AG4 · Con el grupo cerrado no se ofrece copiar el link: nadie puede entrar. */
      cerrado: 'El grupo está cerrado, así que nadie puede entrar con el link. Abrilo para que se sumen alumnos.',
      /** EQB19.1 · La particular no tiene grupos. */
      cerradoParticular: 'La materia está cerrada, así que nadie puede entrar con el link. Abrila para que se sumen alumnos.',
    },
    alumno: 'Alumno',
    resueltos: 'Tareas hechas',
    promedio: 'Promedio de tareas (de 10)',
    /** El detalle de la columna (title del encabezado y pie). */
    promedioDetalle: 'De cada tarea cuenta el mejor intento.',
    mejor: 'Mejor tarea (de 10)',
    practica: 'Práctica',
    ejercicios: (n: number) => (n === 1 ? '1 ejercicio' : `${n} ejercicios`),
    sinTareas: 'Sin tareas hechas todavía',
    temasFlojos: 'Temas flojos',
    ultimaActividad: 'Última actividad',
    sinVerificar: 'Entró con su nombre',
    verificada: 'Cuenta verificada',
    quitar: (nombre: string) => `Quitar a ${nombre}`,
    descargar: 'Descargar notas',
    descargadas: 'Notas descargadas: el archivo se abre en Excel o Google Sheets.',
    // O7: traer alumnos de otro grupo, eligiendo.
    traer: {
      boton: 'Traer alumnos de otro grupo',
      titulo: (grupo: string) => `Traer alumnos a ${grupo}`,
      detalle: 'Elegí de qué grupo y a quiénes. Siguen estando en su grupo: se suman a este.',
      deQueGrupo: 'De qué grupo',
      elegirGrupo: 'Elegí un grupo',
      buscando: 'Buscando los alumnos…',
      todos: 'Todos',
      ninguno: 'Ninguno',
      yaEsta: 'ya está en este grupo',
      invitado: 'sin cuenta',
      vacio: 'Ese grupo no tiene alumnos para traer.',
      confirmar: (n: number, grupo: string) =>
        n === 1 ? `Traer 1 alumno a ${grupo}` : `Traer ${n} alumnos a ${grupo}`,
      cancelar: 'Cancelar',
      trayendo: 'Trayendo…',
      /** EQB19.1 · La particular trae de otra materia. */
      botonParticular: 'Traer alumnos de otra materia',
      detalleParticular: 'Elegí de qué materia y a quiénes. Siguen estando donde estaban: se suman a esta.',
      deQueGrupoParticular: 'De qué materia',
      elegirGrupoParticular: 'Elegí una materia',
      yaEstaParticular: 'ya está en esta materia',
      vacioParticular: 'Esa materia no tiene alumnos para traer.',
    },
    copiados: (n: number) => (n === 1 ? '1 alumno ahora también está en este grupo.' : `${n} alumnos ahora también están en este grupo.`),
    copiadosParticular: (n: number) => (n === 1 ? '1 alumno ahora también está en esta materia.' : `${n} alumnos ahora también están en esta materia.`),
    pie: 'La nota de tareas promedia el mejor intento de cada una; la práctica no tiene nota. Tocá el nombre para ver todo lo que hizo. «Entró con su nombre» quiere decir que entró sin cuenta.',
    /** EQB34.1 y EQB35.2 · Particular: las sueltas no tienen columna en pantalla ni en la hoja. Va en la hoja impresa, que puede llegar a la familia: no le habla a la docente. */
    sueltas: 'Las tareas enviadas a un solo alumno se cuentan en «Tareas hechas».',
    sueltasEnPantalla: 'Las tareas que mandaste a alumnos sueltos se cuentan en Tareas hechas y se ven en la ficha de cada alumno: tocá ese número. «Descargar notas» trae una columna por cada una.',
    verCuales: (n: number, nombre: string) => `${n}: ver en la ficha cuáles hizo ${nombre}`,
    columnas: ['Alumno', 'Entró con cuenta', 'Tareas hechas', 'Promedio de tareas', 'Mejor tarea', 'Tareas aprobadas', 'Ejercicios de práctica', 'Última actividad', 'Temas flojos'],
    // M4: ordenar, buscar y filtrar.
    buscar: 'Buscar por nombre',
    filtros: {
      etiqueta: 'Mostrar',
      todos: (n: number) => `Todos (${n})`,
      nada: (n: number) => `No respondieron nada (${n})`,
      debajo: (nota: number, n: number) => `Debajo de ${nota} (${n})`,
      flojos: (n: number) => `Con temas flojos (${n})`,
    },
    ordenarPor: (columna: string) => `${columna}: ordenar`,
    acciones: 'Acciones',
    ningunoCoincide: 'Nadie coincide con la búsqueda o el filtro.',
    mostrando: (n: number, total: number) => (n === total ? '' : `Mostrando ${n} de ${total}.`),
    si: 'Sí',
    no: 'No',
  },
  tareas: {
    /** EQB1.2 · Docente particular: sus tareas se llaman por el alumno o la materia, no por un grupo que no tiene. */
    particular: {
      titulo: 'Lo que le mandaste a tus alumnos',
      vacioDetalle: 'Acá ves cada tarea que mandás, cuántos la hicieron y quién falta. Elegí una de las que armaste y mandala.',
      quitar: 'Quitar la tarea',
      duplicar: 'Duplicar para otro alumno',
      quitarTitulo: (tarea: string) => `¿Quitás «${tarea}»?`,
      quitarDetalle: 'Tus alumnos dejan de verla y se pierde su seguimiento.',
      noSePudoCerrarAntesDeAbrir: 'Esta tarea todavía no abrió, así que no se puede cerrar. Si no la querés, quitala.',
    },
    titulo: 'Lo que le mandaste al grupo',
    vacio: {
      titulo: 'Todavía no le mandaste ninguna tarea',
      detalle: 'Acá ves cada tarea que mandás al grupo, cuántos la hicieron y quién falta. Elegí una de las que armaste y mandala.',
      mandar: 'Mandar tarea',
      cerrado: 'El grupo está cerrado: abrilo para mandar tareas.',
    },
    pendientes: (n: number) => (n === 1 ? '1 pendiente' : `${n} pendientes`),
    promedio: (nota: string) => `Promedio (mejor intento): ${nota}`,
    desde: (fecha: string) => `Desde: ${fecha}`,
    hasta: (fecha: string) => `Hasta: ${fecha}`,
    intentos: (maximo: number | null, hechos: number) =>
      `Intentos: ${maximo ?? 'sin límite'} · ${hechos} ${hechos === 1 ? 'hecho' : 'hechos'}`,
    quitar: 'Quitar del grupo',
    // AF1: cuántos la entregaron de cuántos, y quién falta.
    entregaronDe: (n: number, total: number) => (total === 1 ? `Entregó ${n} de 1` : `Entregaron ${n} de ${total}`),
    quienFalta: (n: number) => `Quién falta (${n})`,
    /** CE5 · Los primeros nombres, sin desplegar: «Faltan: Ana, Bruno, Carla y 2 más». */
    faltanNombres: (nombres: string[], mas: number) => {
      const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : (nombres[0] ?? '')
      return mas > 0 ? `Faltan: ${nombres.join(', ')} y ${mas} más` : `Faltan: ${lista}`
    },
    nadieFalta: 'Todos la entregaron.',
    /** EQC8.2 · Quien llegó al grupo con la tarea ya vencida: se lo muestra aparte y no cuenta como que falta. */
    entroDespues: 'Entró después del vencimiento',
    /** A quien se sumó por nombre y todavía no entró; con alguno de ellos, el resumen habla de «sumarse». */
    sumadoDespues: 'Sumado después del vencimiento',
    entraronDespues: (n: number, conSumados = false) =>
      `${conSumados ? (n === 1 ? 'Se sumó' : 'Se sumaron') : n === 1 ? 'Entró' : 'Entraron'} después del vencimiento (${n})`,
    cuantosEntraronDespues: (n: number, conSumados = false) =>
      `${n} ${conSumados ? (n === 1 ? 'se sumó' : 'se sumaron') : n === 1 ? 'entró' : 'entraron'} después del vencimiento.`,
    buscandoQuienFalta: 'Buscando quién falta…',
    /** AO7 · Una línea para toda la lista: el botón de cada alumno se explica solo. */
    avisoWhatsApp: (n: number) => `Quién falta (${n}). Tocá «Recordarle a todos» o a uno solo. Se abre WhatsApp con el mensaje armado.`,
    copiarAria: (nombre: string) => `Copiar el mensaje para ${nombre}`,
    noSePudoQuienFalta: 'No se pudo ver quién falta. Probá de nuevo.',
    sinCuenta: 'Entró con su nombre',
    // AF1: cerrar y reabrir UNA tarea. Cerrar pone la fecha límite en este momento.
    cerrada: 'Cerrada',
    cerrar: 'Cerrar tarea',
    reabrir: 'Reabrir',
    deshacer: 'Deshacer',
    cerroAviso: (tarea: string) => `Cerraste «${tarea}»: nadie más puede entregarla.`,
    reabrioAviso: (tarea: string) => `Reabriste «${tarea}»: quedó sin fecha límite.`,
    deshizoAviso: (tarea: string) => `Listo: «${tarea}» quedó como estaba.`,
    noSePudoCerrar: 'No se pudo cambiar la tarea. Probá de nuevo.',
    noSePudoQuitar: 'No se pudo quitar la tarea. Probá de nuevo.',
    quitarDialogo: {
      titulo: (tarea: string) => `¿Quitás «${tarea}» del grupo?`,
      detalle: 'Los alumnos dejan de verla y se pierde su seguimiento.',
      cancelar: 'No quitar',
      confirmar: 'Sí, quitarla',
      quitando: 'Quitando…',
    },
    noSePudoCerrarAntesDeAbrir: 'Esta tarea todavía no abrió, así que no se puede cerrar. Si no la querés, quitala del grupo.',
    seCierraDesdeDiagnosticos: 'Se cierra en Diagnósticos y prácticas.',
    cerrarDialogo: {
      titulo: (tarea: string) => `¿Cerrás «${tarea}»?`,
      detalle: 'Los alumnos que no la entregaron ya no pueden hacerlo. Lo que ya hicieron queda. Podés reabrirla cuando quieras.',
      cancelar: 'No cerrar',
      confirmar: 'Sí, cerrar la tarea',
      cerrando: 'Cerrando…',
    },
    /** CL3 · «Las que más erraron»: las preguntas que más erró el grupo en el primer intento, sin nombres. */
    masErradas: {
      titulo: 'Las que más erraron',
      cuantos: (erraron: number, de: number) => `La erraron ${erraron} de ${de} en el primer intento`,
      correcta: (texto: string) => `Correcta: ${texto}`,
      tema: (tema: string) => `Tema: ${tema}`,
      /** CN3 · Qué incorrecta eligieron más entre quienes la erraron (sin nombres). */
      masElegida: (texto: string, veces: number, erraron: number) => `Eligieron «${texto}»: ${veces} de las ${erraron} que se equivocaron`,
      vacio: 'Acá van a aparecer las preguntas que más erró el grupo cuando 2 o más alumnos hayan hecho la tarea.',
      vacioParticular: 'Acá van a aparecer las preguntas que más erraron tus alumnos cuando 2 o más hayan hecho la tarea.',
      /** Borrador L63 (ux73): con una sola entrega, en lugar de «cuando 2 o más…». */
      verLoDeUno: (nombre: string) => `Ver lo que erró ${nombre}`,
      error: 'No pudimos ver las preguntas que más erraron. Probá de nuevo en un rato.',
      probarDeNuevo: 'Probar de nuevo',
      /** CM3 · Lleva a Armar con esas preguntas cargadas; no se genera ni se manda nada. */
      armarRepaso: (n: number) => `Armar un repaso con estas (${n})`,
      /** CM6a · Línea de ayuda sobre el botón. */
      armarRepasoAyuda: 'Abre Armar con estas mismas preguntas para que las edites antes de mandarlas.',
      /** CM6a · El aviso del Banco en Armar cuando las preguntas vienen de este repaso. */
      cargadas: (n: number) => n === 1 ? 'Cargamos la pregunta que más erró el grupo.' : `Cargamos las ${n} preguntas que más erró el grupo.`,
      cargadasParticular: (n: number) => n === 1 ? 'Cargamos la pregunta que más erraron tus alumnos.' : `Cargamos las ${n} preguntas que más erraron tus alumnos.`,
      /** CM6a · Con 5 o más preguntas cargadas no falta ninguna: se puede sumar más. */
      puedenSumarMas: 'Podés sumar más del Banco antes de generar.',
      /** CO6b · Repaso de un alumno: nombra al alumno, no al grupo. */
      /** Borrador (L14). */
      cargadasDelAlumno: (n: number, nombre: string) => n === 1 ? `Cargamos la pregunta que erró ${nombre}.` : `Cargamos las ${contar(n, 'pregunta', 'preguntas')} que erró ${nombre}.`,
      /** CQ5 · (D7) Al tocar la pregunta, la docente dueña ve quiénes la erraron. Arriba sigue el número, sin nombres. */
      verQuienes: 'Ver quiénes la erraron',
      ocultarQuienes: 'Ocultar quiénes la erraron',
      buscandoQuienes: 'Buscando…',
      errorQuienes: 'No pudimos ver quiénes la erraron. Probá de nuevo.',
      quienesEtiqueta: (n: number) => (n === 1 ? 'La erró 1 persona:' : `La erraron ${n} personas:`),
      /** CQ6 · (D8) Con 1 a 4 en el repaso no falta nada: se puede mandar así, sin que la IA complete. */
      cargadasPocas: (n: number) => n === 1 ? 'Cargamos la pregunta que más erró el grupo. Se puede mandar así.' : `Cargamos las ${n} preguntas que más erró el grupo. Se pueden mandar así.`,
      /** Borrador (L14). */
      cargadasPocasDelAlumno: (n: number, nombre: string) => n === 1 ? `Cargamos la pregunta que erró ${nombre}. Se puede mandar así.` : `Cargamos las ${contar(n, 'pregunta', 'preguntas')} que erró ${nombre}. Se pueden mandar así.`,
      cargadasPocasParticular: (n: number) => n === 1 ? 'Cargamos la pregunta que más erraron tus alumnos. Se puede mandar así.' : `Cargamos las ${n} preguntas que más erraron tus alumnos. Se pueden mandar así.`,
      puedenSumarMasPocas: 'Si querés más, sumá del Banco o subí la cantidad para que MaestrIA arme las que falten.',
      /** Borrador L66 · Lo mismo con el tope de tareas: la IA no completa. */
      puedenSumarMasPocasConTope: 'Si querés más, sumá del Banco.',
      /** CQ7b · (P2-3) El diálogo de cantidad del repaso: con lo que llegó no se usa IA; con más, arma solo la diferencia. */
      dialogoSoloCargadas: 'Son las preguntas que ya cargamos: no se usa IA.',
      dialogoArmaMas: (mas: number, cargadas: number) => (cargadas === 1 ? `MaestrIA arma ${mas} más y se mantiene la pregunta cargada.` : `MaestrIA arma ${mas} más y se mantienen las ${cargadas} cargadas.`),
      /** Borrador L66 · Con el tope de tareas la IA no arma las de más. `n`: las cargadas. */
      dialogoSinIA: (n: number) => (n === 1 ? 'Por ahora MaestrIA no arma preguntas nuevas: con 1 pregunta se usa la cargada, sin IA.' : `Por ahora MaestrIA no arma preguntas nuevas: con ${n} preguntas se usan las cargadas, sin IA.`),
      revisarCargadas: (n: number) => (n === 1 ? 'Revisar la pregunta' : `Revisar las ${n} preguntas`),
      /** CR3 · Cómo respondió el grupo cada opción: conteos, sin nombres. */
      verComoRespondieron: 'Ver cómo respondieron',
      ocultarComoRespondieron: 'Ocultar cómo respondieron',
      comoRespondieronDe: (n: number) => `Ver cómo respondieron la pregunta ${n}`,
      ocultarComoRespondieronDe: (n: number) => `Ocultar cómo respondieron la pregunta ${n}`,
      comoRespondieronTitulo: 'Cómo respondió el grupo',
      comoRespondieronTituloParticular: 'Cómo respondieron tus alumnos',
      deCuantos: (veces: number, de: number) => `${veces} de ${contar(de, 'alumno', 'alumnos')}`,
      /** CR6a · Aclara el total de las barras: los alumnos que respondieron. */
      comoRespondieronNota: (de: number) => `Qué marcó cada alumno, de los ${de} que respondieron`,
      correctaOpcion: 'Correcta',
      /** EQB33.2 · Sin respuesta única (larga, corta) no se dice «Correcta»: va el criterio. */
      seCorrigeCon: (criterios: string) => `Se corrige con: ${criterios}`,
      seAcepta: (respuestas: string) => `Se acepta: ${respuestas}`,
      sinLeer: (n: number) => `Sin dato de lo que marcó: ${n}`,
    },
    // M4: la planilla de una tarea puntual.
    verQuienes: 'Ver quién la hizo',
    /** EQB9.3 · La tarea que todavía no abrió: una píldora neutra con la fecha, no el aviso de «Entregaron 0 de N». */
    programadaAbre: (fecha: string) => `Abre el ${fecha}`,
    ocultarQuienes: 'Ocultar',
    /** AO7 · La pastilla de la tarjeta cuando alguien está rindiendo. */
    rindiendoAhora: (n: number) => `${n} rindiendo ahora`,
    /** AO7 · Tareas cerradas o vencidas: no se recuerda lo que ya no se puede hacer. */
    seCerroEl: (fecha: string) => `Se cerró el ${fecha}. Reabrila si querés que la hagan.`,
    planilla: {
      titulo: (tarea: string) => `Quién hizo «${tarea}»`,
      /** EQB24.1 · Con un solo destinatario sin entregas se lo nombra (nombre de pila). */
      unoNoLaHizo: (nombre: string) => `${nombre} todavía no la hizo.`,
      /** EQB17.4 · El nombre de la tabla que se desplaza: distinto del de la región de la planilla (axe: landmark-unique). */
      tabla: (tarea: string) => `Tabla de «${tarea}»`,
      /** EQB14.1 · La tarea programada: en lugar de «Quién falta» y «Recordarle». */
      programadaSinAbrir: (fecha: string) => `Abre el ${fecha}. Desde ese día vas a ver acá quién la hizo.`,
      cargando: 'Buscando quién la hizo…',
      queCargamos: 'quién hizo la tarea',
      vacio: 'Todavía no hay alumnos en el grupo.',
      /** EQB1.2 · Hay invitados que faltan pero ninguno entró: no se dice «no hay alumnos». */
      vacioSinEntrar: 'Todavía no entró nadie con su link. Cuando entren, los vas a ver acá.',
      /** EQB1.2 · Docente particular: sin «grupo». */
      vacioParticular: 'Todavía no hay alumnos.',
      alumno: 'Alumno',
      /** EQB6.3 · H06: salta la lista de alumnos (3 paradas de Tab por fila) hasta lo que sigue. */
      saltarLaLista: 'Saltar la lista',
      /** CE5 · El nombre de quien entregó lleva a sus respuestas en esta tarea. */
      verRespuestasDe: (nombre: string) => `Ver las respuestas de ${nombre}`,
      /** CI4 · El menú «…» de cada fila: ir a lo del alumno sin salir a buscarlo. */
      masAcciones: (nombre: string) => `Más acciones para ${nombre}`,
      accionesDeFila: {
        respuestas: 'Ver sus respuestas',
        ficha: 'Ver su ficha',
        armar: 'Armarle una tarea',
      },
      intentos: 'Intentos',
      nota: 'Mejor nota (de 10)',
      ultima: 'Última vez',
      /** EQB2.2b · El orden en celular (donde no hay encabezado): un selector. */
      ordenarPor: 'Ordenar por',
      /** EQB9.2 · Encabezado (solo para lectores) de la última columna: los botones de cada fila. */
      accionesColumna: 'Acciones',
      ordenOpcion: (columna: string, dir: 'asc' | 'desc') => `${columna} · ${dir === 'asc' ? 'ascendente' : 'descendente'}`,
      descargar: 'Descargar',
      filtros: {
        todos: (n: number) => `Todos (${n})`,
        nada: (n: number) => `No la hicieron (${n})`,
        debajo: (nota: number, n: number) => `Debajo de ${nota} (${n})`,
        /** EQB3.2 · Quien ya está adentro y no entregó, y quien ni abrió la tarea. */
        empezaron: (n: number) => `Empezaron (${n})`,
        sinEmpezar: (n: number) => `Sin empezar (${n})`,
      },
      /** EQB3.2 · El estado de cada alumno: «Hecha», «Empezó (3 de 5)» o «Sin empezar». */
      estado: {
        columna: 'Estado',
        hecha: 'Hecha',
        empezo: (respondidas: number | null, total: number | null) => (respondidas !== null && total !== null ? `Empezó (${respondidas} de ${total})` : 'Empezó'),
        sinEmpezar: 'Sin empezar',
        /** EQD6.1 · En una tarea cerrada. */
        noEntrego: 'No entregó',
        noEntregoEmpezada: 'No entregó · la empezó',
        /** Sin «En vivo» no se sabe si empezó: quien no entregó dice «—». */
        noSeSabe: '—',
      },
      /** EQD6.1 · El resumen de arriba en una tarea cerrada. */
      resumenCerrada: {
        titulo: 'Cómo terminó la tarea',
        corregir: (n: number) => (n === 1 ? 'Corregirla' : 'Corregirlas'),
        erradas: (n: number) => (n === 1 ? '1 pregunta la erró la mitad o más' : `${n} preguntas las erró la mitad o más`),
        repaso: 'Armar un repaso',
      },
      /** EQB31.2 · «Quién falta» y la cabecera cuentan a los invitados que no entraron; la tabla y sus filtros, no. */
      invitadosFueraDeLaTabla: (n: number) =>
        n === 1 ? 'La tabla no lista a 1 invitado que todavía no entró.' : `La tabla no lista a los ${n} invitados que todavía no entraron.`,
      /** EQB3.2 · Sobre la tabla: «Quién falta (14): 5 empezaron y 9 no la abrieron». */
      faltanResumen: (total: number, empezaron: number, sinAbrir: number, sinEntrar = 0) => {
        const partes = [
          empezaron > 0 ? `${empezaron} ${empezaron === 1 ? 'empezó' : 'empezaron'}` : null,
          sinAbrir > 0 ? `${sinAbrir} ${sinAbrir === 1 ? 'no la abrió' : 'no la abrieron'}` : null,
          // EQB39.2 · Aparte: no tienen fila en la tabla, y por eso «No la hicieron» cuenta menos que «Quién falta».
          sinEntrar > 0 ? `${sinEntrar} ${sinEntrar === 1 ? 'todavía no entró' : 'todavía no entraron'}` : null,
        ].filter((p): p is string => p !== null)
        const ultima = partes.pop() ?? ''
        const detalle = partes.length > 0 ? `${partes.join(', ')} y ${ultima}` : ultima
        return `Quién falta (${total})${detalle ? `: ${detalle}` : ''}.`
      },
      columnas: ['Alumno', 'Intentos', 'Mejor nota', 'Promedio', 'Última vez', 'Estado'],
    },
    /** AO1 · Seguimiento en vivo de lo que rinde cada alumno. */
    enVivo: {
      titulo: 'En vivo',
      bajada: 'Se actualiza solo cada 10 segundos. Tocá un número para ver la pregunta y lo que respondió.',
      cargando: 'Mirando…',
      /** LS13 · Se llegó con `?tarea=` desde «Ver en vivo»: se busca al alumno que está rindiendo. */
      buscandoAlumno: 'Buscando al alumno que está rindiendo…',
      noActualiza: 'No pudimos actualizar. Lo seguimos intentando.',
      /** LS481 · Lo que se anuncia (una vez, polite) cuando el refresco trae algo nuevo: quién empezó o terminó. Nunca «actualizado hace N s». */
      anuncio: {
        /** LS487 · Un alumno sin nombre cargado: el anuncio dice esto en vez de « terminó.». */
        sinNombre: 'Un alumno',
        empezo: (nombres: readonly string[]) => (nombres.length === 1 ? `${nombres[0]} empezó.` : `${nombres.length} alumnos empezaron.`),
        termino: (nombres: readonly string[]) => (nombres.length === 1 ? `${nombres[0]} terminó.` : `${nombres.length} alumnos terminaron.`),
      },
      nadie: 'Ahora no hay nadie rindiendo. Cuando alguien empiece, lo vas a ver acá sin recargar.',
      /** AO7 · Su último latido es viejo: ya no cuenta como rindiendo. */
      dejoDeResponder: (min: number) => `Dejó de responder hace ${min} min`,
      /** AO7 · Filas largas: el resumen va arriba de los números. */
      resumenFila: (respondidas: number, total: number, correctas: number, incorrectas: number) =>
        `${respondidas} de ${total} ${total === 1 ? 'respondida' : 'respondidas'}${correctas + incorrectas > 0 ? ` · ${correctas} ✓ ${incorrectas} ✗` : ''}`,
      correctaEs: 'La correcta',
      resumen: (n: number) => (n === 1 ? '1 alumno rindiendo ahora' : `${n} alumnos rindiendo ahora`),
      /** EQB2.2 · El botón que pliega «En vivo» en celular. */
      plegado: (n: number) => `En vivo (${n} rindiendo)`,
      /** La fila de un alumno: «1 2 3 …». */
      filaDe: (nombre: string) => `Preguntas de ${nombre}`,
      estado: { rindiendo: 'Rindiendo', aMedias: 'Dejó a medias', termino: 'Terminó', dejoDeResponder: 'Sin novedades' },
      respuesta: { verdadero: 'Verdadero', falso: 'Falso', vacio: '—' },
      intento: (n: number) => `Intento ${n}`,
      abierta: (numero: number, total: number, hace: string) => `Tiene abierta la pregunta ${numero} de ${total}, ${hace}`,
      sinAbierta: 'Respondió y está por pasar a la siguiente',
      sinLatido: 'Todavía no sabemos qué pregunta tiene abierta',
      ultima: (hace: string) => `Última actividad ${hace}`,
      /** El número de la fila, para quien usa lector de pantalla. */
      casilla: {
        sinResponder: (n: number) => `Pregunta ${n}: sin responder`,
        abierta: (n: number) => `Pregunta ${n}: la tiene abierta`,
        respondida: (n: number) => `Pregunta ${n}: respondida`,
        correcta: (n: number) => `Pregunta ${n}: respondida, correcta`,
        incorrecta: (n: number) => `Pregunta ${n}: respondida, incorrecta`,
      },
      detalle: {
        titulo: (n: number, total: number) => `Pregunta ${n} de ${total}`,
        respondio: 'Respondió',
        sinResponder: 'Todavía no respondió esta pregunta.',
        correcta: 'Correcta',
        incorrecta: 'Incorrecta',
        sinCorreccion: 'Respondida (sin corrección automática)',
        cerrar: 'Cerrar la pregunta',
      },
      hace: (segundos: number) =>
        segundos < 10
          ? 'hace un momento'
          : segundos < 60
            ? `hace ${segundos} s`
            : segundos < 3600
              ? `hace ${Math.floor(segundos / 60)} min`
              : `hace ${Math.floor(segundos / 3600)} h`,
    },
  },
  temas: {
    titulo: 'Cómo le fue al grupo por tema',
    tituloParticular: 'Cómo les fue a tus alumnos por tema',
    vacio: {
      titulo: 'Todavía no hay temas para mostrar',
      detalle: 'Acá ves en qué temas le va peor al grupo, para volver sobre ellos en clase. Aparecen los temas con al menos 3 respuestas del grupo: mandá una tarea para empezar.',
      detalleParticular: 'Acá ves en qué temas les va peor a tus alumnos, para volver sobre ellos en clase. Aparecen los temas con al menos 3 respuestas: mandá una tarea para empezar.',
      mandar: 'Mandar tarea',
      cerrado: 'El grupo está cerrado: abrilo para mandar tareas y ver cómo le va por tema.',
      cerradoParticular: 'La materia está cerrada: abrila para mandar tareas y ver cómo les va por tema.',
    },
    detalle: (bien: number, total: number, alumnos: number) =>
      `${bien} de ${total} · ${alumnos === 1 ? '1 alumno' : `${alumnos} alumnos`}`,
    pie: `De peor a mejor. Por debajo del ${Math.round(UMBRAL_TEMA_FLOJO_DEL_GRUPO * 100)} % conviene volver sobre el tema en clase.`,
  },
  diagnosticos: {
    vacio: {
      titulo: 'Todavía no armaste un diagnóstico ni una práctica',
      detalle: 'Un diagnóstico te dice qué sabe cada alumno antes de empezar; una práctica refuerza lo que le cuesta. Lo armás en un minuto y lo revisás antes de mandarlo.',
      armar: 'Armar diagnóstico',
      cerrado: 'El grupo está cerrado: abrilo para armar un diagnóstico o una práctica.',
      cerradoParticular: 'La materia está cerrada: abrila para armar un diagnóstico o una práctica.',
    },
  },
  invitados: {
    lleno: (tope: number) => `Tu grupo llegó al tope de ${contar(tope, 'ingreso', 'ingresos')} sin cuenta en 24 h.`,
    cerca: (nuevos: number, tope: number) => `Tu grupo lleva ${nuevos} de ${contar(tope, 'ingreso', 'ingresos')} sin cuenta ${tope === 1 ? 'permitido' : 'permitidos'} en 24 h.`,
    llenoParticular: (tope: number) => `El link de la materia llegó al tope de ${contar(tope, 'ingreso', 'ingresos')} sin cuenta en 24 h.`,
    cercaParticular: (nuevos: number, tope: number) => `El link de la materia lleva ${nuevos} de ${contar(tope, 'ingreso', 'ingresos')} sin cuenta ${tope === 1 ? 'permitido' : 'permitidos'} en 24 h.`,
    llenoDetalle: 'Los que intenten entrar sin cuenta ahora ven un aviso y no pueden sumarse; con cuenta de Google entran igual. ',
    cercaDetalle: 'Al llegar al tope, los próximos sin cuenta no van a poder entrar. ',
    queHacer:
      'Si son tus alumnos, pediles que entren con Google. Si no reconocés a los que entraron, el código puede haberse filtrado: regeneralo. Regenerar corta la filtración, pero el cupo se va liberando a medida que pasan las 24 h de cada ingreso.',
  },
  elegirTarea: {
    titulo: 'Mandar una tarea al grupo',
    /** EQB16.4 · Decisión 20: la docente particular. */
    tituloParticular: 'Mandar una tarea a tus alumnos',
    detalle: 'Elegí una de las tareas que armaste para esta materia.',
    cargando: 'Buscando tus tareas…',
    vacio: 'Todavía no armaste tareas para esta materia.',
    armar: 'Armar una tarea',
    /** LS385 · Exportar a Moodle desde este diálogo: la tarea completa se pide recién al tocar «Exportar». */
    noSePudoExportar: 'No pudimos exportar',
    noSeLeyoLaTarea: 'No pudimos leer la tarea para exportarla. Probá de nuevo.',
  },
} as const

/** AN1 · «Mi inicio»: qué lista ve primero el docente (preferencia de vista; no toca el cupo ni el plan). */
export const MI_INICIO = {
  titulo: 'Mi inicio',
  detalle: 'Qué ves primero. No cambia tu plan.',
  opciones: { alumnos: 'Mis alumnos', cursos: 'Mis cursos', ambos: 'Las dos' },
} as const

/** M3: crear un grupo nuevo (antes "Crear aula", escondido en la gestión). */
/** Tanda AC · AC1: la modalidad del docente (lib/modalidad.ts). */
export const MODALIDAD = {
  pregunta: '¿Cómo das clases?',
  preguntaDetalle: 'Así te mostramos el plan que te sirve. Lo podés cambiar cuando quieras.',
  opciones: {
    particular: { titulo: 'Doy clases particulares', detalle: 'Seguís a cada alumno: su ficha, su diagnóstico, sus tareas.' },
    curso: { titulo: 'Doy clases en un curso', detalle: 'En una escuela o un instituto: tareas y diagnósticos para todo el curso.' },
  },
  /** BJ1: tercera tarjeta del alta. Se guarda como `curso` (2 particulares + 1 curso, la regla B1). */
  lasDos: { titulo: 'Las dos', detalle: 'Algunos alumnos particulares y también un curso.' },
  dialogo: {
    titulo: 'Cómo das clases',
    detalle: 'Esto cambia cómo cuentan los alumnos en tu plan gratis.',
    queCambia: {
      particular: 'Clases particulares: todos tus alumnos cuentan como particulares, también los que entran por el link. El plan gratis llega a 2. Los que ya tenés no se sacan; se frena el siguiente.',
      curso: 'En un curso: el plan gratis es 2 alumnos particulares y 1 curso de hasta 35 (los que entran por el link del curso).',
      lasDos: 'Las dos: el plan gratis es 2 alumnos particulares y 1 curso de hasta 35. Vas a ver alumnos y cursos en “Hoy”.',
    },
    /** BJ9: «Las dos» es curso en la base y, además, un perfil de inicio que vive solo en este dispositivo. */
    seGuardaEnEsteDispositivo: 'La vista de alumnos y cursos juntos se guarda en este dispositivo.',
    confirmar: 'Guardar',
    cancelar: 'Cancelar',
    noSeGuardo: 'No se pudo guardar. Probá de nuevo.',
  },
} as const

export const CREAR_GRUPO = {
  boton: 'Crear grupo',
  titulo: 'Crear un grupo',
  detalle: 'Cada grupo trabaja con una materia. Al crearlo te damos el link para tus alumnos.',
  materia: 'Materia',
  /** EQB30.2 · Se escribe con «grupo» y `vocabularioDe` lo pasa a «curso». */
  sinMaterias: 'Primero creá la materia de este grupo.',
  crearMateria: 'Crear materia',
  nombre: 'Nombre del grupo',
  ejemplo: 'Por ejemplo: 3° A turno mañana',
  crear: 'Crear grupo',
  cancelar: 'Cancelar',
  faltaMateria: 'Elegí la materia del grupo.',
  faltaNombre: 'Ponele un nombre al grupo.',
  fallo: 'No se pudo crear el grupo.',
} as const

/** AD1: la pantalla final de un diagnóstico: sin nota, sin porcentaje, sin racha. */
export const DIAGNOSTICO_TERMINADO = {
  titulo: 'Listo, gracias',
  detalle: 'Tu profe va a ver por dónde empezar.',
  volver: 'Volver a mis tareas',
  /** AO2: el resultado llega cuando el docente cierra el diagnóstico. */
  cuandoCierre: 'Cuando tu profe lo cierre, vas a ver cómo te fue.',
  /** EQD3.1 · Solo se anuncia si antes faltaba mandarlo. */
  entregada: 'Tu tarea quedó entregada.',
} as const

/** AO2 · Lo que el alumno ve de su diagnóstico una vez cerrado: sin nota, sin porcentaje. */
export const RESULTADO_DEL_DIAGNOSTICO = {
  titulo: 'Cómo te fue en el diagnóstico',
  detalle: 'No es una nota: es por dónde seguir.',
  bien: 'Lo que ya tenés bien',
  aReforzar: 'Lo que conviene reforzar',
  marcaBien: 'Bien',
  marcaReforzar: 'A reforzar',
  sinBien: 'Todavía no hay temas que figuren como bien.',
  sinReforzar: 'No te quedó nada para reforzar. Muy bien.',
  practicar: 'Practicar lo que me falta',
  armando: 'Armando tus preguntas…',
  noSePudo: 'No pudimos armar la práctica',
  noSePudoDetalle: 'Probá de nuevo en un rato.',
} as const

export const MIS_TAREAS_ALUMNO = {
  /** EQD8.1 · Llegó con `?tarea=` y esa tarea no está. No dice por qué. */
  laDelLinkNoEsta: 'La tarea de ese link no está en esta lista.',
  /** EQC12.2 · Lo empezado en este dispositivo no sirve porque la tarea ahora tiene otra cantidad de preguntas. */
  cambiada: 'Tu docente cambió esta tarea: empezás de nuevo.',
  /** EQC6.4 · Después de recargar porque la lista en pantalla era de otra persona, o de la misma con otro id (pasó a su cuenta). */
  otraPersona: 'En este dispositivo se volvió a entrar. Estas son las tareas de quien está ahora.',
  /** EQC2.2 · Se tocó antes de que la página respondiera (celular lento). */
  toqueRecibido: 'Ya lo tenemos. Se abre apenas termine de cargar la página.',
  titulo: 'Mis tareas',
  /** EQD3.3 · Las tareas cerradas, plegadas cuando son muchas, y lo que hay adentro para ver. */
  verCerradas: (n: number) => (n === 1 ? 'Ver la cerrada' : `Ver las ${n} cerradas`),
  cerradasConResultado: 'Adentro podés ver cómo te fue.',
  cerradasConCorreccion: (n: number) => (n === 1 ? '1 con una corrección nueva' : `${n} con correcciones nuevas`),
  /** EQD3.1 · La tarea lleva más de 6 segundos abriéndose. */
  abriendoLento: 'Abriendo tu tarea… con poca señal puede tardar.',
  /** EQD3.1 · Lo mismo, cuando lo que falta es volver a entrar. */
  entregaSinSesion: (n: number, conCierre: boolean = false) =>
    n === 1
      ? `Tu entrega está guardada en este equipo. Volvé a entrar${conCierre ? ' antes de que cierre' : ''} y la mandamos.`
      : `Tus ${n} entregas están guardadas en este equipo. Volvé a entrar${conCierre ? ' antes de que cierren' : ''} y las mandamos.`,
  /** EQD3.1 · No se pudo cargar la lista y hay tareas terminadas sin mandar. */
  entregaGuardada: (n: number) =>
    n === 1 ? 'Tu entrega está guardada en este equipo. La mandamos en cuanto se pueda.' : `Tus ${n} entregas están guardadas en este equipo. Las mandamos en cuanto se pueda.`,
  cargando: 'Buscando tus tareas…',
  /** LS481 · Lo que se anuncia (una vez, sin robar el foco) cuando llegan tareas mientras la pantalla está abierta. */
  tareasNuevas: (n: number) => (n === 1 ? 'Te llegó una tarea nueva.' : `Te llegaron ${n} tareas nuevas.`),
  queCargamos: 'tus tareas',
  sinGrupo: {
    titulo: 'Todavía no estás en ningún grupo',
    /** CD1 · Sin profe no es un callejón: el código o el plan propio. */
    detalle: 'Si tu profe te pasó un código, escribilo. Si estudiás por tu cuenta, armá tu plan.',
    /** El invitado no puede armar un plan propio (pide cuenta): para él queda solo el código. */
    detalleInvitado:
      '¿Ya habías entrado desde otro celular o navegador? Abrí el link de tu profe ahí, o pedile tu link personal. Si es la primera vez, escribí el código.',
    accion: 'Escribir el código',
    prepararme: 'Prepararme para un examen',
  },
  /** EQC13.2 · Sin grupo, pero hizo tareas de uno: no «todavía». El código queda igual de a mano. */
  salio: { titulo: 'Ya no estás en el grupo de tu profe', detalle: 'Lo que hiciste sigue en Mi progreso.' },
  /** LS25 · Sin grupo pero con materias para un examen: el aviso va arriba del vacío. */
  conMaterias: {
    titulo: 'Tus materias para el examen están en Mis materias',
    detalle: 'Ahí tenés el plan y la práctica de cada una. Esta pantalla es para las tareas de un profe.',
    accion: 'Ir a Mis materias',
  },
  sinTareas: {
    titulo: 'Tu profe todavía no te mandó ninguna tarea',
    detalle: 'Cuando te mande una, aparece acá con la fecha. Mientras tanto podés practicar el temario de tu grupo.',
    accion: 'Practicar el temario',
  },
  empezar: 'Empezar tarea',
  noSeAbrio: 'No se pudo abrir la tarea',
  volverAHacer: 'Hacer otro intento',
  /** EQC1.5 · Con un borrador de esta tarea en el dispositivo. */
  seguir: 'Seguir la tarea',
  respondidas: (hechas: number, total: number) => `${hechas} de ${total} ${total === 1 ? 'respondida' : 'respondidas'}`,
  /** EQC1.5 · El invitado no tiene su nombre a la vista en ningún otro lado. Sin nombre, queda solo cómo volver. */
  invitado: (nombre: string | null) =>
    `${nombre ? `Entraste como ${nombre}. ` : ''}Para volver, abrí el link de tu profe en este mismo dispositivo.`,
  /** AK2: con los intentos usados, lo que queda es practicar los mismos temas (sin nota). */
  practicarLosMismos: 'Practicar los mismos temas',
  /** AD1: el diagnóstico se ve distinto: sin nota y sin asustar. */
  diagnostico: {
    noLoRendiste: 'No lo rendiste',
    etiqueta: 'Diagnóstico',
    aviso: 'No es una nota: sirve para que tu profe sepa por dónde empezar.',
    empezar: 'Empezar el diagnóstico',
    hecho: 'Ya lo rendiste',
    seguir: 'Seguir el diagnóstico',
  },
  desde: (fecha: string) => `desde el ${fecha}`,
  hasta: (fecha: string) => `Hasta el ${fecha}`,
  intentos: (hechos: number, maximo: number | null) =>
    maximo
      ? hechos >= maximo
        ? `Usaste ${maximo === 1 ? 'tu único intento' : `los ${maximo} intentos`}`
        : `Te ${maximo - hechos === 1 ? 'queda' : 'quedan'} ${maximo - hechos} de ${maximo} ${maximo === 1 ? 'intento' : 'intentos'}`
      : hechos === 0 ? 'sin empezar' : `la hiciste ${hechos} ${hechos === 1 ? 'vez' : 'veces'}`,
  mejorNota: (nota: string) => `Tu mejor nota: ${nota}`,
  /** LS47 · Una tarea vencida ya no admite intentos: no dice «te queda…», dice cuándo se cerró y, si la hizo, cuántas veces. */
  seCerro: (fecha: string) => `Se cerró el ${fecha}`,
  /** EQD6.2 */
  cerradas: 'Cerradas',
  noLaEntregaste: 'No la entregaste',
  hechaAntesDeCerrar: (veces: number) => `la hiciste ${veces} ${veces === 1 ? 'vez' : 'veces'}`,
  /** AU6c · Abre el último intento en «Mi progreso». */
  verComoMeFue: 'Ver cómo me fue',
  /** AK2: /aulas en dos secciones. */
  secciones: {
    tareas: 'Tareas',
    tareasDetalle: 'Lo que te mandó tu profe, con fecha e intentos.',
    practicar: 'Practicar sin nota',
    /** LS10 · La misma bajada en /aulas y en /practicar. */
    practicarDetalle: 'Elegí un tema para practicar. Un clic y empezás, sin nota.',
    practicarTema: (tema: string) => `Practicar ${tema}`,
    /** LS217b · Con el botón mostrando solo el tema, el nombre accesible empieza por ese texto. */
    practicarTemaSolo: (tema: string) => `${tema}: practicar`,
    cantidadDeTemas: (n: number) => (n === 1 ? '1 tema' : `${n} temas`),
    variosTemas: 'Elegir varios temas',
    cerrarVariosTemas: 'Cerrar',
    temasDeTuProfe: 'Temas de tu profe',
    porTuCuenta: 'Practicar por tu cuenta',
    /** LS9 · El atajo de arriba: una línea que baja a «Practicar por tu cuenta». */
    irAPorTuCuenta: 'Ir a practicar por tu cuenta',
    sinTemas: 'Tu profe todavía no abrió temas para practicar. Mientras tanto podés practicar por tu cuenta.',
    porMiCuenta: 'Practicar por mi cuenta',
    armando: 'Armando tus preguntas…',
    /** BE6 · Aviso fijo mientras se arma la práctica de un tema. */
    armandoAviso: (n: number) =>
      n === 1
        ? 'Armando tu pregunta y revisando que la respuesta esté bien. Tarda unos segundos.'
        : `Armando tus ${n} preguntas y revisando que las respuestas estén bien. Tarda unos segundos.`,
    /** BE6 · Llegaron menos preguntas que las pedidas. */
    llegaronMenos: (n: number, pedidas: number) => `Te armamos ${contar(n, 'pregunta', 'preguntas')} de ${pedidas}: las demás no pasaron la revisión.`,
    /** BE6 · No llegó ninguna. */
    ningunaBuena: 'No pudimos armar preguntas buenas para este tema. Probá con otro o de nuevo en un rato.',
    noSePudo: 'No pudimos armar la práctica',
    noSePudoDetalle: 'Probá de nuevo en un rato.',
  },
  grupos: {
    teInvito: (docente: string) => `Te invitó ${docente}`,
    cerrado: 'Tu profe cerró este grupo.',
    practicaDetalle: 'Elegí los temas y MaestrIA te arma preguntas con el temario de tu profe.',
    queVe: (docente: string) =>
      `${docente} ve tu nombre, cómo te fue en lo que hacés en este grupo y los temas que te cuestan. Lo que practicás por tu cuenta es solo tuyo.`,
  },
  sumarme: { etiqueta: 'Sumarme a otro grupo con un código', ejemplo: '7K4P2M', boton: 'Entrar al grupo' },
} as const

/** O4: la racha. AO4: ya no se muestra; solo lo usa lib/racha.ts, que queda (docs/deuda-tecnica.md). */
export const RACHA = {
  sinRacha: 'Cuando apruebes un cuestionario, empieza tu racha.',
  conRacha: (n: number) => (n === 1 ? 'Aprobaste 1 cuestionario seguido.' : `Aprobaste ${n} cuestionarios seguidos.`),
} as const

/** O4: lo que quedaba suelto en la pantalla de resultados. */
export const RESULTADOS = {
  /** BE2 · El resultado de una práctica sin nota: lo que se cuenta, sin porcentaje ni «/10», sin rojo. */
  practica: {
    insignia: 'Práctica terminada',
    /** Si nada se pudo corregir todavía (respuestas largas), en vez de un «0 de 0». */
    enRevision: 'Tus respuestas van a revisión',
    bien: (correctas: number, corregidas: number) => `${correctas} de ${corregidas} bien`,
    titulo: (esPrimario: boolean, buenaRacha: boolean) =>
      buenaRacha ? (esPrimario ? 'Muy bien hecho' : 'Buen trabajo') : esPrimario ? 'Seguís aprendiendo' : 'Seguí practicando',
    subtitulo: (esPrimario: boolean, buenaRacha: boolean) =>
      buenaRacha
        ? esPrimario ? 'Estás aprendiendo muchísimo. Mirá los detalles para seguir mejorando.' : 'Mirá los detalles para afianzar lo que ya sabés.'
        : esPrimario ? 'Cada error te enseña algo. Mirá las pistas de abajo y probá de nuevo.' : 'Repasá lo que te costó y volvé a intentarlo: así se aprende.',
  },
  /** BK5a · El resultado de «Me preparo solo» según lo que fue: el diagnóstico y el simulacro no son «una práctica». */
  autodidacta: {
    diagnostico: {
      insignia: 'Diagnóstico terminado',
      titulo: 'Ya armamos tu plan',
      subtitulo: 'Mirá en qué temas ya estás firme y cuáles conviene reforzar.',
      /** Borrador L63 (ux84): para cuando no hay ningún tema firme. Todavía sin usar: la pone results-screen. */
      subtituloSinFirmes: 'Mirá cómo te fue en cada tema y cuáles conviene reforzar.',
    },
    simulacro: {
      insignia: 'Simulacro terminado',
      titulo: 'Así venís',
      subtitulo: 'Repasá lo que te costó antes del examen: ahí vas a ganar más.',
    },
  },
  /** BE6 · Título de la lista de errores: con nota, «Respuestas incorrectas»; en una práctica sin nota, «Para repasar» (sin rojo). */
  tituloIncorrectas: 'Respuestas incorrectas',
  tituloParaRepasar: 'Para repasar',
  /** P8: la barra de abajo de los resultados, como región con nombre. */
  acciones: 'Qué hacer ahora',
  explicarError: 'Explicame el error',
  cargando: 'Armando la explicación…',
} as const

export const MI_PROGRESO = {
  /** EQB34.2 · Las mismas palabras que el resultado (`PANTALLA_DE_RESULTADOS`), para una sola respuesta. */
  esperaATuDocente: 'Falta que la corrija tu docente',
  quedoSinCalificar: 'Quedó sin calificar',
  /** EQB35.2 · La fila de una tarea con cortas pendientes: los aciertos son solo sobre las calificadas. */
  /** EQE3 · En lugar de «2/2» cuando alguna respuesta sumó solo una parte. */
  conPuntosParciales: 'con puntos parciales',
  /** EQE3 (G4) · Su respuesta se volvió a corregir porque la correcta estaba mal cargada. */
  claveCorregida: 'Tu profe corrigió la respuesta correcta de esta pregunta y se volvió a calcular tu nota.',
  sobreCalificadas: (aciertos: number, calificadas: number) => `${aciertos}/${calificadas} ${calificadas === 1 ? 'calificada' : 'calificadas'}`,
  titulo: 'Mi progreso',
  /** BO3 · La docente revisó esta respuesta corta y cambió (o confirmó) lo que dijo la IA. */
  revisadaPorTuProfe: 'Revisada por tu profe',
  revisadaValoracion: { bien: 'Bien', mal: 'Mal', parcial: 'Parcial' },
  detalle: 'Lo que hiciste, qué repasar y consejos.',
  pestanas: {
    historial: 'Lo que hice',
    /** LS15 · No se llama como el estado «A reforzar» de «Por tema» (otra regla). Esta pestaña lista los errores que detectó la IA y siguen sin superarse. */
    reforzar: (n: number) => (n > 0 ? `Errores para practicar (${n})` : 'Errores para practicar'),
    tips: 'Mis consejos',
    temas: 'Por tema',
    /** BX5 · El temario de cada materia de «Me preparo solo». */
    materias: 'Mis materias',
  },
  /** BX5 · La pestaña «Mis materias». No lleva nota y el docente no ve estos números. */
  materias: {
    titulo: 'Cómo vas en cada materia',
    detalle: 'Mirá en qué temas ya estás firme y en cuáles conviene practicar. No lleva nota y es solo para vos.',
    temasBien: (b: number, t: number) => `${b} de ${t} ${t === 1 ? 'tema' : 'temas'} en Bien`,
    aReforzar: (n: number) => (n === 1 ? '1 tema a reforzar' : `${n} temas a reforzar`),
    sinDatos: (n: number) => (n === 1 ? '1 sin datos todavía' : `${n} sin datos todavía`),
    abrir: 'Abrir la materia',
    /** L6 · Tarjeta sin datos: el resumen no trae si el diagnóstico sigue disponible, así que el salto es a practicar (un link, no genera nada). */
    empezar: 'Empezar a practicar',
    /** L6 · La fecha completa con la cuenta: «Examen el 19/1/2027 · falta 1 día». */
    examenConCuenta: (fecha: string, dias: number) =>
      `Examen el ${fecha} · ${dias === 0 ? 'es hoy' : dias === 1 ? 'falta 1 día' : `faltan ${dias} días`}`,
    /** L6 · Con muchas materias se muestran las primeras y el resto queda detrás de un botón. */
    verMas: (n: number) => (n === 1 ? 'Ver la otra' : `Ver las otras ${n}`),
    verTemas: 'Ver temas por unidad',
    sinPracticas: 'Todavía no practicaste. Con un diagnóstico o una práctica vas a ver cómo vas.',
    temasFlojos: 'Para reforzar primero',
    hayMas: 'Mostramos solo las materias con el examen más cerca. Las demás están en «Me preparo solo».',
    cargando: 'Buscando tus materias…',
    vacio: {
      titulo: 'Todavía no armaste ninguna materia',
      detalle: '¿Tenés un examen? Armá tu materia y te mostramos cómo vas tema por tema.',
      boton: 'Preparar un examen',
    },
  },
  // O4: lo que hace el alumno son cuestionarios (tareas y prácticas), no "evaluaciones".
  /** L6 · Solo las tareas de un grupo llevan nota (C18): las prácticas se cuentan en «Prácticas hechas». */
  cuestionarios: 'Tareas con nota',
  /** BK7 · Los intentos de «Me preparo solo» no llevan nota ni entran en «Intentos con nota»: se cuentan aparte. */
  practicasHechas: 'Prácticas hechas',
  ultimos: 'Lo último que hiciste',
  modos: { all: 'Todos', teorico: 'Teoría', practico: 'Ejercicios', mixto: 'Teoría y ejercicios' },
  filtroModo: 'Tipo de ejercicio',
  // AF4: la disposición nueva de «Lo que hice».
  sinSesion: { titulo: 'Iniciá sesión', detalle: 'Iniciá sesión para ver tu historial de prácticas.', boton: 'Iniciar sesión' },
  queCargamos: 'tu historial',
  sinPendientes: {
    titulo: 'Sin temas pendientes',
    detalle: 'A medida que practiques, tus errores van a aparecer acá para que los puedas practicar.',
  },
  resumen: { etiqueta: 'Resumen', notaDeTareas: 'Nota de tareas', aReforzar: 'Errores para practicar' },
  filtros: { titulo: 'Filtrar', materia: 'Materia', todasLasMaterias: 'Todas las materias' },
  /** BE6 · En «Por tema»: el filtro de materia que quedó elegido en «Lo que hice». */
  filtroActivo: (materia: string) => `Materia: ${materia}`,
  quitarFiltro: 'Quitar filtro',
  sinIntentos: 'Todavía no hiciste ningún cuestionario.',
  /** AG4 · Para qué sirve esta pantalla, debajo de «Todavía no hiciste…». */
  vacio: {
    detalle: 'Acá queda lo que vas resolviendo, con tu nota en cada cuestionario, para que veas cómo avanzás y qué te conviene reforzar. Empezá por uno y aparece enseguida.',
    /** BK7 · Para quien solo tiene materias para el examen: no hay notas, hay prácticas. */
    detalleSoloMaterias: 'Acá queda lo que vas resolviendo, con cuántas respondiste bien en cada práctica, para que veas qué te conviene reforzar.',
  },
  sinCoincidencias: 'Ningún cuestionario coincide con los filtros.',
  empezar: 'Empezar a practicar',
  aprobado: 'Aprobado',
  /** BX5 · Una tarea con nota por debajo del mínimo: sin sentencia, con cuánto hace falta. */
  desaprobado: 'Para repasar',
  notaMinima: (n: number) => `Se aprueba con ${n}`,
  /** AK: un diagnóstico no lleva nota para el alumno. */
  diagnosticoHecho: (fecha: string) => `Diagnóstico hecho el ${fecha}`,
  /** EQC1.9 · Cuando el título de la tarjeta ya dice «Diagnóstico». */
  hechoEl: (fecha: string) => `Hecho el ${fecha}`,
  /** EQC1.9 · El título de la tarjeta cuando no hay nombre de tarea. */
  practica: 'Práctica',
  practicaDe: (tema: string, otros: number) => `Práctica: ${tema}${otros > 0 ? ` y ${otros} más` : ''}`,
  tarea: 'Tarea',
  tareaQuitada: 'Tarea que ya no está',
  diagnosticoSinNota: 'No lleva nota: tu docente lo usa para saber por dónde empezar.',
  bien: 'Bien',
  mal: 'Mal',
  tuRespuesta: 'Tu respuesta:',
  correcta: 'Correcta:',
  sinDetalles: 'No se pudieron cargar los detalles.',
  cargandoDetalles: 'Buscando tus respuestas…',
  /** EQB33.1 · El invitado llega con un `?intento=` que no se pudo abrir. */
  noSePudoAbrirElIntento: 'No pudimos abrir ese intento. Volvé a tus tareas y probá de nuevo.',
  noSePudoExplicar: 'No se pudo cargar la explicación.',
  dominio: 'Tu mejor nota por tema',
  dominioDetalle: 'La vez que mejor te salió cada tema. Arriba ves cómo venís en general.',
  /** EQC1.9 · La nota de cada tema es la mejor, y se dice. */
  tuMejorVez: (nota: string) => `Tu mejor vez: ${nota}`,
  verMas: 'Ver más',
  /** LS58 · Al final de la lista, cuando ya se ven todos los que se trajeron y el servidor tiene más viejos. */
  verAnteriores: 'Ver intentos anteriores',
  buscandoAnteriores: 'Buscando…',
  noSePudieronTraer: 'No pudimos traer los intentos anteriores. Probá de nuevo.',
  /** El nombre accesible del botón de cada materia: el mismo texto que se ve (AL2, WCAG 2.5.3). */
  temasDeLaMateria: (materia: string, n: number) => `${materia} ${n === 1 ? '1 tema' : `${n} temas`}`,
  /** El conteo suelto, como nota a la derecha del nombre de la materia. */
  /** Con una materia elegida en los filtros que todavía no tiene temas con nota. */
  sinTemasEnLaMateria: (materia: string) => `Todavía no hay temas con nota en ${materia}.`,
  cantidadDeTemas: (n: number) => (n === 1 ? '1 tema' : `${n} temas`),
  mostrando: (n: number, total: number) => `Mostrando ${n} de ${total}`,
  intentos: (n: number) => (n === 1 ? '1 intento' : `${n} intentos`),
  tips: {
    cargando: 'Buscando tus consejos…',
    queCargamos: 'tus consejos',
    vacio: {
      titulo: 'Todavía no tenés consejos',
      detalle: 'Cuando te equivoques y pidas que te lo expliquen, MaestrIA guarda acá la idea clave para que la repases antes de rendir.',
      practicar: 'Ir a practicar',
    },
    resumenTitulo: 'Mis consejos',
    verTodos: 'Ver todos',
    /** LS93 · Las dos caras de cada tarjeta (se tocan para darla vuelta) y la materia cuando el tip no la trae. */
    tocarParaVer: 'Tocá para ver el consejo',
    tocarParaVolver: 'Tocá para volver',
    materiaGeneral: 'General',
  },
} as const

export const ONBOARDING_ALUMNO = {
  paso: (actual: number, total: number) => `${actual} de ${total}`,
  seguir: 'Seguir',
  volver: 'Volver',
  /** Aprobado por el consejo (L58), C692: las dos salidas del primer paso, al mismo nivel. */
  conCodigo: 'Tengo un código',
  mePreparo: 'Me preparo solo',
  /** EQD8.1 · Solo con el traspaso confirmado. */
  traspasado: 'Tus tareas y tus notas ya están en tu cuenta.',
  queEs: {
    titulo: 'Acá hacés las tareas que te manda tu profe',
    detalle:
      'Cuando te equivocás, MaestrIA no te da la respuesta de una: primero te muestra en qué te confundiste, para que la próxima te salga.',
  },
  grupo: {
    titulo: '¿Tu profe te pasó un código?',
    detalle: 'Con el código entrás a su grupo. Si te mandó un link, es lo mismo: abrilo y listo.',
    etiqueta: 'Código del grupo',
    ejemplo: '7K4P2M',
    incompleto: (largo: number) => `El código tiene ${contar(largo, 'carácter', 'caracteres')}. Fijate si te falta alguno.`,
    /** EQC1.1 · No suma todavía: la confirmación (con los términos) está en /aula/<código>. */
    entrar: 'Buscar mi grupo',
    buscando: 'Buscando tu grupo…',
    /** EQC1.1 · Si el servidor rechaza el código sin decir por qué. */
    noSirve: 'No pudimos usar ese código. Revisalo con tu profe.',
    codigoDespues: 'Tengo profe, pero todavía no el código',
    /** CD1 · Quien no tiene profe sigue por «Me preparo solo», no por un «Mis tareas» vacío. */
    sinCodigo: 'No tengo profe: me preparo solo',
    yaEstas: {
      titulo: 'Ya estás en el grupo de tu profe',
      detalle: 'Si otro profe te pasa un código, lo escribís en Mis tareas.',
    },
  },
  tareas: {
    titulo: 'Todo lo que te manden aparece en Mis tareas',
    detalle: 'Con la fecha de entrega al lado. Y en Mi progreso ves cómo te va en cada tema.',
    boton: 'Ir a mis tareas',
  },
} as const

/** "1 unidad", "3 unidades": el número con el sustantivo en singular o plural. */
export function contar(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

/**
 * Tanda AB · AB3: /precios con una sola oferta adelante (el plan Particular).
 * Lo demás (Aula, Institución, Autodidacta) queda detrás de «¿Sos escuela,
 * instituto o estudiás por tu cuenta?». Los montos salen de las variables.
 */
export const OFERTA_PARTICULAR = {
  titulo: 'Plan Particular',
  bajada: 'Para el profe de clases particulares.',
  gratis: (cupo: number) => `Gratis con ${contar(cupo, 'alumno', 'alumnos')}, para siempre`,
  bloque: (alumnos: number) => `Bloque de ${contar(alumnos, 'alumno', 'alumnos')}`,
  porMes: 'por mes',
  sinPrecio: 'Precio a confirmar',
  pagarMes: 'Pagar el mes',
  pase: (dias: number) => `O un pase de ${contar(dias, 'día', 'días')}`,
  pagarPase: 'Pagar el pase',
  empezar: 'Empezar gratis',
  /** Con sesión de docente: el botón del plan que lleva al pago. */
  elegirEstePlan: 'Elegir este plan',
  /** Con sesión, con WhatsApp y sin precio mensual: el contacto en vez de un pago roto. */
  escribinos: 'Escribinos para pasar a pago',
  escribinosMensaje: 'Hola, quiero pasar a pago en MaestrIA.',
  /** Con sesión y sin ninguna forma de cobrar todavía. */
  sinCobro: 'Todavía no se puede pagar desde acá. Probá de nuevo más tarde.',
  /** Debajo del precio: los dos renglones de confianza. */
  garantia: 'Si en 14 días ninguno de tus alumnos practicó, te devuelvo el pago.',
  marzo: 'No hay débito automático: si no renovás, tus fichas quedan guardadas y volvés cuando quieras.',
  masBloques: '¿Más de 5 alumnos? Todos los bloques',
  otros: '¿Sos escuela, instituto o estudiás por tu cuenta?',
  otrosCerrar: 'Ocultar los otros planes',
  autodidactaTitulo: 'Me preparo solo para un examen',
  autodidactaDetalle:
    'Para el alumno que estudia por su cuenta: subís el programa y la fecha del examen. Gratis, el diagnóstico y dos prácticas; con el pase, el plan completo y los simulacros hasta el examen.',
  autodidactaPase: (monto: string) => `Pase por materia: ${monto}, hasta 7 días después del examen.`,
} as const

/** Borrador L52 (C623) · Lo que hace el código con el plan vencido (lib/planes.ts): responden lo ya mandado; no hay práctica extra ni alumnos nuevos. */
const TUS_ALUMNOS_CON_EL_PLAN_VENCIDO = 'Tus alumnos responden las tareas que ya les mandaste.'

/**
 * Planes y cobro (tanda G). Sin signos de admiración, sin "¡Bienvenido!": la
 * voz de design-reference/sistema/voz-y-textos.md.
 */
export const PLAN = {
  /**
   * G2 y H3: dos textos. Al docente que ya usaba MaestrIA se le cuenta que
   * cambió; al que llega nuevo, que no vio la versión anterior, no se le habla
   * de un rediseño. Los números (días, alumnos de la prueba, alumnos gratis)
   * llegan de lib/planes.ts y de las variables de entorno.
   */
  avisoDePrueba: {
    existente: {
      titulo: 'Rediseñamos MaestrIA.',
      detalle: (dias: number, cupoPrueba: number, cupoGratis: number) =>
        `Desde hoy tenés ${contar(dias, 'día', 'días')} para probarla completa, con hasta ${contar(cupoPrueba, 'alumno', 'alumnos')}. Después podés seguir gratis con hasta ${cupoGratis}.`,
      lista: 'Qué hay de nuevo',
    },
    nuevo: {
      titulo: (dias: number, cupoPrueba: number) =>
        `Tenés ${contar(dias, 'día', 'días')} para probar MaestrIA completa, con hasta ${contar(cupoPrueba, 'alumno', 'alumnos')}.`,
      detalle: (cupoGratis: number) => `Sin tarjeta. Después podés seguir gratis con hasta ${cupoGratis}.`,
      lista: 'Lo que vas a encontrar',
    },
    novedades: [
      'Mis alumnos: cada alumno en una fila, con los temas donde se equivoca y cuándo practicó por última vez.',
      'El temario se arma en cuatro pasos: subís el archivo que ya tenés, partís del plan oficial o lo escribís.',
      'Cada tarea sale con el link del grupo y un mensaje listo para pasarles.',
    ],
    boton: (dias: number) => (dias === 1 ? 'Empezar el día' : `Empezar los ${dias} días`),
  },
  opciones: {
    mensual: 'Por mes',
    mensualDetalle: '30 días desde que se acredita el pago.',
    pase: 'Pase de 90 días',
    paseDetalle: '90 días desde que se acredita el pago.',
    pagarMensual: 'Pagar el mes',
    pagarPase: 'Pagar el pase',
    ahorro: (monto: string) => `Ahorrás ${monto} frente a tres meses.`,
    nivel: (nivel: number) => (nivel === 5 ? 'Tope' : nivel === 1 ? '1 bloque' : `${nivel} bloques`),
    cupo: (cupo: number) => `Hasta ${contar(cupo, 'alumno', 'alumnos')}`,
    acreditacion: 'El pago se acredita a mano, en el día. Tus alumnos y tus datos no se tocan mientras tanto.',
    sinPago: 'Todavía no se puede pagar este plan en línea.',
    /** Borrador L52 (C621) · No hay link fijo, pero sí se puede pagar desde /precios. */
    verPlanesYPrecios: 'Ver planes y precios',
  },
  limite: {
    titulo: (alumnos: number, cupo: number) => `Tenés ${alumnos} de ${contar(cupo, 'alumno', 'alumnos')}`,
    detalle: (nivel: number) =>
      `Para sumar a uno más pasá ${nivel === 5 ? 'al tope, de hasta 150 alumnos' : aNivel(nivel)}. Pagás una clase por cada cinco alumnos que seguís.`,
    /** H7: el docente en el plan gratis quiere sumar al que no entra. */
    detalleGratis: (cupo: number, nivel: number, cupoDelNivel: number) =>
      `El plan gratis llega hasta ${contar(cupo, 'alumno', 'alumnos')}. Para sumar a uno más pasá ${aNivel(nivel)}: son ${contar(cupoDelNivel, 'alumno', 'alumnos')} en total, no se suman a los ${cupo} gratis.`,
    /** H7: el tope de cuestionarios del gratis. */
    /** Borrador L66 (C602). */
    tituloCuestionarios: (generados: number, tope: number) => `Armaste ${generados} de ${contar(tope, 'tarea', 'tareas')}`,
    /** Borrador L59 (K18): qué es un bloque, con el número del plan. */
    detalleCuestionarios: (tope: number, nivel: number | null, cupoDelNivel = 0) =>
      `MaestrIA arma hasta ${contar(tope, 'tarea', 'tareas')} cada 30 días.${nivel === null ? '' : ` Con ${nombreDeNivel(nivel)} (el plan pago para hasta ${contar(cupoDelNivel, 'alumno', 'alumnos')} en total) armás sin ese tope.`}`,
    /** Borrador L66 · Cuando ya se sabe en qué momento se libera un lugar de la ventana de 30 días. */
    vuelveEl: (dia: string, hora: string) => `Desde el ${dia} a las ${hora}, MaestrIA vuelve a armarte una tarea.`,
    /** Borrador L66 · Lo que el tope no frena. */
    mientrasTanto: 'Mientras tanto podés seguir mandando las tareas que ya armaste y ver cómo les fue.',
    /** Borrador L66 · El mismo, solo si tiene 5 o más preguntas en el banco de la materia. */
    mientrasTantoConBanco: 'Mientras tanto podés seguir mandando las tareas que ya armaste, ver cómo les fue y armar otra eligiendo 5 o más preguntas de tu banco.',
    /** Borrador L66 */
    armarConMiBanco: 'Armar con mi banco',
    /** Borrador L66 · `n` son las que ya tildó (5 o más). */
    armarConElegidas: (n: number) => `Armar con las ${n} que elegiste`,
    vencido: (cupoGratis: number) =>
      /* Borrador L52 (C623). */
      `Tu plan venció, así que por ahora no se puede generar, crear materias o grupos, ni sumar alumnos. Con ${contar(cupoGratis, 'alumno', 'alumnos')} o menos, seguís gratis.`,
    sinNivel: 'Llegaste al tope de 150 alumnos.',
    /** EQD1.2 · En el plan Aula, lo individual no está incluido: no es un tope de alumnos. */
    tituloSoloParticular: 'No viene con el plan Aula',
    comoSeguirEnElAula: 'Los de tu curso entran con el link o el código del grupo, y las tareas van para todo el grupo.',
    /** Borrador L63 (C597): el cupo de cursos del plan Aula y lo que pide un plan pago. El detalle es el texto del servidor. */
    tituloSinCursos: 'Para abrir otro curso',
    tituloConUnPlan: 'Viene con un plan pago',
    volver: 'Volver',
  },
  vencimiento: {
    banner: (dias: number, esPrueba: boolean) =>
      esPrueba
        ? `Te ${dias <= 1 ? 'queda 1 día' : `quedan ${dias} días`} de prueba.`
        : `Tu plan termina ${dias <= 1 ? 'mañana' : `en ${dias} días`}.`,
    /** H7: lo que pasa después depende de cuántos alumnos tiene. */
    despuesGratis: (cupo: number) => `Después seguís gratis con hasta ${cupo} ${cupo === 1 ? 'alumno particular' : 'alumnos particulares'} y un curso.`,
    despuesPlan: (alumnos: number, esPrueba: boolean) =>
      `Después, con ${alumnos} ${alumnos === 1 ? 'alumno' : 'alumnos'}, ${esPrueba ? 'necesitás un plan' : 'necesitás renovarlo'}.`,
    mirarPrecios: 'Mirá los precios.',
    verPlanes: 'Ver planes',
    planesTitulo: 'Elegí cómo seguir',
    tituloPrueba: 'Terminó tu prueba',
    /** Borrador L40 (H4). */
    cursosDelInstituto: 'Esto no alcanza a tus cursos del instituto: ahí podés seguir generando, mandando y corrigiendo.',
    tituloPlan: 'Tu plan venció',
    /** Borrador L52 (C625) · Fuera de «Hoy», en una línea. */
    lineaResumida: 'Tu plan venció.',
    /** Borrador L52 (C625) · Se muestra una sola vez. */
    volviste: 'Volviste al plan gratis.',
    detalle: (fecha: string) => `Venció el ${fecha}. Nada se borró.`,
    /** H7: por qué está en solo lectura y cómo volver al gratis sin pagar. */
    detalleGratis: (alumnos: number, cupo: number) =>
      `Tenés ${alumnos} ${alumnos === 1 ? 'alumno' : 'alumnos'} y el plan gratis llega hasta ${cupo}. Elegí un plan, o quitá alumnos hasta quedar en ${cupo} y seguís gratis.`,
    podes: 'Podés seguir',
    puede: (cupo: number) => [
      'Viendo tus materias, tus grupos y tus tareas.',
      'Viendo cómo le va a cada alumno.',
      TUS_ALUMNOS_CON_EL_PLAN_VENCIDO,
      `Quitando alumnos: con ${cupo} o menos, volvés al plan gratis.`,
    ],
    noPodes: 'Para esto hace falta un plan',
    /** Borrador L52: «tareas», el vocabulario de la interfaz. */
    noPuede: ['Generar tareas.', 'Crear materias o grupos.', 'Sumar alumnos.'],
  },
  /** G6: el contador discreto de arriba del panel. */
  contador: {
    alumnos: (alumnos: number, cupo: number) => `${alumnos} de ${contar(cupo, 'alumno', 'alumnos')}`,
    gratis: 'plan gratis',
    prueba: (dias: number | null) =>
      dias === null ? 'prueba' : `prueba, ${dias <= 1 ? 'queda 1 día' : `quedan ${dias} días`}`,
    vence: (fecha: string) => `tu plan vence el ${fecha}`,
    vencio: (fecha: string) => `tu plan venció el ${fecha}`,
    pruebaTermino: (fecha: string) => `tu prueba terminó el ${fecha}`,
    soloAlumnos: (alumnos: number) => (alumnos === 1 ? '1 alumno' : `${alumnos} alumnos`),
    /** C497 · Por qué está en aviso quien tiene más de los que entran en el gratis. Borrador (L35) */
    permite: (cupo: number) => `(permite ${cupo})`,
    // Borrador L43 · C557
    verPlanes: 'Ver planes',
    /** AC3: el gratis con curso (regla B1), cada cupo por separado. */
    porTipo: (particulares: number, cupo: number, curso: number, porCurso: number) =>
      `Particulares ${particulares} de ${cupo} · Curso ${curso} de ${porCurso}`,
  },
} as const

/** "1 bloque", "3 bloques", "el tope". */
function nombreDeNivel(nivel: number): string {
  return nivel === 5 ? 'el tope' : nivel === 1 ? '1 bloque' : `${nivel} bloques`
}

/** LS456 · «a 3 bloques», «al tope»: la preposición va con el nombre («a el tope» no existe). */
function aNivel(nivel: number): string {
  return nivel === 5 ? 'al tope' : `a ${nombreDeNivel(nivel)}`
}

/** G5 y H5: /precios. Lo que un docente lee en el celular cuando Mauro le pasa el link. */
export const PRECIOS = {
  titulo: 'Precios',
  frase: 'Pagás una clase por cada cinco alumnos que seguís.',
  planes: 'Planes',
  plan: 'Plan',
  columnaAlumnos: 'Alumnos',
  porMes: 'Por mes',
  pase: 'Pase de 90 días',
  nombreNivel: (nivel: number) => (nivel === 5 ? 'Tope' : nivel === 1 ? '1 bloque' : `${nivel} bloques`),
  alumnos: (cupo: number) => `Hasta ${contar(cupo, 'alumno', 'alumnos')}`,
  pagar: (tipo: 'mensual' | 'pase', nivel: string, monto: string) =>
    `Pagar ${tipo === 'mensual' ? 'el mes' : 'el pase de 90 días'} de ${nivel}, ${monto}`,
  /** Con sesión de docente: empieza con el texto visible del botón («Elegir este plan»). */
  elegirEstePlan: (nivel: string, monto: string) => `Elegir este plan: un mes de ${nivel}, ${monto}`,
  notas: (cupoGratis: number, cupoBloque: number) => [
    'El mes corre desde el día en que se acredita el pago, no por mes calendario; el pase dura 90 días.',
    'Cuentan todos los alumnos de tus grupos, también los que entran sin cuenta. Un alumno en dos grupos tuyos cuenta una vez.',
    `Los ${cupoGratis} alumnos gratis no se suman a un plan: 1 bloque son ${contar(cupoBloque, 'alumno', 'alumnos')} en total.`,
    `Si tu plan vence no se borra nada. Con ${contar(cupoGratis, 'alumno', 'alumnos')} o menos seguís gratis; con más, seguís viendo todo y tus alumnos siguen respondiendo las tareas que ya les mandaste.`,
    'Precios en pesos argentinos.',
  ],
  tuPlan: 'Tu plan',
  paseTemporada: 'Pase temporada de mesas',
  paseTemporadaDetalle: 'Los 90 días antes de las mesas, pagados de una vez.',
  porAlumnoPorMes: (monto: string) => `Son ${monto} por alumno por mes.`,
  aulaTitulo: 'Plan Aula',
  aulaCurso: (porCurso: number) => `Un curso de hasta ${contar(porCurso, 'alumno', 'alumnos')}`,
  aulaCursoDetalle: 'Tareas y diagnósticos del curso, el informe para imprimir y la exportación a Moodle. 60 cuestionarios por mes.',
  aulaAdicional: 'Cada curso adicional',
  pagarAula: 'Pagar un curso',
  aulaSinIndividual: 'Sin fichas ni diagnósticos de cada alumno: eso es del plan Particular.',
  porMesCorto: 'por mes',
  institucionTitulo: 'Institución',
  institucionDetalle: 'Varios docentes y cursos de un instituto o una escuela, a medida.',
  hablemos: 'Hablemos',
  hablemosMensaje: 'Hola, quiero hablar del plan Institución de MaestrIA.',
  porQueTitulo: '¿Por qué un curso sale menos que 5 alumnos particulares?',
  porQueTexto:
    'Por lo mismo que vos cobrás distinto una clase particular y una hora en un curso. En el plan Particular seguís a cada alumno como persona: su ficha, su diagnóstico, sus tareas, lo que le falta antes de su examen. En el plan Aula seguís al curso: tareas y diagnósticos para todos, y el informe del grupo. Si das particulares y cursos, podés tener los dos.',
} as const

/** M1: el cuestionario a medio hacer y el guardado del resultado. */
export const CUESTIONARIO_EMPEZADO = {
  /** EQC12.3 · Arriba de la primera pregunta, cuando lo empezado se descartó porque la tarea ya no es la misma. */
  tareaCambiada: 'Tu docente cambió esta tarea desde que la empezaste: va desde la primera pregunta.',
  titulo: 'Tenés un cuestionario empezado',
  progreso: (respondidas: number, total: number) =>
    `${respondidas} de ${total} ${total === 1 ? 'respondida' : 'respondidas'}`,
  detalle: 'Quedó guardado en este dispositivo. Podés seguir desde la pregunta donde estabas.',
  seguir: 'Seguir donde estaba',
  empezarDeNuevo: 'Empezar de nuevo',
  /** EQC7.2 · Salir sin empezar: lo guardado queda y no se gasta un intento. */
  volverAMisTareas: 'Volver a mis tareas',
  salir: 'Salir',
  confirmar: {
    titulo: '¿Empezás de nuevo?',
    detalle: 'Se borra lo que respondiste y arrancás desde la primera pregunta. No se puede deshacer.',
    /** EQC1.4 · Cuando el servidor ya fijó la primera respuesta, empezar de nuevo no la cambia. */
    detalleEnTarea: 'Arrancás desde la primera pregunta, pero en las tareas vale tu primera respuesta.',
    si: 'Sí, empezar de nuevo',
    no: 'Volver',
  },
  /** /practicar: la práctica libre a medio hacer. */
  practica: (materia: string) => `Práctica de ${materia}`,
  /** CL1: el diagnóstico a medio hacer en «Me preparo solo». */
  diagnostico: (materia: string) => `Diagnóstico de ${materia}`,
  /** CM6b · Además del cuestionario, hay un trabajo práctico guardado de la misma materia. */
  ademasTP: 'También tenés un trabajo práctico empezado: lo vas a ver después de esto.',
} as const

export const GUARDADO_DEL_RESULTADO = {
  guardando: 'Guardando…',
  guardado: 'Guardado',
  sinConexion: 'Sin conexión: lo guardamos apenas vuelva internet',
  error: (mensaje: string) => `No se pudo guardar: ${mensaje}`,
  reintentar: 'Reintentar ahora',
  /** LS336 · «Me preparo solo»: el resultado no llegó al plan de la materia. */
  noSeGuardoElAvance: 'No pudimos guardar tu avance en la materia.',
  /** LS479 · La sesión venció al mandar el resultado: queda guardado en el dispositivo y sale al volver a entrar. */
  sesionVencida: 'Tu sesión venció. Tu resultado quedó guardado en este dispositivo y se manda solo cuando vuelvas a entrar.',
  sesionVencidaConCierre: 'Tu sesión venció. Tu resultado quedó guardado en este dispositivo: volvé a entrar antes de que cierre la tarea y se manda solo.',
  /** LS479c · El resultado es de otra cuenta (mismo texto que la API, pero de la pantalla: no depende de lo que mande el servidor). */
  deOtraCuenta: 'Este resultado es de otra cuenta. No lo guardamos con la tuya: queda para cuando esa persona vuelva a entrar.',
  /** LS479b · Un invitado puede no tener cómo volver: no se le promete que se mande solo. */
  sesionVencidaInvitado: 'Tu sesión venció y tu resultado todavía no se mandó. Avisale a tu docente.',
} as const

/** O12: el embudo del docente (solo admin). */
/** Aprobado por el consejo (L60) · Los dos públicos que suma /admin/embudo. */
export const EMBUDO_PUBLICOS = {
  total: 'Total',
  vacio: 'Todavía no hay nadie.',
  /** Borrador L60 · Con filtro de campaña o anuncio: «Me preparo solo» no tiene esos datos. */
  sinFiltro: 'Este cuadro no se puede filtrar por campaña.',
  publicos: {
    autodidacta: {
      titulo: 'Autodidacta («Me preparo solo»)',
      detalle: 'Por semana de registro y canal: cuántos hicieron cada paso y qué parte de los registrados es. Solo conteos, sin nombres ni emails. Entra quien cargó una materia propia.',
    },
    curso: {
      titulo: 'Docente de curso',
      detalle: 'Por semana de registro y canal. Entran los docentes con plan Aula, con un curso del instituto o que marcaron que dan clases en un curso.',
    },
  },
  pasos: {
    registro: 'Se registraron',
    diagnostico: 'Hicieron el diagnóstico',
    dosPracticas: 'Hicieron 2 prácticas',
    pase: 'Tienen o tuvieron pase',
    curso: 'Crearon un curso',
    tarea: 'Mandaron una tarea',
    primerAlumno: 'Un alumno la hizo',
  },
} as const

export const EMBUDO = {
  /** Borrador L60 · El índice de arriba, para no recorrer la página entera en el celular. */
  indice: { titulo: 'En esta página', pasos: 'Docentes por paso' },
  titulo: 'Embudo de docentes',
  detalle: 'En qué paso está cada docente y desde cuándo. Sale de las tablas de la app. Los trabados más de 3 días en un paso van arriba, con su email, para contactarlos.',
  pasos: {
    registro: 'Se registró',
    materia: 'Creó una materia',
    grupo: 'Creó un grupo',
    tarea: 'Mandó la primera tarea',
    primerAlumno: 'El primer alumno la hizo',
    cincoAlumnos: '5 alumnos activos',
  },
  trabados: (n: number) => (n === 1 ? '1 docente trabado' : `${n} docentes trabados`),
  sinTrabados: 'Nadie trabado más de 3 días.',
  resto: 'El resto',
  enPaso: (paso: string, dias: number) => `${paso} · ${dias === 0 ? 'hoy' : dias === 1 ? 'hace 1 día' : `hace ${dias} días`}`,
  terminado: 'Llegó a 5 alumnos activos',
  sinNombre: 'Sin nombre',
  vacio: 'Todavía no hay docentes.',
  /** AI5 · Medición de los mails. */
  mails: {
    titulo: 'Mails del embudo',
    detalle: 'Cuántos se mandaron y cuántos hicieron lo que pedía el mail dentro de las 48 horas. En «Bienvenida 3» y «Tu alumno practicó» no se mide una acción del docente sino actividad de sus alumnos (que un alumno complete un intento). Solo conteos; no cuenta cuentas de prueba.',
    sinTabla: 'Todavía no hay mails (falta la migración 054).',
    sinMails: 'Todavía no se mandó ningún mail.',
    sinAperturas: 'Resend no informa aperturas todavía',
    tipos: {
      bienvenida_1: 'Bienvenida 1',
      bienvenida_2: 'Bienvenida 2',
      bienvenida_3: 'Bienvenida 3',
      practico: 'Tu alumno practicó',
      semanal: 'Semanal',
      resumen_lunes: 'Resumen del lunes',
      invitado_sin_entrar: 'Alumno que no entró',
      examen_cerca: 'Examen cerca',
      /** Borrador (L48), J4. */
      aviso_plan: 'Aviso sobre el plan',
    },
    columnas: {
      tipo: 'Mail',
      enviados: 'Mandados',
      conError: 'Con error',
      abiertos: 'Abiertos',
      conAccion: 'Hicieron lo que pedía (48 h)',
    },
    bajas: (b: { bienvenida: number; semanal: number; practico: number; todo: number }) =>
      `Se dieron de baja: bienvenida ${b.bienvenida} · semanal ${b.semanal} · tu alumno practicó ${b.practico} · de todo ${b.todo}`,
    acciones: 'Qué se mide en cada uno: bienvenida 1 y 2, cargó una materia con unidades; bienvenida 3 y «tu alumno practicó», un alumno suyo completó un intento; semanal, creó una tarea.',
  },
} as const

/** O13: Mis materias. */
export const MIS_MATERIAS = {
  /** CE6 · Si la lectura de materias falla: es un error, no «todavía no cargaste ninguna». */
  queCargamos: 'tus materias',
  /** LS444 · Borrar una materia: dice cuál (antes: «Esta seguro que desea eliminar esta materia?»). */
  borrarDialogo: {
    titulo: (materia: string) => `¿Borrar la materia ${materia}?`,
    detalle: 'Se borra con su temario. No se puede deshacer.',
    // Borrador L43 · C553: la cuenta de lo que se va en cascada; lo que está en cero no se nombra.
    detalleSinCuenta: (modalidad: 'particular' | 'curso' | null) =>
      `Se borra con su temario, sus tareas y sus ${modalidad === 'curso' ? 'cursos' : 'grupos'}, y tus alumnos dejan de verla. No se puede deshacer.`,
    detalleConContenido: ({ tareas, grupos, alumnos, modalidad, deCurso }: { tareas: number; grupos: number; alumnos: number; modalidad: 'particular' | 'curso' | null; deCurso?: boolean }) => {
      // Borrador L51 · C617: si la materia es la de un curso del instituto, el curso no depende de ella.
      const cierre = `${deCurso ? ' El curso del instituto y su link quedan.' : ''} No se puede deshacer.`
      const susTareas = tareas === 0 ? null : tareas === 1 ? 'su tarea' : `sus ${tareas} tareas`
      if (modalidad === 'particular') {
        const base = `Se borra con su temario${susTareas ? ` y ${susTareas}` : ''}.`
        const quienes = alumnos === 0 ? '' : alumnos === 1 ? ' Tu alumno deja de verla y perdés su seguimiento.' : ` Tus ${alumnos} alumnos dejan de verla y perdés su seguimiento.`
        return `${base}${quienes}${cierre}`
      }
      // Con un curso del instituto de por medio, «su curso» se confundiría con él.
      const [uno, varios] = deCurso ? ['su grupo de tareas', 'grupos de tareas'] : modalidad === 'curso' ? ['su curso', 'cursos'] : ['su grupo', 'grupos']
      const susGrupos = grupos === 0 ? null : grupos === 1 ? uno : `sus ${grupos} ${varios}`
      const partes = ['su temario', susTareas, susGrupos].filter((parte): parte is string => parte !== null)
      const lista = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
      // Los intentos no se borran (ON DELETE SET NULL): la docente deja de verlos.
      const entregas = alumnos === 0 ? '' : `, y dejás de ver las entregas de ${alumnos === 1 ? 'su alumno' : `sus ${alumnos} alumnos`}`
      return `Se borra con ${lista}${entregas}.${cierre}`
    },
    confirmar: 'Sí, borrarla',
    cancelar: 'No borrar',
  },
  /** C507 · Con un filtro puesto y la lista vacía. Borrador (L36) */
  sinResultados: {
    titulo: 'Ninguna materia coincide con lo que buscaste.',
    sacar: 'Sacar los filtros',
  },
  /** LS353 · El detalle de una materia sin unidades. */
  temarioVacio: 'Esta materia todavía no tiene unidades ni temas. Editala para cargar el temario.',
  /** AG4 · Sin materias: qué es, para qué sirve y el primer paso. */
  vacio: {
    titulo: 'Todavía no cargaste ninguna materia',
    detalle: 'Una materia es tu temario: las preguntas salen solo de sus temas. Subí el archivo que ya tenés o escribilo, y en unos minutos podés armar tu primera tarea.',
    crear: 'Crear materia',
  },
  elegir: (materia: string) => `Elegir ${materia}`,
  /** AQ4: los dos botones del pie del detalle (lo que antes solo hacían el lápiz y la X de la tarjeta). */
  editarMateria: 'Editar materia',
  eliminarMateria: 'Eliminar materia',
  /** AF3: un clic en la tarjeta abre el detalle de la materia. */
  completarNivelYAnio: 'Completá nivel y año',
  crearMateria: 'Crear materia',
  filtros: 'Filtros',
  crearCuestionario: 'Crear tarea',
  verDetalle: (materia: string) => `Ver el detalle de ${materia}`,
  editar: (materia: string) => `Editar ${materia}`,
  eliminar: (materia: string) => `Eliminar ${materia}`,
  /** AE3 · La materia que se cargó sin temario. */
  sinPrograma: 'Sin programa',
  subirPrograma: 'Subir programa',
  /** Por qué no se puede armar una tarea todavía. */
  sinProgramaExplicacion: 'Falta el programa. Subilo para armar tareas.',
} as const

/** O17 · Nombres accesibles del cuestionario (lo que lee un lector de pantalla). */
export const CUESTIONARIO_ACCESIBLE = {
  salir: 'Salir del cuestionario',
  avance: 'Avance del cuestionario',
} as const

/** P1: el panel de administrador (solo ADMIN_EMAILS). */
export const ADMIN = {
  boton: 'Admin',
  /** LS195 · Empieza con el texto visible del botón («Admin»). */
  botonEtiqueta: 'Admin: panel de administrador',
  titulo: 'Panel de administrador',
  /** LS215 · Nombre del enlace del logo: empieza con lo que se ve («MaestrIA»), WCAG 2.5.3. */
  logoEtiqueta: 'MaestrIA: panel de administrador',
  detalle: 'Lo de hoy y cada sección con su número. Solo lo ves vos.',
  navEtiqueta: 'Secciones de administración',
  /** BR11 · Indicio de la flecha de las pestañas del celular cuando hay más secciones a la derecha. */
  hayMasSecciones: 'Hay más secciones a la derecha',
  volverALaApp: 'Volver a la app',
  secciones: {
    inicio: 'Inicio',
    reportes: 'Reportes',
    embudo: 'Embudo',
    usoDeIA: 'Uso de IA',
    planes: 'Planes',
    codigos: 'Códigos',
    programas: 'Programas',
    instituciones: 'Instituciones',
    docentes: 'Docentes',
    opiniones: 'Opiniones',
    salud: 'Salud',
  },
  hoy: {
    titulo: 'Hoy',
    docentesActivos: 'Docentes activos',
    docentesActivosAyuda: 'Generaron, guardaron o mandaron algo, o un alumno les respondió',
    alumnos: 'Alumnos que respondieron',
    intentos: 'Intentos terminados',
    reportesNuevos: 'Reportes nuevos',
  },
  sinDato: '—',
  /** Borrador L39 (C524): lo primero de la portada, un enlace por cada cosa pendiente. */
  paraAtender: {
    titulo: 'Para atender',
    nada: 'No hay nada pendiente.',
    /** Borrador L39 (C532): con `alTope`, la lectura llegó a su límite y puede haber más. */
    devolver: (n: number, alTope = false) => (n === 1 ? '1 pago para devolver' : `${n}${alTope ? ' o más' : ''} pagos para devolver`),
    revisar: (n: number, alTope = false) => (n === 1 ? '1 pago para revisar' : `${n}${alTope ? ' o más' : ''} pagos para revisar`),
    pedidos: (n: number) => (n === 1 ? '1 pedido de materia sin publicar' : `${n} pedidos de materia sin publicar`),
    lotes: (n: number, alTope = false) => (n === 1 ? '1 lote del banco no terminó en los últimos 7 días' : `${n}${alTope ? ' o más' : ''} lotes del banco no terminaron en los últimos 7 días`),
    respaldo: 'El respaldo diario está sin configurar',
    sinRevisar: (que: string) => `No pudimos revisar ${que}. Recargá la página para volver a probar.`,
    nombres: {
      devolver: 'los pagos para devolver',
      revisar: 'los pagos para revisar',
      pedidos: 'los pedidos de materia',
      lotes: 'los lotes del banco',
      respaldo: 'el respaldo',
    },
  },
  tarjetas: {
    codigos: 'Crear y desactivar códigos de descuento',
    programas: 'Cargar, revisar y publicar programas para compartir',
    instituciones: 'El portal de cada instituto: carreras y programas',
    opiniones: 'Lo que opinan los alumnos que se preparan por su cuenta',
    reportes: (n: number) => (n === 0 ? 'Ninguno nuevo' : n === 1 ? '1 nuevo' : `${n} nuevos`),
    embudo: (n: number) => (n === 0 ? 'Nadie trabado más de 3 días' : n === 1 ? '1 docente trabado más de 3 días' : `${n} docentes trabados más de 3 días`),
    usoDeIA: (usd: string, llamadas: number) => `${usd} este mes · ${llamadas === 1 ? '1 llamada' : `${llamadas} llamadas`} hoy`,
    planes: (prueba: number, vencen: number, vencidos: number) =>
      `${prueba} en prueba · ${vencen} ${vencen === 1 ? 'vence' : 'vencen'} esta semana · ${vencidos} ${vencidos === 1 ? 'vencido' : 'vencidos'}`,
    docentes: (n: number) => (n === 1 ? '1 docente' : `${n} docentes`),
    salud: (alertas: number) => (alertas === 0 ? 'Todo en orden' : alertas === 1 ? '1 cosa para mirar' : `${alertas} cosas para mirar`),
  },
  docentes: {
    titulo: 'Docentes',
    detalle: 'Todos los docentes con su plan, lo que armaron y su última actividad. De los alumnos, solo cantidades.',
    columnas: {
      alta: 'Alta',
      materias: 'Materias',
      grupos: 'Grupos',
      alumnos: 'Alumnos activos',
      ultima: 'Última actividad',
    },
    nunca: 'Nunca',
    vacio: 'Todavía no hay docentes.',
    volver: 'Todos los docentes',
    /** Borrador L42 (C549) */
    porAtender: (vencidos: number, enPrueba: number) => `${contar(vencidos, 'vencido', 'vencidos')} · ${enPrueba} en prueba`,
    verEnPlanes: 'Ver en Planes',
    sinNombre: 'Sin nombre',
    materias: 'Materias',
    grupos: 'Grupos',
    sinMaterias: 'No creó materias.',
    sinGrupos: 'No creó grupos.',
    archivada: 'Archivada',
    cerrado: 'Cerrado',
    unidades: (n: number) => (n === 1 ? '1 unidad' : `${n} unidades`),
    tareas: (n: number) => (n === 1 ? '1 tarea' : `${n} tareas`),
    alumnosDelGrupo: (n: number) => (n === 1 ? '1 alumno activo' : `${n} alumnos activos`),
    creadoEl: (fecha: string) => `Desde el ${fecha}`,
    estado: { exento: 'Exento', prueba: 'Prueba', activo: 'Activo', gratis: 'Gratis', vencido: 'Vencido' },
  },
}

/** P4: "Practicar otra vez con preguntas nuevas" al terminar una tarea. */
/** LS202 · Nombres de las zonas que se desplazan en horizontal (regiones alcanzables con teclado). */
export const REGIONES = {
  /** LS422/LS460 · La tabla de aciertos por tipo de pregunta del reporte de diagnóstico, de una unidad (región y caption). */
  aciertosPorTipo: (unidad: string) => `Aciertos por tipo de pregunta: ${unidad}`,
  intentosDelAlumno: 'Cuestionarios que resolvió',
  /** Borrador (L28), C450 */
  cursosDeLaInstitucion: 'Grupos del instituto',
  codigoDeLaExplicacion: 'Código',
  formulaDeLaExplicacion: 'Fórmula',
} as const

export const PRACTICA_EXTRA = {
  boton: 'Practicar otra vez con preguntas nuevas',
  detalle: 'Mismos temas que la tarea. No cambia tu nota.',
  /** EQC1.5 · «De esta tarea»: no es el tope general de prácticas del invitado, que se ve en la misma pantalla. */
  quedan: (n: number) => (n === 1 ? 'Te queda 1 de esta tarea por hoy' : `Te quedan ${n} de esta tarea por hoy`),
  armando: 'Armando preguntas nuevas…',
  // EQC1.12 · «Pediste» y no «hiciste»: cuenta también la que no se pudo armar.
  tope: 'Por hoy ya pediste 3 prácticas de esta tarea. Mañana podés seguir.',
  // B1 (ronda T): el plan Aula tiene 10 prácticas extra por alumno por mes.
  topeMes: 'Este mes ya pediste las 10 prácticas extra de tu curso. Seguí con las tareas.',
  noDisponible: 'Esta práctica no está disponible.',
  /** C612 (Borrador): la reserva ya armó sus preguntas. */
  yaGenerada: 'Las preguntas de esta práctica ya se armaron. Pedí una práctica nueva.',
  fallo: 'No pudimos armar la práctica',
  falloDetalle: 'Probá de nuevo en un rato.',
  /** En el informe del grupo y la ficha. */
  etiqueta: 'Prácticas extra',
  resumen: (cantidad: number, promedio: number | null) =>
    `Prácticas extra: ${cantidad}${promedio === null ? '' : ` · promedio ${promedio.toLocaleString('es-AR')}`}`,
} as const

/** P7: "A reforzar" en la ficha del alumno (lo mismo que ve el alumno en Mi progreso). */
export const FICHA_A_REFORZAR = {
  titulo: (n: number) => `A reforzar (${n})`,
} as const

/** Ronda T · D2: separar en temas lo ya guardado. */
export const SEPARAR_EN_TEMAS = {
  boton: 'Separar en temas',
  botonEtiqueta: (tema: string) => `Separar en temas: ${tema.slice(0, 60)}`,
  titulo: 'Separar en temas',
  detalle: 'Revisá la propuesta: podés corregir o sacar temas antes de guardar. El primero conserva lo que ya tenía (A reforzar, diagnósticos).',
  buscando: 'Armando la propuesta…',
  conIA: 'La propuesta la armó MaestrIA con las palabras del tema.',
  sinPropuesta: 'No encontramos cómo separarlo. Podés editarlo desde Editar materia.',
  quitar: (tema: string) => `Quitar "${tema.slice(0, 40)}"`,
  temaN: (n: number) => `Tema ${n}`,
  guardar: 'Guardar',
  guardando: 'Guardando…',
  cancelar: 'Cancelar',
  pedazosInvalidos: 'Tienen que quedar al menos 2 temas, sin repetir.',
  noSePudo: 'No se pudo separar. Probá de nuevo.',
} as const

/** CR6b · «Practicaste N de M temas. Hacé el {diagnóstico} para cubrir el resto.» partida en tres. */
export const SIN_DIAGNOSTICO_ENLACE = 'diagnóstico'
export const SIN_DIAGNOSTICO_DESPUES = ' para cubrir el resto.'
function T_SIN_DIAGNOSTICO_PARTES(practicados: number, total: number) {
  return { antes: `Practicaste ${practicados} de ${contar(total, 'tema', 'temas')}. Hacé el `, enlace: SIN_DIAGNOSTICO_ENLACE, despues: SIN_DIAGNOSTICO_DESPUES }
}

/** Ronda T · E1: el modo autodidacta (el alumno que se prepara solo). */

/** Borrador (L18) · Falló la red (no el servidor): al armar la práctica y al entrar al portal. */
const SIN_CONEXION_L18 = 'No hay conexión. Revisá tu internet y probá de nuevo.'

export const AUTODIDACTA = {
  /** Borrador L70 · «No pudimos cargar tus materias.» (`CargaFallida` en /autodidacta). */
  queCargamosLaLista: 'tus materias',
  /** Borrador L53 · C655. */
  ultimaPractica: (correctas: number, total: number, fecha: string | null) => `Última práctica: ${correctas} de ${total}${fecha ? ` · ${fecha}` : ''}`,
  /** CQ2 · El error del servidor al crear la materia 6 (409). */
  topeDeMaterias: `Llegaste a ${TOPE_DE_MATERIAS} materias, el máximo por cuenta, y las archivadas también cuentan. Por ahora no se pueden borrar: seguí con las que tenés.`,
  /** CQ7c · «Mis materias»: cuántas lleva contra el tope, desde la 4.ª. COM9c: si ya pasó el tope (datos viejos), «7 materias» a secas, sin «de 5». */
  contadorDeMaterias: (n: number) => (n > TOPE_DE_MATERIAS ? `${n} materias` : `${n} de ${TOPE_DE_MATERIAS} materias`),
  /** LS458 · «No pudimos cargar la materia.» (`CargaFallida`). */
  queCargamos: 'la materia',
  entrada: 'Me preparo solo para un examen',
  /** BK7 · Al pie de la lista de materias: el alumno sin grupo que recibe un código de su profe. */
  tengoCodigo: 'Tengo un código de mi profe',
  entradaDetalle: 'Subí el programa o escribí los temas de tu materia, poné la fecha del examen y te armamos un plan hasta ese día.',
  /** Aprobado por el consejo (L58), C695: el encabezado cuando ya hay materias. */
  entradaConMaterias: 'Seguí con tu plan hasta el día del examen.',
  /** Aprobado por el consejo (L58), C687: al pie de la lista y de la materia, el camino a la práctica por nivel. */
  practicarSinPrograma: 'Practicar sin un programa',
  /** Aprobado por el consejo (L58), C687: el mismo enlace, si quedó una práctica suelta a medias. */
  seguirPracticaSuelta: 'Seguir la práctica que dejaste',
  /** CD2 · La tarjeta de /practicar, arriba de las de nivel. */
  entradaPracticar: { titulo: 'Preparar un examen', detalle: 'Subí tu programa y armamos tu plan' },
  titulo: 'Me preparo solo para un examen',
  misMaterias: 'Mis materias',
  /** Borrador L63 (§33): el título de la primera pantalla, sin materias. */
  ninguna: 'Contanos qué rendís',
  nueva: 'Nueva materia',
  /** CD3 · La lista: la tarjeta de cada materia dice qué hacer hoy. */
  lista: {
    hoy: (temas: string) => `Hoy: ${temas}`,
    hoySimulacro: 'Hoy: simulacro',
    /** CK7a · Sin pase no se promete un simulacro hoy. */
    /** Borrador (L16) */
    hoyRepasar: 'Hoy: repasá lo que tenés que reforzar',
    masTemas: (n: number) => `y ${contar(n, 'más', 'más')}`,
    practicarHoy: 'Practicar hoy',
    /** Borrador L41 (C535) · Con pase, el día de simulacro de la semana del final. */
    hacerElSimulacro: 'Hacer el simulacro',
    hacerElSimulacroDe: (nombre: string) => `Hacer el simulacro: ${nombre}`,
    /** CI2 · La tarjeta cuando ya practicó hoy: «Hoy: listo · Mañana: X». */
    hoyListo: 'Hoy: listo',
    /** C457 · Sin cupo no se ofrece «Practicar hoy»: la tarjeta dice por qué. */
    /** Borrador (L30) */
    sinCupo: 'Ya usaste las prácticas gratis.',
    /** C457 · El cupo mensual del básico del instituto. */
    /** Borrador (L30) */
    sinCupoDelMes: 'Ya usaste las prácticas de este mes.',
    /** C462 · El día del examen: el encabezado de la tarjeta ya dice que es hoy. */
    /** Borrador (L30) */
    muchaSuerte: 'Mucha suerte.',
    ultimaPractica: (cuando: string) => `Última práctica: ${cuando}`,
    todaviaNoPracticaste: 'Todavía no practicaste',
    /** Aprobado por el consejo (L58). C694. */
    hizoElDiagnostico: 'Hiciste el diagnóstico',
    hace: (dias: number) =>
      dias <= 0
        ? 'hoy'
        : dias === 1
          ? 'ayer'
          : dias >= 60
            ? `hace ${contar(Math.floor(dias / 30), 'mes', 'meses')}`
            : dias >= 14
              ? `hace ${contar(Math.floor(dias / 7), 'semana', 'semanas')}`
              : `hace ${dias} días`,
    empezarConElDiagnostico: 'Empezar con el diagnóstico',
    enBien: (n: number) => `${n} en Bien`,
    practicaste: (practicados: number, total: number) => `Practicaste ${practicados} de ${contar(total, 'tema', 'temas')}`,
    agregarOtra: 'Agregar otra materia',
    /** El nombre accesible del botón: dice de qué materia es. */
    practicarHoyDe: (nombre: string) => `Practicar hoy: ${nombre}`,
    /** CP1: lo empezado en este dispositivo reemplaza la etiqueta del botón que la tarjeta ya dibuja (no suma ninguna línea). */
    seguir: CUESTIONARIO_EMPEZADO.seguir,
    /** El nombre accesible: la materia y cuánto va («3 de 5 respondidas» o «2 de 3 consignas con respuesta»). */
    seguirDe: (nombre: string, progreso: string) => `Seguir donde estaba: ${nombre} (${progreso})`,
  },
  nombre: 'Nombre de la materia',
  fechaExamen: 'Fecha del examen',
  programa: 'Programa de la materia (PDF, Word o imagen JPG, PNG o WEBP)',
  /** LS34 · El botón propio: el selector nativo del navegador sale en inglés. */
  elegirPrograma: 'Elegir el programa',
  sinArchivo: 'Todavía no elegiste ningún archivo',
  leyendo: 'Leyendo el programa…',
  temasLeidos: (unidades: number, temas: number) => `Leímos ${contar(unidades, 'unidad', 'unidades')} y ${contar(temas, 'tema', 'temas')}.`,
  noSePudoLeer: 'No pudimos leer el programa. Probá con otro archivo.',
  verLoLeido: 'Ver lo que leímos',
  /** CG2 · Revisar lo leído: casillas por unidad y tema, todas marcadas. */
  loLeido: {
    ayuda: 'Desmarcá lo que no entra en tu examen o lo que no es un tema.',
    avisoSimple: 'Leímos tu programa con un método simple: puede haber renglones que no son temas. Revisalos abajo y desmarcá los que sobran.',
    vasACrear: (unidades: number, temas: number) => `Vas a crear la materia con ${contar(unidades, 'unidad', 'unidades')} y ${contar(temas, 'tema', 'temas')}.`,
    sinTemas: 'Marcá al menos un tema para crear tu materia.',
    listaDeTemas: 'Temas leídos del programa',
  },
  /** CG7b · Ejemplo en el campo del nombre cuando no se prellena (el archivo se llama «programa…»). */
  nombreEjemplo: 'Por ejemplo: Antropología Social',
  crear: 'Crear mi materia',
  creando: 'Creando…',
  /** BX4 · «Crear mi materia» deshabilitado: qué falta. */
  faltaParaCrear: (sinPrograma: boolean, sinFecha: boolean) =>
    sinPrograma && sinFecha
      ? 'Para crear tu materia, subí tu programa o escribí sus temas, y elegí la fecha del examen.'
      : sinPrograma
        ? 'Para crear tu materia, subí tu programa o escribí sus temas.'
        : 'Para crear tu materia, elegí la fecha del examen.',
  /** CN1 · Sin el archivo del programa: la alumna escribe los temas, uno por renglón (se leen en el navegador, sin IA). */
  escribirTemas: {
    boton: 'Escribir los temas',
    etiqueta: 'Los temas de tu materia',
    ayuda: 'Un tema por renglón. Si querés separar por unidades, escribí "Unidad 1", "Unidad 2"… en su propio renglón.',
    ejemplo: 'Por ejemplo:\nUnidad 1\nLímites\nDerivadas',
    usar: 'Usar estos temas',
    /** Borrador (L18) · Hay texto escrito que todavía no se usó. */
    tocaUsar: 'Tocá «Usar estos temas» para seguir.',
    anotamos: (unidades: number, temas: number) => `Anotamos ${contar(unidades, 'unidad', 'unidades')} y ${contar(temas, 'tema', 'temas')}.`,
    /** Dice solo el tope que se pasó (unidades, temas o caracteres por tema). */
    recortado: (por: { unidades?: number; temas?: number; caracteres?: number }) => {
      const partes = [
        por.unidades !== undefined ? contar(por.unidades, 'unidad', 'unidades') : '',
        por.temas !== undefined ? contar(por.temas, 'tema', 'temas') : '',
        por.caracteres !== undefined ? `${contar(por.caracteres, 'carácter', 'caracteres')} por tema` : '',
      ].filter(Boolean)
      const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : partes[0]
      return `Anotamos hasta ${lista}: lo que sobra no entró.`
    },
    descartados: (n: number) => `No entraron ${contar(n, 'renglón', 'renglones')} por estar vacíos, sin letras o ser unidades sin temas.`,
    todoEnUnRenglon: 'Pusiste todo en un renglón. Separá los temas: uno por renglón.',
    unSoloTema: 'Anotamos un solo tema. Si son varios, escribí uno por renglón.',
    cambiaste: 'Cambiaste el texto: tocá «Usar estos temas» para actualizar.',
    usamosElArchivo: 'Usamos el archivo en lugar de los temas que escribiste.',
    sinTemas: 'Escribí al menos un tema, uno por renglón.',
    sinTemasEnUnidades: 'Escribí los temas debajo de cada unidad.',
    sinTemasConLetras: 'Escribí al menos un tema con letras, uno por renglón.',
  },
  examenEl: (fecha: string) => `Examen el ${fecha}`,
  faltan: (dias: number) => (dias === 0 ? 'El examen es hoy' : dias === 1 ? 'Falta 1 día' : `Faltan ${dias} días`),
  /** BK5c · Con la fecha ya pasada no se dice «hoy»: se dice cuándo fue. */
  examenFue: (fecha: string) => `El examen fue el ${fecha}`,
  temas: (n: number) => (n === 1 ? '1 tema' : `${n} temas`),
  abrir: 'Abrir',
  volver: 'Mis materias',
  diagnostico: 'Diagnóstico inicial',
  /** CD4 · La cantidad real: una por tema hasta el tope; si el programa es más largo, se dice cuáles temas entran. */
  /** CD7 · Los temas se reparten en todo el programa. CD4 · Sin temas, no promete preguntas. */
  diagnosticoDetalle: (preguntas: number) =>
    preguntas === 0
      ? 'Tu programa todavía no tiene temas, así que no hay nada para evaluar.'
      : `${contar(preguntas, 'pregunta', 'preguntas')} repartidas en todo el programa. Después de cada una ves si acertaste y la explicación. Con esto armamos tu plan.`,
  hacerDiagnostico: 'Hacer el diagnóstico',
  /** CD4 · Sin resultados: el bloque de arriba con el diagnóstico como único botón primario. */
  paraEmpezar: 'Para empezar',
  paraEmpezarDetalle: (minutos: number, fecha: string | null) =>
    minutos === 0
      ? 'Tu programa todavía no tiene temas: revisalo para poder hacer el diagnóstico.'
      : `Empezá con el diagnóstico (unos ${contar(minutos, 'minuto', 'minutos')}). Con eso armamos tu plan${fecha ? ` hasta el ${fecha}` : ''}.`,
  /** CD4 · «Practicá lo que quieras» queda plegado hasta que haya resultados (BY2: se puede practicar sin diagnóstico). */
  practicarSinDiagnostico: 'Prefiero practicar sin diagnóstico',
  loQueSabes: 'Lo que ya sabés',
  loQueReforzar: 'Lo que tenés que reforzar',
  /** BK5c · Después del diagnóstico, con una pregunta por tema ninguno llega a «Bien»: se explica. */
  sinBienAun: 'Con una pregunta por tema todavía no podemos decir «Bien». Con un par de prácticas lo vas a ver.',
  plan: 'Tu plan hasta el examen',
  hoy: 'Hoy',
  paraHoy: 'Para hoy',
  practicaDeHoy: 'Práctica de hoy (10 preguntas)',
  /** CI2 · Con una práctica o un simulacro hecho hoy (día argentino). */
  paraHoyListo: 'Listo por hoy.',
  paraHoyManana: (temas: string) => `Mañana: ${temas}`,
  paraHoyMananaSimulacro: 'Mañana: simulacro',
  /** CJ7b · Sin pase el simulacro no se ofrece: no se promete para mañana. */
  /** Borrador (L16) */
  paraHoyMananaRepasar: 'Mañana: repasá lo que tenés que reforzar',
  paraHoyMananaExamen: 'Mañana es el examen',
  paraHoyOtraVez: 'Practicar otra vez',
  /** L18-a · El día de repaso del plan. Borrador (L18) */
  repasoDeHoy: 'Hacer el repaso de hoy',
  /** L18-a · «Para hoy» sin cupo (C396): el motivo y a dónde ir, sin hablar del pase ni de precios. C475 · Borrador (L33) */
  sinCupoHoy: (delMes: boolean) => `Ya usaste las prácticas gratis ${delMes ? 'de este mes ' : ''}en esta materia. Podés mirar cómo vas en `,
  /** Borrador L41 (C539) · Baja a «Cómo vas en cada unidad», en la misma materia. */
  sinCupoHoyEnlace: 'cada unidad',
  /** L18-a · El plegado con el nombre, los temas y el calendario. Borrador (L18) */
  ajustesYCalendario: 'Ajustes y calendario',
  /** CI6b y CJ2 · Sin pase, una práctica es una de las gratis (un hecho de hoy: no cambia qué descuenta). La leen «Practicar estos temas» y «Practicar otra vez». */
  cuentaComoGratis: 'Cuenta como una de tus prácticas gratis.',
  /** L59 (K1) · Antes de armar un simulacro. La pregunta, aprobada por Mauro (K1); los botones, Borrador L59 (K1). */
  confirmarSimulacro: { titulo: (n: number) => `¿Armamos un simulacro de ${contar(n, 'pregunta', 'preguntas')}?`, si: 'Armar el simulacro', no: 'Cancelar' },
  /** Borrador L59 (K1) */
  topeDeSimulacros: 'Ya hiciste los 2 simulacros de hoy. Mañana podés hacer más.',
  diaDeSimulacro: 'Simulacro',
  /** CK7a · Sin pase, el día de simulacro del plan se lee como repaso. */
  diaDeRepaso: 'Repaso',
  /** C463 · La fila de repaso del plan dice de qué. Borrador (L30) */
  diaDeRepasoDe: (temas: string) => `Repaso · ${temas}`,
  /** CK7a · La tarjeta de la lista, sin fecha de examen. */
  sinFechaDeExamen: 'Sin fecha de examen',
  simulacro: 'Simulacro de examen',
  simulacroDetalle: 'Cronometrado, sin ver si acertás hasta el final. Generado solo desde tu programa.',
  nuncaReales: 'Nunca usamos preguntas de exámenes reales.',
  empezarSimulacro: (preguntas: number, minutos: number) => `${contar(preguntas, 'pregunta', 'preguntas')} en ${contar(minutos, 'minuto', 'minutos')}`,
  /** BI7d: la espera de las preguntas dice cuánto tarda, junto al botón apretado. */
  esperaLarga: 'Armando tus preguntas: puede tardar hasta medio minuto. No cierres esta pantalla.',
  verPlanCompleto: 'Ver el plan completo',
  verPlanCorto: 'Ver solo los próximos días',
  /** LS22 · Lo que cuenta el aviso de «Sin datos»: los que quedaron fuera del diagnóstico y los de pocas respuestas. */
  sinDatosAviso: (sinEvaluar: number, pocas: number) => {
    const afuera = sinEvaluar > 0 ? `El diagnóstico dejó ${sinEvaluar} ${sinEvaluar === 1 ? 'tema' : 'temas'} sin evaluar.` : ''
    const cola = `${pocas === 1 ? 'tiene' : 'tienen'} pocas respuestas: ${pocas === 1 ? 'practicalo' : 'practicalos'} para saber cómo vas.`
    const pocasTxt = pocas > 0 ? (sinEvaluar > 0 ? (pocas === 1 ? `Otro ${cola}` : `Otros ${pocas} ${cola}`) : `${pocas} ${pocas === 1 ? 'tema' : 'temas'} ${cola}`) : ''
    return [afuera, pocasTxt].filter(Boolean).join(' ')
  },
  /** CD8 · Sin diagnóstico hecho no se dice «el diagnóstico dejó…»: se cuenta lo practicado y se invita a hacerlo. */
  sinDatosSinDiagnostico: (practicados: number, total: number) => {
    const p = T_SIN_DIAGNOSTICO_PARTES(practicados, total)
    return `${p.antes}${p.enlace}${p.despues}`
  },
  /** CR6b · La misma frase partida para que «diagnóstico» sea un enlace a la tarjeta opcional. */
  sinDatosSinDiagnosticoPartes: (practicados: number, total: number) => T_SIN_DIAGNOSTICO_PARTES(practicados, total),
  /** LS22 · El tope de uso de la IA al armar una práctica: nada de pantalla vacía. */
  topeDeIA: {
    conEspera: (cuando: string) => `Por hoy ya armaste todas las prácticas que se pueden. Podés volver ${cuando}; mientras, repasá lo que ya tenés abajo.`,
    sinEspera: 'Por hoy ya armaste todas las prácticas que se pueden. Podés volver a intentar más tarde; mientras, repasá lo que ya tenés abajo.',
    /** BX1 · Sin nada para repasar abajo (diagnóstico o materia vacía): no se manda a «repasar lo que ya tenés». */
    sinSalida: {
      conEspera: (cuando: string) => `Por ahora no podemos armar más preguntas. Probá de nuevo ${cuando}.`,
      sinEspera: 'Por ahora no podemos armar más preguntas. Probá de nuevo más tarde.',
    },
  },
  /** BX3 · El diagnóstico gratis de la materia ya se usó: el motivo va junto al botón. */
  diagnosticoUsado: 'Ya usaste el diagnóstico gratis de esta materia.',
  /** CD4 · En «Para empezar»: sin diagnóstico disponible, se manda a la práctica (abierta justo abajo). */
  diagnosticoUsadoPracticar: 'Ya usaste el diagnóstico gratis de esta materia. Podés practicar lo que quieras, acá abajo.',
  /** BK5c · Con todas las materias aprobadas (archivadas) y ninguna activa. */
  aprobadasMasAbajo: 'Tus materias aprobadas están más abajo.',
  armandoTuEspacio: 'Armando tu espacio…',
  separadorDelPlan: 'Más cerca del examen',
  noSePudo: 'No se pudo armar el cuestionario. Probá de nuevo.',
  /** Borrador (L18) */
  sinRed: SIN_CONEXION_L18,
  volverAMiPlan: 'Volver a mi plan',
  verMiPlan: 'Ver mi plan',
  guardado: 'Tu plan se actualizó con este resultado.',
  /** E2: el pase por materia. */
  materiaAjena: 'Esa materia no es tuya.',
  paseNecesario: 'Ya usaste lo gratis de esta materia. Con el pase seguís hasta el examen.',
  /**
   * COM5 · El tope mensual del básico gratis de la materia del instituto (apagado por defecto). `cupo` es el número del mes
   * (por defecto 1 y 4, los de Mauro del 21/12); `renueva` es el día ya escrito, «1 de febrero».
   */
  topeDelBasico: {
    // Criterio de los textos del tope: siempre con cifra («1 práctica», «4 prácticas»), nunca «una» ni «la».
    // Borde del diagnóstico: `creado_el` es cuando se GENERA, no cuando se termina; uno generado el 31 y terminado el 1 cuenta en el mes anterior.
    // Hueco conocido, junto al de la cookie: dos pedidos en paralelo pueden leer el mismo conteo y pasar el cupo por uno o dos (el uso se anota al generar).
    practica: (cupo: number, renueva: string) =>
      `Ya hiciste ${cupo === 1 ? '1 práctica gratis' : `${cupo} prácticas gratis`} de este mes en esta materia. El ${renueva} tenés ${cupo} más, o seguí ahora con un pase.`,
    diagnostico: (cupo: number, renueva: string) =>
      `Ya hiciste ${cupo === 1 ? '1 diagnóstico gratis' : `${cupo} diagnósticos gratis`} de este mes en esta materia. El ${renueva} tenés ${cupo} más, o seguí ahora con un pase.`,
    /** Borrador L40 (H1) · Pasado el examen no se ofrece el pase. */
    practicaSinPase: (cupo: number, renueva: string) =>
      `Ya hiciste ${cupo === 1 ? '1 práctica gratis' : `${cupo} prácticas gratis`} de este mes en esta materia. El ${renueva} tenés ${cupo} más.`,
    /** Borrador L63 · Con el pase sin venderse. */
    diagnosticoSinPase: (cupo: number, renueva: string) =>
      `Ya hiciste ${cupo === 1 ? '1 diagnóstico gratis' : `${cupo} diagnósticos gratis`} de este mes en esta materia. ${cupo === 1 ? 'Se renueva' : 'Se renuevan'} el ${renueva}.`,
    /** El TP no es parte del básico para el invitado del portal; para la cuenta sigue como hoy. */
    trabajoPractico: 'El trabajo práctico viene con el pase. Con el pase lo hacés ahora, junto con todo lo demás.',
    /** Borrador L63 · Con el pase sin venderse: no se promete. */
    trabajoPracticoSinPase: 'El trabajo práctico no está entre lo gratis de esta materia.',
    /** En la pantalla de la materia, con cupo todavía: cuánto queda este mes (sin nombrar lo que está en 0). */
    quedan: (practicas: number, diagnosticos: number, renueva: string) => {
      const partes = [
        ...(practicas > 0 ? [practicas === 1 ? '1 práctica gratis' : `${practicas} prácticas gratis`] : []),
        ...(diagnosticos > 0 ? [diagnosticos === 1 ? '1 diagnóstico' : `${diagnosticos} diagnósticos`] : []),
      ]
      const una = practicas + diagnosticos === 1
      return partes.length > 0 ? `Este mes te ${una ? 'queda' : 'quedan'} ${partes.join(' y ')}. El ${renueva} se ${una ? 'renueva' : 'renuevan'}.` : `El ${renueva} se renuevan tus prácticas gratis.`
    },
    entrar: 'Entrar con Google',
    regionDelTope: 'Tope del mes',
  },
  /** BX3 · Con `conDiagnostico: false` (ya se usó) el cartel no promete el diagnóstico. Con una sola práctica: Borrador L63 (ux76). */
  gratis: (practicas: number, conDiagnostico = true) =>
    practicas === 0
      ? 'Ya usaste las dos prácticas gratis de esta materia.'
      : conDiagnostico
        ? `${practicas === 1 ? 'Te queda 1 práctica gratis y el diagnóstico' : `Gratis: el diagnóstico y ${practicas} prácticas`}. El diagnóstico se descuenta cuando respondés la primera pregunta.`
        : practicas === 1 ? 'Te queda 1 práctica gratis.' : `Gratis: ${practicas} prácticas.`,
  conPase: (hasta: string) => `Tenés el pase de esta materia hasta el ${hasta}.`,
  /** BI4 · La primera vez que aparece la palabra «pase», qué es. */
  /** Aprobado J1 (29/12), C534 · Según la fecha: el pase vale hasta el examen + 7, o por 7 días (`paseHastaPara`). */
  paseExplicado: {
    conFecha: 'Con el pase tenés simulacros y seguís practicando hasta 7 días después de tu examen.',
    sinFecha: 'Con el pase tenés simulacros y seguís practicando por 7 días. Si ponés la fecha del examen, vale hasta 7 días después.',
    elDiaDelExamen: 'Con el pase tenés simulacros y seguís practicando por 7 días.',
  },
  /** BI4 · El código del instituto en el pase de la materia. */
  codigoDelInstituto: {
    regalado: 'Tu instituto te regala el pase de esta materia.',
    activar: 'Activar mi pase',
    activando: 'Activando…',
    cubre: (porcentaje: number) => `Tu código te cubre el ${porcentaje} % del pase.`,
    verPago: 'Ver el pago con mi código',
    noSePudo: 'No pudimos activar el pase. Probá de nuevo en un rato.',
    /** BX4 · El código viene del link, no lo escribió el alumno: no se le dice «revisá cómo lo escribiste». */
    codigoDelLinkNoValido: 'El código del link no es válido. Pedile otro a tu profe.',
  },
  sacarPase: (precio: string) => `Sacar el pase (${precio})`,
  /** Borrador L63 (ux76): bajo «Tu plan», sin prácticas y con el pase a la venta. */
  planPideElPase: 'Para seguirlo hace falta el pase.',
  /** Borrador L63: el pase no está a la venta, pero un código escrito se puede canjear. */
  tengoUnCodigo: 'Tengo un código',
  /** Borrador L63: sin cupo y con el pase sin venderse. */
  sinCupoSinPase: 'Ya usaste lo gratis de esta materia.',
  /** Borrador L63 (ux81, ux87): en el tope, hay precio pero ninguna forma de pagar. La vigencia es la de `paseHastaPara`. */
  paseSinCobro: (precio: string, conExamenPorVenir: boolean) =>
    `Con el pase de la materia (${precio}) tenés simulacros y seguís practicando ${conExamenPorVenir ? 'hasta 7 días después de tu examen' : 'por 7 días'}. Todavía no se puede pagar desde acá.`,
  conPaseSimulacros: 'Los simulacros vienen con el pase.',
  /** BK3 · La semana del final. */
  semanaDelFinal: {
    faltan: (dias: number) => (dias === 1 ? 'Falta 1 día' : `Te faltan ${dias} días`),
    hoySimulacro: (minutos: number) => `hoy, simulacro de ${contar(minutos, 'minuto', 'minutos')}`,
    /** CK7a · Sin pase el título no promete un simulacro. */
    /** Borrador (L16) */
    hoyRepasar: 'hoy, repasá lo que tenés que reforzar',
    /** L18-a · Sin pase y sin temas a reforzar. Borrador (L18) */
    hoyTodoElPrograma: 'hoy, practicá de todo el programa',
    /** Borrador (L18) */
    practicarTodo: 'Practicar de todo el programa',
    /** Borrador (L18) */
    sinPaseTodo: 'El simulacro viene con el pase. Mientras, practicá de todo el programa.',
    /** Borrador (L16) */
    hoyEsElExamen: 'Hoy es el examen: repasá lo que tenés que reforzar',
    /** C472 · El día del examen sin cupo: no hay botón, así que no pide repasar. Borrador (L33) */
    hoyEsElExamenSinCupo: 'Hoy es el examen. Abajo tenés lo que conviene mirar antes de entrar. Mucha suerte.',
    /** CJ2 · El día del examen sin temas flojos: no hay nada para repasar. */
    /** Borrador (L16) */
    hoyEsElExamenSinFlojos: 'Hoy es el examen. Ya repasaste lo que tenías que reforzar: mucha suerte.',
    /** CJ2 · Con una práctica o un simulacro de hoy: «Te faltan 5 días: listo por hoy.» */
    listoPorHoy: 'listo por hoy.',
    hacerOtroSimulacro: (minutos: number) => `Hacer otro simulacro de ${contar(minutos, 'minuto', 'minutos')}`,
    hacerElSimulacro: (minutos: number) => `Hacer el simulacro de ${contar(minutos, 'minuto', 'minutos')}`,
    /** Borrador (L16) */
    repasarLoFlojo: 'Repasar lo que hay que reforzar',
    /** L20-a · Qué repasar ya lo dicen el título y el botón: acá no se repite. También sin cupo (C398). Borrador (L20) */
    sinPase: 'El simulacro viene con el pase.',
    simulacroCorto: (temas: string) => `Simulacro corto · ${temas}`,
    /** CK7a · Sin pase, el mismo día del plan se llama repaso. */
    repasoCorto: (temas: string) => `Repaso corto · ${temas}`,
    /** BK5c · El aviso y «Para hoy» eran la misma idea: una sola tarjeta, con los temas del día. */
    temasDeHoy: (temas: string) => `Temas de hoy: ${temas}`,
  },
  /** BK3 · Después de la fecha del examen. */
  comoTeFue: {
    titulo: '¿Cómo te fue?',
    detalle: 'Contanos cómo salió el examen y ordenamos tu materia.',
    aprobe: 'Aprobé',
    noAprobe: 'No aprobé',
    todaviaNoRendi: 'Todavía no rendí',
    fechaNueva: 'Elegí la fecha nueva del examen y te rehacemos el plan.',
    archivando: 'Archivando…',
    /** Borrador L41 (C533) · «No aprobé» y «Todavía no rendí» no archivan. */
    guardando: 'Guardando…',
    felicitacion: 'Muy bien. Tu materia quedó en «Archivadas».',
    noSePudoArchivar: 'No se pudo archivar la materia. Probá de nuevo.',
    /** CJ2 · En la tarjeta de la lista, con el examen pasado. */
    contar: 'Contar cómo me fue',
    contarDe: (materia: string) => `Contar cómo me fue: ${materia}`,
    /**
     * COM6b · La misma pregunta en la materia del portal (el invitado). Los tres botones son de Mauro; `gracias` y `noSePudo`
     * (COM6b) los aprobó el 22/12 (E12). Sin fecha nueva ni archivo: el portal no los tiene.
     */
    portal: {
      aprobe: 'Aprobé',
      noAprobe: 'No aprobé',
      noRendi: 'No rendí',
      gracias: 'Gracias por contarnos.',
      noSePudo: 'No pudimos guardar tu respuesta. Probá de nuevo.',
    },
  },
  /** BK3 · Las materias archivadas, en la lista de «Me preparo solo». */
  archivadas: {
    titulo: 'Archivadas',
    detalle: 'Las materias que aprobaste. Podés volver a ponerlas en tu lista.',
    volverALaLista: 'Volver a mi lista',
    noSePudo: 'No se pudo cambiar. Probá de nuevo.',
  },
  /** CG1 · «Agendar en mi calendario»: el `.ics` con el examen y un recordatorio diario (sin temas, resultados ni nombre). */
  calendario: {
    boton: 'Agendar en mi calendario',
    /** CK2 · Después de cambiar la fecha en esta visita. */
    agendarDeNuevo: 'Cambiaste la fecha: agendalo de nuevo para que tu calendario quede al día.',
    /** CK7a · Tras «¿Cómo te fue?» → fecha nueva: puede que nunca lo haya agendado. */
    agendarNueva: 'Nueva fecha del examen: agendala en tu calendario para que te avise.',
    /** L23-b (C428) · La fecha puesta por primera vez: va en la tarjeta, bajo «Listo» (Borrador L23). */
    agendarPrimera: 'Agendá el examen en tu calendario para que te avise.',
    examen: (materia: string) => `Examen de ${materia}`,
    practica: (materia: string) => `Practicar ${materia}`,
    descripcionExamen: 'Tu examen. Entrá a MaestrIA para practicar:',
    descripcionPractica: 'Practicá un rato hoy. Entrá acá:',
    archivo: (id: number) => `maestria-examen-${id}.ics`,
  },
  /** U2: cambiar la fecha del examen (el pase se corre una vez). */
  cambiarFecha: 'Cambiar la fecha',
  /** Borrador L41 (C536) · Todavía sin fecha. */
  ponerFecha: 'Poner la fecha del examen',
  fechaNueva: 'Fecha nueva del examen',
  guardarFecha: 'Guardar',
  guardandoFecha: 'Guardando…',
  cancelar: 'Cancelar',
  fechaInvalida: 'Elegí una fecha de hoy en adelante.',
  /** LS412 · «Crear» con el nombre de la materia vacío. */
  faltaNombre: 'Ponele un nombre a la materia.',
  fechaCambiada: 'Listo, cambiamos la fecha del examen.',
  cambiarNombre: 'Cambiar el nombre',
  nombreDeLaMateria: 'Nombre de la materia',
  nombreMuyCorto: 'Escribí un nombre de al menos 2 letras.',
  nombreInvalido: 'El nombre tiene que tener entre 2 y 120 caracteres.',
  guardarNombre: 'Guardar',
  guardandoNombre: 'Guardando…',
  nombreCambiado: 'Listo, cambiamos el nombre.',
  /** CH1 · Editar los temas de una materia ya creada: solo se quita y se vuelve a poner. */
  editarTemas: {
    boton: 'Editar los temas',
    titulo: 'Los temas de tu materia',
    ayuda: 'Desmarcá lo que no entra en tu examen. Marcá de nuevo lo que quitaste antes para volver a ponerlo.',
    aviso: 'Lo que quitás deja de aparecer en tu plan, el diagnóstico y las prácticas. Lo que ya practicaste no se borra: si lo volvés a poner, regresa con su historia.',
    quitado: 'Quitado',
    listaDeTemas: 'Temas de la materia',
    quedan: (unidades: number, temas: number) => `La materia va a quedar con ${contar(unidades, 'unidad', 'unidades')} y ${contar(temas, 'tema', 'temas')}.`,
    sinTemas: 'Marcá al menos un tema para guardar.',
    guardar: 'Guardar los temas',
    guardando: 'Guardando…',
    guardado: 'Listo, actualizamos los temas.',
  },
  /** CO1 · Sumar temas escritos a una materia ya creada (la lectura y sus errores son los de `escribirTemas`). */
  sumarTemas: {
    boton: 'Sumar temas',
    titulo: 'Sumar temas a tu materia',
    aviso: 'Lo que sumás entra en tu plan, el diagnóstico y las prácticas. Lo que ya practicaste no se toca.',
    unidadLabel: '¿En qué unidad van?',
    unidadNueva: 'Una unidad nueva',
    nombreLabel: 'Nombre de la unidad nueva',
    nombreAyuda: 'Si lo dejás vacío, la llamamos «Unidad» con el número que sigue. Se usa para los renglones que van antes del primer encabezado.',
    sumar: 'Sumar estos temas',
    sumando: 'Sumando…',
    /** Con encabezados escritos, esa parte abre unidades nuevas al final. */
    ayudaEncabezados: 'Si escribís «Unidad 5» en su propio renglón, lo que sigue va a una unidad nueva al final.',
    sumados: (n: number) => (n === 0 ? 'No sumamos ningún tema.' : n === 1 ? 'Sumamos 1 tema.' : `Sumamos ${n} temas.`),
    yaEstaban: (n: number) => `${n === 1 ? '1 ya estaba' : `${n} ya estaban`}: si los quitaste, marcalos en «Editar los temas».`,
    /** C105 · Un tema que ya estaba en otra unidad se suma igual y se avisa. */
    enOtraUnidad: (tema: string, unidad: string) => `«${tema}» ya estaba en ${unidad}. Lo sumamos acá igual.`,
    variasEnOtrasUnidades: (n: number, detalle: string) => `${n} ya estaban en otras unidades: ${detalle}. Los sumamos acá igual.`,
    tope: 'Una materia admite hasta 500 temas y 30 unidades, con 300 caracteres como máximo en cada nombre.',
    unidadInexistente: 'Esa unidad ya no está en tu materia. Volvé a abrir la materia y probá de nuevo.',
    ilegible: 'No pudimos leer los temas. Escribí al menos uno, uno por renglón.',
    noSePudo: 'No pudimos sumar los temas. Probá de nuevo.',
  },
  paseCorrido: (hasta: string) => `Tu pase se corrió con la fecha: ahora vale hasta el ${hasta}.`,
  paseYaCorrido: (hasta: string) => `El pase ya se corrió una vez con la fecha del examen: sigue hasta el ${hasta}.`,
  paseNoAcorta: (hasta: string) => `Tu pase sigue hasta el ${hasta}: nunca se acorta.`,
  avisoDelPase: 'Si tenés el pase, se corre con la fecha nueva una sola vez y nunca se acorta.',
  /** BI1: practicar a medida, eligiendo unidades, cantidad y tipo. */
  practicar: {
    titulo: 'Elegí qué practicar',
    detalle: 'Tildá las unidades o los temas, cuántas preguntas y de qué tipo. Empezamos por los temas que más te cuestan.',
    queLegend: 'Qué querés practicar',
    todoElPrograma: 'Todo el programa',
    unidad: (n: number, nombre: string) => `Unidad ${n} · ${nombre}`,
    temasDeLaUnidad: (n: number) => (n === 1 ? '1 tema' : `${n} temas`),
    cuantasLegend: 'Cuántas preguntas',
    cuantas: (n: number) => contar(n, 'pregunta', 'preguntas'),
    tipoLegend: 'De qué tipo',
    cuestionario: 'Cuestionario',
    trabajoPractico: 'Trabajo práctico',
    /** Borrador L53 (C656): las preguntas pueden salir del banco del programa, así que no se promete «generar». */
    elegiAlgo: 'Tildá al menos un tema para empezar.',
    empezar: 'Empezar',
    empezarTP: 'Empezar el trabajo práctico',
    /** C484 · Empieza con lo marcado. Borrador (L34) y L53 (C656): es el nombre del botón siempre que no sea un trabajo práctico. */
    empezarYa: (n: number) => (n === 1 ? 'Empezar con 1 pregunta' : `Empezar con ${n} preguntas`),
    /** BK2: qué tipo de trabajo práctico (un solo tipo de consigna para todo el trabajo). */
    tipoDeTrabajoLegend: 'Qué tipo de trabajo',
    sugerido: 'Sugerido para tu materia',
    // Borrador (BW2 y BW3): el consejo revisa el texto
    temasElegidos: (n: number) => (n === 1 ? '1 tema elegido' : `${n} temas elegidos`),
    cantidadCampo: 'Otra cantidad',
    cantidadAyuda: 'De 1 a 30.',
    cantidadFuera: 'Elegí entre 1 y 30 preguntas.',
    tiposLegend: 'Tipos de pregunta',
    tiposAyuda: 'Vienen marcados los que más sirven para esta materia. Podés cambiarlos.',
    sinTipos: 'Tildá al menos un tipo de pregunta para empezar.',
    verLosTemas: (n: number) => (n === 1 ? 'Ver el tema' : `Ver los ${n} temas`),
    ocultarLosTemas: 'Ocultar los temas',
    cuestionarioDetalle: 'Preguntas para responder rápido (opción múltiple, verdadero o falso, respuesta corta…). Después de cada una te dice si acertaste y te explica por qué.',
    trabajoPracticoDetalle: 'De 2 a 4 consignas para desarrollar con tus palabras. Al entregar, la IA corrige cada una con criterios y te dice qué estuvo bien, qué faltó y cómo mejorarla. No lleva nota.',
    /**
     * P3-16 (C298): la ayuda cuando todavía no hay resultados (no promete «lo que más te cuesta»).
     * En la cuenta, que arranca sin nada tildado, y en el portal, donde viene todo el programa tildado.
     */
    detalleSinDatos: 'Tildá las unidades o los temas, cuántas preguntas y de qué tipo. Repartimos las preguntas entre lo que elijas.',
    detalleSinDatosPortal: 'Viene todo el programa. Si querés practicar una parte, tocá esa unidad. Después elegí cuántas preguntas y de qué tipo.',
    /** Borrador (P3-16b), para revisar con Mauro: el portal con resultados, mientras «Todo el programa» está tildado. */
    detallePortal: 'Viene todo el programa y empezamos por lo que más te cuesta. Si querés practicar una parte, tocá esa unidad.',
  },
} as const

/**
 * Borrador (DB1): para que Mauro lo apruebe. La línea de la portada para quien pidió una materia que ya está publicada
 * (`/i/<slug>`, arriba de «Seguí con…»).
 */
export const PEDIDO_LISTO = {
  titulo: 'Ya está la materia que pediste',
  practicar: 'Practicar',
  /** El nombre accesible del botón: dice de qué materia se trata. */
  practicarMateria: (materia: string) => `Practicar ${materia}`,
} as const

/** BV3 y BV4 · El portal del instituto (`/i/<slug>`): la portada y la entrada sin cuenta. Voseo, para adultos. */
/** «1.er año», «2.º año», «3.er año»: igual en el portal, «Pedí tu materia», /preparar y el admin. */
export function anioDeCursada(n: number): string {
  return n === 1 || n === 3 ? `${n}.er año` : `${n}.º año`
}

export const PORTAL = {
  portada: {
    /** Aprobado por Mauro (K19). */
    sinCuenta: 'Elegí tu materia y respondé preguntas de su programa, con la explicación de cada una. No hace falta cuenta.',
    /** Borrador L50 (C607). */
    vacio: 'Este instituto todavía no cargó materias. Mandanos el programa de la tuya y la subimos.',
    /** Borrador L50 (C604) · Confirmación antes de borrar lo que practicó un invitado en este navegador. */
    empezarDeNuevo: {
      titulo: (nombre: string) => `¿Empezar de nuevo y dejar lo que practicó ${nombre}?`,
      /** Borrador L51 (C642). */
      detalle: 'Está guardado solo en este navegador y no vas a poder volver a verlo.',
      seguir: (nombre: string) => `Seguir como ${nombre}`,
      confirmar: 'Empezar de nuevo',
    },
    /** Borrador L50 (C606) · Para una docente o la coordinación que mira el portal. */
    asiLoVen: 'Así lo ven tus alumnos.',
    volverAMiPanel: 'Volver a mi panel',
    /** Borrador L50 (C608) · En el link de un curso, sin cuenta. */
    verSinSumarte: 'Ver las materias sin sumarte',
    otrasMaterias: 'Otras materias',
    materias: (n: number) => (n === 1 ? '1 materia' : `${n} materias`),
    anio: (n: number) => anioDeCursada(n),
    nota: (unidades: number, temas: number) =>
      `${unidades === 1 ? '1 unidad' : `${unidades} unidades`} · ${temas === 1 ? '1 tema' : `${temas} temas`}`,
    hola: (nombre: string) => `Hola, ${nombre}`,
    noSoy: '¿No sos vos? Empezar de nuevo',
    seguir: 'Seguir',
    yaTengoCuenta: 'Ya tengo cuenta',
    seguiCon: 'Seguí con…',
    /** Borrador (L19) · La materia tocada, mientras se arma y hasta que cambia la pantalla. */
    abriendo: 'Abriendo…',
    /** Borrador (L19) · El nombre accesible del botón y el aviso para lector de pantalla. */
    abriendoMateria: (nombre: string) => `Abriendo… ${nombre}`,
    /** COM9b · Para quien entró con cuenta: la portada no dice «no hace falta cuenta» y ofrece volver a sus materias. */
    irAMisMaterias: 'Ir a mis materias',
  },
  // Borrador (BW1): el consejo revisa el texto
  pasos: {
    carrera: '¿Qué carrera estudiás?',
    anio: '¿De qué año querés practicar?',
    /** El encabezado del paso de las materias. */
    dondeEstas: (carrera: string | null, anio: string) => (carrera ? `${carrera} · ${anio}` : anio),
    volver: 'Volver',
    /** El lector de pantalla oye adónde vuelve. */
    volverA: (destino: 'carrera' | 'anio') => (destino === 'carrera' ? 'Volver a elegir la carrera' : 'Volver a elegir el año'),
    anioVacio: (anio: string) => `Todavía no hay materias de ${anio}. Pedila y la subimos.`,
    pedirAnioVacio: 'Pedí tu materia',
  },
  /** Siempre visible abajo, en los tres pasos. */
  pedirMateria: '¿Tu materia no está? Avisanos y la subimos',
  buscador: {
    etiqueta: 'Buscá tu materia',
    /** BV10 · El ejemplo dentro del campo, para que se entienda qué se escribe. */
    placeholder: 'Ej.: álgebra',
    sinResultado: (q: string) => `No encontramos «${q}». Probá con otra palabra, o pedila con el botón de abajo.`,
  },
  entrar: {
    titulo: '¿Cómo te llamás?',
    ayuda: 'Solo para que veas tu progreso. No hace falta cuenta.',
    campo: 'Tu nombre',
    boton: (materia: string) => `Entrar a ${materia}`,
    entrando: 'Entrando…',
  },
  errores: {
    nombreVacio: 'Escribí tu nombre para seguir.',
    red: 'No pudimos entrarte. Probá de nuevo.',
    /** Borrador (L18) */
    sinRed: SIN_CONEXION_L18,
    tope: 'Hay muchas entradas desde esta conexión. Probá en unos minutos.',
    noPudimosSalir: 'No pudimos cerrar tu sesión. Probá de nuevo.',
    noEncontrado: 'No encontramos esa materia.',
    necesitaEntrar: 'Primero escribí tu nombre para entrar.',
    noSePudo: 'No pudimos armar tu materia. Probá de nuevo en un rato.',
  },
} as const

/**
 * BS4 · Lo que ve el profe cuando el alumno comparte su progreso: UNA sola redacción, la de la casilla de /preparar
 * (`PREPARAR.programa.compartirDetalle`), la de la pantalla de la materia (`COMPARTIR_PROGRESO.queVe`) y la del
 * borrador de /privacidad (docs/legal/br3-compartir-progreso-borrador.md). Si cambia, cambian los tres a la vez.
 */
export const COMPARTIR_QUE_VE =
  'MaestrIA le muestra a tu profe: tu nombre, la fecha de tu examen, cuántas prácticas hiciste, cuándo usaste MaestrIA por última vez, en qué temas vas bien y en cuáles te cuesta (sin notas), y si aprobaste el examen cuando lo cuentes.'
export const COMPARTIR_NO_VE = 'No ve tus respuestas ni tus preguntas.'
// BW1b: texto decidido por el consejo
/** BW1b · «Pedir una materia»: el formulario del portal de un instituto (`/i/<slug>/pedir`) y el aviso a los admins. */
export const PEDIR_MATERIA = {
  titulo: 'Pedí tu materia',
  detalle: 'Mandanos el programa y lo cargamos para que puedas practicar.',
  nombre: 'Nombre de la materia',
  anio: 'Año',
  anioSinElegir: 'Elegí el año',
  anioDe: (n: number) => anioDeCursada(n),
  carrera: 'Carrera',
  carreraSinElegir: 'Elegí la carrera',
  programa: 'Programa de la materia',
  programaAyuda: 'PDF o Word, hasta 4 MB.',
  email: 'Tu email (opcional)',
  /** COM8a: con la 083 el email solo se guarda si tildás la casilla; la ayuda del campo lo dice. */
  emailAyudaConCasilla: 'Solo lo guardamos si tildás la casilla de abajo.',
  /** COM8a: la casilla, sin tildar. Va deshabilitada hasta que escribís un email. */
  avisame: 'Avisame por mail cuando esté lista',
  /** COM8a: qué pasa con el email. Coincide con lo que hace el servidor (se borra al mandar, al archivar o a los 90 días). */
  avisameAyuda: 'Te escribimos una sola vez, cuando la materia esté lista. Después borramos tu email. Si no la publicamos, lo borramos a los 90 días.',
  /** COM8a: la versión del texto de la casilla que se guarda con el consentimiento. Cambia si cambia `avisame` o `avisameAyuda`. */
  avisameVersion: 'com8-1',
  /** Solo si todavía no entró nadie: el pedido se hace como invitado. */
  tuNombre: 'Tu nombre',
  tuNombreAyuda: 'Solo para identificar tu pedido. No hace falta cuenta.',
  enviar: 'Enviar el pedido',
  enviando: 'Leyendo el programa…',
  gracias: '¡Gracias! Lo revisamos y, cuando esté para practicar, va a aparecer en esta página.',
  otroPedido: 'Pedir otra materia',
  volverAlPortal: (instituto: string) => `Volver a ${instituto}`,
  errores: {
    faltaNombre: 'Escribí el nombre de la materia.',
    faltaAnio: 'Elegí el año.',
    faltaCarrera: 'Elegí la carrera.',
    faltaArchivo: 'Elegí el programa en PDF o Word.',
    /** Borrador (L19) */
    sinRed: SIN_CONEXION_L18,
    muyGrande: 'El archivo pesa más de 4 MB. Probá con uno más liviano o con otra versión del programa.',
    tipoInvalido: 'Tiene que ser un PDF o un Word (.doc o .docx).',
    emailInvalido: 'Revisá el email, o dejalo vacío.',
    /** COM8a */
    avisameSinEmail: 'Escribí tu email para que te avisemos, o destildá la casilla.',
    noSePudoLeer: 'No pudimos leer el programa. Probá con otro archivo.',
    topeInvitado: 'Ya pediste 3 materias hoy. Mañana podés pedir más.',
    topeInstituto: 'Hoy ya llegaron muchos pedidos de este instituto. Probá de nuevo mañana.',
    topeLectura: 'Ahora no podemos leer programas. Probá de nuevo en un rato.',
    red: 'No pudimos enviar el pedido. Probá de nuevo.',
    faltaTuNombre: 'Escribí tu nombre para seguir.',
    noEncontrado: 'No encontramos ese instituto.',
    necesitaEntrar: 'Primero escribí tu nombre para seguir.',
  },
  /** El mail a ADMIN_EMAILS (nunca al alumno). */
  mail: {
    asunto: (materia: string, anio: string, carrera?: string) => `Pedido de materia: ${materia} · ${anio}${carrera ? ` · ${carrera}` : ''}`,
    cuerpo: (instituto: string, fecha: string, conEmail: boolean) =>
      `Un alumno de ${instituto} pidió esta materia el ${fecha}. El programa ya está leído y quedó como borrador.${conEmail ? ' Dejó su email para que le avisen.' : ''}`,
    boton: 'Revisar el borrador',
    sinAnio: 'sin año',
  },
  /** COM8b: el mail a quien pidió la materia, cuando se publica (MAESTRIA_AVISO_MATERIA_PUBLICADA). Sin nombre, sin link personal, sin seguimiento. */
  mailPublicada: {
    asunto: (materia: string) => `Ya está ${materia} para practicar`,
    cuerpo: (materia: string, instituto: string) => `Pediste ${materia} en ${instituto} y ya la podés practicar.`,
    boton: 'Practicar',
    pie: 'Te escribimos porque lo pediste. No te vamos a volver a escribir por esto.',
  },
} as const

/** BI4 · /preparar: la página que abre quien recibe el link de su instituto o de su profe. Para adultos, corta. */
export const PREPARAR = {
  titulo: 'Preparate para tu examen',
  lineas: [
    'Subís el programa de tu materia y la fecha del examen.',
    'Practicás con preguntas armadas solo con esos temas: una unidad, varias o todo el programa.',
    'Ves en qué temas estás bien y cuáles te falta reforzar, hasta el día del examen.',
  ],
  mayores: 'Para estudiantes de secundaria, terciario o universidad.',
  entrar: 'Entrá con Google',
  conCodigo: (codigo: string) => `Tenés el código ${codigo}: se aplica solo cuando subas tu materia.`,
  /** BI7c: la única pantalla de bienvenida de quien entra desde acá (sin profe ni grupo). */
  bienvenida: {
    titulo: 'Preparate para tu examen',
    detalle: 'Subí el programa de tu materia y practicá hasta el día del examen.',
    /** Aprobado por el consejo (L58), C688: quien llega por el link de un programa ya tiene el temario. */
    detalleConPrograma: 'Ya tenés el temario: poné la fecha y hacé el diagnóstico.',
    boton: 'Seguir',
  },
  /** BR2 · Qué es MaestrIA, en 3 líneas, para quien llega por el link de un programa (el temario ya está cargado). */
  programaLineas: [
    'Hacés un diagnóstico corto para ver en qué temas estás bien y cuáles te falta reforzar.',
    'Practicás con preguntas armadas solo con los temas de la materia, sin nota y a tu ritmo.',
    'Ves tu avance tema por tema hasta el día del examen.',
  ],
  /** BR2 · /preparar?programa=<slug>: el link de un programa que armó MaestrIA para una materia. */
  programa: {
    /** Programa archivado, borrador, slug que no existe o sin la migración 071. */
    linkInactivo: 'Este link ya no está activo. Pedile uno nuevo a quien te lo pasó.',
    /** CQ2 · Ya tiene 5 materias en «Me preparo solo». */
    topeDeMaterias: `Ya tenés ${TOPE_DE_MATERIAS} materias en «Me preparo solo», el máximo por cuenta, y las archivadas también cuentan. Por ahora no se pueden borrar: seguí con las que tenés.`,
    /** BR12 · La salida de un link inactivo: la página de siempre, sin programa. */
    prepararPorMiCuenta: 'Preparar mi materia por mi cuenta',
    carreraDe: (carrera: string, anio: number | null) => (anio ? `${carrera} · ${anioDeCursada(anio)}` : carrera),
    entrar: 'Entrá con Google',
    /** Antes de entrar, qué es MaestrIA para esta materia. */
    paraEstaMateria: 'El temario ya está cargado: vos solo elegís cuándo rendís.',
    /** BR12 · Con el link de un programa el código no se usa al subir nada: se ve aplicado al sacar el pase, dentro de la materia. */
    conCodigo: (codigo: string) => `El código ${codigo} se aplica cuando saques el pase.`,
    /** BR12 · Debajo de «Entrá con Google»: para qué hace falta la cuenta. */
    paraGuardar: 'Para guardar tu avance.',
    cuando: {
      titulo: '¿Cuándo rendís?',
      fecha: 'Fecha del examen',
      noSe: 'Todavía no sé',
    },
    /** BR3 · El texto del consentimiento; la casilla nunca viene marcada de antemano. */
    compartir: 'Compartir mi progreso con el profe que me pasó este link',
    /** BR2c · Todo lo que el profe ve, dicho en la casilla (coherente con `COMPARTIR_PROGRESO.queVe` de BR3). Sin notas ni respuestas. */
    compartirDetalle: `${COMPARTIR_QUE_VE} ${COMPARTIR_NO_VE}`,
    compartirAyuda: 'Si no la marcás, entrás igual. Lo podés cambiar después desde tu materia.',
    empezar: 'Empezar con el diagnóstico',
    empezando: 'Armando tu materia…',
    fechaInvalida: 'Elegí una fecha de hoy en adelante, o «Todavía no sé».',
    elegiUna: 'Elegí la fecha de tu examen o «Todavía no sé».',
    noSePudo: 'No se pudo armar tu materia. Probá de nuevo.',
    necesitaCuenta: 'Necesitás entrar con tu cuenta.',
    noDisponible: 'Todavía no está disponible.',
  },
} as const

/** Tanda BI · BI3: el trabajo práctico (consignas de desarrollo con devolución, sin nota). */
const TRABAJO_PRACTICO_NIVELES = { logrado: 'Logrado', en_proceso: 'En proceso', inicial: 'Inicial' } as const

export const TRABAJO_PRACTICO = {
  /** BK2: los tipos de trabajo que elige el alumno, con una línea de qué le piden. */
  tipos: {
    variado: { nombre: 'Variado', detalle: 'Un poco de cada cosa: explicar, justificar, resolver y analizar.' },
    caso: { nombre: 'Análisis de un caso didáctico', detalle: 'Te damos un caso de clase: lo describís, lo interpretás y proponés qué hacer.' },
    planificacion: { nombre: 'Planificación de una actividad', detalle: 'Planificás una actividad de enseñanza: propósito, momentos y cómo ver si aprendieron.' },
    procedimiento: { nombre: 'Resolución con procedimiento', detalle: 'Resolvés mostrando los pasos: se mira cómo llegaste, no solo el resultado.' },
    comentario: { nombre: 'Comentario de un texto o fuente', detalle: 'Te damos un fragmento breve y lo comentás: idea central, contexto y relación con el tema.' },
  },
  /** BK2: el fragmento de un comentario lo escribe la IA para el ejercicio: no es una cita real. */
  fragmentoInventado: 'El fragmento lo escribimos para este ejercicio: no es una cita de un autor ni de un documento real.',
  armando: 'Armando las consignas…',
  /** CM1 · Un trabajo práctico empezado y guardado en este dispositivo (vale 7 días desde que se armó). */
  empezado: {
    titulo: 'Tenés un trabajo práctico empezado',
    progreso: (conRespuesta: number, total: number) => `${conRespuesta} de ${total} ${total === 1 ? 'consigna' : 'consignas'} con respuesta`,
    detalle: 'Quedó guardado en este dispositivo. Seguís con las mismas consignas y lo que escribiste: no se arma otro ni se cuenta otra práctica.',
    /** CQ7a (P1-3): hasta cuándo se guarda (emitido + 7 días), en la capa y en la tarjeta. */
    guardadoHasta: (fecha: string) => `Se guarda en este dispositivo hasta el ${fecha}.`,
    /** CQ7a (P1-3): la tarjeta de la materia después de «Volver a la materia» (en lugar de la capa a pantalla completa). */
    tarjetaTitulo: 'Tu trabajo práctico quedó guardado',
    /** CQ7a (P2-1): el borrador de más de 7 días se borró; se dice una vez. */
    vencido: 'Pasaron 7 días y el trabajo práctico que tenías empezado se borró. Podés armar uno nuevo.',
    seguir: 'Seguir donde estaba',
    empezarDeNuevo: 'Empezar de nuevo',
    confirmar: {
      titulo: (materia?: string) => (materia ? `¿Empezás de nuevo el trabajo práctico de «${materia}»?` : '¿Empezás de nuevo el trabajo práctico?'),
      detalle: 'Se borran las consignas y lo que escribiste. Para hacer otro trabajo práctico tenés que armarlo de nuevo. No se puede deshacer.',
      si: 'Sí, empezar de nuevo',
      no: 'Volver',
    },
  },
  /** BV10: el vínculo de arriba, para salir del trabajo sin entregarlo. */
  volverALaMateria: 'Volver a la materia',
  titulo: 'Trabajo práctico',
  /** CM6b · Dónde queda lo que se escribe. */
  autoguardado: 'Lo que escribís se guarda en este dispositivo por 7 días, también si salís con «Volver a la materia».',
  intro: (n: number) => (n === 1 ? 'Una consigna para desarrollar.' : `${n} consignas para desarrollar. Respondé cada una con tus palabras: no hay nota, hay una devolución para que sepas qué reforzar.`),
  consigna: (n: number, total: number) => `Consigna ${n} de ${total}`,
  tema: (tema: string) => `Tema: ${tema}`,
  entregar: 'Entregar para corregir',
  corrigiendo: 'Corrigiendo tu trabajo… puede tardar un momento.',
  respuestaCorta: 'Una de tus respuestas es muy corta: desarrollala un poco más.',
  respuestaLarga: 'Una de tus respuestas es demasiado larga: acortala.',
  tuRespuesta: 'tu respuesta',
  pedidoInvalido: 'No pudimos procesar el pedido. Probá de nuevo.',
  necesitasEntrar: 'Necesitás entrar con tu cuenta.',
  consignasInvalidas: 'Estas consignas no son válidas. Armá un trabajo práctico nuevo.',
  consignasVencidas: 'Pasaron más de 7 días desde que armaste este trabajo. Armá uno nuevo.',
  /** CQ3 (D5): la firma se revoca al entregar; una segunda entrega con la misma firma da 409. */
  yaEntregado: 'Este trabajo práctico ya se entregó. Para hacer otro, armalo de nuevo.',
  /** CQ3: la entrega está reservada hace menos de 3 minutos (otra pestaña, un doble envío o una corrección en curso): el borrador se conserva. */
  entregaEnCurso: 'Tu trabajo se está corrigiendo; esperá un momento y volvé a probar.',
  /** CQ3: sin la migración 078 la firma vale 24 h, y el texto no puede nombrar los 7 días. */
  consignasVencidasSinRegistro: 'Pasó demasiado tiempo desde que armaste este trabajo. Armá uno nuevo.',
  faltanRespuestas: 'Falta responder alguna consigna.',
  /** C485 · Falló el armado: el botón principal. Borrador (L34) */
  probarDeNuevo: 'Probar de nuevo',
  noSePudoArmar: 'No se pudieron armar las consignas. Probá de nuevo.',
  /** CQ7a (P1-1): el título de la etapa de error (con el aviso debajo). */
  errorTitulo: 'No pudimos seguir con el trabajo práctico',
  noSePudoCorregir: 'No se pudo corregir tu trabajo. Tus respuestas siguen acá: probá de nuevo.',
  devolucionTitulo: 'La devolución de tu trabajo',
  devolucionDetalle: 'No hay nota: cada consigna tiene un nivel y una devolución para que sepas qué reforzar.',
  nivel: TRABAJO_PRACTICO_NIVELES,
  nivelDe: (nivel: string) => `Nivel: ${nivel}`,
  /** BK5d · El resumen de arriba de la devolución: «1 Logrado · 2 En proceso · 1 Inicial» (solo los niveles que hay, en ese orden). */
  resumen: (cuantas: { logrado: number; en_proceso: number; inicial: number }) =>
    (['logrado', 'en_proceso', 'inicial'] as const)
      .filter((n) => cuantas[n] > 0)
      .map((n) => `${cuantas[n]} ${TRABAJO_PRACTICO_NIVELES[n]}`)
      .join(' · '),
  /** BK5d · La consigna va plegada en la devolución. */
  verLaConsigna: 'Ver la consigna',
  bien: 'Qué estuvo bien',
  falto: 'Qué faltó',
  sugerencia: 'Para mejorar',
  volver: 'Volver a mi materia',
  guardado: 'Tu progreso en estos temas se actualizó.',
  // Borrador (BW5): el consejo revisa el texto
  /** BW5 · El trabajo por consignas, como en Moodle: navegación, borrador y entrega con aviso de lo que falta. */
  navegacion: 'Consignas',
  pestana: (n: number) => `Consigna ${n}`,
  estado: { sinEmpezar: 'Sin empezar', empezada: 'Empezada', lista: 'Lista' },
  /** Para el lector de pantalla, en cada botón numerado. */
  pestanaConEstado: (n: number, estado: string) => `Consigna ${n}: ${estado.toLowerCase()}`,
  /** En el botón, lo que falta al intentar entregar. */
  faltaEnPestana: 'Falta',
  anterior: 'Anterior',
  siguiente: 'Siguiente',
  guardarBorrador: 'Guardar borrador',
  guardadoRecien: 'Guardado en este dispositivo hace un momento',
  guardadoHace: (min: number) => (min === 1 ? 'Guardado en este dispositivo hace 1 minuto' : `Guardado en este dispositivo hace ${min} minutos`),
  borradorRecuperado: 'Recuperamos tu borrador: seguís donde lo dejaste.',
  minimo: (minimo: number, llevas: number) => `Mínimo ${contar(minimo, 'palabra', 'palabras')} · llevás ${llevas}`,
  faltanConsignas: (numeros: number[]) =>
    numeros.length === 1
      ? `Te falta la consigna ${numeros[0]}: completala para entregar.`
      : `Te faltan las consignas ${numeros.slice(0, -1).join(', ')} y ${numeros[numeros.length - 1]}: completalas para entregar.`,
} as const

/** Ronda T · E1: el simulacro cronometrado. */
export const SIMULACRO = {
  tiempoRestante: (tiempo: string) => `Tiempo restante: ${tiempo}`,
  titulo: 'Simulacro de examen',
  etiqueta: 'Simulacro',
  aviso: (preguntas: number, minutos: number) =>
    `Tenés ${contar(minutos, 'minuto', 'minutos')} para ${contar(preguntas, 'pregunta', 'preguntas')}. El tiempo empieza cuando tocás Empezar; si se acaba, el simulacro termina con lo que respondiste.`,
} as const

/** Ronda T · F2 a F7: los tipos de pregunta "como en Moodle". */
export const TIPOS_MOODLE_TEXTOS = {
  variasCorrectas: {
    consigna: 'Marcá todas las correctas.',
    grupo: 'Opciones: puede haber más de una correcta',
    falto: 'Era correcta y no la marcaste.',
    editor: 'Opciones — marcá todas las correctas',
  },
  emparejamiento: {
    consigna: 'Elegí la pareja de cada uno.',
    elegir: 'Elegí…',
    pareja: (izquierda: string) => `Pareja de: ${izquierda.slice(0, 80)}`,
    correcta: (derecha: string) => `Correcta: ${derecha}`,
    editor: 'Pares — cada uno con su pareja',
    izquierda: (n: number) => `Elemento ${n}`,
    derecha: (n: number) => `Pareja del elemento ${n}`,
    distractores: 'Respuestas de más',
    distractoresEditor: 'Respuestas de más (opcional) — una por línea',
  },
  ordenamiento: {
    consigna: 'Ordená con las flechas.',
    lista: 'Elementos para ordenar',
    subir: (texto: string) => `Subir: ${texto.slice(0, 60)}`,
    bajar: (texto: string) => `Bajar: ${texto.slice(0, 60)}`,
    iba: (lugar: number, texto: string) => `En el lugar ${lugar} iba: ${texto}`,
    editor: 'Elementos en el orden correcto — uno por línea',
    lugar: (n: number) => `Lugar ${n}`,
    /** LS355 · lo que oye quien usa un lector de pantalla después de mover un elemento. */
    movido: (texto: string, lugar: number, total: number) => `${texto.slice(0, 60)}: lugar ${lugar} de ${total}`,
  },
  huecos: {
    consignaSeleccionar: 'Elegí la palabra de cada hueco.',
    consignaArrastrar: 'Tocá una palabra y después el hueco donde va.',
    elegir: 'Elegí…',
    hueco: (n: number) => `Hueco ${n}`,
    huecoCon: (n: number, palabra: string | null) => (palabra ? `Hueco ${n}: ${palabra}. Tocalo para sacarla.` : `Hueco ${n}: vacío`),
    banco: 'Palabras para poner',
    tocaPalabra: 'Tocá una palabra.',
    tocaHueco: (palabra: string) => `Ahora tocá el hueco donde va "${palabra}". Para soltarla, tocala de nuevo.`,
    /** LS355 · anuncios para el lector de pantalla: tomar, poner, sacar y soltar una palabra. */
    anuncio: {
      tomaste: (palabra: string) => `Tomaste «${palabra}». Elegí un hueco, o elegila de nuevo para soltarla.`,
      puesta: (palabra: string, hueco: number) => `Pusiste «${palabra}» en el hueco ${hueco}.`,
      sacada: (palabra: string, hueco: number) => `Sacaste «${palabra}» del hueco ${hueco}.`,
      soltaste: (palabra: string) => `Soltaste «${palabra}».`,
    },
    correctas: (palabras: string[]) => `Correctas, en orden: ${palabras.join(' · ')}`,
    editorTexto: 'Texto — los huecos como [[1]], [[2]], [[3]]…',
    editorPalabras: 'Palabras — primero la de cada hueco, en orden; después las de más. Una por línea',
  },
  palabraFaltante: {
    editorTexto: 'Oración — el hueco como [[1]]',
  },
  calculada: {
    correcta: 'Correcta con estos valores',
    tolerancia: (t: number) => `se acepta ±${Math.round(t * 1000) / 10} %`,
    plantilla: 'Plantilla',
    formula: 'Fórmula',
    editorPlantilla: 'Enunciado — los datos como {a}, {b}…',
    editorFormula: 'Fórmula (como en Moodle: + - * / pow() sqrt()…)',
    editorRango: (nombre: string) => `Rango de {${nombre}}: mínimo y máximo`,
    noCierra: 'La fórmula o los comodines no cierran: revisalos. Mientras tanto, queda como estaba.',
    otrosValores: 'Sortear otros valores',
  },
  masTipos: {
    sugerido: 'Sugerido para esta materia',
    titulo: 'Más tipos (como en Moodle)',
    detalle: 'Se exportan a Moodle tal cual (Moodle XML). En GIFT, los que no existen ahí van adaptados.',
    elegidos: (n: number) => (n === 1 ? '1 elegido' : `${n} elegidos`),
  },
  /** BO4: el primer toque reemplaza al tipo que venía por defecto. */
  reemplazo: (nuevo: string, anterior: string) => `Elegiste ${nuevo}. Sacamos ${anterior}, que venía marcado. Podés sumar más tipos.`,
} as const

/** Ronda T · F1: exportar a Moodle, en XML o en GIFT. */
export const EXPORTAR_MOODLE = {
  boton: 'Exportar a Moodle',
  exportando: 'Exportando…',
  // Borrador L43 · C560
  conPlanPago: 'Con un plan pago',
  xml: 'Moodle XML (.xml)',
  xmlDetalle: 'Recomendado: lleva todos los tipos de pregunta.',
  gift: 'GIFT (.txt)',
  giftDetalle: 'El formato de siempre. No lleva ordenar ni arrastrar, y los gráficos van descriptos en texto.',
  /** EQB4.2 · Las cortas las corrige la IA en MaestrIA; en Moodle, por coincidencia exacta. */
  cortas: (n: number) => (n === 1 ? 'En Moodle esta pregunta se corrige por coincidencia exacta.' : `En Moodle estas ${n} preguntas se corrigen por coincidencia exacta.`),
} as const

/** Ronda T · C2: pagar desde la app (Mercado Pago Checkout Pro). */
/** Tanda AB · AB8: la garantía de 14 días, en /admin/planes (solo lectura; el reintegro es a mano en Mercado Pago). */
export const GARANTIA = {
  titulo: 'Candidatos a la garantía',
  detalle: 'Pagaron hace 14 días o menos y ningún alumno practicó desde el pago. El reintegro se hace a mano desde Mercado Pago.',
  ninguno: 'Ningún pago de los últimos 14 días está en esa situación.',
  sinDato: 'Sin dato: la tabla de pagos (migración 039) no está en esta base.',
  quedan: (dias: number) => (dias === 0 ? 'último día' : dias === 1 ? 'queda 1 día' : `quedan ${dias} días`),
  pagoMp: (id: string) => `pago MP ${id}`,
} as const

/** Borrador L39 (C531): /admin/planes con buscador, formulario plegado y confirmación antes de acreditar. */
export const PLANES_ADMIN = {
  buscar: 'Buscar por nombre o mail',
  verTodos: 'Ver todos',
  sinResultados: (q: string) => `Nadie coincide con «${q}».`,
  /** Borrador L39 (C532) */
  sinNombre: 'Sin nombre',
  abrirFormulario: 'Acreditar un pago',
  abrirFormularioDe: (docente: string) => `Acreditar un pago de ${docente}`,
  confirmar: {
    titulo: (docente: string) => `¿Acreditar el pago de ${docente}?`,
    detalle: (plan: string, hasta: string, nota: string) => `${plan} · ${hasta}${nota ? ` · ${nota}` : ''}. Revisalo antes de seguir: se anota en sus notas.`,
    planAula: (cursos: number) => (cursos === 1 ? 'Aula, 1 curso' : `Aula, ${cursos} cursos`),
    planParticular: (nivel: string) => `Particular, ${nivel}`,
    hastaDias: (dias: number) => (dias === 1 ? 'por 1 día' : `por ${dias} días`),
    hastaFecha: (fecha: string) => `hasta el ${fecha}`,
    si: 'Sí, acreditar',
    no: 'No acreditar',
    enviando: 'Acreditando…',
  },
} as const

/** Tanda AC · AC5: el aviso de los lunes (lib/aviso-semanal.ts). */
export const AVISO_SEMANAL = {
  titulo: 'Tu resumen de la semana',
  ver: 'Ver Esta semana',
} as const

/** Tanda AC · AC1/AC5: los avisos guardados de la campanita (lib/avisos-guardados-server.ts). */
export const AVISOS_GUARDADOS = {
  muro: {
    titulo: 'Un alumno nuevo quiso entrar y tu plan gratis está completo',
    detalle: (evidencia: string) => `${evidencia} Sumá hasta 5 alumnos con el plan Particular.`,
  },
} as const

export const PAGAR = {
  titulo: 'Pagar',
  plan: 'Plan',
  precioDeLista: 'Precio',
  descuento: (porcentaje: number) => `Descuento (${porcentaje} %)`,
  /** COM3 · Texto de Mauro (21/12): el beneficio automático, con el número de MAESTRIA_DESCUENTO_INSTITUTO_PCT. */
  beneficioDelInstituto: (porcentaje: number) => `Beneficio para estudiantes de tu instituto: ${porcentaje} % off`,
  /** COM3: el código que no se aplica porque el beneficio del instituto es mayor (no se suman). */
  codigoNoHaceFalta: 'No hace falta: tu beneficio es mayor.',
  /** COM3: el monto cambió entre el resumen y el pago; se muestra el nuevo antes de cobrar. */
  montoCambio: 'El monto cambió. Revisá el total nuevo y volvé a tocar Pagar.',
  total: 'Total',
  tenesUnCodigo: '¿Tenés un código?',
  aplicar: 'Aplicar',
  codigoAplicado: (codigo: string, porcentaje: number) => `${codigo}: ${porcentaje} % de descuento`,
  pagarConMercadoPago: 'Pagar con Mercado Pago',
  yendo: 'Te llevamos a Mercado Pago…',
  seguro: 'El pago lo procesa Mercado Pago. MaestrIA no ve ni guarda los datos de tu tarjeta.',
  entrar: 'Entrá con tu cuenta de docente para pagar',
  sinCheckout: 'Por ahora el pago es con el link de Mercado Pago.',
  /** Borrador L63 */
  ejemploDeCodigo: 'FUNDADORA-…',
  /** Borrador L59 (K16) */
  sinPrecio: 'Este plan todavía no está a la venta. Escribinos y te lo habilitamos.',
  /** Borrador L63 (ux83): sin WhatsApp no se invita a escribir. */
  sinPrecioSinContacto: 'Este plan todavía no está a la venta.',
  /** Borrador L63 (ux77): hay precio pero ninguna forma de pagar. */
  todaviaNoSePuede: 'Todavía no se puede pagar desde acá.',
  /** Borrador L63 (ux87): bajo el resumen del pase del alumno, qué trae. */
  paseIncluye: (hasta: string) => `Con el pase tenés simulacros y seguís practicando hasta el ${hasta}.`,
  /** Borrador L59 (K15) */
  enRevision: 'Tu pago está en revisión. Si en 5 días no se acredita, escribinos y lo resolvemos.',
  montoCero: 'Con ese código no hay nada que pagar: escribile a Mauro y te lo acredita.',
  pedidoInvalido: 'Ese plan no existe.',
  /** COM4c: el pase del instituto durante el piloto. */
  yaEsGratis: 'Esta materia es gratis durante el piloto. No hace falta pagar.',
  /** COM4c: ya tiene un pase que llega hasta el final de ese turno. */
  yaTenesElPase: 'Ya tenés un pase que cubre este período. No hace falta pagar de nuevo.',
  /** BO2 · El pase se paga con esta declaración, en el momento de pagar (no al entrar a «Me preparo solo»). Texto para que Mauro apruebe. */
  declaracionAdulto: 'Soy mayor de 18 o un adulto responsable paga.',
  declaracionFalta: 'Tildá la declaración para poder pagar.',
  linkFijo: 'Pagar con el link de Mercado Pago',
  linkFijoDetalle: 'Después de pagar, Mauro te acredita el plan a mano (suele ser en el día).',
  escribileAMauro: 'Escribile a Mauro para pagar con tu código',
  escribile: 'Escribile a Mauro',
  mensajeWhatsApp: (plan: string, codigo: string | null) =>
    `Hola, quiero pagar ${plan || 'un plan'} de MaestrIA${codigo ? ` con el código ${codigo}` : ''}.`,
  noSePudo: 'No pudimos armar el pago. Probá de nuevo en un rato.',
  /** BI4: el código cubre todo el pase, sin pasar por Mercado Pago. */
  canje: { regalado: 'Tu código cubre todo el pase: no hay nada que pagar.', activar: 'Activar mi pase', activando: 'Activando…', otraMateria: 'Ya usaste este código para otra materia. Con el pase seguís en esta.', noSePuedeCanjear: 'Por ahora no podemos activar el pase con este código. Escribinos y lo resolvemos.',
    /** Borrador L63: lo canjeó con una cuenta que borró; no tiene ningún pase. */
    yaUsadoAntes: 'Ya usaste este código antes. Si querés seguir, podés sacar el pase.',
    /** Borrador L66 · Lo mismo sin cómo cobrar el pase. */
    yaUsadoAntesSinCobro: 'Ya usaste este código antes.' },
  // /precios/gracias
  gracias: {
    aprobado: 'Listo, tu pago se acreditó',
    aprobadoDetalle: 'Ya podés seguir con tu plan. Se ve en tu avatar, arriba a la derecha.',
    pendiente: 'Tu pago está en proceso',
    /** Borrador L62 · Cupón en efectivo generado y sin pagar. */
    cupon: 'Falta pagar el cupón',
    cuponDetalle: 'Pagalo en el local de cobranza que elegiste. Cuando Mercado Pago lo confirme, se acredita solo.',
    rechazado: 'El pago no se pudo hacer',
    rechazadoDetalle: 'Mercado Pago lo rechazó. Podés probar otra vez con otro medio de pago.',
    /** Borrador L52 (C628a) · Cancelado no es rechazado. */
    cancelado: 'El pago se canceló',
    canceladoDetalle: 'Podés armarlo de nuevo.',
    /** Borrador L52 (C628b) */
    intentarDeNuevo: 'Intentar de nuevo',
    /** Borrador L40 · Pendiente hace más de 7 días. */
    vencido: 'Este pago venció',
    vencidoDetalle: 'Pasaron más de 7 días desde que lo iniciaste. Si no lo pagaste, armá el pago de nuevo. Si ya lo pagaste, se acredita solo cuando Mercado Pago lo confirme.',
    noEncontrado: 'No encontramos ese pago',
    volverAlPanel: 'Volver a mi panel',
    volverAPrecios: 'Volver a Precios',
    // E2: el pase por materia del alumno.
    aprobadoPase: 'Ya tenés el pase de esta materia: el plan completo y los simulacros hasta el examen.',
    volverAMiMateria: 'Volver a mi materia',
  },
  // Campanita y admin
  aviso: { titulo: 'Se acreditó tu pago', detalle: (descripcion: string) => descripcion || 'Tu plan ya está activo' },
  admin: {
    titulo: 'Últimos pagos',
    ninguno: 'Todavía no hay pagos desde la app.',
    /** Borrador L32 · El pago de una cuenta que se borró (también en /admin/salud). */
    cuentaBorrada: 'Cuenta borrada',
    /** Borrador L32 · El estado de un pago aprobado que no se pudo acreditar porque la cuenta se borró. */
    sinAcreditar: 'Sin acreditar · hay que devolverlo',
    /** Borrador L32 · El pago sin persona cuya devolución ya llegó de Mercado Pago. */
    devuelto: 'Devuelto',
    /** Borrador L40 · Pendiente hace más de 7 días. */
    vencido: 'Vencido sin acreditar',
    estado: { pendiente: 'Pendiente', aprobado: 'Acreditado', rechazado: 'Rechazado', cancelado: 'Cancelado' },
  },
} as const

/** BV2 · /admin/instituciones: el instituto del portal (nombre, link, carreras, programas asignados y la llave). Solo admin. */
export const ADMIN_INSTITUCIONES = {
  titulo: 'Instituciones',
  // Borrador L59.
  irADocentes: 'Ir a docentes',
  detalle: 'El portal de cada instituto: su link, sus carreras y los programas que se ven. Se prende cuando está listo.',
  faltaMigracion: 'Falta correr la migración 074 en esta base.',
  noSePudo: 'No se pudieron leer las instituciones.',
  variableApagada: 'El portal está apagado en todo MaestrIA: falta la variable.',
  vistaDocente: 'Ver la vista docente de ejemplo',
  lista: {
    titulo: 'Institutos',
    vacia: 'Todavía no hay institutos. Creá el primero.',
    sinSlug: 'Sin link todavía',
    portalPrendido: 'Portal prendido',
    portalApagado: 'Portal apagado',
    programas: (asignados: number, publicados: number) =>
      `${asignados === 1 ? '1 programa asignado' : `${asignados} programas asignados`} · ${publicados === 1 ? '1 publicado' : `${publicados} publicados`}`,
    /** Aprobado por el consejo (L57), C686: abre el editor. */
    abrir: 'Editar',
  },
  nueva: {
    titulo: 'Nuevo instituto',
    boton: 'Crear instituto',
    creando: 'Creando…',
  },
  volver: 'Volver a Instituciones',
  datos: {
    titulo: 'Datos del instituto',
    nombre: 'Nombre',
    slug: 'Link del instituto',
    slugAyuda: 'De 3 a 40 letras minúsculas, números y guiones. Es la parte final del link.',
    slugUsar: 'Usar el sugerido',
    descripcion: 'Descripción corta',
    guardar: 'Guardar datos',
    guardando: 'Guardando…',
    guardado: 'Datos guardados.',
    avisoLink: 'El portal está prendido: si cambiás el link, el viejo deja de funcionar.',
  },
  carreras: {
    titulo: 'Carreras, en orden',
    detalle: 'Así se ordenan en la portada. Las carreras de los programas que no estén acá van después.',
    nueva: 'Nueva carrera',
    agregar: 'Agregar carrera',
    vacia: 'Todavía no hay carreras.',
    subir: (n: string) => `Subir ${n}`,
    bajar: (n: string) => `Bajar ${n}`,
    quitar: (n: string) => `Quitar ${n}`,
    quedo: (n: string, lugar: number) => `${n} quedó en el lugar ${lugar}`,
  },
  asignar: {
    titulo: 'Programas del instituto',
    detalle: 'Tildá los que se ven en la portada. Un programa está en un solo instituto: si lo tildás acá, sale del otro.',
    vacia: 'Todavía no hay programas cargados.',
    borrador: 'No se ve hasta que lo publiques',
    guardar: 'Guardar programas',
    guardando: 'Guardando…',
    guardado: 'Programas guardados.',
    enOtro: (instituto: string) => `Está en ${instituto}; si lo tildás, sale de ahí`,
    /** L20-c · El año de cada programa en su fila. Borrador (L20). */
    anio: (n: number) => anioDeCursada(n),
    sinAnio: 'Sin año',
    /** Borrador L39 (C530) */
    deEste: 'De este instituto',
    paraSumar: 'Para sumar',
    buscar: 'Buscar materia',
    enOtros: (n: number) => `En otro instituto (${n})`,
    /** Borrador L63 (ux78): en «Para sumar», plegados y sin casilla. */
    archivados: (n: number) => `Archivados (${n})`,
    sinDeEste: 'Todavía no hay ninguno. Tildá en «Para sumar» y guardá.',
    sinParaSumar: 'No queda ninguno para sumar.',
    sinResultados: 'Ninguna materia coincide con lo que buscaste.',
  },
  llave: {
    titulo: 'Portal',
    prendido: 'El portal está prendido: cualquiera con el link puede entrar sin cuenta.',
    apagado: 'El portal está apagado: el link da página no encontrada.',
    prender: 'Prender el portal',
    apagar: 'Apagar el portal',
    necesitaSlug: 'Para prenderlo, guardá primero el link del instituto.',
    cambiado: 'Listo.',
  },
  /** L19-c · Lo que muestra la portada con lo guardado. Borrador (L19). */
  resumen: {
    titulo: 'Qué ve quien abre el link',
    seVen: (n: number) => (n === 0 ? 'No se ve ninguna materia.' : n === 1 ? 'Se ve 1 materia.' : `Se ven ${n} materias.`),
    /** C404 · Con el portal apagado (por la llave o por la variable) la cuenta va en condicional. */
    seVerian: (n: number) => (n === 0 ? 'No se vería ninguna materia.' : n === 1 ? 'Se vería 1 materia.' : `Se verían ${n} materias.`),
    apagado: 'Por ahora nadie lo ve: el portal de este instituto está apagado.',
    apagadoGlobal: 'El portal de la plataforma está apagado: por ahora nadie ve este link.',
    sinMaterias: 'El portal está prendido y quien abra el link no va a encontrar ninguna materia. Para que aparezcan, publicá un programa, tildalo en «Programas del instituto» y guardá.',
    noSeVen: (n: number) => (n === 1 ? '1 programa asignado no se ve: no está publicado.' : `${n} programas asignados no se ven: no están publicados.`),
    otrasMaterias: (n: number) =>
      n === 1 ? '1 materia cae en «Otras materias»: su programa no dice el año.' : `${n} materias caen en «Otras materias»: sus programas no dicen el año.`,
    sinGuardar: 'Hay cambios sin guardar en los programas. Este resumen muestra lo último que guardaste.',
    abrir: 'Abrir el portal',
    /** Solo para lectores de pantalla, después de «Abrir el portal». */
  },
  link: {
    titulo: 'Link del portal',
    copiar: 'Copiar link',
    copiado: 'Link copiado.',
    noSePudoCopiar: 'No se pudo copiar. Seleccionalo y copialo a mano.',
  },
  confirmar: {
    cancelar: 'Cancelar',
    guardar: 'Sí, guardar',
    apagarTitulo: (instituto: string) => `¿Apagar el portal de «${instituto}»?`,
    apagarDetalle: 'El link deja de funcionar al instante: quien lo abra va a ver página no encontrada.',
    apagarBoton: 'Sí, apagar el portal',
    /** Borrador L39 (C532) */
    apagando: 'Apagando…',
    programasTitulo: (instituto: string) => `¿Guardar los programas de «${instituto}»?`,
    quitados: (n: number) => (n === 1 ? 'Vas a sacar 1 programa: deja de verse en la portada.' : `Vas a sacar ${n} programas: dejan de verse en la portada.`),
    movidos: (n: number) => (n === 1 ? 'Vas a pasar 1 programa desde otro instituto: sale de ahí.' : `Vas a pasar ${n} programas desde otros institutos: salen de ahí.`),
    /** Borrador L37 (C519): no se pudieron contar los cursos. */
    cursosSinCuenta: 'Si hay cursos del instituto sobre este programa, se cierran para siempre.',
    /** Borrador L39 (C530): cursos abiertos sobre los programas que salen, con el instituto de esos cursos. */
    cursos: (n: number, programas: number, instituto: string) => {
      const sobre = programas === 1 ? 'este programa' : 'estos programas'
      const volver = programas === 1 ? 'asignarlo' : 'asignarlos'
      return n === 1
        ? `Se cierra para siempre 1 curso de «${instituto}» armado sobre ${sobre}: sus alumnos salen y dejan de compartir. Volver a ${volver} no lo reabre.`
        : `Se cierran para siempre ${n} cursos de «${instituto}» armados sobre ${sobre}: sus alumnos salen y dejan de compartir. Volver a ${volver} no los reabre.`
    },
    linkTitulo: (instituto: string) => `¿Cambiar el link de «${instituto}»?`,
    linkDetalle: 'El link viejo deja de funcionar: quien lo tenga guardado va a ver página no encontrada.',
    linkBoton: 'Sí, cambiar el link',
  },
  errores: {
    datos: 'Revisá el nombre y el link: el nombre no puede estar vacío y el link lleva de 3 a 40 letras minúsculas, números y guiones.',
    slugRepetido: 'Ese link ya lo usa otro instituto. Probá con otro.',
    noExiste: 'No encontramos ese instituto.',
    sinSlug: 'Para prenderlo hace falta el link del instituto.',
    noSePudoGuardar: 'No se pudo guardar. Probá de nuevo en un momento.',
    pedido: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.',
  },
  /** COM4b · El calendario del instituto: las mesas y los cuatrimestres, con sus fechas. De acá salen los pases (COM4c). */
  calendario: {
    titulo: 'Calendario',
    detalle: 'Cada pase vence en la fecha “Hasta” del turno que cubre.',
    faltaMigracion: 'Falta correr la migración 081 en esta base.',
    vacio: 'Sin calendario, los pases del instituto no se ofrecen. Agregá un turno para ofrecerlos.',
    tipos: { mesa: 'Mesa de examen', cuatrimestre: 'Cuatrimestre' },
    turno: (n: number) => `Turno ${n}`,
    tipo: 'Tipo',
    nombre: 'Nombre',
    nombreAyuda: 'Por ejemplo: Mesa de febrero. De 2 a 60 letras.',
    desde: 'Desde',
    hasta: 'Hasta',
    fechaAyuda: '“Hasta” incluye ese día.',
    agregar: 'Agregar turno',
    quitar: (n: string) => `Quitar ${n}`,
    sinNombre: 'Sin nombre',
    tope: (maximo: number) => `Llegaste al máximo de turnos (${maximo}).`,
    guardar: 'Guardar calendario',
    guardando: 'Guardando…',
    guardado: 'Calendario guardado.',
    errores: {
      forma: 'Revisá este turno: falta el tipo o algún dato.',
      nombre: 'El nombre lleva de 2 a 60 letras.',
      fecha: 'Elegí una fecha válida.',
      orden: 'La fecha «Desde» no puede ser después de «Hasta».',
      pisa: 'Este turno se pisa con otro del mismo tipo.',
      tope: 'Hay demasiados turnos: el máximo es 12.',
    },
  },
} as const

/** BR1 · /admin/programas: cargar, revisar y publicar programas para compartir con un link. */
export const PROGRAMAS_ADMIN = {
  titulo: 'Programas',
  detalle: 'Subí el programa de una materia, revisalo y publicalo: te queda un link para pasar por WhatsApp. Cada alumno recibe su propia copia del temario.',
  faltaMigracion: 'Falta correr la migración 071 en esta base.',
  noSePudo: 'No se pudieron leer los programas.',
  estados: { borrador: 'Borrador', publicado: 'Publicado', archivado: 'Archivado' },
  subir: {
    titulo: 'Subir programas',
    /** Aprobado por el consejo (L57). C683. */
    detalle: 'PDF, Word o foto. Podés elegir varios. Cada archivo se lee con IA (tiene costo) y queda como borrador.',
    etiqueta: 'Archivos de programas',
    boton: 'Leer programas',
    leyendo: (n: number) => (n === 1 ? 'Leyendo 1 programa…' : `Leyendo ${n} programas…`),
    sinArchivos: 'Elegí al menos un archivo.',
    /** BR11 · El selector del sistema (en vez del input nativo, que sale en el idioma del navegador). */
    elegir: 'Elegir archivos',
    ningunoElegido: 'Todavía no elegiste ningún archivo.',
    fallo: (archivo: string, motivo: string) => `${archivo}: ${motivo}`,
    resumen: (ok: number, mal: number) =>
      mal === 0
        ? ok === 1
          ? 'Se leyó 1 programa. Revisalo antes de publicar.'
          : `Se leyeron ${ok} programas. Revisalos antes de publicar.`
        : `Se leyeron ${ok} y ${mal === 1 ? 'falló 1' : `fallaron ${mal}`}.`,
  },
  /** Aprobado por el consejo (K20). Un programa vacío, sin archivo ni IA. */
  aMano: {
    detalle: 'Sin archivo: creás el programa vacío y escribís las unidades y los temas. No usa IA.',
    etiqueta: 'Nombre de la materia',
    boton: 'Cargar a mano',
    creando: 'Creando…',
    unidadSembrada: 'Unidad nueva',
    temaSembrado: 'Tema nuevo',
  },
  lista: {
    titulo: 'Programas cargados',
    vacia: 'Todavía no cargaste ningún programa.',
    abrir: 'Revisar',
    /** BR11 · «5 alumnos entraron», solo para los publicados (y archivados con alumnos). */
    alumnos: (n: number) => (n === 1 ? '1 alumno entró' : `${n} alumnos entraron`),
    sinAlumnos: 'Todavía no entró nadie',
    temas: (n: number) => (n === 1 ? '1 tema' : `${n} temas`),
    unidades: (n: number) => (n === 1 ? '1 unidad' : `${n} unidades`),
    sinCarrera: 'Sin carrera',
    anio: (n: number) => anioDeCursada(n),
    /** Borrador (L19) · C403: el instituto del programa, en su fila. */
    portal: (instituto: string) => `Portal: ${instituto}`,
    /** BW1b · La marca de un borrador que pidió un alumno desde el portal. */
    pedido: (fecha: string, anio: number | null) => ['Pedido por un alumno', fecha, anio ? anioDeCursada(anio) : null].filter(Boolean).join(' · '),
    /** Borrador L39 (C528): la sección de arriba con los borradores que pidieron. */
    pedidos: 'Pedidos de materia',
  },
  editor: {
    volver: 'Volver a Programas',
    /** Borrador L39 (C525). */
    irAlBanco: 'Ir al banco de preguntas',
    /** Aprobado por el consejo (L57), C685: al abrir un pedido, si a quien lo pidió se le avisa. */
    avisoDelPedido: { sinAviso: 'No dejó aviso: la materia va a aparecer en el portal cuando la publiques.', seManda: 'Se le manda un mail al publicar.' },
    /** Borrador L39 (C528): solo en un borrador que pidió un alumno desde el portal. */
    pedidoDeAlumno: (fecha: string, anio: number | null) => `Lo pidió un alumno el ${fecha}${anio ? ` (${anioDeCursada(anio)})` : ''}. Revisá las unidades y los temas antes de publicarlo.`,
    alumnosYNumeros: 'Ver cómo les va a los alumnos',
    datos: 'Datos de la materia',
    nombre: 'Nombre de la materia',
    carrera: 'Carrera o profesorado',
    anio: 'Año',
    anioVacio: 'Sin año',
    nivel: 'Nivel',
    temario: 'Unidades y temas',
    temarioDetalle: 'Corregí lo que la lectura entendió mal. Lo que publiques es lo que copia cada alumno.',
    nombreDeUnidad: (n: number) => `Nombre de la unidad ${n}`,
    nombreDeTema: (u: number, t: number) => `Tema ${t} de la unidad ${u}`,
    sumarUnidad: 'Sumar unidad',
    sumarTema: (u: number) => `Sumar tema a la unidad ${u}`,
    borrarUnidad: (u: number) => `Borrar la unidad ${u}`,
    borrarTema: (u: number, t: number) => `Borrar el tema ${t} de la unidad ${u}`,
    subirUnidad: (u: number) => `Subir la unidad ${u}`,
    bajarUnidad: (u: number) => `Bajar la unidad ${u}`,
    subirTema: (u: number, t: number) => `Subir el tema ${t} de la unidad ${u}`,
    bajarTema: (u: number, t: number) => `Bajar el tema ${t} de la unidad ${u}`,
    unidadNueva: 'Unidad nueva',
    temaNuevo: 'Tema nuevo',
    guardar: 'Guardar cambios',
    guardando: 'Guardando…',
    guardado: 'Guardado.',
    archivoDeOrigen: (nombre: string) => `Leído de: ${nombre}`,
    /** Anuncios de la región viva al reordenar y borrar. */
    unidadSubio: (u: number, pos: number) => `La unidad ${u} subió a la posición ${pos}.`,
    unidadBajo: (u: number, pos: number) => `La unidad ${u} bajó a la posición ${pos}.`,
    temaSubio: (t: number, pos: number) => `El tema ${t} subió a la posición ${pos}.`,
    temaBajo: (t: number, pos: number) => `El tema ${t} bajó a la posición ${pos}.`,
    unidadBorrada: (nombre: string) => `Unidad borrada: ${nombre}.`,
    temaBorrado: 'Tema borrado.',
    unidadSumada: 'Unidad sumada.',
    temaSumado: 'Tema sumado.',
    recargar: 'Recargar',
  },
  /** Borrador (L19) · C403: la línea bajo el título del programa (en qué portal está y si ahí se ve). */
  portal: {
    sinInstituto: 'No está en ningún portal.',
    seVe: (instituto: string) => `Se ve en el portal de ${instituto}.`,
    sinPublicar: (instituto: string) => `Es de ${instituto}: se va a ver en su portal cuando esté publicado.`,
    apagado: (instituto: string) => `Es de ${instituto}, pero no se ve en el portal porque está apagado.`,
    ver: (instituto: string) => `Ver ${instituto}`,
    asignar: 'Asignarlo a un instituto',
  },
  estado: {
    titulo: 'Estado',
    publicar: 'Publicar',
    publicarDeNuevo: 'Publicar de nuevo',
    archivar: 'Archivar',
    /** BR9 · El aviso bajo «Guardar cambios» con el programa publicado, y el diálogo de «Archivar». Salen de BR2: la materia del alumno es una copia. */
    guardarPublicado: 'Los alumnos que ya entraron conservan su copia del temario. Los cambios valen para quienes entren desde ahora.',
    /** LS444 · Dice cuál programa se archiva. */
    archivarTitulo: (nombre: string) => `¿Archivar el programa "${nombre}"?`,
    archivarDetalle:
      'El link deja de funcionar: quien lo abra va a ver «Este link ya no está activo». Quienes ya entraron siguen con su materia y su propia copia del temario. Si lo publicás de nuevo, el link es el mismo.',
    archivarSinGuardar: 'Tenés cambios sin guardar: se pierden si archivás. Guardalos antes.',
    /** Borrador L37 (C519): no se pudieron contar los cursos. */
    archivarCursosSinCuenta: 'Si hay cursos del instituto sobre este programa, se cierran para siempre.',
    /** Borrador L38 (C521): guardar un publicado que deja de ser Superior cierra sus cursos del instituto. */
    cambiarNivelTitulo: (nombre: string, nivel: string) => `¿Guardar «${nombre}» con nivel ${nivel}?`,
    /** Borrador L38 (C521). `null`: no se pudieron contar los cursos. */
    cambiarNivelCursos: (n: number | null) =>
      n === null
        ? 'Si hay cursos del instituto armados sobre este programa, se cierran para siempre: sus alumnos salen y dejan de compartir. Volver a Superior no los reabre.'
        : n === 1
          ? 'El curso del instituto armado sobre este programa se cierra para siempre: sus alumnos salen y dejan de compartir. Volver a Superior no lo reabre.'
          : `Los ${n} cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Volver a Superior no los reabre.`,
    /** Borrador L38 (C521) */
    cambiarNivelConfirmar: 'Guardar y cerrar',
    /** Borrador L38 (C521) */
    cambiarNivelCancelar: 'Cancelar',
    /** Borrador (L37), C509: solo con cursos del instituto abiertos sobre el programa. */
    archivarCursos: (n: number) =>
      n === 1
        ? 'El curso del instituto armado sobre este programa se cierra para siempre: sus alumnos salen y dejan de compartir. Publicarlo de nuevo no lo reabre.'
        : `Los ${n} cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Publicarlo de nuevo no los reabre.`,
    archivarCancelar: 'Cancelar',
    archivarConfirmar: 'Archivar',
    publicado: 'Publicado. Ya podés pasar el link.',
    archivado: 'Archivado. El link muestra «Este link ya no está activo».',
    /** Borrador (L19) · C403: las variantes para un programa asignado a un instituto. */
    publicadoEnPortal: (instituto: string) => `Publicado. Ya se ve en el portal de ${instituto}.`,
    publicadoPortalApagado: (instituto: string) => `Publicado. Ya podés pasar el link. En el portal de ${instituto} todavía no se ve: está apagado.`,
    archivarEnPortal: (instituto: string) => `Mientras esté archivado, no se va a ver en el portal de ${instituto}.`,
  },
  compartir: {
    titulo: 'Link para compartir',
    detalle: 'Si le sumás un código, el alumno entra con su descuento ya aplicado.',
    codigo: 'Código de descuento (opcional)',
    codigoAyuda: 'Letras, números y guiones. Si el formato no es válido, no se suma al link.',
    /** BR11 · La línea de estado al escribir el código. */
    codigoVer: 'Ver los códigos',
    codigoEstado: {
      formato: 'Ese código no tiene un formato válido: el link va sin descuento.',
      ok: (porcentaje: number, meses: number | null, quedan: number) =>
        `Código válido: ${porcentaje} % ${meses === null ? 'sin límite de tiempo' : `por ${meses} ${meses === 1 ? 'mes' : 'meses'}`}. ${quedan === 1 ? 'Queda 1 uso' : `Quedan ${quedan} usos`}.`,
      no_existe: 'Ese código no está entre los códigos de descuento: el alumno no tendría descuento.',
      inactivo: 'Ese código está desactivado: el alumno no tendría descuento.',
      vencido: 'Ese código venció: el alumno no tendría descuento.',
      agotado: 'Ese código ya se usó todas las veces que se podía: el alumno no tendría descuento.',
      no_aplica: 'Ese código no vale para el pase del alumno: no tendría descuento.',
      se_termino: 'Ese código ya no da descuento: el alumno no tendría descuento.',
    },
    link: 'Link',
    copiarLink: 'Copiar link',
    copiarMensaje: 'Copiar mensaje para WhatsApp',
    copiado: 'Copiado.',
    noSePudoCopiar: 'No se pudo copiar. Seleccioná el texto y copialo a mano.',
    sinPublicar: 'El link aparece al publicar.',
  },
  errores: {
    sinUnidades: 'El programa necesita al menos una unidad.',
    demasiadasUnidades: (tope: number) => `Hay demasiadas unidades (máximo ${tope}).`,
    unidadSinNombre: (n: number) => `La unidad ${n} no tiene nombre.`,
    unidadSinTemas: (nombre: string) => `La unidad «${nombre}» no tiene temas.`,
    demasiadosTemas: (nombre: string, tope: number) => `La unidad «${nombre}» tiene demasiados temas (máximo ${tope}).`,
    nombreLargo: (nombre: string) => `Un nombre es demasiado largo: «${nombre.slice(0, 40)}…».`,
    sinNombre: 'Poné el nombre de la materia.',
    anioInvalido: 'El año tiene que ser un número entero entre 1 y 10, o quedar vacío.',
    nivelInvalido: 'Elegí un nivel: Primario, Secundario o Superior.',
    estadoInvalido: 'Ese cambio de estado no se puede hacer.',
    noExiste: 'Ese programa no existe.',
    sinArchivos: 'No llegó ningún archivo.',
    demasiadosArchivos: (tope: number) => `Subí hasta ${contar(tope, 'archivo', 'archivos')} por vez.`,
    pedidoGrande: 'Los archivos pesan demasiado juntos. Subí menos por vez (cada programa, hasta 5 MB).',
    noSePudoLeer: 'No se pudo leer el archivo.',
    noSePudoGuardar: 'No se pudo guardar. Probá de nuevo.',
    cambioAjeno: 'Alguien cambió este programa. Recargá la página para ver lo último.',
    cuerpoGrande: 'Los cambios son demasiado grandes.',
    // Borrador L62.
    textoDeRelleno: 'Antes de publicar, cambiá «Unidad nueva» y «Tema nuevo» por los nombres reales.',
  },
  /** El texto que Mauro pega en WhatsApp. */
  mensajeWhatsApp: (nombre: string, link: string) =>
    `Hola. Armé el temario de ${nombre} en MaestrIA para que practiques: sin nota y a tu ritmo. Empezás gratis. Entrá con tu cuenta de Google desde acá: ${link}`,
} as const

/** Ronda T · C1: /admin/codigos. */
export const CODIGOS_ADMIN = {
  titulo: 'Códigos de descuento',
  detalle: 'Un código baja el precio al pagar desde Precios. Un uso es una persona; quien ya lo usó lo vuelve a aplicar mientras duren sus meses.',
  faltaMigracion: 'Falta correr la migración 038 para usar los códigos.',
  noSePudo: 'No se pudieron leer los códigos.',
  crear: 'Crear un código',
  crearBoton: 'Crear',
  creando: 'Creando…',
  creado: 'Código creado.',
  ninguno: 'Todavía no hay códigos.',
  activo: 'Activo',
  inactivo: 'Desactivado',
  desactivar: 'Desactivar',
  activar: 'Volver a activar',
  marcaFundadora: 'marca Fundadora',
  usadoPor: 'Lo usaron:',
  aplica: { particular: 'Plan Particular', aula: 'Plan Aula', pase_alumno: 'Pase de alumno', todos: 'Todos los planes' },
  /** Borrador L42 (C550) · Con la misma mayúscula que «Para». */
  forma: { mensual: 'Mensual', pase: 'Pase', ambos: 'Mensual o pase' },
  /** Borrador L42 (C550) */
  noSePudoCambiar: 'No se pudo cambiar el código. Probá de nuevo.',
  accionDe: (accion: string, codigo: string) => `${accion} ${codigo}`,
  meses: (n: number) => (n === 1 ? 'por 1 mes' : `por ${n} meses`),
  sinLimiteDeMeses: 'sin límite de meses',
  usos: (hechos: number, maximos: number) => `${hechos} de ${maximos} ${maximos === 1 ? 'uso' : 'usos'}`,
  vence: (fecha: string) => `vence el ${fecha}`,
  campos: {
    codigo: 'Código',
    porcentaje: 'Descuento (%)',
    aplica: 'Para',
    forma: 'Forma',
    meses: 'Meses',
    usos: 'Usos',
    vence: 'Vence',
    fundadora: 'Marca Fundadora',
    nota: 'Nota',
    notaEjemplo: 'Para Silvana, primera fundadora',
  },
} as const

/** Ronda T · B1: lo que el plan gratis no tiene. */
export const PLANES_GRATIS = {
  verPlanes: 'Mirá los planes en Precios.',
  irAPrecios: 'Ver los planes',
} as const

/** Ronda T · A3: el área de la materia y el carácter de cada unidad. */
export const AREA_DE_LA_MATERIA = {
  /** LS6 · Sin «área» ni «prácticas»: `queMateria` es «Es una materia de Lengua…», `accion` sigue a «van a». */
  renglon: (queMateria: string, accion: string) => `${queMateria}: las preguntas de práctica van a ${accion}.`,
  nosParece: (queMateria: string, accion: string) => `Nos parece que ${queMateria.charAt(0).toLowerCase()}${queMateria.slice(1)}: las preguntas de práctica van a ${accion}.`,
  esUnaMateriaDe: (area: string) => `Es una materia de ${area}`,
  esUnaMateriaDeOtroTipo: 'Es una materia de otro tipo',
  cambiar: 'Cambiar de materia',
  cambiarArea: 'Cambiar de materia (elegí el tipo)',
  elegirArea: '¿De qué tipo es esta materia?',
  /** LS12 · La complejidad de la ficha, legible; la clave es el valor guardado sin tildes ni género. */
  complejidad: { basic: 'Básica', intermedi: 'Intermedia', avanzad: 'Avanzada', alt: 'Avanzada', baj: 'Básica', medi: 'Intermedia' },
  caracter: { cuantitativo: 'Con cálculos', conceptual: 'Conceptual', mixto: 'Mixta' },
  caracterAyuda: {
    cuantitativo: 'Se evalúa con cálculos y problemas',
    conceptual: 'Se evalúa con conceptos y casos, sin cuentas',
    mixto: 'Conceptos y algo de cálculo',
  },
  cambiarCaracter: (unidad: string, actual: string) => `${actual}: ${unidad}. Cambiar cómo se evalúa`,
  elegirCaracter: 'Cómo se evalúa esta unidad',
  guardado: 'Listo, lo cambiamos.',
  noSeGuardo: 'No se pudo guardar. Probá de nuevo.',
  // A4: las tarjetas de modo del selector, según el área.
  modoTeorico: 'Conceptos, definiciones y relaciones entre ideas.',
  modoPractico: (practicas: string) => `Aplicar lo aprendido: ${practicas}.`,
  modoMixto: 'Las dos cosas en la misma tarea.',
} as const

/** Ronda T · B2: el estado del plan en el avatar y en el menú de la cuenta. */
export const DISTINTIVO_DEL_PLAN = {
  planParticular: 'Plan Particular',
  planAula: 'Plan Aula',
  tope: 'tope',
  bloques: (n: number) => (n === 1 ? '1 bloque' : `${n} bloques`),
  cursos: (n: number) => (n === 1 ? '1 curso' : `${n} cursos`),
  deAlumnos: (usados: number, total: number) => `${usados} de ${contar(total, 'alumno', 'alumnos')}`,
  deCuestionarios: (usados: number, total: number) => `${usados} de ${contar(total, 'cuestionario', 'cuestionarios')}`,
  venceEl: (fecha: string) => `vence el ${fecha}`,
  venceEnDias: (dias: number) => (dias <= 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `Vence en ${dias} días`),
  estadoPago: (plan: string) => plan.toLowerCase().replace('plan ', 'plan '),
  prueba: 'Prueba',
  pruebaQuedan: (dias: number) => (dias === 1 ? 'Prueba · queda 1 día' : `Prueba · quedan ${dias} días`),
  estadoPrueba: (dias: number) => (dias === 1 ? 'en prueba, queda 1 día' : `en prueba, quedan ${dias} días`),
  gratis: 'plan gratis',
  gratisTitulo: 'Plan gratis',
  /** Borrador L51 (C640). */
  teQuedan: (quedan: number, total: number) => `${quedan === 1 ? 'Te queda' : 'Te quedan'} ${quedan} de ${contar(total, 'tarea', 'tareas')} (cada 30 días)`,
  /** Borrador L66 · En «Hoy», con las tareas agotadas. */
  volvesAArmar: (dia: string) => `MaestrIA vuelve a armar el ${dia}`,
  estadoVencido: 'el plan venció',
  vencioTitulo: 'Tu plan venció',
  /** Borrador L52 (C623). */
  vencioDetalle: TUS_ALUMNOS_CON_EL_PLAN_VENCIDO,
  fundadora: 'Docente fundadora',
  elegirUnPlan: 'Elegir un plan',
  renovar: 'Renovar',
  pasateAUnPlan: 'Pasate a un plan',
} as const

/**
 * Ronda U · U1 — Los tipos pedidos que no salieron, con el porqué. El nombre
 * del tipo va en minúscula dentro de la frase ("de tipo calculada").
 */
/** BL3 · Los topes de escrituras (429) que pone el proxy. El texto llega al cliente por `pedirJson` (campo `error`). */
export const TOPES = {
  vasMuyRapido: 'Vas muy rápido: probá de nuevo en un rato.',
  codigos: 'Se probaron muchos códigos desde esta conexión. Probá de nuevo en un rato.',
  /** LS289: lo que va a la IA (temas, contexto, preguntas previas) pasó el tope de entrada. */
  pedidoGrande: 'El pedido es demasiado grande. Elegí menos temas o acortá el texto y probá de nuevo.',
} as const

export const TIPOS_PEDIDOS = {
  titulo: 'No salieron todos los tipos que pediste',
  sinCalculos: (tipo: string) => `No armamos preguntas de tipo ${tipo.toLowerCase()} porque esta unidad no tiene cálculos.`,
  noSalio: (tipo: string) => `No pudimos armar preguntas de tipo ${tipo.toLowerCase()} esta vez. Probá de nuevo o cambiá una a mano.`,
  noEntra: (tipos: string[]) =>
    `Pediste más tipos que preguntas: quedaron afuera ${tipos.map((t) => t.toLowerCase()).join(', ')}. Sumá preguntas para que entren todos.`,
} as const

/** Ronda V · V1: de qué canal llegó cada persona. */
export const ORIGEN = {
  porCanal: 'Por canal',
  porCanalDetalle: 'De qué link llegó cada persona (la primera visita). Los que se registraron sin link, o antes de que existiera, van en "sin dato".',
  columnas: { canal: 'Canal', docentes: 'Docentes', alumnos: 'Alumnos', conTarea: 'Mandaron una tarea', conAlumnos: 'Con alumnos' },
  sinDato: 'Sin dato',
  vacio: 'Todavía no hay nadie registrado.',
  canal: 'Canal',
  links: {
    titulo: 'Links para difundir',
    detalle: 'Un link por canal. Quien entra por ahí queda anotado con ese canal cuando se registra (30 días). Si es la recomendación de un docente, sumale su código.',
    ref: 'Código de referido (opcional)',
    copiar: 'Copiar',
    copiado: 'Copiado',
  },
} as const

/** Tanda AA · AA2: el anuncio de Meta y el criterio de verificación del análisis Founder, en /admin/embudo. */
export const CRITERIO_DE_VERIFICACION = {
  meta: {
    titulo: 'Anuncio de Meta',
    detalle: 'Los docentes que llegaron por el link del anuncio (origen=meta), y debajo uno por anuncio (ref=AD-…).',
    columnas: { anuncio: 'Anuncio', visitas: 'Visitas', registros: 'Registros', conAlumno: 'Con 1 alumno o más', pagando: 'Pagando' },
    total: 'Total Meta',
    sinAnuncio: 'Sin nombre de anuncio',
    visitasSinDato: 'La app no registra visitas: se miran en el administrador de anuncios de Meta.',
    vacio: 'Todavía nadie se registró desde el anuncio.',
  },
  titulo: 'Criterio de verificación',
  detalle: (activados: number, pagando: number) =>
    `Meta al 31/1: ${contar(activados, 'profe activado', 'profes activados')} y ${pagando} pagando, 3 de ellos fuera de tu red (eso lo sabés vos). Hasta entonces, la pauta de MaestrIA queda en $0.`,
  columnas: { docentes: 'Docentes', activados: 'Activados', conTercerAlumno: 'Con 3.er alumno', pagando: 'Pagando' },
  activadoEs: 'Activado: una materia propia y 2 alumnos que practicaron en sus primeros 7 días.',
} as const

/** AG7 · Las partes que distinguen a dos tareas con el mismo nombre (lib/etiqueta-de-tarea.ts). */
export const ETIQUETA_DE_TAREA = {
  preguntas: (n: number) => (n === 1 ? '1 pregunta' : `${n} preguntas`),
  numero: (n: number) => `n.º ${n}`,
} as const

/** AG3 · El inicio del docente: lo urgente de hoy y los accesos directos. */
export const INICIO_DOCENTE = {
  titulo: 'Para hoy',
  examen: { boton: 'Armar práctica', etiqueta: (nombre: string) => `Armar práctica para ${nombre}` },
  sinAprobar: {
    texto: (n: number) => (n === 1 ? 'Tenés 1 tarea sin aprobar.' : `Tenés ${n} tareas sin aprobar.`),
    boton: 'Revisar tareas',
    etiqueta: (n: number) => (n === 1 ? 'Revisar tareas: 1 sin aprobar' : `Revisar tareas: ${n} sin aprobar`),
  },
  sinPracticar: {
    uno: (a: string) => `${a} no practicó esta semana.`,
    dos: (a: string, b: string) => `${a} y ${b} no practicaron esta semana.`,
    varios: (a: string, b: string, mas: number) => `${a}, ${b} y ${mas} más no practicaron esta semana.`,
    /** AT6b · Con muchos, la cuenta y no los nombres. */
    muchos: (n: number) => `${n} alumnos no practicaron por su cuenta esta semana.`,
    boton: 'Ver quién no practicó',
    etiqueta: 'Ver quién no practicó esta semana',
  },
  /** BF5 · Quién entregó la tarea esta semana, por nombre. */
  entregaron: {
    uno: (a: string) => `${a} entregó la tarea esta semana.`,
    dos: (a: string, b: string) => `${a} y ${b} entregaron la tarea esta semana.`,
    varios: (a: string, b: string, mas: number) => `${a}, ${b} y ${mas} más entregaron la tarea esta semana.`,
    muchos: (n: number) => `${n} alumnos entregaron la tarea esta semana.`,
    boton: 'Ver quién entregó',
    etiqueta: 'Ver quién entregó la tarea esta semana',
    /** EQB4.1 · Cada cifra dice de qué tarea es y sobre cuántos: «23 de 24 entregaron «Tarea 1» · 10 de 24, «Tarea 2»». */
    primeraTarea: (entregaron: number, de: number, titulo: string) => `${entregaron} de ${de} ${entregaron === 1 ? 'entregó' : 'entregaron'} «${titulo}»`,
    /** EQB9.5 · La tarea que más falta, y el resto contado: «1 de 1 entregó «Lengua 2 · El cuento» y 1 tarea más». */
    yMasTareas: (frase: string, n: number) => `${frase} y ${n === 1 ? '1 tarea más' : `${n} tareas más`}`,
  },
  /** EQC8.2 · La tarea que venció y no entregaron todos. `dia`: «hoy», «ayer», «el lunes» o «el lunes pasado». */
  vencida: {
    texto: (n: number, titulo: string, dia: string) => `${n} no ${n === 1 ? 'entregó' : 'entregaron'} «${titulo}», que venció ${dia}.`,
    yMas: (n: number) => (n === 1 ? 'Hay 1 tarea vencida más con entregas pendientes.' : `Hay ${n} tareas vencidas más con entregas pendientes.`),
    hoy: 'hoy',
    ayer: 'ayer',
    el: (diaDeSemana: string) => `el ${diaDeSemana}`,
    elPasado: (diaDeSemana: string) => `el ${diaDeSemana} pasado`,
    boton: 'Ver quién',
    etiqueta: (titulo: string) => `Ver quién no entregó «${titulo}»`,
  },
  /** C502 · La tarea que cerró y qué erraron. Borrador (L36) */
  cerro: {
    texto: (n: number, titulo: string, donde = '') => `Cerró «${titulo}»${donde}: ${n === 1 ? '1 pregunta la erró' : `${n} preguntas las erró`} la mitad o más.`,
    boton: 'Armar un repaso',
    etiqueta: (titulo: string, donde = '') => `Armar un repaso de «${titulo}»${donde}`,
    /** Solo con el mismo título en dos grupos. El vocabulario va sobre la frase, nunca sobre el nombre; particular no habla de grupos. */
    donde: (grupo: string, particular: boolean, v: Vocabulario) => (particular ? ` en ${grupo}` : ` ${v('en el grupo')} ${grupo}`),
  },
  /** BM2a · Respuestas largas esperando corrección: hasta que el docente confirma, el alumno no ve su nota. */
  corregir: {
    texto: (n: number) => (n === 1 ? '1 respuesta larga para corregir.' : `${n} respuestas largas para corregir.`),
    boton: 'Corregir',
    etiqueta: (n: number) => (n === 1 ? 'Corregir la respuesta larga que espera' : `Corregir las ${n} respuestas largas que esperan`),
  },
  /** BO3 · Respuestas cortas que la IA dio por malas (o no pudo corregir): la docente las revisa y el intento se recalcula. */
  revisarCortas: {
    texto: (n: number) => (n === 1 ? '1 respuesta corta para revisar.' : `${n} respuestas cortas para revisar.`),
    boton: 'Revisar cortas',
    etiqueta: (n: number) => (n === 1 ? 'Revisar cortas: 1 respuesta para revisar' : `Revisar cortas: ${n} respuestas para revisar`),
  },
  /** L14-d · Una nota baja (el mejor intento) en una tarea de la semana. Borrador (L14): para que Mauro lo apruebe. */
  notaBaja: {
    uno: (nombre: string, nota: string, tarea: string) => `${nombre} sacó ${nota} en «${tarea}».`,
    varios: (n: number, minima: number, tarea: string) => `${contar(n, 'alumno sacó', 'alumnos sacaron')} menos de ${minima} en «${tarea}».`,
    botonUno: 'Ver lo que erró',
    botonVarios: 'Ver las notas',
    etiquetaUno: (nombre: string, tarea: string) => `Ver lo que erró ${nombre} en «${tarea}»`,
    etiquetaVarios: (tarea: string) => `Ver las notas de «${tarea}»`,
  },
  /** LS5 · Alguien está rindiendo ahora: la línea de arriba de «Para hoy». */
  rindiendo: {
    texto: (n: number) => (n === 1 ? '1 alumno rindiendo ahora.' : `${n} alumnos rindiendo ahora.`),
    boton: 'Ver en vivo',
    etiqueta: (n: number) => (n === 1 ? 'Ver en vivo al alumno que está rindiendo' : `Ver en vivo a los ${n} alumnos que están rindiendo`),
  },
  avisos: {
    texto: (n: number) => (n === 1 ? 'Tenés 1 aviso sin leer en la campanita.' : `Tenés ${n} avisos sin leer en la campanita.`),
    boton: 'Ver avisos',
    etiqueta: (n: number) => `Ver avisos sin leer (${n})`,
  },
} as const

/** AN3 · La primera pantalla del docente: cuatro accesos grandes y el buscador. */
export const ACCESOS_GRANDES = {
  etiqueta: 'Lo que más usás',
  /** Borrador (L27), C443: un solo verbo, como la pestaña y el título. */
  generar: 'Armar tarea',
  agregarAlumno: 'Agregar alumno',
  misTareas: 'Mis tareas',
  misAlumnos: 'Mis alumnos',
  misCursos: 'Mis cursos',
  /** El plegable de «Tus primeros pasos» cuando la lista sigue incompleta. */
  primerosPasos: {
    mostrar: 'Tus primeros pasos',
    /** «Tus primeros pasos · 1 de 5»: lo que se ve en el botón plegado. */
    conteo: (hechos: number, total: number) => `Tus primeros pasos · ${hechos} de ${total}`,
    detalle: 'Ver la guía',
    ocultar: 'Ocultar la guía',
  },
} as const

/** Ronda V · V2: la materia de ejemplo. */
export const MATERIA_DE_EJEMPLO = {
  probar: 'Probar con una materia de ejemplo',
  titulo: 'Probá con una materia de ejemplo',
  detalle: 'Elegí un área y en un momento tenés una materia con un grupo de alumnos ficticios que ya respondieron una tarea y un diagnóstico. Así ves la ficha, el diagnóstico y la planilla sin cargar nada. No cuenta para tu plan y la borrás con un botón.',
  areas: {
    matematica: 'Matemática',
    economia: 'Economía',
    antropologia: 'Antropología',
    enfermeria: 'Enfermería',
    derecho: 'Derecho',
    didactica: 'Didáctica',
  },
  creando: 'Armando el ejemplo… son unos 20 segundos',
  noSePudo: 'No se pudo armar el ejemplo. Probá de nuevo.',
  activo: (materia: string) => `Tenés la materia de ejemplo ${materia}. Los alumnos son ficticios: no cuentan para tu plan ni te avisan nada.`,
  borrar: 'Borrar el ejemplo',
  borrando: 'Borrando…',
  confirmar: '¿Borrar la materia de ejemplo? Se borran la materia, el grupo, los alumnos ficticios y sus respuestas. Lo tuyo no se toca.',
  cancelar: 'Cancelar',
  /** LS444 · El título del diálogo dice qué materia se borra. */
  borrarDialogo: { titulo: (materia: string) => `¿Borrar la materia de ejemplo "${materia}"?` },
  /** LS336 · El borrado falló en el servidor: la confirmación sigue abierta. */
  noSeBorro: 'No se pudo borrar el ejemplo. Probá de nuevo.',
} as const

/** Ronda V · V3: los referidos. */
export const REFERIDOS = {
  titulo: 'Recomendá MaestrIA',
  detalle: 'Pasale tu link a otro docente. Si se registra con él y paga su primer plan, a vos te sumamos 30 días y a él le hacemos un 10 % de descuento en ese primer pago.',
  tuCodigo: 'Tu código',
  tuLink: 'Tu link',
  copiar: 'Copiar el link',
  copiado: 'Copiado',
  compartir: 'Mandarlo por WhatsApp',
  mensaje: (link: string) => `Estoy usando MaestrIA para armar las tareas y ver qué le falta a cada alumno. Si te registrás con este link, tenés 10 % de descuento en tu primer pago: ${link}`,
  resumen: (registrados: number, pagaron: number, dias: number) =>
    registrados === 0
      ? 'Todavía nadie se registró con tu link.'
      : `${registrados === 1 ? '1 docente se registró' : `${registrados} docentes se registraron`} con tu link; ${pagaron === 1 ? '1 pagó' : `${pagaron} pagaron`}. Ganaste ${contar(dias, 'día', 'días')}.`,
  aviso: {
    titulo: 'Te sumamos 30 días',
    detalle: 'Un docente que se registró con tu link pagó su plan.',
  },
} as const

/** Ronda V · V4: el informe para el alumno y la familia. */
export const INFORME_FAMILIA = {
  compartir: 'Compartir informe',
  titulo: 'Compartir el informe',
  detalle: 'Armamos un link de solo lectura, sin cuenta, con lo que hizo, lo que domina y lo que tiene que reforzar. No muestra notas de otros alumnos ni datos de contacto. Vence en 30 días y lo podés revocar cuando quieras.',
  proximosPasos: 'Próximos pasos (los lee la familia)',
  proximosPasosAyuda: 'Por ejemplo: "Repasar ecuaciones antes del parcial del viernes".',
  armar: 'Armar el link',
  armando: 'Armando…',
  listo: 'Listo. Este link se ve una sola vez: copialo o mandalo ahora.',
  copiar: 'Copiar el link',
  copiado: 'Copiado',
  whatsapp: 'Mandarlo por WhatsApp',
  mensaje: (nombre: string, link: string) => `Hola, te comparto cómo viene ${nombre}. Lo podés abrir y también imprimir o guardar en PDF:
${link}`,
  activos: 'Links activos',
  sinActivos: 'No hay links activos.',
  venceEl: (fecha: string) => `vence el ${fecha}`,
  /** AO7 · Para distinguir un link de otro. */
  creadoEl: (fecha: string, hora?: string) => `creado el ${fecha}${hora ? ` a las ${hora}` : ''}`,
  /** BM2k · El último que se armó en esta sesión. */
  recienArmado: 'recién armado',
  /** AO7 · De dónde sale el examen del informe. */
  enElInforme: (materia: string | null, fecha: string) => (materia ? `En el informe va el examen: ${materia}, ${fecha}` : `En el informe va el examen del ${fecha}`),
  sinExamen: 'Todavía no cargaste la fecha del examen.',
  cargarExamen: 'Cargala en la ficha',
  visto: 'ya lo abrieron',
  noVisto: 'todavía no lo abrieron',
  revocar: 'Revocar',
  noSePudo: 'No se pudo armar el link. Probá de nuevo.',
  /** BM2b: cerrar el diálogo con el link a la vista sin haberlo copiado ni mandado (no se vuelve a ver). */
  confirmarCierre: {
    pregunta: 'Todavía no copiaste el link. Si cerrás, vas a tener que armar otro.',
    copiar: 'Copiar el link',
    cerrarIgual: 'Cerrar igual',
  },
  pagina: {
    titulo: (nombre: string) => `Cómo viene ${nombre}`,
    materias: (materias: string) => `En ${materias}`,
    /** EQB39.3 · Las tareas se cuentan aparte de la práctica. */
    hizoTareas: (n: number) => (n === 1 ? 'Hizo 1 tarea.' : `Hizo ${n} tareas.`),
    practico: (n: number) => (n === 0 ? 'Todavía no practicó.' : n === 1 ? 'Practicó 1 vez.' : `Practicó ${n} veces.`),
    verLosOtros: (n: number) => (n === 1 ? 'Ver el otro' : `Ver los otros ${n}`),
    ultimaVez: (fecha: string) => `La última vez fue el ${fecha}.`,
    // AK3: la nota es de las tareas; lo practicado por su cuenta va aparte y sin nota.
    tareas: (nota: string) => `En las tareas de este período: nota ${nota}.`,
    sinTareas: 'Todavía sin tareas hechas.',
    /** EQB37.1b · Entregó y no hay nota todavía. */
    porCorregir: (n: number) => (n === 1 ? 'Entregó 1 tarea; falta que su docente la corrija.' : `Entregó ${n} tareas; falta que su docente las corrija.`),
    practicaPropia: (n: number, mejora: number | null) =>
      `Practicó por su cuenta ${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}${mejora !== null && mejora > 0 ? ' y fue acertando más' : ''}.`,
    dominados: 'Lo que ya domina',
    aReforzar: 'Lo que tiene que reforzar',
    enCamino: 'Lo que está trabajando',
    /** EQD1.3 · Con varias materias, lo que no se sabe de cuál es. */
    otrosTemas: 'Otros temas',
    nada: 'Todavía sin datos.',
    proximosPasos: 'Próximos pasos',
    pie: (fecha: string) => `Informe de solo lectura armado con MaestrIA. Este link vale hasta el ${fecha}.`,
    /** AO6 · Lo que viene: el examen con los días que faltan. */
    examen: (fecha: string, materia: string | null, dias: number) =>
      `${materia ? `Examen de ${materia}` : 'Examen'}: ${fecha} (${dias === 0 ? 'es hoy' : dias === 1 ? 'falta 1 día' : `faltan ${dias} días`}).`,
    loQueViene: 'Lo que viene',
    imprimir: 'Descargar en PDF / Imprimir',
    ayudaImprimir: 'En el cuadro de impresión elegí «Guardar como PDF» para bajarlo.',
    noExiste: 'Este link no existe, venció o el docente lo revocó.',
    noExisteDetalle: 'Pedile al docente uno nuevo.',
  },
} as const

/** Ronda V · V5: la portada pública para los tres públicos. */
export const PORTADA = {
  titular: 'Tu alumno llega a la mesa sabiendo qué le falta',
  bajada: 'Cargás tu programa, MaestrIA arma las tareas de tu materia, sea cual sea, y te muestra tema por tema qué tiene que reforzar cada alumno. Ellos practican con explicaciones que les dicen en qué se equivocaron.',
  empezar: 'Empezar gratis',
  tengoCodigo: 'Tengo un código de mi profe',
  /** Borrador L45 (C571) · Los enlaces del pie de la portada. */
  pie: { etiqueta: 'Más de MaestrIA', precios: 'Precios', ayuda: 'Ayuda', novedades: 'Novedades' },
  caminosTitulo: '¿Cuál es tu caso?',
  caminos: {
    particulares: {
      titulo: 'Doy clases particulares',
      detalle: 'Cada alumno con su ficha: qué practicó, qué domina y qué le falta. Le mandás tareas en un minuto y le compartís a la familia un informe de cómo viene.',
      boton: 'Empezar con mis alumnos',
      captura: 'La ficha de un alumno, con lo que domina y lo que tiene que reforzar',
    },
    curso: {
      titulo: 'Doy clases en un curso',
      detalle: 'Un grupo por curso, un diagnóstico para saber de dónde parte cada uno y la planilla con quién hizo qué. Exportás a Moodle cuando quieras.',
      boton: 'Empezar con mi curso',
      captura: 'El diagnóstico de un grupo, tema por tema',
    },
    examen: {
      titulo: 'Me preparo solo para un examen',
      detalle: 'Subís el programa de tu materia, ponés la fecha del examen y te armamos un plan con la práctica de cada día y simulacros cronometrados.',
      boton: 'Armar mi plan',
      captura: 'El plan hasta el examen, con la práctica del día',
    },
  },
  video: 'Mirá cómo funciona',
  testimonios: 'Lo que dicen los docentes',
  datosDeEjemplo: 'Las capturas son de una materia de ejemplo: los alumnos son ficticios.',
  entrar: 'Entrar',
} as const

/** Borrador L63 (§35) · El muro que ve la alumna de una docente particular: para ella no hay «grupo». */
export const MURO_PARTICULAR = {
  sinLugar: 'Tu profe no tiene lugar para más alumnos por ahora. Avisale.',
} as const

/**
 * Tandas AA3 + AB2: /profes, la página a la que llega el anuncio de Meta.
 * Oferta v3 del análisis Founder (docs/founder/offer.md): empezar gratis con 2
 * alumnos; la venta pasa adentro, cuando el docente ve que practican.
 * Prohibido acá (tests): «30 días», «revisando», «IA que corrige todo».
 */
export const PROFES = {
  titulo: (cupoGratis: number) => `Empezá gratis con ${contar(cupoGratis, 'alumno', 'alumnos')}.`,
  /** Borrador L60 (L60-5): en bajada, puntos, ángulos, pantallas y descripción, nada que la app no haga. */
  bajada: 'Las tareas salen solo con tu OK.',
  puntos: [
    'Subís tu programa en PDF, Word o una foto desde tu cuenta, y MaestrIA arma la práctica por tema.',
    'Podés revisar las preguntas antes de mandar la tarea. Si se traba, el alumno puede pedir una pista para seguir.',
    'Cada lunes ves en MaestrIA quién practicó, quién no y qué les falta a quienes practicaron.',
  ],
  /** BU2: título y bajada por ángulo del kit de anuncios; entran por `utm_content` (`a1-…`) o `?a=1|2|3`. Lo demás de la página es igual. */
  /**
   * L6 · Cada ángulo trae también sus 3 pasos, con el énfasis de su título. Todo sale de lo que ya dice /profes (los puntos y las
   * pantallas): no hay funciones nuevas. En el ángulo 3 el paso final ya no repite la bajada («qué tema le falta a cada uno»): dice
   * lo que se ve en vivo.
   */
  angulos: {
    a1: {
      titulo: 'Llegá a clase sabiendo qué le falta.',
      bajada: 'De cada alumno ves qué le sale y qué le cuesta.',
      pasos: [
        'Subís tu programa en PDF, Word o una foto desde tu cuenta, y MaestrIA arma la práctica por tema.',
        'Podés revisar las preguntas antes de mandar la tarea. Si se traba, el alumno puede pedir una pista para seguir.',
        'Cada lunes ves quién practicó y quién no, y llegás a clase sabiendo qué reforzar.',
      ],
    },
    a2: {
      titulo: 'Las tareas salen solo con tu OK.',
      bajada: 'Podés revisar las preguntas de cada tarea antes de mandarla.',
      pasos: [
        'Subís tu programa en PDF, Word o una foto desde tu cuenta, y MaestrIA arma la práctica por tema.',
        'Podés aprobar, editar o quitar cada pregunta. Si el alumno se traba, puede pedir una pista para seguir.',
        'Cada lunes ves en MaestrIA quién practicó, quién no y qué les falta a quienes practicaron.',
      ],
    },
    a3: {
      titulo: 'Cada lunes, quién practicó y quién no.',
      bajada: 'Y qué les falta a quienes practicaron, sin planillas.',
      pasos: [
        'Subís tu programa en PDF, Word o una foto desde tu cuenta, y MaestrIA arma la práctica por tema.',
        'Podés revisar las preguntas antes de mandar la tarea. Si se traba, el alumno puede pedir una pista para seguir.',
        'Mientras practican ves cómo van, en vivo: quién empezó, quién terminó y las respuestas a medida que llegan.',
      ],
    },
  },
  empezar: (cupoGratis: number) => `Empezar gratis con ${contar(cupoGratis, 'alumno', 'alumnos')}`,
  /** El ancla, chica y abajo. Con el precio del bloque si está cargado; sin la variable, sin número. */
  ancla: (monto: string | null, cupoGratis: number, alumnosPorBloque: number) =>
    monto
      ? `¿Más de ${contar(cupoGratis, 'alumno', 'alumnos')}? ${monto} por mes, para ${alumnosPorBloque}. Menos que una clase.`
      : `¿Más de ${contar(cupoGratis, 'alumno', 'alumnos')}? Menos que una clase por mes, para ${alumnosPorBloque}.`,
  /** Borrador L63 (§35) · Junto al botón. La forma con email solo cuando el ingreso por email está prendido. */
  comoSeEntra: (conEmail: boolean) =>
    conEmail ? 'Entrás con Google o con tu email. No pedimos tarjeta.' : 'Entrás con tu cuenta de Google. No pedimos tarjeta.',
  video: 'Mirá cómo funciona',
  datosDeEjemplo: 'Alumnos ficticios, de una materia de ejemplo.',
  videoDetalle: '30 segundos: generar, revisar, mandar y ver en vivo.',
  /** AU1: la tarjeta de ejemplo armada en código (sin la X ni «sin verificar» de la captura vieja). */
  ejemplo: {
    titulo: 'Así ve a cada alumno',
    /** Borrador L63 (§35) · El rótulo de la ficha con nombre ficticio. */
    rotulo: 'Ejemplo',
    alumno: 'Joaquín Benítez',
    alumnoDetalle: 'Actividad de este alumno dentro del grupo.',
    precision: 'Precisión por tema',
    temas: [
      { tema: 'Ecuaciones lineales', bien: 4, total: 5 },
      { tema: 'Operaciones con fracciones', bien: 3, total: 4 },
      { tema: 'Potencias y raíces', bien: 2, total: 4 },
      { tema: 'Sistemas de ecuaciones', bien: 1, total: 4 },
    ],
    niveles: { bien: 'Bien', regular: 'Regular', flojo: 'Flojo' },
    aciertos: (bien: number, total: number, porcentaje: number, nivel: string) =>
      `${bien} de ${total} (${porcentaje} %), nivel ${nivel}`,
  },
  pantallas: {
    titulo: 'Lo que vas a ver',
    paraHoy: {
      titulo: 'Para hoy',
      detalle: 'Exámenes que se acercan, quién entregó y quién no practicó.',
      alt: 'La pantalla Para hoy de MaestrIA: exámenes que se acercan, quién no practicó y el resumen de la semana.',
      /** Borrador L63 · El recorte del celular, que no llega a «Esta semana». */
      altCelular: 'Parte de la pantalla Para hoy de MaestrIA: los exámenes que se acercan, quién no practicó esta semana y los avisos sin leer.',
    },
    revision: {
      titulo: 'Revisás cada pregunta',
      detalle: 'Podés aprobar, editar o quitar antes de mandar la tarea.',
      alt: 'La revisión de preguntas de MaestrIA: cada pregunta generada con su respuesta y los botones para aprobarla, editarla o quitarla.',
    },
    enVivo: {
      titulo: 'Ves cómo van, en vivo',
      detalle: 'Quién empezó, quién terminó y en qué pregunta se equivoca.',
      alt: 'El seguimiento en vivo de una tarea en MaestrIA: la lista de alumnos con su avance y las respuestas a medida que llegan.',
    },
  },
  descripcion: 'Empezá gratis con 2 alumnos. Subís tu programa, MaestrIA arma las preguntas y las tareas salen solo con tu OK. Cada lunes ves en MaestrIA quién practicó y quién no.',
} as const

/**
 * BF1 · Lo que dice la imagen para compartir (1200 × 630) de cada ruta pública:
 * una línea de marca, un titular y una bajada. Todo ficticio: ninguna captura.
 */
/**
 * Borrador L61 (M2) · /alumnos, la página del anuncio para quien se prepara solo. Cada línea es algo que la app hace hoy; el
 * cupo gratis llega desde `GRATIS` y no hay precios (salen de las variables, como en /precios).
 */
export const ALUMNOS_LANDING = {
  /** Borrador L62 (ux67) · La pantalla de «Me preparo solo»; la imagen es la de la portada. */
  captura: {
    alt: 'Lo que ya sabés, lo que tenés que reforzar y el plan hasta el examen, con la práctica de hoy',
    titulo: 'Qué te falta',
    detalle: 'Después del diagnóstico ves qué sabés, qué reforzar y qué practicar hoy.',
    datosDeEjemplo: 'La materia y los datos de la captura son de ejemplo.',
  },
  titulo: 'Subí el programa de tu materia y preparate tema por tema',
  bajada: 'MaestrIA arma las preguntas solo con los temas de tu programa.',
  pasos: [
    'Subís el programa de tu materia y ponés la fecha del examen.',
    'Hacés un diagnóstico corto y ves en qué temas estás bien y cuáles te falta reforzar.',
    'Practicás una unidad, varias o todo el programa, y seguís tu avance hasta el día del examen.',
  ],
  empezar: 'Empezar gratis',
  gratis: (diagnosticos: number, practicas: number) =>
    `En cada materia, gratis: ${contar(diagnosticos, 'diagnóstico', 'diagnósticos')} y ${contar(practicas, 'práctica', 'prácticas')}.`,
  /** Borrador L66: el pase vale hasta el examen + 7 (`paseHastaPara`). */
  pase: 'Con el pase de la materia, el plan completo y los simulacros hasta 7 días después del examen.',
  para: 'Para estudiantes de secundaria, terciario o universidad.',
  descripcion: 'Subí el programa de tu materia y preparate tema por tema: un diagnóstico y práctica con preguntas de tus temas. Podés empezar gratis.',
} as const

/** L61-3 (M2) · /institutos, para directivos. Borrador L61 (M2). */
export const INSTITUTOS_LANDING = {
  titulo: 'Gratis para el instituto; tus alumnos practican con tu programa',
  bajada: 'MaestrIA pone los programas de tu instituto en una página propia, para que cada alumno practique sus temas.',
  queIncluye: 'Qué incluye',
  puntos: [
    'Una página de tu instituto con los programas de sus materias.',
    'Los alumnos practican con preguntas de cada programa.',
    'La coordinación ve los totales de los cursos, sin nombres de alumnos.',
  ],
  escribinos: 'Escribinos por WhatsApp',
  /** Borrador L61: el botón cuando no hay número de WhatsApp (va al alta de docente). */
  probar: 'Probalo con tu equipo',
  /** Borrador L62 (ux68): debajo de ese botón, y una vez en el panel de quien llegó de ahí (un instituto lo da de alta un admin). */
  loActivamosNosotros: 'La página del instituto y los totales de la coordinación los activamos nosotros. Mientras tanto, probá MaestrIA con tus cursos.',
  mensajeWhatsApp: 'Hola, quiero saber cómo sumar mi instituto a MaestrIA.',
  piloto: (hasta: string) => `El piloto es gratis hasta el ${hasta}.`,
  descripcion: 'Los programas de tu instituto en una página propia, con práctica para cada materia y totales para la coordinación.',
} as const

export const COMPARTIR = {
  lema: 'Tareas y práctica para cualquier materia',
  profes: {
    titular: (cupoGratis: number) => `Empezá gratis con ${contar(cupoGratis, 'alumno', 'alumnos')}`,
    /** Borrador L60. */
    bajada: 'Subís tu programa, MaestrIA arma las preguntas y las tareas salen solo con tu OK.',
  },
  precios: {
    titular: 'Precios de MaestrIA',
    bajada: 'Empezás gratis y pagás por bloques de alumnos.',
  },
} as const

/** Ronda V · V6: el centro de ayuda. */
export const AYUDA = {
  titulo: 'Ayuda',
  detalle: 'Guías cortas para usar MaestrIA. Las capturas son de una materia de ejemplo: los alumnos son ficticios.',
  volver: 'Todas las guías',
  comoFunciona: '¿Cómo funciona esto?',
  otras: 'Otras guías',
  /** Borrador L45 (C577) · Sin cuenta, las guías van separadas. */
  paraDocentes: 'Para docentes',
  paraAlumnos: 'Para alumnos',
} as const

/** Ronda W · W1: el banco de preguntas del docente. */
export const BANCO = {
  titulo: 'Banco de preguntas',
  detalle: 'Tus preguntas, sin repetidas. Las que guardás con «Guardar en mi banco» las editás acá.',
  /** Borrador L44 (C563) · Van en el bloque de `CargaFallida`: «No pudimos cargar tu banco.» y debajo `aSalvo`. */
  queCargamos: 'tu banco',
  aSalvo: 'Tus preguntas están guardadas. Probá de nuevo.',
  /** LS164 · Con «Armar tarea con estas» ya no hace falta mandar a otra pantalla: el enlace sobraba. */
  paraUsarlas: 'Para usarlas en una tarea, tildalas y tocá «Armar tarea con estas».',
  /** BM2k · Con `banco=1`, debajo del encabezado de Armar. */
  armarConBanco: '¿Querés usar preguntas de tu banco?',
  filtrosTitulo: 'Filtros',
  buscar: 'Buscar en el texto',
  todas: 'Todas',
  filtros: { materia: 'Materia', unidad: 'Unidad', tema: 'Tema', tipo: 'Tipo', valoracion: 'Valoración' },
  valoraciones: { arriba: 'Con pulgar arriba', abajo: 'Con pulgar abajo', sin: 'Sin valorar' },
  resultados: (n: number, total: number) => (n === total ? (n === 1 ? '1 pregunta' : `${n} preguntas`) : `${n} de ${contar(total, 'pregunta', 'preguntas')}`),
  vacio: {
    titulo: 'No hay preguntas con esos filtros',
    detalle: 'Probá con otra búsqueda o sacá algún filtro para volver a ver todo el banco.',
    limpiar: 'Limpiar filtros',
  },
  sinPreguntas: {
    titulo: 'Todavía no tenés preguntas guardadas',
    detalle: 'El banco junta todas las preguntas de tus tareas, sin repetidas, para que las sumes a una tarea nueva. Se llena solo cuando armás tu primera tarea.',
    armar: 'Armar una tarea',
  },
  deCuestionario: (titulo: string) => `De «${titulo}»`,
  /** CR4 · Un alumno reportó la pregunta y el reporte sigue abierto. No dice quién ni qué escribió. */
  reportada: (fecha: string) => `Un alumno la reportó el ${fecha}. Revisala antes de volver a usarla. El motivo está en la página del grupo.`,
  reportadas: (n: number, fecha: string) => `${contar(n, 'alumno', 'alumnos')} la reportaron; el último, el ${fecha}. Revisala antes de volver a usarla. El motivo está en la página del grupo.`,
  cargando: 'Cargando el banco…',
  /** Borrador L69 · El banco lee primero lo más nuevo. */
  soloLasNuevas: 'Estás viendo las preguntas más nuevas. Para buscar también en las anteriores, tocá «Ver más».',
  /** Borrador L69. */
  verMas: 'Ver más',
  sumarCon: (n: number) => (n === 0 ? 'Sumar del banco' : n === 1 ? 'Del banco: 1 pregunta' : `Del banco: ${n} preguntas`),
  elegirTitulo: 'Elegí preguntas del banco',
  elegirDetalle: 'Las que elijas van en la tarea tal cual; MaestrIA arma las que faltan para llegar a la cantidad, sin repetir.',
  /** Borrador L66 · Con el tope de tareas la IA no completa. */
  elegirDetalleConTope: (minimo: number) => `Por ahora se arma solo con las que elijas: tildá ${minimo} o más.`,
  /** Borrador L66 · Lo mismo cuando la materia tiene preguntas en el banco del programa. */
  elegirDetalleConTopeYBancoDelPrograma: 'Por ahora se arma sin IA: con las que elijas y las del banco del programa.',
  soloTemas: 'Solo de los temas elegidos',
  listo: 'Listo',
  quitarTodas: 'Quitar todas',
  elegir: (texto: string) => `Elegir: ${texto.slice(0, 60)}`,
  /** BO5 · Del Banco a una tarea: la barra de lo elegido y el paso de la materia. */
  elegidas: (n: number) => (n === 1 ? '1 pregunta elegida' : `${n} preguntas elegidas`),
  armarConEstas: (n: number) => `Armar tarea con estas (${n})`,
  quitarSeleccion: 'Quitar la selección',
  barraAria: 'Preguntas elegidas para armar una tarea',
  materiaTitulo: '¿Para qué materia es la tarea?',
  materiaDetalle: 'Una tarea es de una sola materia. Elegí cuál y te llevamos a Armar con esas preguntas ya cargadas.',
  materiaEtiqueta: 'Materia de la tarea',
  materiaElegir: 'Elegí una materia',
  materiaConPreguntas: (nombre: string, n: number) => `${nombre} (${n === 1 ? '1 pregunta' : `${n} preguntas`})`,
  materiaAfuera: (n: number) => (n === 1 ? 'Una pregunta elegida es de otra materia y no va en esta tarea.' : `${n} preguntas elegidas son de otras materias y no van en esta tarea.`),
  sinMateria: 'Las preguntas elegidas no tienen una materia de tus temarios, así que no se pueden llevar a una tarea.',
  materiaIr: 'Armar la tarea',
  materiaCancelar: 'Cancelar',
  /** BO5 · Armar, al llegar del Banco. */
  /** EQB3.4 · Llegaron todas las que elegiste: con ellas se arma la tarea, sin IA. */
  cargamosEnteras: (n: number) => `Cargamos ${n === 1 ? 'la pregunta' : `las ${n} preguntas`} de tu banco. La tarea se arma con ${n === 1 ? 'ella' : 'ellas'}, sin IA. Si querés más, sumá del Banco.`,
  /** EQB3.4 · El botón de abajo, con las del Banco enteras. Borrador (L27), C443: también en el repaso, mientras no haga falta IA. */
  armarLaTarea: 'Armar la tarea',
  /** Borrador (L14) · En el botón, cuando lo cargado del Banco alcanza y no hay tema elegido. */
  listasSinTema: (n: number) => contar(n, 'pregunta cargada del Banco', 'preguntas cargadas del Banco'),
  faltanIA: (minimo: number) => `Una tarea lleva al menos ${minimo}: MaestrIA arma las que faltan.`,
  /** La URL traía más preguntas de las que lleva una tarea. */
  llegaronDeMas: (tope: number, pedidas: number) => `Elegiste ${contar(pedidas, 'pregunta', 'preguntas')} y una tarea lleva hasta ${tope}: cargamos ${tope === 1 ? 'la primera' : `las primeras ${tope}`}.`,
  reintentarCarga: 'Reintentar',
  /** BO5b · El Banco: no se puede elegir más de lo que lleva una tarea. */
  tope: (n: number) => `Una tarea lleva hasta ${contar(n, 'pregunta', 'preguntas')}. Sacá alguna para elegir otra.`,
  llegaronMenos: (n: number, de: number) => `Cargamos ${n} de ${de === 1 ? 'la pregunta' : `las ${de} preguntas`} que elegiste: las otras ya no están en tu banco.`,
  noLlegaron: 'No pudimos traer las preguntas de tu banco. Volvé al Banco y probá de nuevo.',
} as const

/** AP3: «Guardar en mi banco» y las preguntas guardadas. */
export const BANCO_GUARDADAS = {
  guardar: 'Guardar en mi banco',
  guardarAria: (n: number) => `Guardar en mi banco (pregunta ${n})`,
  /** El nombre accesible contiene el texto visible: el número va como sufijo. */
  conNumero: (texto: string, n: number) => `${texto} (pregunta ${n})`,
  guardando: 'Guardando…',
  guardada: 'Guardada en tu banco',
  yaEstaba: 'Ya estaba en tu banco',
  noSePudo: 'No se pudo guardar en el banco. Probá de nuevo.',
  etiqueta: 'Guardada',
  soloGuardadas: 'Solo las que guardé',
  soloConAviso: (n: number) => `Solo con aviso de clave (${n})`,
  editar: 'Editar',
  editarAria: (texto: string) => `Editar: ${texto.slice(0, 60)}`,
  borrar: 'Sacar del banco',
  borrarAria: (texto: string) => `Sacar del banco: ${texto.slice(0, 60)}`,
  confirmarBorrar: 'Sí, sacarla',
  noBorrar: 'No, dejarla',
  /** LS444 · Sacar del banco: dice cuál pregunta. */
  confirmarDialogo: {
    titulo: (texto: string) => `¿Sacar del banco "${texto}"?`,
    detalle: 'La pregunta deja de estar en tu banco. Las tareas que ya la usan no cambian. No se puede deshacer.',
  },
  borrada: 'Pregunta sacada del banco.',
  editarTitulo: 'Editar la pregunta guardada',
  editarAviso: 'Cambia solo la copia de tu banco. Las tareas que ya armaste o mandaste con esta pregunta quedan como están.',
  enunciado: 'Enunciado',
  explicacion: 'Explicación',
  opcion: (n: number) => `Opción ${n}`,
  esLaCorrecta: (n: number) => `La opción ${n} es la correcta`,
  sonCorrectas: (n: number) => `La opción ${n} es una de las correctas`,
  verdadero: 'Verdadero',
  falso: 'Falso',
  respuestaCorrecta: 'Respuesta correcta',
  numeroInvalido: 'Escribí un número (por ejemplo 4,5).',
  opcionesUna: 'Opciones: marcá la correcta',
  opcionesVarias: 'Opciones: marcá las correctas',
  respuestasAceptadas: 'Respuestas aceptadas (una por línea)',
  soloTexto: 'De este tipo de pregunta se puede cambiar el enunciado y la explicación.',
  guardar2: 'Guardar cambios',
  cancelar: 'Cancelar',
  editada: 'Cambios guardados en tu banco.',
  noSePudoEditar: 'No se pudieron guardar los cambios.',
} as const

/** Ronda W · W2: duplicar una tarea y mandarla a otro grupo. */
export const DUPLICAR_TAREA = {
  boton: 'Duplicar y mandar',
  botonGrupo: 'Duplicar a otro grupo',
  duplicando: 'Duplicando…',
  noSePudo: 'No se pudo duplicar la tarea. Probá de nuevo.',
} as const

/** Ronda W · W3: importar preguntas desde Moodle. */
export const IMPORTAR_MOODLE = {
  /** EQD7.2 · Sin materias no hay dónde importar; y al terminar, mandar. */
  sinMaterias: 'Antes de importar tenés que crear la materia donde van a quedar las preguntas.',
  crearMateria: 'Crear la materia',
  mandarLaTarea: 'Mandar la tarea',
  /** BB2 · Los tipos de Moodle XML, en palabras de la profe (para decir cuál no se pudo importar). */
  tipoDeMoodle: {
    multichoice: 'Opción múltiple',
    truefalse: 'Verdadero o falso',
    shortanswer: 'Respuesta corta',
    numerical: 'Numérica',
    matching: 'Emparejamiento',
    ordering: 'Ordenamiento',
    gapselect: 'Seleccionar la palabra',
    ddwtos: 'Arrastrar al texto',
    calculated: 'Calculada',
    calculatedsimple: 'Calculada',
    essay: 'Respuesta larga',
    multianswer: 'Cloze',
    description: 'Descripción',
  } as Record<string, string>,
  /** El archivo es más grande que lo que se lee en el navegador (5 MB). */
  archivoGrande: 'El archivo pesa más de 5 MB. Exportá menos preguntas por vez o dividilo en partes.',
  /** LS273b: una tarea lleva hasta `max` preguntas (el servidor también lo frena). */
  demasiadas: (n: number, max: number) => `Tu archivo trae ${contar(n, 'pregunta', 'preguntas')}; una tarea lleva hasta ${max}.`,
  titulo: 'Importar preguntas de Moodle',
  detalle: 'Subí un archivo GIFT o Moodle XML exportado de tu banco de Moodle. Te mostramos qué se puede traer y qué no, y por qué. Elegí si va directo a tu banco de preguntas o a una tarea nueva.',
  materia: 'Materia',
  elegirMateria: 'Elegí la materia',
  noCargoMaterias: 'No pudimos cargar tus materias. Recargá la página y probá de nuevo.',
  archivo: 'Archivo (.gift, .txt o .xml)',
  leyendo: 'Leyendo el archivo…',
  formato: { gift: 'GIFT', xml: 'Moodle XML' },
  resumen: (n: number, salteadas: number, formato: string) =>
    `${formato}: ${n === 1 ? '1 pregunta se puede importar' : `${n} preguntas se pueden importar`}${salteadas ? `; ${salteadas === 1 ? '1 no' : `${salteadas} no`}` : ''}.`,
  seImportan: 'Se importan',
  noSeImportan: 'No se importan',
  tituloDelCuestionario: 'Nombre de la tarea',
  /** Borrador (L17) · `fecha` es d/m en hora argentina; sin materia elegida todavía, va sin ella. */
  tituloPorDefecto: (materia: string | null, fecha: string) => ['Importadas de Moodle', materia, fecha].filter(Boolean).join(' · '),
  /** Borrador (L17) · Se suma al motivo del ensayo que llega sin criterios. */
  formatoDeCriterios: 'Escribilos así: Criterios: uno; dos; tres.',
  guardar: (n: number) => (n === 1 ? 'Importar 1 pregunta' : `Importar ${n} preguntas`),
  guardando: 'Importando…',
  listo: 'Listo: quedaron en Tareas y en tu banco de preguntas.',
  verTareas: 'Ir a Tareas',
  verBanco: 'Ver el banco',
  vacio: 'El archivo no tiene preguntas que se puedan importar.',
  noSePudo: 'No se pudo guardar. Probá de nuevo.',
  /** BB2 · Importar directo al banco. */
  destino: {
    titulo: 'Adónde van',
    banco: 'A mi banco de preguntas',
    bancoDetalle: 'Quedan guardadas para usarlas cuando armes una tarea. Las que ya tenés no se repiten.',
    cuestionario: 'A una tarea nueva',
    cuestionarioDetalle: 'Se arma una tarea con todas, y también quedan en tu banco.',
  },
  /** «Pregunta 4 («Fracciones 2») · Respuesta larga: motivo». */
  lugar: (numero: number | undefined, nombre: string, tipo: string | undefined) =>
    `${numero ? `Pregunta ${numero}` : 'Archivo'}${nombre && nombre !== `Q${numero}` ? ` («${nombre}»)` : ''}${tipo ? ` · ${tipo}` : ''}`,
  banco: {
    comoMandarlas: 'Para mandarlas, marcalas en tu banco y armá una tarea con ellas.',
    armar: 'Elegir preguntas para una tarea',
    revisando: 'Revisando tu banco…',
    resumen: (nuevas: number, repetidas: number, invalidas: number) =>
      `${nuevas === 1 ? '1 pregunta es nueva' : `${nuevas} preguntas son nuevas`}${repetidas ? `; ${repetidas === 1 ? '1 ya está en tu banco' : `${repetidas} ya están en tu banco`}` : ''}${invalidas ? `; ${invalidas === 1 ? '1 no se puede guardar' : `${invalidas} no se pueden guardar`}` : ''}.`,
    repetidas: 'Ya las tenés',
    invalidas: 'No se pueden guardar',
    guardar: (n: number) => (n === 1 ? 'Guardar 1 pregunta en mi banco' : `Guardar ${n} preguntas en mi banco`),
    nadaNuevo: 'No hay preguntas nuevas para guardar.',
    elegirLaMateria: 'Elegí la materia para seguir.',
    motivos: {
      invalida: 'La pregunta quedó mal armada para MaestrIA (falta algo del enunciado o de las respuestas).',
      repetidaEnElArchivo: 'Está dos veces en el archivo.',
      yaEstaba: 'Ya está en tu banco.',
    },
    listo: (guardadas: number, yaEstaban: number) =>
      `Listo: ${guardadas === 1 ? 'se guardó 1 pregunta' : `se guardaron ${guardadas} preguntas`} en tu banco${yaEstaban ? ` (${yaEstaban === 1 ? '1 ya estaba' : `${yaEstaban} ya estaban`})` : ''}.`,
    tope: 'Llegaste al máximo de preguntas guardadas. Borrá alguna para sumar más.',
    muchas: (n: number) => `El archivo tiene más de ${contar(n, 'pregunta', 'preguntas')}: importá ${n === 1 ? 'la primera' : `las primeras ${n}`} y después subí el resto.`,
    noDisponible: 'El banco todavía no está disponible en tu cuenta. Podés importar como tarea nueva.',
    sinMateria: 'Elegí la materia a la que van estas preguntas.',
    materiaAjena: 'Esa materia no existe o no es tuya.',
    noSePudo: 'No se pudo importar al banco. Probá de nuevo.',
  },
} as const

/** Tanda BB · BB1: traer las preguntas de un examen viejo al banco. */
export const EXAMEN_VIEJO = {
  /** Borrador (L26) · Después del aviso de PDF grande (EQC14.5): cómo seguir con el examen. */
  seguirConMenos: 'Subí solo las páginas del examen.',
  boton: 'Traer de un examen viejo',
  titulo: 'Traer de un examen viejo',
  detalle:
    'Subí un PDF, un Word o una foto de un examen que ya tomaste. MaestrIA saca las preguntas y te las muestra para que las revises y las edites. Las que aceptes van a tu banco, y antes pasan por el verificador de respuestas.',
  volver: 'Volver al banco',
  materia: 'Materia',
  elegirMateria: 'Elegí la materia',
  archivo: 'Archivo del examen (PDF, Word o foto)',
  leer: 'Leer el examen',
  leyendo: 'Leyendo el examen. Puede tardar un minuto.',
  sinMaterias: 'Primero armá una materia: las preguntas se guardan con su materia y su tema.',
  /** LS336 · La lista de materias no cargó (distinto de «no tenés ninguna»). */
  noCargoMaterias: 'No pudimos cargar tus materias. Recargá la página y probá de nuevo.',
  resumen: (n: number, salteadas: number) =>
    `${n === 1 ? 'Encontramos 1 pregunta' : `Encontramos ${n} preguntas`}${salteadas ? `; ${salteadas === 1 ? '1 no se puede traer' : `${salteadas} no se pueden traer`}` : ''}.`,
  ninguna: 'No encontramos preguntas en ese archivo. Probá con una foto más nítida o con el Word original.',
  pregunta: (n: number) => `Pregunta ${n}`,
  campos: {
    enunciado: 'Enunciado',
    opciones: 'Opciones (una por línea)',
    correcta: 'Opción correcta',
    verdadero: 'La afirmación es',
    verdaderoSi: 'Verdadera',
    verdaderoNo: 'Falsa',
    numero: 'Respuesta numérica',
    respuesta: 'Respuesta esperada',
    explicacion: 'Explicación o rúbrica',
    tema: 'Tema',
    sinTema: 'Sin tema',
  },
  tipos: { multiple_choice: 'Opción múltiple', true_false: 'Verdadero o falso', numeric: 'Numérica', short_answer: 'Respuesta corta' },
  revisar: {
    sin_clave: 'El examen no marca la respuesta correcta: elegila vos.',
    pocas_opciones: 'Encontramos menos de dos opciones: revisalas.',
    sin_resultado: 'No encontramos el resultado: escribilo vos.',
    sin_respuesta_modelo: 'El examen no trae la respuesta esperada: escribila vos (la rúbrica queda en la explicación).',
  },
  incluir: 'Traer esta pregunta',
  noSePuede: 'No se pueden traer',
  aceptar: (n: number) => (n === 1 ? 'Guardar 1 pregunta en el banco' : `Guardar ${n} preguntas en el banco`),
  guardando: 'Guardando y verificando…',
  numeroInvalido: 'El resultado numérico tiene que ser un número.',
  elegirLaMateria: 'Elegí la materia para seguir.',
  respuestaVacia: 'Escribí la respuesta esperada: sin ella no se puede guardar.',
  aCompletar: 'A completar',
  salteadas: {
    sinEnunciado: 'No tiene enunciado.',
    otroTipo: 'Es de un tipo que no se puede traer (unir, completar u ordenar).',
    sobran: (n: number) => `Se ${n === 1 ? 'toma la primera pregunta' : `toman las primeras ${n} preguntas`} de cada examen.`,
  },
  resultado: {
    titulo: 'Listo',
    guardadas: (n: number) => (n === 1 ? 'Se guardó 1 pregunta en tu banco.' : `Se guardaron ${n} preguntas en tu banco.`),
    yaEstaban: (n: number) => (n === 1 ? '1 ya estaba en tu banco.' : `${n} ya estaban en tu banco.`),
    paraRevisar: (n: number) =>
      n === 1
        ? 'El verificador no coincide con la respuesta de 1 pregunta: quedó guardada y marcada «Para revisar».'
        : `El verificador no coincide con la respuesta de ${n} preguntas: quedaron guardadas y marcadas «Para revisar».`,
    sinVerificar: (n: number) => (n === 1 ? '1 pregunta no se pudo verificar y quedó marcada.' : `${n} preguntas no se pudieron verificar y quedaron marcadas.`),
    invalidas: (n: number) => (n === 1 ? '1 pregunta no era válida y no se guardó.' : `${n} preguntas no eran válidas y no se guardaron.`),
    tope: 'Llegaste al máximo de preguntas guardadas: borrá alguna para sumar más.',
    verBanco: 'Ver el banco',
    otro: 'Traer otro examen',
  },
  marca: { paraRevisar: 'Para revisar', sinVerificar: 'Sin verificar' },
  errores: {
    archivo: 'Elegí un PDF, un Word (.docx o .doc) o una foto (JPG o PNG).',
    /** Borrador (L27) */
    vacio: 'Ese archivo está vacío. Elegí otro.',
    pesa: 'El archivo pesa más de 4 MB. Si es un escaneo, sacale una foto solo a las hojas del examen.',
    noEsDeVos: 'Esa materia no existe o no es tuya.',
    materia: 'Elegí la materia.',
    ilegible: 'No pudimos leer este archivo. Probá con el Word o el PDF original, o con una foto más nítida.',
    sinRespuesta: 'La IA no pudo armar las preguntas de este examen. Probá de nuevo.',
    tiempo: 'La lectura tardó demasiado. Probá con menos páginas.',
    sinBanco: 'El banco todavía no está disponible.',
    soloDocentes: 'Esta función es exclusiva del panel docente.',
    fallo: 'No se pudo completar. Probá de nuevo.',
  },
} as const

/** Ronda W · W4: el examen impreso con temas A y B. */
export const EXAMEN_IMPRESO = {
  otrasFormas: '(y otras formas equivalentes)',
  abrir: 'Imprimir examen con dos temas (A y B)',
  volver: 'Tareas',
  imprimir: 'Imprimir',
  ayuda: 'Se imprime el tema A, el tema B y, en una hoja aparte, las respuestas de los dos. Para guardarlo en PDF, elegí "Guardar como PDF" en la impresora.',
  tema: (t: string) => `Tema ${t}`,
  alumno: 'Nombre y apellido',
  fecha: 'Fecha',
  curso: 'Curso',
  verdaderoFalso: '( ) Verdadero     ( ) Falso',
  respuesta: 'Respuesta:',
  unir: 'Escribí al lado de cada número la letra que le corresponde.',
  ordenar: 'Escribí el número de orden en cada casillero.',
  banco: 'Palabras:',
  variasCorrectas: 'Puede haber más de una correcta.',
  hojaDocente: 'Respuestas · para el docente',
  noEntregar: 'No se entrega a los alumnos.',
} as const

/** AP2: la tarea guardada, impresa en una sola versión, con la clave aparte. */
export const TAREA_IMPRESA = {
  abrir: 'Imprimir para los alumnos',
  abrirAria: (titulo: string) => `Imprimir para los alumnos: ${titulo}`,
  volver: 'Tareas',
  imprimir: 'Imprimir o guardar en PDF',
  ayuda: 'Se imprime la hoja para el alumno y, en otra hoja, la clave con las respuestas. En el celular, elegí "Compartir" o "Guardar como PDF" en el menú de imprimir.',
  alumno: 'Nombre y apellido',
  curso: 'Curso',
  fecha: 'Fecha',
  hojaDocente: 'Clave de respuestas · para el docente',
  noEntregar: 'No se entrega a los alumnos.',
} as const

/** EQE2.1 · Cuánto de una pregunta es un puntaje de 0 a 1, dicho en palabras. */
export function parteDeLaPregunta(puntaje: number): string {
  if (puntaje >= 1) return 'la pregunta entera'
  if (puntaje === 0.25) return 'un cuarto de la pregunta'
  if (puntaje === 0.5) return 'la mitad de la pregunta'
  if (puntaje === 0.75) return 'tres cuartos de la pregunta'
  return `el ${Math.round(puntaje * 100)} % de la pregunta`
}

/** Ronda W · W5: la respuesta larga (ensayo) y su corrección. */
export const ENSAYO = {
  loQueSeEspera: 'Lo que se va a mirar en tu respuesta:',
  placeholder: 'Escribí tu respuesta con tus palabras…',
  tuRespuesta: 'Tu respuesta',
  palabras: (n: number) => (n === 1 ? '1 palabra' : `${n} palabras`),
  enCorreccion: 'En corrección',
  enCorreccionDetalle: 'Esta respuesta la corrige tu docente. Cuando la corrija, vas a ver la nota y su devolución. Mientras tanto no cuenta para tu nota.',
  enCorreccionCorto: 'En corrección: la corrige tu docente.',
  enCorreccionResultados: (n: number) => (n === 1 ? '1 respuesta larga en corrección: la nota es sin ella hasta que tu docente la corrija.' : `${n} respuestas largas en corrección: la nota es sin ellas hasta que tu docente las corrija.`),
  /** EQD7.1 · EQE2.1: cuánto suma en la nota del intento (`puntajeDe`). */
  cuentaEnLaNota: (puntaje: number) => (puntaje > 0 ? `En la nota de la tarea suma ${parteDeLaPregunta(puntaje)}.` : 'En la nota de la tarea no suma.'),
  corregida: (nota: string) => `Corregida: ${nota}`,
  devolucionDelDocente: 'La devolución de tu docente',
  rubrica: {
    titulo: 'Rúbrica (de 3 a 5 criterios)',
    ayuda: 'Un criterio por renglón: lo que tiene que tener una buena respuesta.',
    proponer: 'Proponer criterios',
    proponiendo: 'Pensando criterios…',
    noSePudo: 'No se pudieron proponer criterios. Escribilos vos o probá de nuevo.',
    faltan: 'Hacen falta de 3 a 5 criterios.',
  },
  correcciones: {
    titulo: 'Respuestas para corregir',
    /** Borrador (L27) · Con un alumno y una tarea, sin nada para corregir. */
    tituloDe: (alumno: string) => `Respuestas de ${alumno}`,
    detalle: 'Las respuestas largas de tus alumnos. MaestrIA te sugiere una nota y una devolución por criterio; vos la confirmás o la cambiás. El alumno la ve recién cuando confirmás.',
    /** CE3 · Sin respuestas largas, la sección es una línea. */
    vacio: 'Sin respuestas largas por corregir.',
    noDisponible: 'La corrección de respuestas largas todavía no está disponible.',
    tarea: (t: string) => `En «${t}»`,
    consigna: 'Consigna',
    respuesta: 'Respuesta',
    guia: 'Lo que tendría una respuesta completa',
    sugerir: 'Sugerir nota',
    /** EQB9.7 · Con una sugerencia ya cargada, el botón no parece que no hizo nada. */
    sugerirDeNuevo: 'Sugerir de nuevo',
    sugiriendo: 'Corrigiendo…',
    noSePudoSugerir: 'No se pudo sugerir la corrección. Corregila vos o probá de nuevo.',
    notaInvalida: 'La nota va de 0 a 10.',
    niveles: { logrado: 'Logrado', parcial: 'Parcial', no_logrado: 'No logrado' },
    /** Borrador (L15) · Marca todos los criterios en «Logrado»; no confirma. Con la nota vacía, la calcula. */
    todoLogrado: 'Todo logrado',
    devolucionDelCriterio: 'Devolución',
    nota: 'Nota (0 a 10)',
    devolucionGeneral: 'Devolución para el alumno',
    confirmar: 'Confirmar y mostrar al alumno',
    /** EQD5.1 · Ya estaba confirmada con otra cosa: se muestra lo que quedó. */
    yaEstabaCorregida: 'Esta respuesta ya estaba corregida. Lo que ve el alumno es esto, no lo de arriba:',
    sacarDeLaLista: 'Entendido, sacar de la lista',
    /** EQC13.1 · Por qué está apagado. */
    faltaParaConfirmar: { criterios: 'Para confirmar, marcá cada criterio.', nota: 'Para confirmar, escribí la nota.', todo: 'Para confirmar, marcá cada criterio y escribí la nota.' },
    /** EQB3.3 · Con otra sin corregir de la misma pregunta, confirma y abre la próxima. */
    confirmarYSeguir: 'Confirmar y pasar al siguiente',
    criterios: 'Criterios',
    /** EQD5.2 · La consigna larga viene plegada. */
    verConsigna: 'Ver la consigna entera',
    plegarConsigna: 'Ver menos',
    /** EQD5.2 · Elegir qué corregir cuando hay más de un grupo o más de una tarea. */
    filtro: {
      grupo: 'Grupo o curso',
      tarea: 'Tarea',
      todos: 'Todos',
      todas: 'Todas',
      afuera: (n: number) => (n === 1 ? '1 respuesta queda fuera de lo que elegiste.' : `${n} respuestas quedan fuera de lo que elegiste.`),
    },
    faltan: (n: number, total: number) => (n === 1 ? `Falta 1 de ${total}` : `Faltan ${n} de ${total}`),
    confirmando: 'Guardando…',
    confirmada: 'Listo: el alumno ya la ve.',
    /** EQB2.3 · Con la nota que quedó en el intento (como las cortas). */
    confirmadaConNota: (alumno: string, nota: string) => `Listo: la tarea de ${alumno} quedó en ${nota}. Ya la ve.`,
    /** Borrador (L17) · Confirmó una y del mismo alumno quedan más en esa tarea: la nota todavía es parcial. */
    faltanDelAlumno: (n: number, alumno: string) =>
      `Guardada. Todavía ${n === 1 ? 'falta' : 'faltan'} ${contar(n, 'respuesta', 'respuestas')} de ${alumno} en esta tarea: la nota puede cambiar.`,
    noSePudoConfirmar: 'No pudimos guardar. Lo que escribiste sigue acá: probá de nuevo.',
    sugerida: 'Sugerencia de MaestrIA: revisala antes de confirmar.',
  },
} as const

/** BO3 · Revisar las respuestas cortas que corrigió la IA: ver su corrección, cambiarla, y que el intento se recalcule. */
export const CORTAS_REVISADAS = {
  /** EQD6.1 · Con `?tarea=` en Correcciones. */
  soloTarea: (tarea: string) => `Estás viendo solo «${tarea}».`,
  verTodas: 'Ver las de todas las tareas',
  titulo: 'Respuestas cortas para revisar',
  detalle: 'La IA corrige las respuestas cortas de tus alumnos. Acá ves lo que decidió y por qué. Si no estás de acuerdo, la cambiás y se actualiza la nota.',
  cuenta: (n: number) => (n === 1 ? '1 espera tu revisión' : `${n} esperan tu revisión`),
  vacio: {
    titulo: 'No hay respuestas cortas para revisar',
    detalle: 'Acá aparecen las respuestas cortas que la IA dio por malas o por parciales, o que no pudo corregir, en las tareas que mandaste.',
  },
  noDisponible: 'No se pudieron leer las respuestas cortas. Probá de nuevo en un rato.',
  tarea: (t: string) => `En «${t}»`,
  respuestaDelAlumno: 'Lo que escribió',
  aceptadas: 'Lo que se aceptaba',
  laIa: 'Lo que dijo la IA',
  iaDijo: { bien: 'La dio por buena', mal: 'La dio por mala', parcial: 'La dio por parcial' },
  /** Es de antes de que se guardara lo que dice la IA: no se le atribuye ningún veredicto. */
  sinDatoDeLaIa: 'No quedó guardado lo que dijo la IA.',
  /** Respuestas anteriores a que se guardara el motivo (y tareas sin la migración 070). */
  sinMotivo: 'El motivo no quedó guardado.',
  sinCorreccionDeLaIa: 'La IA no llegó a corregirla: hoy no suma ni resta en la nota.',
  tuCorreccion: 'Tu corrección',
  valoraciones: { bien: 'Bien', mal: 'Mal', parcial: 'Parcial' },
  /** EQB2.3 · El botón de elegir dice lo que pasa con la nota; «Revisada por vos: Parcial» sigue corto. */
  opciones: { bien: 'Bien', mal: 'Mal', parcial: 'Parcial (suma una parte)' },
  /** EQE2.1 · Lo que se elige al marcar «Parcial». */
  cuantoSuma: '¿Cuánto suma?',
  partes: { 0.25: 'Un cuarto', 0.5: 'La mitad', 0.75: 'Tres cuartos', 1: 'Entera, como hasta ahora' } as Record<number, string>,
  nota: 'Nota para el alumno (opcional)',
  notaAyuda: 'La ve en su historial, junto a «Revisada por tu profe».',
  guardar: 'Guardar revisión',
  /** CE3 · Los botones de cada respuesta nombran al alumno (`aria-label`), porque hay varios iguales en la pantalla. */
  guardarDe: (alumno: string) => `Guardar revisión de ${alumno}`,
  deAcuerdo: 'Estoy de acuerdo con la IA',
  /** CE3 · Ya marcó otro veredicto: «de acuerdo» no guarda lo marcado, y se dice por qué. */
  deAcuerdoOtraOpcion: 'Marcaste otra opción: guardala con Guardar revisión.',
  deAcuerdoDe: (alumno: string) => `Estoy de acuerdo con la IA en la respuesta de ${alumno}`,
  /** CP3 · Confirmar de una vez las correcciones de la IA de una pregunta (después de leerlas). */
  deAcuerdoEnLaPregunta: (n: number) => `Estoy de acuerdo con la IA en las ${n} de esta pregunta`,
  confirmarEnBloque: {
    titulo: (n: number) => (n === 1 ? '¿Confirmás la corrección de la IA?' : `¿Confirmás las ${n} correcciones de la IA?`),
    detalle: (bien: number, mal: number, parcial = 0) =>
      `${bien === 1 ? '1 queda Bien' : `${bien} quedan Bien`}${parcial > 0 ? ', ' : ' y '}${mal === 1 ? '1 queda Mal' : `${mal} quedan Mal`}${
        parcial > 0 ? ` y ${parcial === 1 ? '1 queda Parcial (suma la mitad)' : `${parcial} quedan Parcial (suman la mitad)`}` : ''
      }. Cada una se puede cambiar después en «Ya revisadas».`,
    si: (n: number) => `Sí, confirmar las ${n}`,
    no: 'Volver',
  },
  confirmando: (x: number, n: number) => `Confirmando ${x} de ${n}…`,
  confirmadasTodas: (n: number) => (n === 1 ? 'Confirmamos 1 respuesta.' : `Confirmamos ${n} respuestas.`),
  noSePudoConfirmar: 'No se pudo confirmar. Probá de nuevo.',
  confirmadasEnParte: (x: number, n: number) => `Confirmamos ${x} de ${n}. Las otras siguen para revisar.`,
  /** CE3 · Cuántas respuestas tiene la pregunta (junto al encabezado del grupo). */
  respuestasDeLaPregunta: (n: number) => contar(n, 'respuesta', 'respuestas'),
  yaRevisadas: (n: number) => `Ya revisadas (${n})`,
  sinPendientes: 'No hay respuestas cortas esperando tu revisión.',
  guardando: 'Guardando…',
  yaRevisada: (v: string) => `Revisada por vos: ${v}`,
  sumaHoy: (puntaje: number) => `Hoy suma ${parteDeLaPregunta(puntaje)}.`,
  guardada: (alumno: string, nota: string) => `Listo: el intento de ${alumno} quedó en ${nota}.`,
  /** EQE3 · Del mismo alumno quedan largas en esa tarea: esa nota no es la final. */
  faltanLargas: (n: number) => `Todavía ${n === 1 ? 'falta' : 'faltan'} ${contar(n, 'respuesta larga', 'respuestas largas')} en esta tarea: la nota puede cambiar.`,
  noSePudo: 'No se pudo guardar la revisión. Probá de nuevo.',
  elegiUna: 'Elegí Bien, Mal o Parcial.',
} as const

/** Ronda X · X1: la pista antes de responder (solo en la práctica). */
export const PISTA = {
  pedir: 'Pedir una pista',
  /** AS3: en las tareas, lo que se dice junto al botón. */
  avisoEnTareas: 'Podés pedir una pista por pregunta. No te baja la nota.',
  /** AS3: lo que ve el docente en el seguimiento en vivo. */
  enVivo: {
    marca: 'pidió pista',
    leyenda: 'Pidió pista',
    leyendaDetalle: 'Las preguntas con este ícono son donde el alumno pidió una pista.',
    casilla: (n: number) => `, pidió pista en la pregunta ${n}`,
  },
  /** AS3: ya había pedido la de esta pregunta. */
  yaPedida: 'Ya pediste la pista de esta pregunta.',
  /** AS3: un diagnóstico, o una tarea sin la migración, no da pistas. */
  sinPistasEnTareas: 'En este cuestionario no hay pistas.',
  pensando: 'Pensando una pista…',
  titulo: 'Pista',
  tope: 'Ya usaste las pistas de hoy. Mañana tenés de nuevo.',
  sinPista: 'Para esta pregunta no hay una pista que no regale la respuesta. Probá con lo que sepas.',
  error: 'No se pudo pensar una pista. Probá de nuevo.',
  /** AS7a: 401, sin cuenta (o sin entrar al aula) no se piden pistas. */
  sinSesion: 'Para pedir una pista entrá con tu cuenta o al aula con tu código.',
  /** AS7a: el botón después de un error que se puede reintentar (el cupo se devuelve). */
  probarDeNuevo: 'Probar de nuevo',
  /** AS7a: la pista de estrategia fija (sin IA) avisa que no es sobre esta pregunta en particular. */
  general: 'Pista general: sirve para empezar cualquier pregunta como esta.',
  /**
   * AM2: la pista de estrategia sin IA, para cuando el chequeo dice que la pensada regala la respuesta
   * (dos veces) o no llegó a tiempo. Enseña cómo pensar, no da contenido.
   */
  estrategia: {
    // Varias variantes por tipo: se elige una por el id de la pregunta (`pistaDeEstrategia`).
    true_false: [
      'Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.',
      'Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.',
      'Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.',
    ],
    multiple_choice: [
      'Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.',
      'Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.',
      'Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.',
    ],
    numeric: [
      'Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.',
    ],
    short_answer: [
      'Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.',
      'Releé el enunciado y marcá qué tipo de dato te piden (un nombre, un término, un lugar). Después buscá en tu memoria dónde te lo cruzaste.',
    ],
    otros: [
      'Releé el enunciado despacio y marcá qué te piden exactamente y en qué tema viste algo parecido.',
    ],
  },
} as const

/** Ronda X · X2: "Repasar hoy", el repaso espaciado de lo que te costó. */
export const REPASO = {
  titulo: 'Repasar hoy',
  detalle: (n: number) =>
    n === 1 ? '1 pregunta que te costó, para que no se te olvide.' : `${n} preguntas que te costaron, para que no se te olviden.`,
  empezar: 'Empezar el repaso',
  materia: 'Repaso del día',
  aviso: (n: number) => (n === 1 ? 'Tenés 1 pregunta para repasar hoy' : `Tenés ${n} preguntas para repasar hoy`),
  detalleAviso: 'Unos minutos alcanzan: vuelven las que te costaron.',
} as const

/** Ronda X · X4: la app instalable y sin conexión. */
export const PWA = {
  descripcion: 'Tareas y práctica con IA, para cualquier materia.',
  sinConexion: {
    titulo: 'Sin conexión',
    detalle: 'No hay internet en este momento. Cuando vuelva, seguí desde donde estabas: lo que respondiste queda guardado en este dispositivo hasta que se pueda enviar.',
    reintentar: 'Probar de nuevo',
  },
  instalar: {
    titulo: 'Agregala a tu pantalla de inicio',
    detalle: 'Así abrís MaestrIA con un toque, como cualquier app del celular.',
    boton: 'Agregar',
    ahoraNo: 'Ahora no',
    ios: 'En Safari, tocá Compartir y después «Agregar a inicio».',
    iosSesion: 'En el iPhone, al abrirla desde el ícono tenés que volver a entrar con el link de tu profe.',
  },
} as const

/** Ronda Y · Y1: la salud del sistema en /admin/salud y sus alertas. */
export const SALUD = {
  titulo: 'Salud del sistema',
  detalle: 'Las generaciones, el gasto de IA, los pagos para revisar y los errores. Se lee de la base; no cambia nada.',
  generaciones: {
    titulo: 'Generaciones (últimas 24 h)',
    total: 'Generaciones',
    fallidas: 'Fallidas',
    tasaDeFallas: 'Fallan',
    tasaDeDescarte: 'Descartan los validadores',
    sinDescarte: 'Sin dato (falta la migración 049)',
    /** Borrador L39 (C526) */
    sinGeneraciones: 'No hubo generaciones en las últimas 24 h.',
    /** Borrador L39 (C532) */
    sinUltimaHora: 'Última hora: sin dato.',
    ultimaHora: (fallidas: number, total: number) => `Última hora: ${fallidas} de ${total} ${total === 1 ? 'fallida' : 'fallidas'}`,
  },
  ia: {
    titulo: 'Gasto de IA',
    hoy: 'Hoy',
    mes: 'Este mes',
    porEndpoint: 'Últimas 24 h, por uso',
    columnas: { endpoint: 'Uso', llamadas: 'Llamadas', fallidas: 'Fallidas', usd: 'Gasto' },
  },
  pagos: {
    titulo: 'Pagos',
    sinTabla: 'Sin la migración 039 todavía no hay pagos.',
    ninguno: 'Ningún pago para revisar.',
    sinPagar: (n: number) => (n === 1 ? '1 pago iniciado sin pagar en la última semana (normal: alguien abrió el checkout y no siguió).' : `${n} pagos iniciados sin pagar en la última semana (normal: abrieron el checkout y no siguieron).`),
    motivo: {
      montoDistinto: 'Mercado Pago cobró otro monto',
      monedaDistinta: 'Mercado Pago cobró en otra moneda',
      montoDesconocido: 'Mercado Pago no informó el monto o la moneda',
      falloAlAcreditar: 'Mercado Pago cobró pero no se pudo acreditar; el próximo aviso lo reintenta',
      pendienteEnMercadoPago: 'Pendiente en Mercado Pago',
      /** Borrador L40 */
      vencido: 'Pendiente en Mercado Pago hace más de 7 días: venció',
      /** Borrador L39 (C523) */
      paraDevolver: 'Se cobró y la cuenta ya no existe: hay que devolverlo',
    },
    fila: (id: number, docente: string) => `Pago ${id} · ${docente}`,
    /** Borrador L32 · Los cobrados sin cuenta a la que acreditar, hasta que llega la devolución. */
    paraDevolver: 'Para devolver',
    paraDevolverDetalle: 'Se cobraron y la cuenta ya no existe. Devolvelos desde Mercado Pago: salen solos de la lista cuando llega la devolución.',
    /** Borrador L39 (C523) */
    paraDevolverFallo: 'No pudimos leer los pagos para devolver. Recargá la página para volver a probar.',
    /** Borrador L39 (C532) */
    sinPagarSinDato: 'Sin dato de los pagos iniciados sin pagar.',
  },
  /** Borrador L39 (C532): una lectura de Salud que falló. */
  sinDato: 'Sin dato: no pudimos leerlo. Recargá la página para volver a probar.',
  /** Borrador L39 (C525) */
  lotes: {
    titulo: 'Lotes del banco que no terminaron (7 días)',
    etiqueta: 'Lotes sin terminar',
    ayuda: 'Revisá el stock del programa antes de volver a armar.',
    ver: (nombre: string) => `Ver ${nombre}`,
  },
  errores: {
    titulo: 'Errores recientes',
    sinToken: 'Para verlos acá, cargá SENTRY_API_TOKEN (de solo lectura) en Vercel. Mientras tanto:',
    ninguno: 'Ningún error sin resolver en las últimas 24 h.',
    abrirSentry: 'Abrir Sentry',
    veces: (n: number) => (n === 1 ? '1 vez' : `${n} veces`),
  },
  respaldo: {
    titulo: 'Respaldo diario',
    noConfigurado: (faltan: string) => `No está configurado: no se está haciendo. Falta cargar en Vercel ${faltan} (ver docs/backups.md §7).`,
    ninguno: 'Está configurado, pero todavía no hay ningún respaldo: el primero sale a las 3:30 (hora de Argentina).',
    ultimo: (fecha: string, tamano: string, cantidad: number) => `El último: ${fecha} (${tamano}). Hay ${cantidad === 1 ? '1 guardado' : `${cantidad} guardados`}; se guardan 14 días.`,
  },
  alertas: {
    generaciones: 'Fallan muchas generaciones',
    detalleGeneraciones: (fallidas: number, total: number) => `En la última hora fallaron ${fallidas} de ${total}.`,
    pago: 'Hay un pago para revisar',
    detallePago: (docente: string, motivo: string) => `${docente}: ${motivo}.`,
  },
} as const

/** Ronda Y · Y3: las novedades de MaestrIA. */
export const NOVEDADES = {
  titulo: 'Novedades de MaestrIA',
  detalle: 'Lo nuevo de la app, contado corto.',
  vacio: 'Todavía no hay novedades.',
  volver: 'Todas las novedades',
  para: { todos: 'Para todos', docentes: 'Para docentes', alumnos: 'Para alumnos' },
  aviso: (titulo: string) => `Novedades de MaestrIA: ${titulo}`,
} as const

/** AE3 · Subir el programa de una materia que se cargó sin temario. */
export const SUBIR_PROGRAMA = {
  noSePudoAbrir: 'No pudimos abrir la materia. Probá de nuevo.',
  detalleDelArmado: 'Subí el archivo que te pasaron y MaestrIA arma las unidades.',
  // Borrador (L17): la materia no tiene nivel ni año, y el asistente abre pidiéndolos.
  primeroNivelYAnio: 'Primero decinos nivel y año. Después subís el programa.',
  explicacion: 'MaestrIA lee el archivo y arma las unidades. Después las revisás antes de guardar.',
  elegirArchivo: 'Elegir archivo',
  sinArchivo: 'Ningún archivo elegido',
  // Borrador (L14): las dos salidas para quien no tiene el programa en un archivo.
  sinArchivoPregunta: '¿No tenés archivo?',
  usarElPlan: 'Usar el plan oficial',
  escribirlo: 'Escribirlo yo',
} as const

/** AE3: la materia sin programa («Otra materia» que todavía espera su temario). */
export const PROGRAMA_PENDIENTE = {
  // El alumno entra y todavía no hay material: se le dice qué pasa, sin culpa.
  alumno: {
    titulo: 'Tu profe está armando el temario del grupo',
    detalle: 'Cuando esté listo, vas a ver acá tus tareas y la práctica. No tenés que hacer nada.',
  },
  // El vacío de «Mis tareas» según el caso (lib/aula-pendiente.ts · mensajeSinTareas).
  sinTareas: {
    esperando: {
      titulo: 'Todavía no hay tareas',
      detalle: 'Cuando tu profe cargue el temario, vas a ver tus tareas acá.',
    },
    invitado: {
      titulo: 'Tu profe todavía no te mandó ninguna tarea',
      detalle: 'Cuando te mande una, aparece acá con la fecha.',
    },
  },
  // El docente intenta generar o mandar una tarea de una materia sin programa.
  bloqueo: {
    generar: (materia: string) => `Falta el programa de ${materia}. Subilo y después armá el cuestionario.`,
    mandar: (materia: string) => `Falta el programa de ${materia}. Subilo y después mandá la tarea.`,
    sinNombre: 'Falta el programa de esta materia. Subilo y después seguí.',
  },
} as const

/** AE4 · El editor «Qué prepara · Para cuándo» de la ficha (reusa AGREGAR_ALUMNO.preparacion y .fecha). */
export const FICHA_PREPARACION = {
  titulo: 'Qué prepara y para cuándo',
  guardando: 'Guardando…',
  guardado: 'Guardado',
  fallo: 'No se pudo guardar. Probá de nuevo.',
  errores: {
    tipo: 'Elegí una de las opciones de la lista.',
    preparacionOtro: 'Contanos qué prepara.',
    otroLargo: 'Contalo en pocas palabras (hasta 60 caracteres).',
    fecha: 'La fecha no es válida.',
    grupo: 'Ese grupo no es tuyo o el alumno no está en él.',
    fechaFueraDeRango: 'Revisá la fecha: tiene que ser de hace menos de un año o de dentro de los próximos dos.',
  },
  /** Avisos que no bloquean el guardado. */
  avisos: { fechaPasada: 'Esa fecha ya pasó. ¿Es la correcta?' },
  /** Lo que aclara que este bloque se guarda solo, aparte de la ficha de abajo. */
  guardarEste: 'Guardar qué prepara',
  /** Sin la migración 051 no hay dónde guardarlo. */
  sinActualizar: 'Todavía no se puede guardar esto. Probá más tarde.',
} as const

/** AD3a · Mandar «al grupo» una tarea que ya se mandó a algunos alumnos. */
/** L59 (O3) · Al mandar una tarea con un plan pago pasado de cupo. Borrador L59 (O3). */
export const FUERA_DEL_CUPO = {
  aviso: (n: number) =>
    n === 1 ? '1 alumno queda fuera del cupo y no recibe esta tarea.' : `${n} alumnos quedan fuera del cupo y no reciben esta tarea.`,
  nadie: 'No se mandó: quienes elegiste quedan fuera del cupo. Ampliá tu plan para mandarles tareas nuevas.',
}

export const TAREA_PARA_VARIOS = {
  /** Borrador L62 (O3) */
  yaMandada: 'Esta tarea ya se mandó a algunos alumnos. Podés mandársela a los que faltan.',
  /** EQB18.1b · Decisión 20: la docente particular. Borrador L62. */
  yaMandadaParticular: 'Esta tarea ya se mandó a algunos alumnos. Podés mandársela a los que faltan de la materia.',
  /** Borrador L62 (O3) */
  mandarALosQueFaltan: 'Mandala a los que faltan',
  /** Borrador L62 · Junto al botón, si la docente había tocado las fechas en el diálogo. */
  conLasFechasQueTenia: 'Se manda con las fechas que ya tenía.',
  /** EQB18.2: un diagnóstico de un solo alumno no se abre al resto. */
  diagnosticoIndividual: 'Este diagnóstico es de un solo alumno. Para mandarlo a todo el grupo, retiralo primero.',
  diagnosticoIndividualParticular: 'Este diagnóstico es de un solo alumno. Para mandarlo a todos los de la materia, retiralo primero.',
} as const

/** AD3 · «Mandar la práctica que le corresponde a cada uno», en el reporte del diagnóstico de un grupo. */
export const REPARTO = {
  /** El nombre completo: el título del botón y del panel. */
  boton: 'Mandar la práctica que le corresponde a cada uno',
  /** Lo que dice el botón: en 390 px el nombre completo no entra. */
  botonCorto: 'Mandar la práctica por nivel',
  titulo: 'La práctica que le corresponde a cada uno',
  detalle: 'Una práctica por unidad, solo para los alumnos que acertaron menos del 60 % en algún tema de esa unidad. Antes de que les llegue, la revisás y la aprobás.',
  noSeLeyo: 'No pudimos armar la propuesta. Probá de nuevo en un rato.',
  cerrar: 'Cerrar',
  /** Sin la 052 o la 053. */
  sinActualizar: 'Todavía no se puede mandar la práctica por alumno. Probá más tarde.',
  /** Plan Aula: las tareas para algunos alumnos son del plan Particular. */
  soloParticular: 'Mandar una práctica solo a algunos alumnos viene con el plan Particular.',
  vista: {
    resumen: (practicas: number, alumnos: number) =>
      `${practicas === 1 ? '1 práctica' : `${practicas} prácticas`} para ${alumnos === 1 ? '1 alumno' : `${alumnos} alumnos`}`,
    unidad: (nombre: string) => nombre,
    recibe: (n: number) => (n === 1 ? 'La recibe 1 alumno' : `La reciben ${n} alumnos`),
    temas: (temas: string) => `Temas a reforzar: ${temas}`,
    destildar: (nombre: string, unidad: string) => `${nombre} recibe la práctica de ${unidad}`,
    sinPractica: (nombres: string) => `No necesitan práctica (todo en 60 % o más): ${nombres}`,
    noRindieron: (nombres: string) => `No rindieron el diagnóstico: ${nombres}`,
    nadie: 'Nadie quedó con menos del 60 % en un tema: no hay práctica para mandar.',
    ninguna: 'Destildaste a todos: no queda ninguna práctica para armar.',
  },
  cupo: {
    /** Borrador L66: el cupo es de 30 días corridos, no del mes. */
    gasta: (n: number, quedan: number | null) =>
      quedan === null
        ? `${n === 1 ? '1 práctica = 1 cuestionario' : `${n} prácticas = ${n} cuestionarios`}.`
        : `${n === 1 ? '1 práctica = 1 cuestionario' : `${n} prácticas = ${n} cuestionarios`}. Te ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`}.`,
    /** Borrador L66. */
    noEntran: (n: number, quedan: number) =>
      `Para esta propuesta ${n === 1 ? 'hace falta 1 cuestionario' : `hacen falta ${n} cuestionarios`} y te ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`}. No mandamos prácticas a medias: destildá alumnos hasta que entren.`,
  },
  confirmar: (practicas: number) => (practicas === 1 ? 'Armar la práctica' : `Armar las ${practicas} prácticas`),
  armando: (hechas: number, total: number) => `Armando la práctica ${hechas + 1} de ${total}…`,
  /** Después de armar: cada práctica espera su revisión. */
  revisar: {
    titulo: 'Revisá y aprobá cada práctica',
    detalle: 'Hasta que la aprobás, no le llega a ningún alumno.',
    sinAprobar: 'Sin aprobar',
    mandada: (n: number) => (n === 1 ? 'Mandada a 1 alumno' : `Mandada a ${n} alumnos`),
    sinGenerar: 'Falta armarla: tocá «Armar las que faltan»',
    enPie: (total: number, sinAprobar: number) => {
      const practicas = total === 1 ? '1 práctica' : `${total} prácticas`
      if (sinAprobar === 0) return `${practicas} mandadas.`
      return `${practicas} en este reparto: ${sinAprobar === 1 ? 'falta aprobar 1' : `faltan aprobar ${sinAprobar}`}.`
    },
    generarFaltantes: 'Armar las que faltan',
    aprobar: 'Revisá y aprobá',
    aprobarAria: (unidad: string) => `Revisá y aprobá la práctica de ${unidad}`,
    dialogoTitulo: 'Revisá y aprobá',
    dialogoDetalle: (unidad: string) => `Práctica de ${unidad}. Al aprobarla se manda solo a los alumnos que la necesitan.`,
    noSeAbrio: 'No se pudo abrir la práctica. Probá de nuevo.',
    noSeMando: 'Quedó aprobada pero no se pudo mandar. Probá de nuevo.',
  },
  deshacer: {
    boton: 'Deshacer el reparto',
    detalle: 'Podés deshacerlo hasta 24 horas después de mandar cada práctica.',
    confirmar: 'Se retiran las prácticas mandadas hace menos de 24 horas. Las que ya hicieron algunos alumnos se cierran, no se borran. Si a una le sumaste a alguien aparte, esa sigue: se la sacamos solo a los del reparto que no la hicieron.',
    confirmarBoton: 'Sí, deshacer',
    hecho: (retiradas: number, cerradas: number, descartadas: number, fueraDePlazo: number, compartidas = 0) => {
      const partes: string[] = []
      if (retiradas > 0) partes.push(retiradas === 1 ? 'Se retiró 1 práctica.' : `Se retiraron ${retiradas} prácticas.`)
      if (cerradas > 0) partes.push(cerradas === 1 ? 'Se cerró 1 que ya tenía intentos.' : `Se cerraron ${cerradas} que ya tenían intentos.`)
      if (descartadas > 0) partes.push(descartadas === 1 ? 'Se descartó 1 que no se había mandado.' : `Se descartaron ${descartadas} que no se habían mandado.`)
      if (fueraDePlazo > 0) partes.push(fueraDePlazo === 1 ? '1 se mandó hace más de 24 horas y quedó como una tarea más.' : `${fueraDePlazo} se mandaron hace más de 24 horas y quedaron como tareas.`)
      if (compartidas > 0) {
        const cuantas = compartidas === 1 ? '1 sigue' : `${compartidas} siguen`
        partes.push(`${cuantas} para quien sumaste aparte: se la sacamos a los del reparto que no la habían hecho.`)
      }
      return partes.length > 0 ? partes.join(' ') : 'No había nada para retirar.'
    },
    fallo: 'No se pudo deshacer. Probá de nuevo.',
  },
  errores: {
    sinActualizar: 'Todavía no se puede mandar la práctica por alumno. Probá más tarde.',
    sinPracticas: 'No hay ninguna práctica para armar con esos alumnos.',
    /** Borrador L66. */
    noEntran: (necesarios: number, quedan: number) =>
      `${necesarios === 1 ? 'Hace falta 1 cuestionario' : `Hacen falta ${necesarios} cuestionarios`} y te ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`}. No mandamos prácticas a medias: destildá alumnos.`,
    noCorresponde: 'Esa práctica no corresponde al temario de la materia.',
    noEsTuya: 'Esa práctica no es tuya.',
    sinGenerar: 'Esa práctica todavía no se armó.',
    sinAprobar: 'Falta aprobar la práctica antes de mandarla.',
    sinAlumnos: 'Los alumnos de esta práctica ya no están en el grupo.',
    sinAlumnosParticular: 'Los alumnos de esta práctica ya no están en la materia.',
    noSeMando: 'No se pudo mandar la práctica.',
    yaSeEstaArmando: 'Ya se está armando esa práctica. Esperá unos minutos y, si no apareció, tocá «Armar las que faltan» de nuevo.',
    yaHayReparto: 'Ya hay un reparto en pie para este diagnóstico. Aprobá lo que falta o deshacelo antes de armar otro.',
  },
} as const

/**
 * Tanda AI · AI1: los mails al docente (lib/email/) y la pantalla donde elige
 * cuáles recibe (/cuenta/avisos y el link de baja). Voseo, corto, un botón por mail.
 */
export const MAILS_DOCENTE = {
  /** /cuenta/avisos */
  avisos: {
    titulo: 'Mails que recibís',
    detalle: (email: string | null) => (email ? `Elegí qué mails querés recibir en ${email}. La campanita no cambia.` : 'Elegí qué mails querés recibir. La campanita no cambia.'),
    volver: 'Volver a mi panel',
    noDisponible: 'Todavía no disponible',
    noDisponibleDetalle: 'Cuando esté listo, vas a poder elegir desde acá cuáles te llegan.',
    apagados: 'Por ahora no mandamos mails',
    apagadosDetalle: 'Tus elecciones se guardan igual.',
    /** AR0 · Cuando el cartel de «Por ahora no mandamos mails» ya dice que se guardan, no se repite. */
    sinEmailVerificadoCorto: 'Para recibir avisos necesitamos un email verificado.',
    sinEmailVerificado: 'Para recibir avisos necesitamos un email verificado. Tus elecciones se guardan igual.',
    ningunMail: 'No te llega ningún mail.',
    /** L48-7 · Con los tres apagados (sin la baja general): el aviso sobre el plan llega igual. */
    soloAvisosDelPlan: 'Solo te llegan avisos sobre tu plan.',
    interruptores: {
      bienvenida: { titulo: 'Bienvenida', detalle: 'Tres mails en tu primera semana para ayudarte a empezar.' },
      semanal: { titulo: 'Resumen de los lunes', detalle: 'Cada lunes, cómo practicaron tus alumnos.' },
      practico: { titulo: 'Tu alumno practicó', detalle: 'Cuando un alumno termina su primera práctica con vos. Como máximo uno por día.' },
    },
    bajaTotal: 'Pediste no recibir ningún mail. Prendé cualquiera de estos y volvemos a escribirte.',
    guardando: 'Guardando…',
    guardado: 'Listo, guardado',
    noSeGuardo: 'No pudimos guardar el cambio. Probá de nuevo.',
    grupo: 'Mails que querés recibir',
  },
  /** /avisos-mail/baja */
  baja: {
    pregunta: (tipo: 'bienvenida' | 'semanal' | 'practico' | 'todo') =>
      ({
        bienvenida: '¿No querés recibir más los mails de bienvenida?',
        semanal: '¿No querés recibir más el resumen de los lunes?',
        practico: '¿No querés recibir más los avisos de «tu alumno practicó»?',
        todo: '¿No querés recibir ningún mail?',
      })[tipo],
    preguntaDetalle: 'No cambia nada hasta que lo confirmes. La campanita de MaestrIA sigue igual.',
    darmeDeBaja: 'Darme de baja',
    listoDe: (tipo: 'bienvenida' | 'semanal' | 'practico') =>
      ({
        bienvenida: 'Listo, no te mandamos más los mails de bienvenida',
        semanal: 'Listo, no te mandamos más el resumen de los lunes',
        practico: 'Listo, no te mandamos más los avisos de «tu alumno practicó»',
      })[tipo],
    listoTodo: 'Listo, no te mandamos ningún mail más',
    detalle: 'La campanita de MaestrIA sigue igual. Podés cambiar esto cuando quieras desde tu cuenta.',
    volver: 'Volver a recibirlos',
    volvioListo: 'Listo, vamos a volver a escribirte.',
    ningunMail: 'No quiero ningún mail',
    entrar: 'Entrar a mi cuenta',
    guardando: 'Guardando…',
    linkVencido: 'Este link de baja venció o no es válido',
    linkVencidoDetalle: 'Entrá a tu cuenta y elegí qué mails querés recibir desde Mails que recibís.',
    sinDisponible: 'Todavía no podemos aplicar tu baja. Probá de nuevo en un rato.',
  },
  /** Lo que llevan los mails mismos. */
  mail: {
    firma: 'Mauro · MaestrIA',
    saludo: (nombre: string | null) => (nombre ? `Hola ${nombre},` : 'Hola,'),
    pie: { noQuiero: 'No quiero recibir estos mails', porQue: 'Te escribimos porque tenés una cuenta de docente en MaestrIA.' },
    bienvenida1: {
      asunto: 'Tus primeros pasos en MaestrIA',
      preheader: 'Una lista de 5 pasos que se tilda sola.',
      parrafos: [
        'Soy Mauro, profe como vos, y armé MaestrIA para ahorrarte tiempo de corrección.',
        'Al entrar vas a ver «Tus primeros pasos»: una lista de 5 pasos que se tilda sola. El primero es cargar tu temario, y con «Mostrame dónde» te marcamos el botón exacto.',
      ],
      boton: 'Ver mis primeros pasos',
    },
    bienvenida2: {
      asunto: '¿Te ayudo con tu temario?',
      preheader: 'Respondé este mail o escribime por WhatsApp.',
      parrafos: [
        'Si todavía no cargaste tu temario, a veces es más fácil con una mano.',
        'Respondé este mail y te ayudo, o seguí «Tus primeros pasos»: el primero es cargar el temario.',
      ],
      whatsapp: 'O escribime por WhatsApp:',
      boton: 'Seguir mis primeros pasos',
    },
    bienvenida3: {
      asunto: 'Mandale la tarea a 2 alumnos',
      preheader: 'Así se manda por WhatsApp, en un minuto.',
      parrafos: [
        'Ya cargaste tu temario. Lo mejor para empezar es que 2 de tus alumnos practiquen esta semana.',
        'Cuando generás un cuestionario se abre «Revisá y aprobá»: lo mirás, lo ajustás y lo guardás con «Listo: guardar». Después copiá este mensaje y pegalo en el chat de tu grupo.',
      ],
      parrafosSinTarea: [
        'Ya cargaste tu temario. Lo mejor para empezar es que 2 de tus alumnos practiquen esta semana.',
        'Armá una tarea desde tu panel: al generar se abre «Revisá y aprobá» y lo guardás con «Listo: guardar». Después mandásela por WhatsApp.',
      ],
      encabezadoDelMensaje: 'El mensaje para tus alumnos:',
      boton: 'Mandar la tarea',
    },
    practico: {
      asunto: (alumno: string, tema: string | null) => (tema ? `Tu alumno respondió: ${alumno}, ${tema}` : `Tu alumno respondió: ${alumno}`),
      preheader: 'Entrá para ver sus respuestas.',
      linea: (alumno: string, tema: string | null, aciertos: number, total: number) =>
        `${tema ? `${alumno} practicó ${tema}` : `${alumno} practicó en MaestrIA`}${total > 0 ? `: ${aciertos} de ${total}` : ''}.`,
      leCuesta: (que: string) => `Le cuesta ${que}.`,
      otros: (n: number) => (n === 1 ? 'Además, otro alumno también practicó.' : `Además, otros ${n} alumnos también practicaron.`),
      boton: 'Ver sus respuestas',
    },
    semanal: {
      asunto: 'Tu semana en MaestrIA',
      asuntoConDato: (practicaron: number, alumnos: number) =>
        practicaron <= 0
          ? 'Esta semana nadie practicó'
          : practicaron === 1
            ? `Esta semana practicó 1 de tus ${contar(alumnos, 'alumno', 'alumnos')}`
            : `Esta semana practicaron ${practicaron} de tus ${contar(alumnos, 'alumno', 'alumnos')}`,
      asuntoSinActividad: 'Esta semana nadie practicó',
      preheader: 'Cómo le fue a tu grupo esta semana.',
      sinActividad: [
        'Esta semana nadie practicó todavía.',
        'Mandales la tarea por WhatsApp: se hace en un minuto y es lo que más los mueve a practicar.',
        'Si todavía no tenés un grupo, seguí «Tus primeros pasos» para armarlo.',
      ],
      botonConActividad: 'Ver el resumen',
      botonSinActividad: 'Mandar la tarea',
    },
  },
} as const

/**
 * AG8: la práctica sin cuenta. Tres personas: el invitado (practica el temario
 * de su grupo, con tope), el visitante (prueba un cuestionario de muestra fijo,
 * sin IA) y el docente (puede apagar la práctica de invitados de un grupo).
 */
export const PRACTICA_SIN_CUENTA = {
  invitado: {
    /** El tope a la vista, con lo que le queda hoy. */
    quedan: (n: number) =>
      n === 1 ? 'Te queda 1 práctica hoy. Con cuenta no tenés tope.' : `Te quedan ${n} prácticas hoy. Con cuenta no tenés tope.`,
    sinCupo: 'Hoy ya hiciste tus prácticas. Volvé mañana o creá tu cuenta: con cuenta no tenés tope.',
    apagada: 'Tu profe apagó la práctica por tu cuenta en este grupo. Igual podés hacer las tareas que te mande.',
    noSePudoRevisar: 'No pudimos revisar tu grupo. Probá de nuevo en un momento.',
    soloTemario: 'Sin cuenta, solo podés practicar el temario de tu grupo.',
    sinGrupo: 'Sin cuenta, la práctica es solo del temario de tu grupo. Entrá con el código de tu profe para practicar.',
  },
  muestra: {
    entrada: 'Probá cómo es',
    titulo: 'Probá cómo es una tarea',
    bajada: 'Cinco preguntas de muestra, sin cuenta y sin guardar nada. Elegí tu nivel.',
    niveles: {
      Primario: { titulo: 'Primario', detalle: 'Cuentas, lengua y ciencias de los primeros grados.' },
      Secundario: { titulo: 'Secundario', detalle: 'Ecuaciones, porcentajes, historia y física.' },
      Superior: { titulo: 'Superior', detalle: 'Derivadas, estadística, bases de datos y finanzas.' },
    },
    pregunta: (n: number, total: number) => `Pregunta ${n} de ${total}`,
    comprobar: 'Comprobar',
    siguiente: 'Siguiente pregunta',
    verResultado: 'Ver cómo me fue',
    acerto: 'Correcto.',
    erro: 'No es esa.',
    laRespuesta: 'La respuesta era:',
    resultado: (aciertos: number, total: number) => `Acertaste ${aciertos} de ${total}.`,
    cierre: 'Así se ve una tarea. Creá tu cuenta para armar las tuyas.',
    crearCuenta: 'Crear mi cuenta',
    otroNivel: 'Probar otro nivel',
    volver: 'Volver al inicio',
    sinGuardar: 'Es una muestra fija: no se guarda nada.',
    /** Borrador L45 (C578) */
    sinJs: 'Para responder, activá JavaScript.',
    verdadero: 'Verdadero',
    falso: 'Falso',
  },
  docente: {
    titulo: 'Práctica de invitados',
    detalle:
      'Los alumnos que entraron con su nombre, sin cuenta, pueden practicar el temario hasta 3 veces por día. Si preferís que solo hagan las tareas que mandás, desactivala.',
    etiqueta: 'Dejar que los invitados practiquen el temario',
    /** EQB23.2 (H5) · A la particular se le habla de sus alumnos, no de «invitados». */
    tituloParticular: 'Práctica sin cuenta',
    etiquetaParticular: 'Dejar que tus alumnos practiquen el temario',
    /** EQB20.3b · Apagada tiene su propio detalle: no dice que «pueden» ni pide desactivarla. */
    desactivada:
      'Los invitados de este grupo solo hacen las tareas que mandás. Si la activás, los que entraron con su nombre, sin cuenta, pueden practicar el temario hasta 3 veces por día.',
    /** EQB18.3 · La particular no tiene grupos. */
    desactivadaParticular:
      'Los invitados de esta materia solo hacen las tareas que mandás. Si la activás, los que entraron con su nombre, sin cuenta, pueden practicar el temario hasta 3 veces por día.',
    noSePudoLeerParticular: 'No pudimos leer si los invitados pueden practicar en esta materia.',
    errorAlGuardar: 'No pudimos guardar el cambio. Probá de nuevo en un momento.',
    /** LS336b · La lectura de la opción falló: se dice por qué no se ve el interruptor. */
    noSePudoLeer: 'No pudimos leer si los invitados pueden practicar en este grupo.',
  },
} as const

/**
 * AK1 · Los temas que el docente abre a la práctica de su grupo, y (AK2) cómo
 * lo ve el alumno. «Práctica» acá es la del temario, sin nota: no es el modo
 * «práctico» del cuestionario (ése habla de «aplicar lo aprendido»).
 */
export const PRACTICA_TEMAS = {
  docente: {
    titulo: 'Temas para practicar',
    detalle:
      'Temas que abrís para que practiquen sin nota. Practican las veces que quieran, con preguntas nuevas cada vez. Los invitados pueden hacer hasta 3 por día.',
    todos: (temas: number) => (temas === 1 ? 'Abriste el único tema del temario para practicar.' : `Abriste todo el temario para practicar (${temas} temas).`),
    algunos: (abiertos: number, total: number) => `Abriste ${abiertos} de ${contar(total, 'tema', 'temas')} para practicar.`,
    marcarUnidad: (nombre: string) => `Todos los temas de ${nombre}`,
    todoElTemario: 'Todo el temario',
    /** AQ2 · Al lado de cada tema, en la pestaña «Práctica» del grupo. */
    ejerciciosEstaSemana: (n: number) => (n === 0 ? 'Sin ejercicios esta semana' : n === 1 ? '1 ejercicio esta semana' : `${n} ejercicios esta semana`),
    guardado: 'Listo, esos temas quedan abiertos para practicar.',
    guardadoTodo: 'Listo, todo el temario queda abierto para practicar.',
    sinElegir: 'Elegí al menos un tema, o tocá «Todo el temario».',
    errorAlGuardar: 'No pudimos guardar los temas. Probá de nuevo en un momento.',
  },
  alumno: {
    rechazo: 'Tu profe todavía no abrió ese tema para practicar. Elegí uno de la lista.',
  },
} as const

/**
 * AG5: errores que dicen qué pasó y qué hacer. Los usa `textoDelError`
 * (lib/mensaje-de-error.ts): si lo que llegó es un mensaje técnico (HTTP 500,
 * «Failed to fetch», un JSON roto), se muestra el de acá en vez de ése.
 */
const ERRORES_GENERICO = 'Algo salió mal de nuestro lado. Probá de nuevo en un momento.'

/** AZ7 · La pantalla de espera mientras se arma el cuestionario. */
export const ESPERA = {
  pocas: 'Esto puede tardar unos segundos…',
  muchas: 'Armando tus preguntas. Con muchas puede tardar medio minuto.',
} as const

/** LS396 · Los textos de espera de los botones y las pantallas: con «…» (un solo carácter), nunca con tres puntos. */
export const ESPERANDO = {
  corrigiendo: 'Corrigiendo…',
  corrigiendoRespuesta: 'Corrigiendo tu respuesta…',
  analizando: 'Analizando…',
  generando: 'Generando…',
  /** CC1: el alumno llegó a la última pregunta que ya llegó y la IA todavía arma la que sigue. */
  siguientePregunta: 'Armando la siguiente…',
  /** CC1: la que se esperaba ya llegó; la región viva lo anuncia. */
  yaPodesSeguir: 'Ya podés seguir',
  /** CC1: el stream terminó con menos de las pedidas (corte o error a mitad). */
  llegaronDeTotal: (llegaron: number, total: number) => `Llegaron ${llegaron} de ${contar(total, 'pregunta', 'preguntas')}.`,
  /** CC1: se retomó un borrador guardado con el stream vivo: el resto no se puede recuperar. */
  /** CD5: nombre accesible del aviso de la práctica. */
  etiquetaPreguntasQueFaltan: 'Preguntas que llegaron',
  /** CD5: el resultado de un stream que llegó con menos de las pedidas. */
  llegaronDeTotalResultado: (llegaron: number, total: number) => `Llegaron ${llegaron} de ${contar(total, 'pregunta', 'preguntas')}: el resultado es sobre esas ${llegaron}.`,
  seGuardaronDeTotal: (guardadas: number, total: number) => `Se guardaron ${guardadas} de ${contar(total, 'pregunta', 'preguntas')}; seguís con esas.`,
  generandoRevancha: 'Generando la revancha…',
  creandoRevancha: 'Creando tu desafío de revancha…',
  enviando: 'Enviando…',
  leyendoArchivo: 'Leyendo el archivo…',
  tutoria: 'Preparando tu tutoría personalizada según tu grado…',
  /** Los que rotan mientras se arma la explicación de un error. */
  explicacion: [
    'Analizando tu respuesta e identificando el concepto…',
    'Detectando el posible malentendido o inconveniente…',
    'Formulando el camino a la solución correcta…',
    'Afinando los detalles pedagógicos según tu nivel…',
  ],
  /** Los que rotan en la pantalla de espera del cuestionario. */
  pantalla: {
    temario: 'Analizando el temario…',
    preguntas: 'Armando tus preguntas…',
    dificultad: 'Calibrando dificultad…',
    opciones: 'Preparando opciones…',
    casiListo: 'Casi listo…',
  },
} as const

/** LS12 · Una pregunta de tarea se corrige con la PRIMERA respuesta de cada intento. */
/** LS388 · El veredicto de una pregunta, dicho a quien no ve el panel de color: se anuncia una vez por verificación. */
export const VEREDICTO = {
  correcto: 'Tu respuesta es correcta',
  incorrecto: 'Tu respuesta es incorrecta',
  sinCalificar: 'Esta respuesta quedó sin calificar',
  /** Un ensayo no se corrige al instante. */
  enCorreccion: 'Tu respuesta quedó en corrección',
} as const

/** CF9 · Lo que se le dice al alumno cuando la corrección de una respuesta corta se resuelve sin IA. */
export const CORRECCION_CORTA = {
  correcto: 'Correcto.',
  equivale: 'Correcto. Tu respuesta equivale a la esperada.',
  /** C32: la respuesta sólo copia palabras de la pregunta. */
  repiteLaPregunta: 'Repetiste la pregunta: escribí la respuesta.',
  /** C44: una lista con la correcta adentro no aprueba. */
  variasRespuestas: 'Escribiste varias respuestas: elegí una.',
} as const

export const CORRECCION_FIJADA = {
  valeLaPrimera: 'Ya habías respondido esta pregunta: vale tu primera respuesta.',
} as const

/** BS0b3 · «Guardá tu progreso con Google»: un solo texto para el portal (BV5), el cartel del invitado de aula y el mensaje de WhatsApp. */
export const GUARDAR_PROGRESO = {
  titulo: 'Guardá tu progreso con Google',
  detalle: 'Con tu cuenta de Google, lo que practicaste queda guardado y lo retomás desde cualquier dispositivo.',
  boton: 'Guardar con Google',
  cerrar: 'Ahora no',
  region: 'Guardar tu progreso',
  /** Una línea para el final del mensaje de WhatsApp de una tarea a un alumno sin cuenta. */
  lineaDeWhatsApp: 'Si querés guardar tu progreso, creá tu cuenta con Google.',
} as const

/** BS0b1 · El link personal de un alumno invitado: abrirlo en cualquier navegador lo reconoce. */
export const LINK_PERSONAL = {
  copiar: (nombre: string) => `Copiar link para ${nombre}`,
  copiando: 'Armando el link…',
  copiado: 'Link copiado. Mandáselo por WhatsApp.',
  copiadoDetalle: (dias: number) => `Sirve ${contar(dias, 'día', 'días')} y solo abre la cuenta de esta persona.`,
  error: 'No pudimos armar el link. Probá de nuevo en un momento.',
  apagar: (nombre: string) => `Apagar los links de ${nombre}`,
  apagados: 'Listo: los links anteriores ya no sirven.',
  apagarTitulo: (nombre: string) => `¿Apagar los links de ${nombre}?`,
  apagarDetalle: 'Los links que ya mandaste dejan de abrir su cuenta. Podés copiar uno nuevo cuando quieras.',
  apagarConfirmar: 'Apagar los links',
  apagarCancelar: 'Cancelar',
  apagando: 'Apagando…',
  /** Debajo del botón: por qué existe. */
  ayuda: 'Para que entre desde cualquier celular o navegador sin perder sus tareas.',
  /** La pantalla cuando el link no sirve (vencido, apagado o de otro grupo): es la misma para todos. */
  noSirveTitulo: 'Este link ya no sirve',
  noSirveDetalle: 'Pedile a tu profe un link nuevo, o entrá con el código de tu grupo.',
} as const

/** BS0b2 · Entrar con un nombre que ya está en el grupo (lo que ve el alumno) y el aviso a la docente. */
export const NOMBRE_REPETIDO = {
  alumno: {
    titulo: '¿Ya entraste antes a este grupo?',
    /** EQB31.1 · El nombre entra después del vocabulario: no se toca. */
    detalle: (nombre: string, v: Vocabulario = vocabularioDe(null)) => `Ya hay alguien que se llama ${nombre} ${v('en este grupo')}.`,
    soyYo: 'Soy yo',
    soyOtra: 'Soy otra persona',
    pediElLink: 'Pedile a tu profe tu link personal. Con ese link entrás a tu cuenta de siempre, con tus tareas y tu progreso.',
    volver: 'Volver',
  },
  docente: {
    titulo: (nombre: string) => `${nombre} entró de nuevo: ¿es la misma persona?`,
    detalle: (grupo: string) => `En ${grupo}. Si es la misma, Unir pasa las tareas, los intentos y el progreso de la entrada nueva a la de antes. No se pierde nada.`,
    unir: 'Unir',
    dosPersonas: 'Son dos personas',
    unidos: 'Listo: quedaron unidos.',
    separados: 'Listo: quedan como dos personas.',
    error: 'No pudimos resolverlo. Probá de nuevo en un momento.',
    unirAria: (nombre: string) => `Unir a ${nombre}`,
    dosPersonasAria: (nombre: string) => `${nombre}: son dos personas`,
    region: 'Alumnos que entraron de nuevo',
  },
} as const

/** BV5 · «Me preparo solo» cuando la materia es del portal de un instituto (invitado, sin pase). */
export const PORTAL_MATERIA = {
  volver: (instituto: string) => `Volver a ${instituto}`,
  /** El banner que aparece después de la primera práctica terminada (cerrable). */
  guardarTitulo: GUARDAR_PROGRESO.titulo,
  guardarDetalle: GUARDAR_PROGRESO.detalle,
  guardarBoton: GUARDAR_PROGRESO.boton,
  guardarCerrar: GUARDAR_PROGRESO.cerrar,
  guardarRegion: GUARDAR_PROGRESO.region,
  /** CD6 · En el resultado del invitado: el avance vive solo en este navegador. */
  avanceSoloEnElNavegador: 'Tu avance queda solo en este navegador. Guardalo con Google para no perderlo.',
  /** Lo que sigue al terminar un trabajo práctico. */
  elegirOtra: 'Elegir otra materia',
  /** En el resultado, en modo portal: el plan está oculto, así que «Ver mi plan» pasa a ser esto. */
  volverALaMateria: 'Volver a la materia',
  /** BV10 · El resultado en modo portal: el botón de rehacer y el tono si salieron menos de la mitad bien. */
  rehacerCuestionario: 'Volver a hacer este cuestionario',
  resultadoBajoTitulo: 'Vamos de a poco',
  resultadoBajoDetalle: 'Mirá las que no salieron y probá de nuevo.',
  /** El diagnóstico, como tarjeta opcional al final. */
  diagnosticoTitulo: '¿Querés saber por dónde empezar?',
  /** CD4 · La cantidad y los minutos reales, de `diagnosticoDeLaMateria`. */
  diagnosticoDetalle: (preguntas: number) =>
    preguntas === 0
      ? 'Tu programa todavía no tiene temas, así que no hay nada para evaluar.'
      : `${contar(preguntas, 'pregunta', 'preguntas')} repartidas en todo el programa. Después de cada una ves si acertaste y la explicación. Con esto te mostramos qué te conviene reforzar.`,
  hacerDiagnostico: (minutos: number) => `Hacer el diagnóstico (${minutos} min)`,
  /** Mientras el invitado va de «Mis materias» a la portada de su instituto. */
  llevando: 'Te llevamos a tu instituto…',
} as const

/** EQB5.3 · Errores de la API que llevan un dato (van aparte de ERRORES_API, que es todo texto fijo). */
export const ERRORES_API_CON_DATO = {
  /** EQB5.3 · El nombre de un grupo con más caracteres que el máximo. */
  nombreDeGrupoMuyLargo: (maximo: number) => `El nombre del grupo puede tener hasta ${contar(maximo, 'carácter', 'caracteres')}.`,
  /** EQB5.3 · Regenerar una pregunta que no está en la tarea. */
  preguntaNoExiste: (indice: number) => `La pregunta ${indice} no existe en esta tarea`,
} as const

/**
 * LS417 · Los textos de error que las rutas de la API devuelven en `error:` y que se repiten (3 veces o más). Voseo, sin tecnicismos,
 * diciendo qué hacer. `tests/errores-de-la-api.test.ts` falla si una ruta repite uno de estos literales en vez de usar la constante.
 */
export const ERRORES_API = {
  /** Borrador L59 (K13). */
  moodleNoLoImportaria: 'Moodle no podría importar esta tarea. Revisá sus preguntas y probá de nuevo.',
  soloDocentes: 'Esto es solo para docentes. Entrá con tu cuenta de docente.',
  /** LS430 · Un alumno con sesión que llega a una ruta de docente (lo sabe el proxy por el rol de la sesión): no le sirve «entrá con tu cuenta». */
  soloDocentesConSesionDeAlumno: 'Esta parte es para docentes. Volvé a tu inicio.',
  necesitasEntrar: 'Necesitás entrar con tu cuenta',
  /** EQC6 · La pantalla quedó de otra persona (un celular, dos alumnos). */
  entroOtraPersona: 'En este dispositivo ahora entró otra persona y esta pantalla quedó de antes: lo que respondas acá no se corrige a su nombre. Recargá la página.',
  /** LS479b · Un resultado guardado en este dispositivo por otra persona: no se guarda con la sesión de quien está ahora. */
  resultadoDeOtraCuenta: 'Este resultado es de otra cuenta. No lo guardamos con la tuya: queda para cuando esa persona vuelva a entrar.',
  pedidoIlegible: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.',
  sinPermiso: 'No tenés permiso para hacer esto.',
  noPudimosGuardarElCambio: 'No pudimos guardar el cambio. Probá de nuevo en un momento.',
  alumnoFueraDeTusGrupos: 'Ese alumno no está en tus grupos',
  materiaNoEncontrada: 'Materia no encontrada',
  /** CH1 · Los temas de una materia que viene de un programa compartido o de un curso no se editan. */
  temasNoSeEditan: 'Los temas de esta materia vienen de tu docente o de un curso: no se pueden cambiar desde acá.',
  /** CH1 · El pedido de editar temas no trae temas válidos. */
  temasIlegibles: 'Marcá al menos un tema para guardar.',
  /** CH1 · La materia cambió mientras se editaba. */
  temasCambiaron: 'Los temas cambiaron mientras los editabas. Volvé a abrir la materia y probá de nuevo.',
  noPudimosCambiarLosTemasProba: 'No pudimos guardar los temas. Probá de nuevo en un momento.',
  tareaNoEncontrada: 'Tarea no encontrada',
  asignacionNoEncontrada: 'Asignación no encontrada',
  noReconocemosLaMateria: 'No reconocemos esa materia. Elegí otra y probá de nuevo.',
  noReconocemosElGrupoDeLaLista: 'No reconocemos ese grupo. Volvé a la lista y elegilo de nuevo.',
  noPudimosCargarLosDatos: 'No pudimos cargar los datos. Probá de nuevo en un momento.',
  grupoNoEncontrado: 'Grupo no encontrado',
  necesitasEntrarCorto: 'Necesitás entrar',
  revisaLosDatos: 'Revisá los datos y probá de nuevo.',
  noEntendimosEso: 'No pudimos entender eso. Revisá lo que cargaste y probá de nuevo.',
  noReconocemosElGrupo: 'No reconocemos ese grupo. Elegí otro y probá de nuevo.',
  faltaElAlumno: 'Falta el alumno',
  diagnosticoNoEsTuyo: 'Ese diagnóstico no es tuyo',
  materiaNoValida: 'Esa materia no es válida.',
  soloDocentesSeguimiento: 'Solo docentes pueden ver el seguimiento',
  tareaNoValida: 'Esa tarea no es válida.',
  todaviaNoDisponible: 'Todavía no está disponible.',
  noPudimosLeerLosAvisos: 'No pudimos leer los avisos. Probá de nuevo en un momento.',
  noReconocemosLaPregunta: 'No reconocemos esa pregunta. Recargá la pantalla y probá de nuevo.',
  preguntaDeOtraTarea: 'Esa pregunta no es de esta tarea.',
  noReconocemosLaTarea: 'No reconocemos esa tarea. Elegí otra y probá de nuevo.',
  entraAlGrupoParaResolver: 'Entrá al grupo con tu código para resolver la tarea.',
  noReconocemosLaInvitacion: 'No reconocemos esa invitación. Pedí un link nuevo.',
  invitacionNoExiste: 'Esa invitación no existe',
  noPudimosQuitarlo: 'No pudimos quitarlo. Probá de nuevo en un momento.',
  bancoNoDisponible: 'El banco todavía no está disponible.',
  noEntendimosLaRespuesta: 'No pudimos entender esa respuesta. Revisala y probá de nuevo.',
  respuestaNoEncontrada: 'No encontramos esa respuesta.',
  diagnosticoNoDisponible: 'El diagnóstico todavía no está disponible.',
  fichaNoDisponible: 'La ficha todavía no está disponible.',
  repartoNoEsTuyo: 'Ese reparto no es tuyo',
  noReconocemosLaTareaDeLaLista: 'No reconocemos esa tarea. Volvé a la lista y elegila de nuevo.',
  usuarioNoEncontrado: 'No encontramos tu usuario.',
  /** EQE3 · Una pestaña que quedó abierta después de borrar la cuenta. */
  cuentaYaNoExiste: 'Esta cuenta ya no existe. Cerrá la sesión y volvé a entrar.',
  // LS494 · Los textos que las rutas tenían escritos en el código (misma redacción que antes; los que nombran detalles técnicos están anotados en docs/calidad/ls494-errores-de-api.md).
  noEncontrado: 'No encontrado',
  noSePudoLeerElUso: 'No se pudo leer el uso de IA',
  faltaCorrerLaMigracion038: 'Falta correr la migración 038.',
  noSePudieronLeerLosCodigos: 'No se pudieron leer los códigos',
  revisaElCodigoLetrasNumerosY: 'Revisá el código (letras, números y guiones), el porcentaje y a qué aplica.',
  yaExisteUnCodigoConEse: 'Ya existe un código con ese nombre.',
  noSePudoCrearElCodigo: 'No se pudo crear el código',
  pedidoInvalido: 'Pedido inválido',
  eseCodigoNoExiste: 'Ese código no existe.',
  noSePudoGuardar: 'No se pudo guardar',
  faltaCorrerLaMigracion072: 'Falta correr la migración 072.',
  noSePudieronLeerLasOpiniones: 'No se pudieron leer las opiniones',
  faltaCorrerLaMigracion037: 'Falta correr la migración 037.',
  eseDocenteNoExiste: 'Ese docente no existe.',
  elegiElNivelOLosCursos: 'Elegí el nivel (o los cursos) y hasta cuándo.',
  noSePudoAcreditar: 'No se pudo acreditar',
  noSePudieronLeerLosReportes: 'No se pudieron leer los reportes',
  idInvalido: 'Id inválido',
  estadoInvalido: 'Estado inválido',
  noSePudoCambiarElEstado: 'No se pudo cambiar el estado',
  faltanElNombreLaFechaDel: 'Faltan el nombre, la fecha del examen o el temario.',
  noPudimosCrearLaMateriaProba: 'No pudimos crear la materia. Probá de nuevo en un momento.',
  estaMateriaNoVieneDeUn: 'Esta materia no viene de un programa compartido',
  estaMateriaEstaEnUnCurso: 'Esta materia está en un curso: lo que compartís lo decidís desde el curso.',
  estaFuncionTodaviaNoEstaDisponible: 'Esta función todavía no está disponible.',
  todaviaNoCorrespondeEstaEncuesta: 'Todavía no corresponde esta encuesta',
  noPudimosArchivarProbaDeNuevo: 'No pudimos archivar. Probá de nuevo en un momento.',
  noPudimosCambiarElNombreProba: 'No pudimos cambiar el nombre. Probá de nuevo en un momento.',
  noPudimosCambiarLaFechaProba: 'No pudimos cambiar la fecha. Probá de nuevo en un momento.',
  elLinkNoEsValidoO: 'El link no es válido o venció',
  todaviaNoDisponible2: 'Todavía no disponible',
  noPudimosLeerElPedido: 'No pudimos leer el pedido.',
  elCodigoTiene6Caracteres: 'El código tiene 6 caracteres.',
  noEncontramosNingunGrupoConEse: 'No encontramos ningún grupo con ese código.',
  eseGrupoEstaCerradoPorEl: 'Ese grupo está cerrado por el docente.',
  /** EQD8.2 · La docente abre su propio código o link. */
  eseGrupoEsTuyo: 'Este grupo es tuyo: no hace falta que te sumes. Tus alumnos entran con este mismo link.',
  eseNombreYaNoEstaEsperando: 'Ese nombre ya no está esperando en el grupo. Entrá con el tuyo.',
  escribiTuNombreYApellidoPara: 'Escribí tu nombre y apellido para entrar al grupo.',
  noPudimosBuscarElGrupo: 'No pudimos buscar el grupo. Probá de nuevo en un momento.',
  noPudimosEntrarAlGrupoProba: 'No pudimos entrar al grupo. Probá de nuevo en un momento.',
  noAutorizado: 'No autorizado',
  noSePudoArmarElAviso: 'No se pudo armar el aviso',
  noSePudieronMandarLosMails: 'No se pudieron mandar los mails',
  elRespaldoSoloCorreEnProduccion: 'El respaldo solo corre en producción',
  noSePudoHacerElRespaldo: 'No se pudo hacer el respaldo',
  necesitasEntrarComoDocente: 'Necesitás entrar como docente',
  noPudimosLeerTusAvisosProba: 'No pudimos leer tus avisos. Probá de nuevo en un momento.',
  noPudimosCargarLasCarrerasProba: 'No pudimos cargar las carreras. Probá de nuevo en un momento.',
  elegiElNivel: 'Elegí el nivel.',
  noPudimosCargarLosGradosProba: 'No pudimos cargar los grados. Probá de nuevo en un momento.',
  faltaSubirUnArchivo: 'Falta subir un archivo.',
  noPudimosLeerElArchivoProba: 'No pudimos leer el archivo. Probá con otro o de nuevo en un momento.',
  elegiElNivelYElGrado: 'Elegí el nivel y el grado.',
  noPudimosCargarLasMateriasProba: 'No pudimos cargar las materias. Probá de nuevo en un momento.',
  elegiElNivelElGradoY: 'Elegí el nivel, el grado y la materia.',
  noPudimosCargarLosTemasProba: 'No pudimos cargar los temas. Probá de nuevo en un momento.',
  paraEsteTipoDePreguntaTodavia: 'Para este tipo de pregunta todavía no hay explicación del error.',
  faltanLaRespuestaElegidaYLa: 'Faltan la respuesta elegida y la correcta para explicar el error.',
  necesitasUnaSesionActivaParaEnviar: 'Necesitás una sesión activa para enviar un reporte.',
  contanosQuePasoAntesDeEnviar: 'Contanos qué pasó antes de enviar.',
  yaEnviasteVariosReportesEnLa: 'Ya enviaste varios reportes en la última hora. Probá de nuevo más tarde.',
  noPudimosGuardarTuReporteIntenta: 'No pudimos guardar tu reporte. Intentá de nuevo en un momento.',
  laIaNoPudoGenerarEl: 'La IA no pudo generar el cuestionario en este momento. Volvé a intentarlo en unos instantes.',
  estaPracticaYaNoEstaDisponible: 'Esta práctica ya no está disponible.',
  noPudimosConfirmarElPedidoRecarga: 'No pudimos confirmar el pedido. Recargá la pantalla y probá de nuevo.',
  intentoNoEncontrado: 'Intento no encontrado',
  noPudimosAbrirElIntentoProba: 'No pudimos abrir el intento. Probá de nuevo en un momento.',
  noPudimosCargarTuHistorialProba: 'No pudimos cargar tu historial. Probá de nuevo en un momento.',
  entraAlGrupoConTuCodigo: 'Entrá al grupo con tu código para pedir una pista.',
  paraEstaPreguntaNoHayUna: 'Para esta pregunta no hay una pista que no regale la respuesta.',
  noPudimosPensarUnaPistaProba: 'No pudimos pensar una pista. Probá de nuevo en un momento.',
  noEncontramosEsaTareaEnTus: 'No encontramos esa tarea en tus grupos.',
  estaTareaEsParaOtroAlumno: 'Esta tarea es para otro alumno.',
  noPudimosCorregirEstaTareaVolve: 'No pudimos corregir esta tarea. Volvé a abrirla.',
  noPudimosLeerTusRespuestasVolve: 'No pudimos leer tus respuestas. Volvé a abrir la tarea.',
  /** EQC1.13 · Sacaron de la tarea todo lo que contestó mientras la hacía. */
  tuDocenteCambioEstaTarea: 'Tu docente cambió esta tarea y las preguntas que respondiste ya no están. Este intento no quedó registrado y no se te descuenta. Volvé a abrir la tarea.',
  eseResultadoYaSeGuardoDesde: 'Ese resultado ya se guardó desde otra cuenta.',
  noPudimosGuardarTuResultadoProba: 'No pudimos guardar tu resultado. Probá de nuevo en un momento.',
  noReconocemosEsaTareaDelGrupo: 'No reconocemos esa tarea del grupo. Elegí otra y probá de nuevo.',
  faltaLaPregunta: 'Falta la pregunta',
  estaTareaNoDaDevolucionMientras: 'Esta tarea no da devolución mientras la rendís.',
  respondeLaPreguntaAntesDeVerificarla: 'Respondé la pregunta antes de verificarla.',
  noPudimosCorregirLaRespuestaProba: 'No pudimos corregir la respuesta. Probá de nuevo en un momento.',
  noPudimosCorregirEstaRespuesta: 'No pudimos corregir esta respuesta.',
  noPudimosAbrirLaTareaProba: 'No pudimos abrir la tarea. Probá de nuevo en un momento.',
  noPudimosObtenerTusGruposProba: 'No pudimos obtener tus grupos. Probá de nuevo en un momento.',
  estaPantallaEsParaAlumnos: 'Esta pantalla es para alumnos.',
  noSePudoArmarElReporte: 'No se pudo armar el reporte del diagnóstico',
  noEncontramosEseDiagnostico: 'No encontramos ese diagnóstico',
  noPudimosLeerElResultadoProba: 'No pudimos leer el resultado. Probá de nuevo en un momento.',
  esperaUnMomentoAntesDeVolver: 'Esperá un momento antes de volver a avisar.',
  faltaLaRespuesta: 'Falta la respuesta',
  laRespuestaEsDemasiadoLarga: 'La respuesta es demasiado larga',
  noPudimosAvisarProbaDeNuevo: 'No pudimos avisar. Probá de nuevo en un momento.',
  iniciaSesionParaConservarTuProgreso: 'Iniciá sesión para conservar tu progreso.',
  noPudimosTransferirTuProgresoProba: 'No pudimos transferir tu progreso. Probá de nuevo en un momento.',
  faltaLaTarea: 'Falta la tarea',
  noPudimosArmarLaPracticaProba: 'No pudimos armar la práctica. Probá de nuevo en un momento.',
  noPudimosLeerTuProgresoProba: 'No pudimos leer tu progreso. Probá de nuevo en un momento.',
  noPudimosLeerLaRachaProba: 'No pudimos leer la racha. Probá de nuevo en un momento.',
  noPudimosGuardarLaRachaProba: 'No pudimos guardar la racha. Probá de nuevo en un momento.',
  noPudimosArmarElRepasoProba: 'No pudimos armar el repaso. Probá de nuevo en un momento.',
  noPudimosCargarLosDatosDe: 'No pudimos cargar los datos de las materias. Probá de nuevo en un momento.',
  noPudimosLeerTusAlumnosProba: 'No pudimos leer tus alumnos. Probá de nuevo en un momento.',
  esaMateriaNoEsTuyaO: 'Esa materia no es tuya o ya no existe',
  noPudimosAgregarAlAlumnoProba: 'No pudimos agregar al alumno. Probá de nuevo en un momento.',
  eseAlumnoNoEstaEnTus: 'Ese alumno no está en tus grupos.',
  noPudimosArmarElLinkProba: 'No pudimos armar el link. Probá de nuevo en un momento.',
  noPudimosLeerLaFichaProba: 'No pudimos leer la ficha. Probá de nuevo en un momento.',
  eseAlumnoNoEstabaEntreLos: 'Ese alumno no estaba entre los quitados',
  noPudimosVolverASumarProba: 'No pudimos volver a sumar. Probá de nuevo en un momento.',
  laPreguntaNoEsValida: 'La pregunta no es válida.',
  llegasteAlMaximoDePreguntasGuardadas: 'Llegaste al máximo de preguntas guardadas. Borrá alguna para sumar más.',
  noPudimosGuardarEnElBanco: 'No pudimos guardar en el banco. Probá de nuevo en un momento.',
  esaPreguntaNoEstaEnTu: 'Esa pregunta no está en tu banco.',
  yaTenesOtraPreguntaIgualEn: 'Ya tenés otra pregunta igual en el banco.',
  conEsosCambiosLaPreguntaNo: 'Con esos cambios la pregunta no queda bien: revisá las opciones y la respuesta.',
  noPudimosBorrarProbaDeNuevo: 'No pudimos borrar. Probá de nuevo en un momento.',
  elPedidoEsDemasiadoGrande: 'El pedido es demasiado grande.',
  noPudimosImportarAlBancoProba: 'No pudimos importar al banco. Probá de nuevo en un momento.',
  noPudimosLeerElBancoProba: 'No pudimos leer el banco. Probá de nuevo en un momento.',
  soloDocentesPuedenVerGrupos: 'Solo docentes pueden ver grupos',
  noPudimosObtenerLosGruposProba: 'No pudimos obtener los grupos. Probá de nuevo en un momento.',
  soloDocentesPuedenCrearGrupos: 'Solo docentes pueden crear grupos',
  poneUnNombreAlGrupoPor: 'Poné un nombre al grupo (por ejemplo "3° A turno mañana")',
  esaMateriaNoEsTuya: 'Esa materia no es tuya.',
  noPudimosCrearElGrupoProba: 'No pudimos crear el grupo. Probá de nuevo en un momento.',
  soloDocentesPuedenVerAsignaciones: 'Solo docentes pueden ver asignaciones',
  noPudimosObtenerLasAsignacionesProba: 'No pudimos obtener las asignaciones. Probá de nuevo en un momento.',
  soloDocentesPuedenAsignarTareas: 'Solo docentes pueden asignar tareas',
  esaTareaNoEsTuya: 'Esa tarea no es tuya.',
  esaTareaEsDeOtraMateria: 'Esa tarea es de otra materia. Asigná una de la materia del grupo.',
  laFechaDeAperturaNoEs: 'La fecha de apertura no es válida',
  laFechaLimiteNoEsValida: 'La fecha límite no es válida',
  elMaximoDeIntentosDebeSer: 'El máximo de intentos debe ser un número mayor a 0',
  laFechaLimiteTieneQueSer: 'La fecha límite tiene que ser posterior a la de apertura',
  noPudimosAsignarLaTareaProba: 'No pudimos asignar la tarea. Probá de nuevo en un momento.',
  noPudimosLeerElSeguimientoEn: 'No pudimos leer el seguimiento en vivo. Probá de nuevo en un momento.',
  noPudimosLeerLaTareaProba: 'No pudimos leer la tarea. Probá de nuevo en un momento.',
  soloDocentesPuedenEditarAsignaciones: 'Solo docentes pueden editar asignaciones',
  noPudimosActualizarLaAsignacionProba: 'No pudimos actualizar la asignación. Probá de nuevo en un momento.',
  soloDocentesPuedenQuitarAsignaciones: 'Solo docentes pueden quitar asignaciones',
  noPudimosQuitarLaAsignacionProba: 'No pudimos quitar la asignación. Probá de nuevo en un momento.',
  noPudimosLeerLaListaDe: 'No pudimos leer la lista de alumnos. Probá de nuevo en un momento.',
  soloDocentesPuedenVerLaLista: 'Solo docentes pueden ver la lista de alumnos',
  noPudimosObtenerLaListaDe: 'No pudimos obtener la lista de alumnos. Probá de nuevo en un momento.',
  soloDocentesPuedenAgregarAlumnos: 'Solo docentes pueden agregar alumnos',
  elegiElGrupoDeOrigen: 'Elegí el grupo de origen',
  elGrupoDeOrigenYEl: 'El grupo de origen y el de destino son el mismo',
  eseGrupoDeOrigenNoEs: 'Ese grupo de origen no es tuyo.',
  elegiAlMenosUnAlumno: 'Elegí al menos un alumno',
  noPudimosCopiarLosAlumnosProba: 'No pudimos copiar los alumnos. Probá de nuevo en un momento.',
  soloDocentesPuedenQuitarAlumnos: 'Solo docentes pueden quitar alumnos',
  eseAlumnoNoEstaEnEste: 'Ese alumno no está en este grupo.',
  noPudimosQuitarAlAlumnoProba: 'No pudimos quitar al alumno. Probá de nuevo en un momento.',
  faltaDecirSiQuedaPrendidaO: 'Falta decir si queda prendida o apagada',
  estaOpcionTodaviaNoEstaDisponible: 'Esta opción todavía no está disponible',
  faltanLosTemas: 'Faltan los temas',
  esosTemasNoSonDelTemario: 'Esos temas no son del temario de este grupo',
  noPudimosArmarElSeguimientoProba: 'No pudimos armar el seguimiento. Probá de nuevo en un momento.',
  soloDocentesPuedenEditarGrupos: 'Solo docentes pueden editar grupos',
  elNombreDelGrupoNoPuede: 'El nombre del grupo no puede quedar vacío',
  noPudimosActualizarElGrupoProba: 'No pudimos actualizar el grupo. Probá de nuevo en un momento.',
  soloDocentesPuedenEliminarGrupos: 'Solo docentes pueden eliminar grupos',
  noPudimosEliminarElGrupoProba: 'No pudimos eliminar el grupo. Probá de nuevo en un momento.',
  eseAlumnoNoEstaEnEste2: 'Ese alumno no está en este grupo',
  noPudimosObtenerLaFichaDel: 'No pudimos obtener la ficha del alumno. Probá de nuevo en un momento.',
  eseTemaNoEsDeEste: 'Ese tema no es de este alumno',
  noPudimosLeerLasRespuestasPara: 'No pudimos leer las respuestas para revisar. Probá de nuevo en un momento.',
  noPudimosEntenderEsaValoracionProba: 'No pudimos entender esa valoración. Probá de nuevo.',
  noPudimosGuardarLaRevisionProba: 'No pudimos guardar la revisión. Probá de nuevo en un momento.',
  noPudimosLeerLasCorreccionesProba: 'No pudimos leer las correcciones. Probá de nuevo en un momento.',
  noPudimosEntenderEsaCorreccionRevisala: 'No pudimos entender esa corrección. Revisala y probá de nuevo.',
  laCorreccionTodaviaNoEstaDisponible: 'La corrección todavía no está disponible',
  noPudimosGuardarLaCorreccionProba: 'No pudimos guardar la corrección. Probá de nuevo en un momento.',
  laPreguntaNoTieneRubrica: 'La pregunta no tiene rúbrica',
  laSugerenciaNoFueValida: 'La sugerencia no fue válida',
  noPudimosSugerirLaCorreccionProba: 'No pudimos sugerir la corrección. Probá de nuevo en un momento.',
  eseCuestionarioNoEsDeEste: 'Ese cuestionario no es de este alumno',
  noPudimosLeerElCuestionarioProba: 'No pudimos leer el cuestionario. Probá de nuevo en un momento.',
  eseCuestionarioNoEsTuyo: 'Ese cuestionario no es tuyo',
  marcaCadaPreguntaComoBienMal: 'Marcá cada pregunta como bien, mal o sin responder.',
  noPudimosMarcarLosTemasProba: 'No pudimos marcar los temas. Probá de nuevo en un momento.',
  noPudimosLeerElDiagnosticoProba: 'No pudimos leer el diagnóstico. Probá de nuevo en un momento.',
  eseGrupoNoEsTuyo: 'Ese grupo no es tuyo',
  noPudimosCrearElDiagnosticoProba: 'No pudimos crear el diagnóstico. Probá de nuevo en un momento.',
  eseCuestionarioNoEsDeEste2: 'Ese cuestionario no es de este diagnóstico',
  faltaAprobarElCuestionarioAntesDe: 'Falta aprobar el cuestionario antes de mandarlo',
  noPudimosMandarElCuestionarioProba: 'No pudimos mandar el cuestionario. Probá de nuevo en un momento.',
  noPudimosCerrarElDiagnosticoProba: 'No pudimos cerrar el diagnóstico. Probá de nuevo en un momento.',
  laMateriaDelDiagnosticoYaNo: 'La materia del diagnóstico ya no existe',
  eseRepartoNoCorrespondeALa: 'Ese reparto no corresponde a la materia',
  laIaNoDevolvioPreguntas: 'La IA no devolvió preguntas.',
  laIaNoDevolvioPreguntasDe: 'La IA no devolvió preguntas de los temas pedidos.',
  noSePudoGenerarEsteCuestionario: 'No se pudo generar este cuestionario',
  elegiUnArea: 'Elegí un área',
  noPudimosCrearElEjemploProba: 'No pudimos crear el ejemplo. Probá de nuevo en un momento.',
  noPudimosBorrarElEjemploProba: 'No pudimos borrar el ejemplo. Probá de nuevo en un momento.',
  faltaLaConsigna: 'Falta la consigna',
  noAlcanzaronLosCriterios: 'No alcanzaron los criterios',
  noPudimosProponerCriteriosProbaDe: 'No pudimos proponer criterios. Probá de nuevo en un momento.',
  noPudimosLeerLaSemanaProba: 'No pudimos leer la semana. Probá de nuevo en un momento.',
  noPudimosLeerLaPracticaDe: 'No pudimos leer la práctica de tus alumnos. Probá de nuevo en un momento.',
  revisaLosDatosElNombreNo: 'Revisá los datos: el nombre no puede quedar vacío.',
  noPudimosGuardarLaFichaProba: 'No pudimos guardar la ficha. Probá de nuevo en un momento.',
  noPudimosLeerElSeguimientoDel: 'No pudimos leer el seguimiento del grupo. Probá de nuevo en un momento.',
  noPudimosArmarLaPropuestaProba: 'No pudimos armar la propuesta. Probá de nuevo en un momento.',
  noPudimosArmarElRepartoProba: 'No pudimos armar el reparto. Probá de nuevo en un momento.',
  noPudimosMandarLaPracticaProba: 'No pudimos mandar la práctica. Probá de nuevo en un momento.',
  eseRepartoYaSeDeshizo: 'Ese reparto ya se deshizo',
  noPudimosDeshacerElRepartoProba: 'No pudimos deshacer el reparto. Probá de nuevo en un momento.',
  esaPracticaNoEsDeEste: 'Esa práctica no es de este reparto',
  laMateriaDelGrupoYaNo: 'La materia del grupo ya no existe',
  noPudimosGenerarEstaPracticaProba: 'No pudimos generar esta práctica. Probá de nuevo en un momento.',
  noPudimosLeerElRepartoProba: 'No pudimos leer el reparto. Probá de nuevo en un momento.',
  noReconocemosLoQueElegisteRecarga: 'No reconocemos lo que elegiste. Recargá la pantalla y probá de nuevo.',
  noPudimosLeerLosReportesProba: 'No pudimos leer los reportes. Probá de nuevo en un momento.',
  eseLinkNoEsValidoPedi: 'Ese link no es válido. Pedí uno nuevo.',
  eseLinkNoEsTuyoO: 'Ese link no es tuyo o ya estaba revocado',
  noPudimosRevocarProbaDeNuevo: 'No pudimos revocar. Probá de nuevo en un momento.',
  noPudimosLeerLosGruposProba: 'No pudimos leer los grupos. Probá de nuevo en un momento.',
  noPudimosPrepararElGrupoProba: 'No pudimos preparar el grupo. Probá de nuevo en un momento.',
  noReconocemosEsaAccion: 'No reconocemos esa acción.',
  noPudimosLimpiarLosArchivosTemporales: 'No pudimos limpiar los archivos temporales.',
  soloDocentesPuedenSubirProgramas: 'Solo docentes pueden subir programas',
  faltaSubirUnArchivo2: 'Falta subir un archivo',
  soloSeAceptanPdfDocxDoc: 'Solo se aceptan PDF, DOCX, DOC, PNG y JPG',
  noPudimosProcesarElArchivoProba: 'No pudimos procesar el archivo. Probá de nuevo en un momento.',
  soloDocentesPuedenUsarGuiado: 'Solo docentes pueden usar guiado',
  volveACargarElArchivoY: 'Volvé a cargar el archivo y probá de nuevo el autocompletado.',
  revisaLosDatosDelAutocompletadoY: 'Revisá los datos del autocompletado y probá de nuevo.',
  noPudimosGenerarLaGuiaDe: 'No pudimos generar la guia de autocompletado. Probá de nuevo en un momento.',
  noPudimosObtenerLasMateriasProba: 'No pudimos obtener las materias. Probá de nuevo en un momento.',
  soloDocentesPuedenCrearMaterias: 'Solo docentes pueden crear materias',
  laMateriaEsObligatoria: 'La materia es obligatoria',
  elNivelDebeSerPrimarioSecundario: 'El nivel debe ser Primario, Secundario o Superior',
  faltaAlMenosUnaUnidad: 'Falta al menos una unidad',
  completaTodosLosCamposObligatoriosDe: 'Completá todos los campos obligatorios de cómo das la materia',
  noReconocemosEsaAreaElegiOtra: 'No reconocemos esa área. Elegí otra y probá de nuevo.',
  nadaParaCambiar: 'Nada para cambiar',
  unidadNoEncontrada: 'Unidad no encontrada',
  soloDocentesPuedenConsultarMaterias: 'Solo docentes pueden consultar materias',
  noPudimosObtenerLaMateriaProba: 'No pudimos obtener la materia. Probá de nuevo en un momento.',
  soloDocentesPuedenEditarMaterias: 'Solo docentes pueden editar materias',
  noPudimosActualizarLaMateriaProba: 'No pudimos actualizar la materia. Probá de nuevo en un momento.',
  soloDocentesPuedenEliminarMaterias: 'Solo docentes pueden eliminar materias',
  noPudimosEliminarLaMateriaProba: 'No pudimos eliminar la materia. Probá de nuevo en un momento.',
  temaNoEncontrado: 'Tema no encontrado',
  noPudimosObtenerLasTareasProba: 'No pudimos obtener las tareas. Probá de nuevo en un momento.',
  soloDocentesPuedenGuardarTareas: 'Solo docentes pueden guardar tareas',
  faltaElTitulo: 'Falta el título',
  faltaLaMateria: 'Falta la materia',
  elegiAlMenosUnTema: 'Elegí al menos un tema',
  generaLasPreguntasAntesDeGuardar: 'Generá las preguntas antes de guardar',
  noPudimosGuardarLaTareaProba: 'No pudimos guardar la tarea. Probá de nuevo en un momento.',
  soloDocentesPuedenCorregirPreguntas: 'Solo docentes pueden corregir preguntas',
  noPudimosArmarLasCorreccionesProba: 'No pudimos armar las correcciones. Probá de nuevo en un momento.',
  esaTareaNoEsTuya2: 'Esa tarea no es tuya',
  laTareaNoTienePreguntas: 'La tarea no tiene preguntas',
  noPudimosDuplicarLaTareaProba: 'No pudimos duplicar la tarea. Probá de nuevo en un momento.',
  soloDocentesPuedenVerEsteRecurso: 'Solo docentes pueden ver este recurso',
  noPudimosConsultarElEstadoDe: 'No pudimos consultar el estado de la tarea. Probá de nuevo en un momento.',
  soloDocentesPuedenRegenerarPreguntas: 'Solo docentes pueden regenerar preguntas',
  laMateriaDeLaTareaYa: 'La materia de la tarea ya no existe',
  noPudimosRegenerarLaPreguntaVolve: 'No pudimos regenerar la pregunta. Volvé a intentarlo en unos instantes.',
  noPudimosObtenerLaTareaProba: 'No pudimos obtener la tarea. Probá de nuevo en un momento.',
  soloDocentesPuedenEditarTareas: 'Solo docentes pueden editar tareas',
  estaTareaYaFueRendidaElegi: 'Esta tarea ya fue rendida. Elegí qué hacer antes de guardar.',
  noPudimosActualizarLaTareaProba: 'No pudimos actualizar la tarea. Probá de nuevo en un momento.',
  soloDocentesPuedenEliminarTareas: 'Solo docentes pueden eliminar tareas',
  noPudimosEliminarLaTareaProba: 'No pudimos eliminar la tarea. Probá de nuevo en un momento.',
  soloDocentesPuedenDuplicarTareas: 'Solo docentes pueden duplicar tareas',
  noPudimosLeerLasValoracionesProba: 'No pudimos leer las valoraciones. Probá de nuevo en un momento.',
  siTocasElPulgarHaciaAbajo: 'Si tocás el pulgar hacia abajo, contanos el motivo.',
  esaPreguntaNoExiste: 'Esa pregunta no existe',
  lasValoracionesTodaviaNoEstanDisponibles: 'Las valoraciones todavía no están disponibles.',
  noPudimosGuardarLaValoracionProba: 'No pudimos guardar la valoración. Probá de nuevo en un momento.',
  noPudimosSacarLaValoracionProba: 'No pudimos sacar la valoración. Probá de nuevo en un momento.',
  noPudimosLeerElEstadoDel: 'No pudimos leer el estado del tour. Probá de nuevo en un momento.',
  noPudimosGuardarElEstadoDel: 'No pudimos guardar el estado del tour. Probá de nuevo en un momento.',
  noPudimosObtenerElPerfilProba: 'No pudimos obtener el perfil. Probá de nuevo en un momento.',
  revisaLosDatosDeTuPerfil: 'Revisá los datos de tu perfil y probá de nuevo.',
  noPudimosActualizarElPerfilProba: 'No pudimos actualizar el perfil. Probá de nuevo en un momento.',
  faltanDatosRevisaYProbaDe: 'Faltan datos. Revisá y probá de nuevo.',
} as const

/**
 * LS449 · Los avisos (toast) que siguen a una acción que salió bien. Cortos, en voseo, con el nombre cuando sirve.
 * Una acción, un aviso: si la pantalla ya anuncia lo mismo en una región viva o en una línea, no se suma un toast.
 * Los que ya vivían en su propio bloque (materia guardada, valoración, sugerencia aplicada, etc.) se quedan ahí.
 */
export const AVISOS_DE_EXITO = {
  /** Moodle, desde el panel de tareas, el diálogo de compartir y el de mandar una tarea al grupo. */
  exportacion: {
    titulo: 'Exportación lista',
    archivo: (archivo: string) => `Se descargó ${archivo}`,
  },
  /** Unirse a un grupo con el código: el nombre del grupo, sin «Listo» aparte. */
  unirseAlGrupo: (grupo: string) => `Ya estás en ${grupo}.`,
  /** Guardar una tarea que se revisa. */
  tareaGuardada: {
    titulo: 'Tarea guardada',
    detalle: (preguntas: number) => `${contar(preguntas, 'pregunta', 'preguntas')}.`,
  },
  /** Tenía intentos rendidos: se guarda una copia y las tareas ya mandadas pasan a la versión nueva. */
  tareaGuardadaComoCopia: {
    titulo: 'Guardado como copia',
    detalle: (tareasMandadas: number) =>
      tareasMandadas === 0
        ? 'La versión anterior quedó guardada.'
        : `La versión anterior quedó guardada. ${contar(tareasMandadas, 'tarea mandada usa', 'tareas mandadas usan')} la versión nueva.`,
    /** EQE2.3 (G4) · Qué pasó con las notas ya puestas. */
    notas: ({ notas, subieron, bajaron, porCorregir, quedaron }: { notas: number; subieron: number; bajaron: number; porCorregir: number; quedaron: number }) => {
      const detalle = [subieron > 0 && contar(subieron, 'subió', 'subieron'), bajaron > 0 && contar(bajaron, 'bajó', 'bajaron')].filter(Boolean).join(' y ')
      const cambio = detalle ? `${contar(notas, 'nota cambió', 'notas cambiaron')}: ${detalle}.` : 'Ninguna nota cambió.'
      return [
        cambio,
        porCorregir > 0 && `${contar(porCorregir, 'respuesta corta espera', 'respuestas cortas esperan')} tu corrección.`,
        quedaron > 0 && `${contar(quedaron, 'respuesta era de una versión anterior de la pregunta y quedó como estaba', 'respuestas eran de una versión anterior de la pregunta y quedaron como estaban')}.`,
      ].filter(Boolean).join(' ')
    },
  },
} as const

export const ERRORES = {
  /** Título del aviso cuando falla una exportación (LS430: «No pudimos…»). */
  exportar: 'No pudimos exportar',
  sinConexion: 'No pudimos conectarnos. Revisá tu internet y probá de nuevo.',
  /** LS487 · La corrección de una respuesta (con IA o en el servidor) no llegó: la respuesta queda «sin calificar» con su botón de reintento. */
  corregir: 'No pudimos corregir esta respuesta.',
  corregirSinConexion: 'No pudimos conectarnos para corregir.',
  /** LS487 · Título del aviso cuando falla unirse a un grupo con su código. */
  sumarte: 'No pudimos sumarte',
  generico: ERRORES_GENERICO,
  subirArchivo: 'No pudimos subir el archivo. Probá de nuevo o con otro archivo.',
  leerFicha: 'No pudimos abrir la ficha. Probá de nuevo en un momento.',
  corregirTipos: 'No pudimos armar las correcciones. Probá de nuevo en un momento.',
  guardarReporte: 'No pudimos guardar tu reporte. Probá de nuevo en un momento.',
  guardarCuestionario: {
    titulo: 'No pudimos guardar la tarea',
    /** Sin motivo útil, queda la frase corta; con uno (por ejemplo un límite del plan), va primero y con su punto. */
    detalle: (motivo?: string) => {
      const corto = 'Seguí en esta pantalla y probá de nuevo: lo que armaste sigue acá.'
      const limpio = (motivo ?? '').trim()
      if (!limpio || limpio === ERRORES_GENERICO) return corto
      return `${limpio.replace(/[.!?¿¡\s]+$/u, '')}. ${corto}`
    },
  },
  armarCuestionario: { titulo: 'No pudimos armar el cuestionario', detalle: 'Probá de nuevo en un momento.' },
  exportarMoodle: { titulo: 'No pudimos armar el archivo', detalle: 'Probá de nuevo para exportarlo a Moodle.' },
  guardarMateria: { titulo: 'No pudimos guardar la materia', detalle: 'Probá de nuevo en un momento.' },
  /** LS392 · Borrar una materia o un cuestionario y que el servidor (o la red) diga que no. */
  borrarMateria: { titulo: 'No pudimos borrar la materia', detalle: 'No se borró nada. Probá de nuevo en un momento.' },
  borrarCuestionario: { titulo: 'No pudimos borrar la tarea', detalle: 'No se borró nada. Probá de nuevo en un momento.' },
  /** LS444 · Al terminar de borrar se avisa con el nombre (el aviso se lee en voz alta). */
  borrada: { materia: (nombre: string) => `Listo, borraste la materia ${nombre}.`, tarea: (nombre: string) => `Listo, borraste la tarea ${nombre}.` },
  /** LS401 · Borrar algo que ya no existe (otra pestaña, otro dispositivo): no es un error, es lo que se quería. */
  yaNoEstaba: { materia: 'Esa materia ya no estaba', cuestionario: 'Esa tarea ya no estaba' },
  /** LS392 · La segunda lectura de la ficha del alumno (preparación y fecha del examen). */
  leerPreparacion: 'No pudimos traer la preparación de este alumno. Probá de nuevo.',
  reintentar: 'Probar de nuevo',
} as const

/**
 * AG5: confirmaciones de lo que no se deshace. Cada una dice qué va a pasar
 * antes de hacerlo y cuál es la salida si cambiás de idea.
 */
export const CONFIRMAR = {
  revocarInforme: {
    /** LS444 · Dice de quién es el informe que deja de abrirse. */
    titulo: (nombre: string) => `¿Dejar de compartir el informe de ${nombre}?`,
    listo: (nombre: string) => `Listo, dejaste de compartir el informe de ${nombre}.`,
    pregunta: 'Si lo dejás de compartir, la familia ya no va a poder abrir el informe con ese link. Podés armar uno nuevo cuando quieras.',
    si: 'Sí, dejar de compartir',
    no: 'No, dejarlo',
    fallo: 'No pudimos dejar de compartir el link. Probá de nuevo.',
  },
  cerrarGrupo: {
    titulo: (nombre: string) => `¿Cerrar el grupo ${nombre}?`,
    detalle:
      'Mientras esté cerrado, nadie puede entrar con el link ni hacer las tareas, y no podés mandar nuevas. No se borra nada: lo reabrís cuando quieras desde Grupos, en los grupos cerrados.',
    si: 'Sí, cerrar el grupo',
    no: 'No cerrar',
    /** EQB19.1b · La particular no tiene grupos. */
    tituloParticular: (nombre: string) => `¿Cerrar la materia ${nombre}?`,
    detalleParticular:
      'Mientras esté cerrada, nadie puede entrar con el link ni hacer las tareas, y no podés mandar nuevas. No se borra nada: la reabrís cuando quieras desde «Tu link para alumnos», en Cerrados.',
    siParticular: 'Sí, cerrar la materia',
  },
  quitarAlumno: {
    titulo: (nombre: string) => `¿Quitar a ${nombre} del grupo?`,
    detalle:
      'Deja de ver las tareas del grupo y no aparece más en la planilla. Sus respuestas anteriores se conservan, y si vuelve a entrar con el código, vuelve a estar.',
    /** Borrador L43 (C558): el mismo par que en la ficha, sin género. */
    si: 'Sí, quitar',
    no: 'No quitar',
    /** LS444 · Aviso al terminar. */
    listo: (nombre: string) => `Listo, quitaste a ${nombre} del grupo.`,
    fallo: 'No pudimos quitarlo del grupo. Probá de nuevo.',
    /** EQB19.1 · La particular no tiene grupos. */
    tituloParticular: (nombre: string) => `¿Quitar a ${nombre} de la materia?`,
    detalleParticular:
      'Deja de ver las tareas de la materia y no aparece más en la planilla. Sus respuestas anteriores se conservan, y si vuelve a entrar con el código, vuelve a estar.',
    siParticular: 'Sí, quitar',
    listoParticular: (nombre: string) => `Listo, quitaste a ${nombre} de la materia.`,
    falloParticular: 'No pudimos quitarlo de la materia. Probá de nuevo.',
  },
  quitarInvitacion: {
    titulo: (nombre: string) => `¿Quitar a ${nombre}?`,
    detalle: 'Todavía no entró. El link que le diste deja de funcionar: si quiere entrar, vas a tener que agregarlo de nuevo.',
    /** Borrador L43 (C558). */
    si: 'Sí, quitar',
    no: 'No quitar',
    /** LS444 · Aviso al terminar. */
    listo: (nombre: string) => `Listo, quitaste a ${nombre}.`,
    fallo: 'No pudimos quitarlo. Probá de nuevo.',
  },
  quitarPregunta: {
    titulo: (numero: number) => `¿Quitar la pregunta ${numero}?`,
    detalle: 'Sale de esta tarea cuando guardes los cambios. Si después querés una parecida, podés pedirla de nuevo.',
    si: 'Sí, quitarla',
    no: 'No quitar',
  },
} as const

/** AK3 · Las dos poblaciones del reporte: tareas (con nota) y práctica (sin nota). Nunca un promedio que las mezcle. */
export const REPORTE_DOS = {
  /** AQ2 · Nadie del grupo entró todavía: falta que entren, no que practiquen. */
  todaviaNoEntro: {
    uno: 'Tu alumno todavía no entró. ¿Le reenviás el link?',
    varios: (n: number) => `Tus ${n} alumnos todavía no entraron. ¿Les reenviás el link?`,
    renglon: (nombre: string) => `${nombre}: todavía no entró.`,
  },
  /** «Esta semana»: dos líneas cortas por alumno, una por población. */
  semana: {
    tareas: (nota: string) => `Tareas de esta semana: nota ${nota}`,
    /** AQ2 · «Tareas de esta semana: 1 de 2 entregadas, nota 8,0» (la nota, solo si hay). */
    tareasEntregadas: (entregadas: number, asignadas: number, nota: string | null) =>
      `Tareas de esta semana: ${entregadas} de ${asignadas} ${asignadas === 1 ? 'entregada' : 'entregadas'}${nota ? `, nota ${nota}` : ''}`,
    practica: (n: number) => `Práctica: ${n} ${n === 1 ? 'ejercicio' : 'ejercicios'} esta semana`,
  },
  tareas: {
    titulo: 'Tareas',
    nota: 'Nota de tareas',
    /** El detalle del informe del docente: de cada tarea cuenta el mejor intento. */
    detalle: '(mejor intento de cada una)',
    vacio: 'Todavía sin tareas hechas',
  },
  practica: {
    titulo: 'Práctica (sin nota)',
    /** Con mejora medida: «14 ejercicios, acierta 12 % más que al empezar». Sin mejora positiva, solo los ejercicios. */
    resumen: (n: number, mejora: number | null, tema?: string | null) =>
      `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}${tema ? `, mejora en ${tema}` : mejora !== null && mejora > 0 ? `, acierta ${mejora} % más que al empezar` : ''}`,
  },
} as const

export const DOS_POBLACIONES = {
  practica: {
    sin: 'Sin práctica todavía',
  },
} as const

/** AL3: lo que dice (y lee un lector de pantalla) el hueco reservado mientras baja un bloque de la pantalla. */
export const CARGANDO = {
  /** LS391 · Ningún «Cargando…» pelado: todos dicen qué se carga. `pantalla` es el de las rutas que no tienen uno propio. */
  pantalla: 'Cargando la pantalla…',
  /** Borrador L53: entre «Crear materia» y el asistente, mientras se lee el plan. */
  nuevaMateria: 'Abriendo la materia nueva…',
  practica: 'Cargando tu práctica…',
  cuenta: 'Cargando tu cuenta…',
  banco: 'Cargando tu banco de preguntas…',
  pregunta: 'Cargando la pregunta…',
  tarea: 'Cargando la tarea…',
  correcciones: 'Cargando las correcciones…',
  institucion: 'Cargando tu institución…',
  calendario: 'Cargando el calendario…',
  cuestionario: 'Abriendo el cuestionario…',
  /** LS368 · Los giradores y los esqueletos dicen qué cargan (el lector de pantalla no ve el ícono). */
  panelDelDocente: 'Cargando tu espacio de docente…',
  grupo: 'Cargando el grupo…',
  grupoParticular: 'Cargando la materia…',
  /** EQB35.2 · La espera del servidor, antes de saber la modalidad. */
  seguimiento: 'Cargando el seguimiento…',
  ficha: 'Cargando la ficha del alumno…',
  historial: 'Cargando tu progreso…',
  intentos: 'Cargando tus intentos…',
  materiaPropia: 'Cargando tu materia…',
  admin: 'Cargando el panel de administración…',
  carrerasYMaterias: 'Cargando las opciones…',
  /** LS463 · Los `loading.tsx` que faltaban: Mis tareas del alumno, el link de un grupo, el informe de la familia y las hojas para imprimir. */
  tareasDelAlumno: 'Cargando tus tareas…',
  grupoPorLink: 'Buscando el grupo…',
  informe: 'Cargando el informe…',
  paraImprimir: 'Preparando la hoja para imprimir…',
  diagnosticos: 'Cargando los diagnósticos…',
  resumenDePago: 'Calculando el resumen del pago…',
  /** La espera corta de las preguntas; a los pocos segundos pasa a decir cuánto puede tardar. */
  armandoPreguntas: 'Armando tus preguntas…',
  corrigiendoTrabajo: 'Corrigiendo tu trabajo…',
} as const

/** AM5: «Primero revisar, después guardar». El borrador y la pantalla de revisión. */
export const BORRADOR = {
  etiqueta: 'Borrador',
  /** BM2f · El nombre de la tarea al guardarla: texto, sin vacío y hasta 120 caracteres. */
  tituloInvalido: 'El nombre de la tarea tiene que ser un texto de hasta 120 caracteres.',
  tituloVacio: 'La tarea necesita un nombre.',
  seguirRevisando: 'Seguir revisando',
  /** AU6c · Un borrador se borra con su nombre. */
  borrar: 'Borrar borrador',
  /** El 409 de asignar, compartir o duplicar un borrador. */
  noSePuede: 'Esta tarea todavía es un borrador. Revisala y tocá «Listo: guardar» antes de asignarla, compartirla o duplicarla.',
  noSePudoAbrir: 'No pudimos abrir el borrador. Probá de nuevo.',
  noSePudoSaber: 'No pudimos comprobar si la tarea está lista. Probá de nuevo en unos instantes.',
} as const

export const REVISAR_CUESTIONARIO = {
  /** Borrador L49 (C613) · «Listo: guardar» con un editor abierto y cambiado. */
  sinAplicar: (n: number) => `Tenés cambios sin aplicar en la pregunta ${n}. Aplicalos o descartalos antes de guardar.`,
  /** Borrador L47 (C593) · Nombre del pie fijo de la revisión, para lectores de pantalla. */
  pieEtiqueta: 'Acciones de la revisión',
  /** AS0b: el verificador de claves no llegó a mirar esta pregunta. */
  /** AS8: la insignia y su explicación, por separado. */
  sinVerificarInsignia: 'Sin verificar',
  sinVerificarDetalle: 'No llegamos a chequear la respuesta correcta. Revisala antes de guardar.',
  /** AS8: falló a mitad: «(2 de 5)». */
  /** EQB3.5 · Las dos pantallas de revisar se llaman igual: sale de REVISA_Y_APROBA.titulo. */
  tituloParcial: (llegaron: number, total: number) => `${REVISA_Y_APROBA.titulo} (${llegaron} de ${total})`,
  titulo: (total: number) => `${REVISA_Y_APROBA.titulo} (${total})`,
  /** LS87: mientras se baja la pantalla de revisión (se carga al apretar «Generar»). */
  abriendo: 'Abriendo la revisión…',
  armando: (indice: number, total: number) => `Armando la pregunta ${indice} de ${total}…`,
  editar: 'Editar',
  rehacer: 'Rehacer',
  llegaron: (cuantas: number, total: number) => `${cuantas === 1 ? 'Llegó' : 'Llegaron'} ${cuantas} de ${contar(total, 'pregunta', 'preguntas')}.`,
  armandoTodo: 'Armando tu tarea…',
  armandoContador: (cuantas: number, total: number) => `Armando tus preguntas… (${cuantas} de ${total})`,
  dejaAbierta: 'Dejá esta pantalla abierta unos segundos',
  esperaLlegar: 'Esperá que lleguen las preguntas',
  esperaEnCurso: 'Esperá que termine la pregunta en curso',
  cuantas: (n: number) => (n === 1 ? '1 pregunta' : `${n} preguntas`),
  tituloGuardado: 'Tu tarea está guardada',
  /** BM2f · El nombre de la tarea: se sugiere «{materia} · {tipo principal} · {fecha}» y se puede cambiar. */
  nombreDeLaTarea: 'Nombre de la tarea (opcional)',
  nombreDeLaTareaAyuda: 'Si lo dejás vacío, usamos el sugerido.',
  tipoPrincipalGenerico: 'preguntas',
  borrada: 'Pregunta quitada.',
  deshacer: 'Deshacer',
  anuncio: {
    rehecha: (n: number) => `Pregunta ${n} rehecha`,
    borrada: (n: number) => `Pregunta ${n} quitada. Podés deshacerlo unos segundos.`,
    agregada: (n: number) => `Agregamos la pregunta ${n}`,
  },
  pregunta: (n: number) => `Pregunta ${n}`,
  probarDeNuevo: 'Probar de nuevo',
  sinTemas: 'Elegí al menos un tema para generar el cuestionario.',
  /** EQB9.4b · La docente arma una tarea; el alumno practica por su cuenta (sinTemas). */
  sinTemasDocente: 'Elegí al menos un tema para generar la tarea.',
  rehaciendo: 'Rehaciendo…',
  borrar: 'Quitar',
  agregando: 'Agregando…',
  volver: 'Volver',
  sinBorrador: 'Se guardó como tarea lista: tu base todavía no tiene los borradores. Lo que cambies se guarda solo.',
  noSePudoGuardar: 'No pudimos guardar los últimos cambios. Probá de nuevo.',
  noSePudoRehacer: 'No pudimos rehacer la pregunta',
  noSePudoAgregar: 'No pudimos agregar otra pregunta',
  /** Borrador L49 · C600. */
  agregarSinConexion: 'Revisá tu conexión y probá de nuevo.',
  aplicar: 'Aplicar cambios',
  cancelar: 'Cancelar',
  aria: {
    editar: (n: number) => `Editar la pregunta ${n}`,
    rehacer: (n: number) => `Rehacer la pregunta ${n}`,
    borrar: (n: number) => `Quitar la pregunta ${n}`,
  },
  agregar: '+ Agregar otra pregunta',
  cortado: (cuantas: number, total: number) => `Se cortó la generación: llegaron ${cuantas} de ${total}.`,
  /** AS8: la tarjeta cuando no llegó ninguna (reemplaza al título de la revisión). */
  sinPreguntas: {
    titulo: 'No pudimos armar las preguntas',
    /** Borrador L47 (C588): solo para la falla de red; si el servidor explicó, va su mensaje. */
    cuerpo: 'Revisá tu conexión y tocá Reintentar.',
    /** BA3: fallaron los dos proveedores de IA. */
    iaNoDisponible: { titulo: 'La IA no responde ahora', cuerpo: 'Probá en unos minutos. Mientras tanto, podés armar la tarea con tu banco.', banco: 'Ir a mi banco' },
  },
  /** AS8: el pie fijo cuando faltan algunas. */
  pedirFaltan: (n: number) => (n === 1 ? 'Pedir la 1 que falta' : `Pedir las ${n} que faltan`),
  guardarLasQueLlegaron: (n: number) => (n === 1 ? 'Guardar la 1 que llegó' : `Guardar las ${n} que llegaron`),
  /** AS1: llegaron algunas y falló a mitad. */
  errorConFaltantes: (faltan: number) =>
    `Se cortó la conexión con la IA y faltan ${faltan} ${faltan === 1 ? 'pregunta' : 'preguntas'}. Podés guardar lo que llegó o pedir las que faltan.`,
  /** Borrador L47 (C588). */
  errorDelServidorConFaltantes: (mensaje: string, faltan: number) =>
    `${mensaje} ${faltan === 1 ? 'Falta 1 pregunta' : `Faltan ${faltan} preguntas`}: podés guardar lo que llegó.`,
  reintentar: 'Reintentar',
  guardar: 'Listo: guardar',
  guardando: 'Guardando…',
  despues: {
    mandar: 'Mandar la tarea',
    probar: 'Probarlo yo',
    /** AS8: sobre los botones del pie, para que se note que se guardó. */
    queSigue: 'Guardado. ¿Qué querés hacer ahora?',
    probarDetalle: 'Resolvelo como si fueras el alumno',
  },
} as const

/** AM4: elegir el modo y la cantidad, y un botón que dice lo que va a pasar. */
/** L59 (K17) · Aprobado por Mauro (K17). La dificultad que elige la docente al generar. */
export const DIFICULTAD_AL_GENERAR = {
  titulo: 'Dificultad',
  opciones: { basico: 'Básica', intermedio: 'Intermedia', avanzado: 'Avanzada' },
} as const
export type Dificultad = keyof typeof DIFICULTAD_AL_GENERAR.opciones

export const MODO_Y_CANTIDAD = {
  grupoDeModos: 'Enfoque del cuestionario',
  /** EQB9.4b · Lo ve la docente; el alumno ve `grupoDeModos`. */
  grupoDeModosDocente: 'Enfoque de la tarea',
  formatoTitulo: 'Formato',
  cambiar: 'Cambiar',
  listoFormato: 'Listo',
  cantidad: 'Cantidad de preguntas',
  disminuir: 'Una pregunta menos',
  aumentar: 'Una pregunta más',
  atajos: 'Cantidades rápidas',
  atajo: (n: number) => contar(n, 'pregunta', 'preguntas'),
  rango: (min: number, max: number) => `Rango permitido: ${min} a ${max}.`,
  rangoInvalido: (min: number, max: number) => `Ingresá un número entero entre ${min} y ${max}.`,
  generar: 'Generar preguntas',
  volver: 'Volver atrás',
  motivoSinModo: 'Elegí un enfoque para seguir',
  motivoCantidad: (min: number, max: number) => `Ingresá una cantidad entre ${min} y ${max}`,
  /** «Generar 10 preguntas teóricas»; sin cantidad (revancha, práctica): «Generar preguntas teóricas». */
  boton: (cantidad: number | null, modo: 'teorico' | 'practico' | 'mixto') => {
    const palabras = {
      teorico: ['teórica', 'teóricas'],
      practico: ['práctica', 'prácticas'],
      mixto: ['mixta', 'mixtas'],
    }[modo]
    if (cantidad === null) return `Generar preguntas ${palabras[1]}`
    return cantidad === 1
      ? `Generar 1 pregunta ${palabras[0]}`
      : `Generar ${cantidad} preguntas ${palabras[1]}`
  },
} as const

/** Lo que se le avisa a quien genera cuando algo no salió del todo (voseo, sin tecnicismos). */
export const AVISOS_EN_VIVO = {
  loteCaido: 'Una parte del cuestionario no salió. Podés completar las que faltan con un botón.',
  noValidaron: (cuantas: number) =>
    cuantas === 1
      ? 'Una pregunta no salió bien armada y la descartamos. Podés completar las que faltan.'
      : `${cuantas} preguntas no salieron bien armadas y las descartamos. Podés completar las que faltan.`,
} as const

/** AN5 · «¿Cómo hago…?»: el buscador de la ayuda con IA. */
export const COMO_HAGO = {
  /** El ítem del menú de la cuenta y el título del buscador. */
  menu: '¿Cómo hago…?',
  titulo: '¿Cómo hago…?',
  detalle: 'Escribí lo que querés hacer, con tus palabras, y te mostramos dónde está.',
  etiqueta: 'Tu pregunta',
  placeholder: 'Ej.: cómo mando una tarea',
  preguntar: 'Preguntar',
  preguntando: 'Buscando…',
  mostrarDonde: 'Mostrame dónde',
  verGuia: 'Leer la guía',
  /** La respuesta cuando la IA no sabe, o contestó algo que no está en el índice. */
  noSe: 'Esto no lo sé contestar bien. Mirá las guías de la ayuda, o contanos qué buscabas y lo vemos.',
  /** El tope de 20 por día. */
  tope: 'Hoy ya hiciste muchas preguntas. Volvé mañana, o mirá las guías de la ayuda: ahí está todo.',
  error: 'No pudimos buscar la respuesta ahora. Probá de nuevo en un rato.',
  contarloEnReporte: 'Algo no anduvo',
  preguntaVacia: 'Escribí qué querés hacer.',
  preguntaLarga: (max: number) => `Escribí una pregunta más corta (hasta ${contar(max, 'letra', 'letras')}).`,
  soloDocentes: 'El buscador de ayuda es para docentes.',
} as const

/** AT1 · «¿Qué querés hacer?»: el buscador de la barra del docente. */
export const BUSCADOR_DE_LA_BARRA = {
  placeholder: '¿Qué querés hacer?',
  etiqueta: 'Buscar alumnos, tareas, materias y ayuda',
  /** El botón de la lupa en el celular. */
  abrir: 'Buscar',
  titulo: '¿Qué querés hacer?',
  detalleDelDialogo: 'Escribí el nombre de un alumno, de una tarea o lo que querés hacer.',
  cerrar: 'Cerrar',
  borrar: 'Borrar lo escrito',
  lista: 'Resultados de la búsqueda',
  grupos: { alumnos: 'Alumnos', tareas: 'Tareas', materias: 'Materias', ayuda: 'Ayuda', paginas: 'Páginas' },
  detalle: {
    pagina: 'Página',
    alumno: 'Su ficha',
    pendiente: 'Todavía no entró',
    tarea: (materia: string) => (materia ? `Tarea · ${materia}` : 'Tarea'),
    materia: 'Materia',
    accion: 'Mostrame dónde',
    articulo: 'Guía de la ayuda',
    leerGuia: 'Leer la guía',
  },
  /** La última opción: manda la frase a «¿Cómo hago…?». */
  preguntar: (texto: string) => `Preguntarle a la ayuda: «${texto}»`,
  preguntarDetalle: 'Te contesta MaestrIA y te muestra dónde está',
  cantidad: (n: number) => (n === 1 ? '1 resultado' : `${n} resultados`),
  sinCoincidencias: 'No encontramos nada con esas palabras. Podés preguntarle a la ayuda.',
  cargando: 'Buscando tus alumnos, tareas y materias…',
  noSeLeyo: 'No pudimos leer todos tus datos. Igual podés preguntarle a la ayuda.',
  /** La respuesta de la ayuda dentro del buscador. */
  respuesta: { titulo: 'La ayuda dice' },
  /** AT6a · Las páginas fijas: título de la fila y la acción (los sinónimos están en lib/buscador-de-la-barra.ts). */
  paginas: {
    cuenta: 'Mi cuenta',
    comoDasClases: 'Cómo das clases',
    mails: 'Mails que recibís',
    novedades: 'Novedades',
    plan: 'Mi plan',
    ir: 'Ir',
  },
  /** AT6a · Había más alumnos que los que entran en la lista: una fila lleva a todos. */
  verLosAlumnos: (n: number) => (n === 1 ? 'Ver el alumno' : `Ver los ${n} alumnos`),
  verLosAlumnosDetalle: 'Abre la lista de tus alumnos',
  /** AT6a · El buscador sin nada escrito. */
  probaCon: 'Probá con:',
  atajos: {
    imprimir: 'Imprimir una tarea',
    mandarUno: 'Mandarle una tarea a un alumno',
    quienNoLaHizo: 'Ver quién no la hizo',
    agregarAlumno: 'Agregar un alumno',
  },
  /** AT6a · Mientras la ayuda piensa, desde el primer instante. */
  pensando: 'Pensando…',
  /** LS124a · Lo que se anuncia (sin mover el foco) mientras la ayuda piensa: distinto del «Pensando…» que se ve, para no leerlo dos veces. */
  buscandoLaRespuesta: 'Buscando la respuesta…',
  /** LS124a · Lo que se anuncia (sin mover el foco) cuando la ayuda ya contestó: la respuesta está a la vista, abajo del campo. */
  respuestaLista: 'Ya tenés la respuesta, justo debajo del campo.',
  /** LS124a2 · Sin respuesta (no sabe, error o tope): no hay respuesta que anunciar, pero sí un mensaje a la vista. */
  sinRespuestaLista: 'Te dejé un mensaje justo debajo del campo.',
} as const

/** AT1 · «Mi cuenta» (`/cuenta`): lo que salió del menú de la cuenta. */
export const MI_CUENTA = {
  titulo: 'Mi cuenta',
  volver: 'Volver a mi panel',
  /** El renglón de arriba del menú, que lleva a la página. */
  enMenu: 'Mi cuenta',
  enMenuDetalle: 'Tu nombre, mails, cómo das clases, borrar la cuenta',
  enMenuDetalleAlumno: 'Tu nombre, borrar la cuenta',
  detalle: 'Lo que cambiás pocas veces, todo junto.',
  comoDasClases: { titulo: 'Cómo das clases', detalle: 'Cambia cómo cuentan los alumnos en tu plan.' },
  mails: { titulo: 'Mails que recibís', detalle: 'Elegí cuáles te llegan.' },
  novedades: { titulo: 'Novedades', detalle: 'Lo que sumamos a MaestrIA.' },
  admin: { titulo: 'Administración', detalle: 'El panel de administrador.' },
  vista: {
    titulo: 'Usar mi cuenta como alumno',
    detalle: 'Cambia tu cuenta de verdad. Para mirar la app como la ve un alumno, sin cambiar nada, usá «Ver como alumno» del menú.',
  },
} as const

/** EQE2.2 (G3) · El nombre y el email, en «Mi cuenta» (docente y alumno). */
export const DATOS_DE_LA_CUENTA = {
  titulo: 'Tus datos',
  nombre: 'Tu nombre',
  ayudaDocente: 'Así te ven tus alumnos.',
  ayudaAlumno: 'Así te ven tus docentes. Si en la lista de un curso figurás con otro nombre, ahí queda ese.',
  email: 'Email',
  ayudaEmail: 'Es con el que entrás y no se cambia desde acá.',
  sinEmail: 'Sin email',
  guardar: 'Guardar nombre',
  guardando: 'Guardando…',
  guardado: 'Listo, guardamos tu nombre.',
  corto: (min: number) => `El nombre tiene que tener al menos ${contar(min, 'carácter', 'caracteres')}.`,
  fallo: 'No pudimos guardar tu nombre. Probá de nuevo.',
  /** La pantalla del alumno. */
  detalleAlumno: 'Tu nombre y tu cuenta.',
  volverAlumno: 'Volver a mis tareas',
} as const

/** EQE2.2 (G3) · Borrar la cuenta: qué se pierde, la confirmación escrita y la pantalla de después. */
export const BAJA_DE_CUENTA = {
  titulo: 'Borrar mi cuenta',
  renglon: 'Antes de borrarla te mostramos qué se pierde.',
  volver: 'Volver a Mi cuenta',
  bajada: 'Se borra para siempre y no se puede deshacer. Mirá primero qué se pierde.',
  contando: 'Contando lo que tenés en tu cuenta…',
  noSePudoContar: 'No pudimos ver lo que tenés en tu cuenta. Probá de nuevo.',
  reintentar: 'Probar de nuevo',
  seBorra: 'Qué se borra',
  comoDocente: 'Lo que armaste como docente',
  comoAlumno: 'Lo que hiciste como alumno',
  materias: (n: number) => contar(n, 'materia', 'materias'),
  tareas: (n: number) => contar(n, 'tarea guardada', 'tareas guardadas'),
  grupos: (n: number) => contar(n, 'curso o grupo', 'cursos y grupos'),
  cursosDelInstituto: (n: number) => `${contar(n, 'curso del instituto', 'cursos del instituto')}: deja de tener docente`,
  alumnos: (n: number) => contar(n, 'alumno se queda sin tus cursos', 'alumnos se quedan sin tus cursos'),
  notasDeAlumnos: (n: number) =>
    `No vas a ver más sus entregas. Quienes tienen cuenta siguen viendo cuántas respuestas tuvieron bien (${contar(n, 'intento', 'intentos')}), pero sin la nota, el curso ni la tarea.`,
  /** Quien entró sin cuenta ve sus notas solo desde el grupo. */
  notasDeInvitados: (n: number) => `Quienes entraron sin cuenta dejan de ver sus notas: ${contar(n, 'intento', 'intentos')}.`,
  devoluciones: 'Nadie va a poder volver a hacer tus tareas. Lo que ya les escribiste al corregir les queda en su historial.',
  tareasEntregadas: (n: number) => contar(n, 'tarea entregada, con su nota', 'tareas entregadas, con sus notas'),
  intentos: (n: number) => `Todo tu historial (${contar(n, 'intento', 'intentos')}, con las tareas incluidas) y tu progreso`,
  materiasPersonales: (n: number) => `${contar(n, 'materia', 'materias')} de «Me preparo solo»`,
  cursosDeAlumno: (n: number) => `Salís de ${contar(n, 'curso o grupo', 'cursos y grupos')} y tu docente deja de ver tus entregas.`,
  nada: 'Todavía no tenés materias, tareas ni resultados guardados. Se borran tu nombre, tu email y tu acceso.',
  planVigente: (hasta: string | null) =>
    `${hasta ? `Tenés un plan pago vigente hasta el ${hasta}.` : 'Tenés un plan pago vigente.'} Se pierde al borrar la cuenta y la plata no se devuelve automáticamente.`,
  abrir: 'Borrar mi cuenta',
  dialogo: {
    titulo: (email: string | null) => (email ? `¿Borrar la cuenta ${email}?` : '¿Borrar tu cuenta?'),
    detalle: 'Se borra para siempre, con todo lo de la lista. No hay forma de recuperarla.',
    etiqueta: (palabra: string) => `Para confirmar, escribí ${palabra}`,
    falta: (palabra: string) => `Escribí ${palabra} para confirmar.`,
    confirmar: 'Borrar para siempre',
    cancelar: 'Quedarme con mi cuenta',
    borrando: 'Borrando…',
  },
  fallo: 'No pudimos borrar tu cuenta. No se borró nada: probá de nuevo.',
  /** Los motivos que frenan el borrado. El texto termina antes del email de soporte, que la pantalla pone como link. */
  bloqueado: 'Tu cuenta no se puede borrar desde acá',
  bloqueos: {
    pago_pendiente: 'Tenés un pago pendiente. Esperá a que se resuelva o escribí a soporte:',
    tiene_pagos: 'Tu cuenta tiene pagos registrados. Para borrarla, escribí a soporte:',
    unica_coordinacion: 'Sos la única persona a cargo de tu instituto. Para borrar la cuenta, escribí a soporte:',
    admin: 'Las cuentas de administración no se borran desde la app. Si hace falta, escribí a soporte:',
  },
  conSoporte: (motivo: string, email: string) => `${motivo} ${email}`,
  palabraMal: (palabra: string) => `Para borrar la cuenta hay que escribir ${palabra}.`,
  otroOrigen: 'No pudimos confirmar que el pedido salió de MaestrIA. Volvé a intentarlo desde la app.',
  borrada: {
    titulo: 'Borramos tu cuenta',
    detalle: 'Tu cuenta y lo que tenía ya no están. Si algún día querés volver, podés crear una cuenta nueva.',
    inicio: 'Ir al inicio',
  },
} as const

/** AN2 · La demo guiada con datos de ejemplo. */
export const DEMO = {
  /** El ítem del menú de la cuenta. */
  menu: 'Ver la demo',
  menuDetalle: 'Un paseo de 2 minutos con datos de ejemplo',
  oferta: {
    titulo: 'Mirá cómo funciona en 2 minutos',
    detalle: 'Con una materia y alumnos de ejemplo, botón por botón. No cuenta para tu plan y la borrás con un clic.',
    ver: 'Ver la demo',
    armando: 'Armando el ejemplo… son unos 20 segundos',
    ahoraNo: 'Ahora no',
    noSePudo: 'No pudimos armar la demo ahora. Probá de nuevo en un rato.',
  },
  /** Lo que se ve cuando la demo ya empezó: seguir con lo propio o limpiar. */
  fin: {
    titulo: 'Tu demo está lista',
    conTuMateria: 'Ahora con tu materia',
  },
  pasos: {
    materia: 'Esta es una materia. Guarda el temario: la lista de temas que das. Las preguntas salen solo de esos temas.',
    alumnos: 'Estos son los alumnos del grupo (ficticios). A tus alumnos reales los sumás con su nombre y un link.',
    generar: 'Acá armás una tarea nueva: marcás los temas y MaestrIA genera las preguntas. Esta vez solo mirá dónde está.',
    revisar: 'Las tareas quedan guardadas acá. Las abrís y revisás cada pregunta antes de mandarlas: nada le llega a un alumno sin tu OK.',
    resultados: 'Acá está «Ver quién la hizo»: quién hizo la tarea y cómo le fue a cada uno. Al tocar «Siguiente» lo abrimos por vos.',
    preguntas: 'Cada cuadradito es una pregunta: con tilde si la acertó, con cruz si no. Tocá uno y ves qué respondió.',
    ficha: 'En la ficha de cada alumno ves cómo le fue en cada tarea y en cada tema, y qué le falta reforzar.',
    final: 'Ahora con tu materia: tocá este botón y cargá la tuya. Los datos de ejemplo los borrás desde el inicio, con «Borrar el ejemplo».',
  },
} as const

/** AP4 · Calendario de exámenes: las fechas que ya cargaste, en un mes y en una lista. */
export const CALENDARIO_DE_EXAMENES = {
  titulo: 'Calendario de exámenes',
  detalle: 'Las fechas de examen que cargaste, ordenadas. Desde cada una, mandá práctica de lo que flojea.',
  enlace: 'Calendario de exámenes',
  volver: (destino: string) => `Volver a ${destino}`,
  cargando: 'Buscando las fechas de examen…',
  fallo: 'No pudimos leer las fechas. Probá de nuevo.',
  hoy: 'Hoy',
  manana: 'Mañana',
  faltan: (n: number) => (n === 1 ? 'Falta 1 día' : `Faltan ${n} días`),
  sinMateria: 'Sin materia',
  vacio: 'Todavía no hay fechas de examen por venir. Cargalas desde la ficha de cada alumno.',
  vista: { etiqueta: 'Cómo verlo', lista: 'Lista', mes: 'Mes' },
  agrupar: { etiqueta: 'Agrupar', alumnos: 'Por alumno', cursos: 'Por curso' },
  mes: {
    anterior: 'Mes anterior',
    siguiente: 'Mes siguiente',
    nombres: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    dias: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
    diasCortos: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
    descripcion: (mes: string, anio: number) => `Exámenes de ${mes} de ${anio}`,
    sinExamenes: 'Sin exámenes este mes.',
    /** `fecha` ya viene en largo: «jueves 10 de diciembre». */
    celda: (fecha: string, cuantos: number) => (cuantos === 0 ? fecha : `${fecha}: ${cuantos === 1 ? '1 examen' : `${cuantos} exámenes`}`),
    detalleDelDia: (fecha: string) => `Exámenes del ${fecha}`,
  },
  alumnos: (n: number) => (n === 1 ? '1 alumno' : `${n} alumnos`),
  flojea: (temas: string, resto = 0) => `Flojea: ${temas}${resto > 0 ? ` y ${resto} más` : ''}`,
  sinFlojos: 'Todavía no hay temas flojos medidos.',
  mandar: 'Mandar práctica de lo que flojea',
  armarDeLaMateria: 'Armar práctica de esta materia',
  irA: (destino: string) => `Ir a mis ${destino.toLowerCase()}`,
}

/** AP1 · Importar alumnos de una lista (pegar o subir un CSV), como invitaciones del grupo. */
export const IMPORTAR_ALUMNOS = {
  boton: 'Importar una lista',
  /** EQB20.2 · Decisión 23: sin alumnos sueltos (plan Aula) no se importa; en su lugar, cómo entran. */
  soloConLink: 'En el plan Aula tus alumnos entran con el link del curso: mandáselo y se anotan con su nombre.',
  titulo: (grupo: string) => `Importar alumnos a ${grupo}`,
  detalle:
    'Pegá los nombres (uno por línea, o copiados de una planilla) o subí un CSV. Los sumás como invitaciones: cada uno entra con su nombre, sin crear una cuenta.',
  grupo: 'A qué grupo van',
  /** EQB19.1b · La particular importa a una materia. */
  grupoParticular: 'A qué materia van',
  pegar: { etiqueta: 'Pegá la lista', ayuda: 'Un nombre por línea. También sirve «Apellido, Nombre» o lo copiado de Excel.', ejemplo: 'Sofía Ramírez\nGómez, Ana\nBeto Ruiz' },
  subir: 'O subí un CSV',
  /** LS18 · El botón propio: el selector nativo del navegador sale en inglés. */
  subirBoton: 'Elegir un archivo CSV',
  archivo: (nombre: string) => `Archivo: ${nombre}`,
  excel: 'Guardalo como CSV desde Excel (Archivo → Guardar como → CSV) y subilo de nuevo.',
  archivoGrande: 'Ese archivo pesa más de 1 MB: es demasiado para una lista de alumnos. Probá con uno más chico o pegá los nombres.',
  notaColumnas: 'Si pegás una planilla sin fila de títulos, usamos la primera columna. Si tiene Apellido y Nombre en columnas separadas, dejá la fila de títulos.',
  notaPreparacion: 'Los alumnos importados entran sin preparación ni fecha de examen: los cargás después en la ficha de cada uno.',
  archivoIlegible: 'No pudimos leer ese archivo. Probá con un CSV o pegá los nombres.',
  buscando: 'Buscando a los que ya están en el grupo…',
  noSePudoLeerElGrupo: 'No pudimos leer el grupo. Probá de nuevo.',
  buscandoParticular: 'Buscando a los que ya están en la materia…',
  noSePudoLeerElGrupoParticular: 'No pudimos leer la materia. Probá de nuevo.',
  vistaPrevia: 'Vista previa',
  tablaDescripcion: 'Los nombres de la lista y qué va a pasar con cada uno',
  columnas: { nombre: 'Nombre', estado: 'Qué pasa' },
  estados: {
    nuevo: 'Se crea',
    repetido: 'Repetido en la lista',
    ya_esta: 'Ya está en el grupo',
    ya_estaParticular: 'Ya está en la materia',
    largo: 'Nombre demasiado largo',
    sin_cupo: 'No entra por el cupo',
    sobre_el_tope: (tope: number) => `Pasa de ${tope} por vez`,
  },
  resumen: {
    crean: (n: number) => (n === 1 ? 'Se crea 1 alumno.' : `Se crean ${n} alumnos.`),
    repetidos: (n: number) => (n === 1 ? '1 repetido en la lista.' : `${n} repetidos en la lista.`),
    yaEstan: (n: number) => (n === 1 ? '1 ya está en el grupo.' : `${n} ya están en el grupo.`),
    yaEstanParticular: (n: number) => (n === 1 ? '1 ya está en la materia.' : `${n} ya están en la materia.`),
    vacias: (n: number) => (n === 1 ? '1 fila vacía descartada.' : `${n} filas vacías descartadas.`),
    sinCupo: (n: number) => (n === 1 ? '1 no entra por el cupo.' : `${n} no entran por el cupo.`),
  },
  cupo: {
    aviso: (entran: number, total: number, libres: number) =>
      libres === 0
        ? 'No te queda lugar en tu plan para sumar alumnos. No se crea ninguno.'
        : `Tu plan tiene lugar para ${libres} más: entran los primeros ${entran} de ${total}. Los demás no se crean.`,
    faltan: (total: number, faltan: number) => `Para sumar los ${total} te faltan ${faltan} ${faltan === 1 ? 'lugar' : 'lugares'}.`,
    ver: 'Ver cómo sumar más lugares',
    /** LS1 · Frena el tope del curso, no el del plan. */
    cursoLleno: (n: number) => `Este curso llegó a ${contar(n, 'alumno', 'alumnos')}, el máximo del plan Aula.`,
    /** LS1 · Al curso todavía le queda lugar, pero menos que a la lista. */
    cursoQuedan: (tope: number, libres: number) => `Un curso del plan Aula admite hasta ${contar(tope, 'alumno', 'alumnos')}: a este le ${libres === 1 ? 'queda 1 lugar' : `quedan ${libres} lugares`}.`,
  },
  sinNombres: 'Todavía no hay nombres para importar.',
  confirmar: (n: number) => (n === 0 ? 'No hay nadie para importar' : n === 1 ? 'Importar 1 alumno' : `Importar ${n} alumnos`),
  comoSeLee: 'Cómo se lee la lista',
  cancelar: 'Cancelar',
  cerrar: 'Listo',
  importando: 'Importando…',
  resultado: {
    creados: (n: number) => (n === 1 ? 'Se creó 1 alumno.' : `Se crearon ${n} alumnos.`),
    saltados: (n: number) => (n === 1 ? 'Se salteó 1:' : `Se saltearon ${n}:`),
  },
  creados: (n: number) => (n === 1 ? 'Se importó 1 alumno.' : `Se importaron ${n} alumnos.`),
  errores: {
    grupo: 'Ese grupo no es válido.',
    grupoParticular: 'Esa materia no es válida.',
    noEsTuyo: 'Ese grupo no es tuyo o ya está cerrado.',
    noEsTuyoParticular: 'Esa materia no es tuya o ya está cerrada.',
    vacio: 'Mandá al menos un nombre.',
    tope: (tope: number) => `Importá hasta ${contar(tope, 'alumno', 'alumnos')} por vez.`,
    leer: 'No se pudo leer el grupo',
    crear: 'No se pudo importar la lista',
  },
} as const

/** EQC14.1 · Qué no llegó cuando falla la bajada de una parte de la app (va en `CARGA_FALLIDA.titulo`). */
export const PIEZA_QUE_NO_LLEGO = {
  temas: 'los temas para practicar',
  buscador: 'el buscador',
} as const

/** LS89 · El estado de error de una carga de datos (components/carga-fallida.tsx): se ve distinto del estado vacío. */
export const CARGA_FALLIDA = {
  titulo: (que: string) => `No pudimos cargar ${que}.`,
  // Borrador L44 · C570
  detalle: 'No es que esté vacío: algo falló al cargar. Probá de nuevo en un rato; si sigue igual, avisanos.',
  /** EQD3.3 · En las pantallas del alumno, en vez de `detalle` y sin el texto del error (queda en el registro). */
  delAlumno: 'Tus tareas siguen ahí. Probá de nuevo en un ratito.',
  /** EQB9.4 · Sin detalle técnico que mostrar: lo usa Materias (lista y Armar). Alumnos pasa `detalle={error}` y no lo usa. */
  sinDetalle: 'Tus datos están a salvo. Probá de nuevo en unos instantes.',
  reintentar: 'Reintentar',
} as const

/** AR0 · `/practicar` visto por un docente: es la vista de alumno y no guarda nada. */
export const PRACTICAR_DOCENTE = {
  /** LS19 · La barra de vista previa ya dice «Estás viendo la vista de alumno»: acá solo lo que falta. (Antes: «Estás viendo la vista de alumno. Lo que practiques acá no se guarda y no cuenta para nadie.») */
  aviso: 'Lo que practiques acá no se guarda.',
  volverAlumno: 'Volver a Mis tareas',
  /** BK7 · Para el alumno sin grupo y con materias para el examen. */
  volverAMisMaterias: 'Volver a Mis materias',
} as const

/** AS2 · Mandar una tarea a uno o varios alumnos (desde «Mandar la tarea» y desde la ficha). */
export const MANDAR_A_ALUMNOS = {
  /** El selector de «Mandar la tarea», después de elegir el grupo. */
  quien: {
    leyenda: 'A quién',
    todoElGrupo: 'Todo el grupo',
    /** BM2b: con N alumnos en el grupo (el llamador aplica `vocabularioDe`: «Todo el curso (N)»). */
    todoElGrupoConN: (n: number) => `Todo el grupo (${n})`,
    /** BM2b: la docente particular con varios alumnos. */
    todosMisAlumnos: 'Todos mis alumnos',
    elegirAlumnos: 'Elegir alumnos',
    /** El plan Aula no manda a algunos alumnos. */
    soloParticular: 'Mandarla solo a algunos alumnos viene con el plan Particular.',
  },
  lista: {
    buscar: 'Buscar por nombre',
    buscarAyuda: 'Escribí parte del nombre. No importan las mayúsculas ni las tildes.',
    cargando: 'Buscando a los alumnos…',
    noSeLeyo: 'No pudimos traer a los alumnos del grupo. Probá de nuevo.',
    sinCoincidencias: (texto: string) => `Nadie del grupo se llama «${texto}».`,
    /** EQB16.4 · Decisión 20: la docente particular. */
    noSeLeyoParticular: 'No pudimos traer a tus alumnos. Probá de nuevo.',
    sinCoincidenciasParticular: (texto: string) => `Ninguno de tus alumnos se llama «${texto}».`,
    invitado: 'invitado, todavía no entró',
    elegidos: (n: number) => (n === 1 ? '1 elegido' : `${n} elegidos`),
    elegidosArriba: 'Elegidos:',
    yMas: (n: number) => `y ${n} más`,
    sacarA: (nombre: string) => `Sacar a ${nombre}`,
    cargandoGrupo: 'Un momento, cargando tu grupo.',
    /** EQB16.2 · Decisión 20: la docente particular. */
    cargandoAlumnos: 'Un momento, cargando tus alumnos.',
    marcarTodos: 'Elegir a todos los que se ven',
    desmarcarTodos: 'Sacar a todos los que se ven',
    alumnoAria: (nombre: string) => `Mandarle la tarea a ${nombre}`,
    /** CE4 · Junto a cada nombre: su tema flojo y cuándo hizo algo por última vez. */
    flojoEn: (tema: string) => `Flojo en ${tema}`,
    /** CE7b · Tras los temas de la línea de cada alumno, los que quedaron sin nombrar. */
    temasYMas: (n: number) => `y ${n} más`,
    /** CE2 · Menos de 5 respuestas y menos de la mitad bien: se dice distinto, para que el enlace de «los que andan flojos» no marque gente sin explicación. */
    empiezaFlojoEn: (tema: string) => `Empieza flojo en ${tema}`,
    ultimaActividad: (cuando: string) => `Última actividad: ${cuando}`,
    sinActividad: 'Todavía no hizo nada',
    /** CE4 · Marca a los que andan flojos en los temas de la tarea. */
    elegirFlojos: 'Elegir a los que andan flojos en estos temas',
    flojosElegidos: (n: number) => (n === 1 ? 'Elegimos a 1 alumno que anda flojo en estos temas.' : `Elegimos a ${n} alumnos que andan flojos en estos temas.`),
  },
  boton: {
    elegirPrimero: 'Elegí al menos un alumno para mandar la tarea',
    mandarA: (n: number) => (n === 1 ? 'Mandar la tarea a 1 alumno' : `Mandar la tarea a ${n} alumnos`),
  },
  lista_ok: {
    /** `aQuien` sale de `aQuienLlego` (lib/elegir-alumnos.ts): «Ana Pérez», «Ana Pérez y Hugo Paz» o «Ana Pérez y 2 más». */
    titulo: (aQuien: string) => `La tarea ya está en la cuenta de ${aQuien}.`,
    detalle: 'Solo la ven los que elegiste. Los demás del grupo no la ven ni les cuenta en «Quién falta».',
    /** EQB15.2 · Decisión 20: el mismo aviso para la docente particular. */
    detalleParticular: 'Solo la ven los que elegiste. Tus otros alumnos no la ven ni les cuenta en «Quién falta».',
  },
  /** Lo que se le dice a la docente cuando el servidor no la mandó. */
  errores: {
    sinDestinatarios: 'Elegí al menos un alumno.',
    destinatariosInvalidos: 'No pudimos leer a quién mandarla. Volvé a elegir a los alumnos.',
    alumnoAjeno: 'Alguno de los alumnos elegidos ya no está en el grupo. Volvé a elegirlos.',
    yaAsignada: 'Esta tarea ya está asignada en el grupo. Para cambiar a quién le llega, retirala primero.',
    /** EQB14.3b: no se suma a una tarea que ya cerró. */
    yaCerro: 'Esa tarea ya cerró. Armale una nueva o reabrila desde el grupo.',
    /** EQB17.3 · Decisión 20: los tres anteriores para la docente particular. */
    alumnoAjenoParticular: 'Alguno de los alumnos elegidos ya no está en la materia. Volvé a elegirlos.',
    yaAsignadaParticular: 'Esta tarea ya está mandada en la materia. Para cambiar a quién le llega, retirala primero.',
    yaCerroParticular: 'Esa tarea ya cerró. Armale una nueva o reabrila desde la materia.',
    sinActualizar: 'Todavía no se puede mandar una tarea a algunos alumnos. Probá más tarde.',
    fechas: 'La fecha límite tiene que ser posterior a la de apertura.',
    sinPrograma: 'Esta materia todavía no tiene temario. Subilo para poder mandar tareas.',
    grupoAjeno: 'No encontramos ese grupo.',
    cuestionarioAjeno: 'Esa tarea no es tuya.',
    otraMateria: 'La tarea es de otra materia. Elegí una de la materia del grupo.',
    alumnoYInvitacion: 'Elegí un alumno o una invitación, no los dos.',
    otro: 'No pudimos mandarla. Probá de nuevo.',
  },
  /** El diálogo de la ficha de un alumno. */
  ficha: {
    /** CE6 · Se distingue de «Armarle una tarea nueva» y de «Contarle cómo le fue». */
    boton: 'Mandarle una tarea que ya tengo',
    titulo: (nombre: string) => `Mandarle una tarea a ${nombre}`,
    detalle: 'La recibe esta persona; el resto del grupo no la ve si no se la mandaste.',
    grupo: 'En qué grupo',
    /** EQB16.4 · Decisión 20: la docente particular. */
    detalleParticular: 'La recibe esta persona; tus otros alumnos no la ven si no se la mandaste.',
    materia: 'En qué materia',
    yaLaTieneParticular: 'Ya la tiene: está mandada a todos tus alumnos',
    tarea: 'Qué tarea',
    /** EQB14.3: la opción que no se puede elegir porque ya le llega. */
    yaLaTiene: 'Ya la tiene: está mandada a todo el grupo',
    /** EQB15.3: ya está entre los destinatarios de una tarea que no es de todo el grupo. */
    yaLaTieneElla: 'Ya la tiene',
    cargando: 'Buscando sus grupos y tus tareas…',
    /** EQB17.3 · Decisión 20: la docente particular. */
    cargandoParticular: 'Buscando sus materias y tus tareas…',
    /** EQB17.3 · En el plan Aula no está el botón de mandar: se dice por qué. */
    soloPlanParticular: 'Mandar a un solo alumno viene con el plan Particular.',
    noSeLeyo: 'No pudimos leer tus tareas. Probá de nuevo.',
    sinTareas: 'Todavía no tenés ninguna tarea de esta materia. Armá una y después la mandás.',
    armarNueva: 'Armarle una tarea nueva',
    armarNuevaAyuda: 'Te llevamos a armar una tarea de esta materia.',
    mandar: (nombre: string) => `Mandarle la tarea a ${nombre}`,
    mandando: 'Mandando…',
    hecho: (nombre: string) => `La tarea ya le llegó a ${nombre}.`,
    hechoDetalle: 'La ve en Mis tareas.',
    /** EQB19.2 · La tarea a la que se sumó todavía no abrió: ni «le llegó» ni «la ve». */
    hechoProgramada: (nombre: string) => `La tarea quedó mandada a ${nombre}.`,
    hechoProgramadaDetalle: (dia: string, hora: string) => `Todavía no la ve: le aparece en Mis tareas el ${dia} a las ${hora}.`,
    elegirTarea: 'Elegí una tarea para mandarla',
    cerrar: 'Cerrar',
    preguntas: (n: number) => (n === 1 ? '1 pregunta' : `${n} preguntas`),
    /** AS8b · Marca junto a las tareas que el alumno ya hizo (se puede mandar de nuevo). */
    yaLaHizo: 'Ya la hizo',
  },
} as const

/** LS3 · «Rehacer» una pregunta: la clave nueva pasa por el verificador. */
export const REHACER_PREGUNTA = {
  claveDudosa: 'No pudimos armar otra pregunta con la clave verificada. Probá de nuevo.',
} as const

/** AU6b: cuando la IA devuelve algo que no se puede leer, incluso después del reintento automático. */
export const GENERACION_FALLO = {
  noSePudoArmar: 'No pudimos armar este cuestionario. Probá de nuevo; suele salir a la segunda.',
} as const

/**
 * LS5 · Vocabulario de cursos. Quien tiene modalidad «curso» ve «curso» donde el resto ve «grupo»
 * («+ Grupo» → «+ Curso», «Cerrar grupo» → «Cerrar curso»). Los dos son masculinos, así que el cambio
 * de palabra no toca artículos ni concordancias. Con «particular» o sin modalidad, el texto queda igual.
 * Solo cambia lo que se muestra: nombres de rutas, de datos y de la API siguen igual.
 */
export type Vocabulario = (texto: string) => string

export function vocabularioDe(modalidad: 'particular' | 'curso' | null | undefined): Vocabulario {
  if (modalidad !== 'curso') return (texto) => texto
  // Solo la palabra entera («grupo», «grupos»): «agrupar» y «grupal» no se tocan.
  return (texto) => texto.replace(/(?<![\p{L}])([Gg])rupo(s?)(?![\p{L}])/gu, (_, g: string, s: string) => `${g === 'G' ? 'C' : 'c'}urso${s}`)
}

/** EQB29.2 · Lo que lee quien da clases en un curso: el paso 2, el vacío de «Cursos» y el link del contador. */
export const EMPEZAR_CON_UN_CURSO = {
  paso: {
    titulo: 'Creá tu curso',
    detalle: 'Ponele nombre y pasales el link a tus alumnos.',
    globo: 'Tocá este botón, ponele nombre a tu curso y pasales el link.',
    sinObjetivo: 'Primero cargá tu temario (paso 1). Cuando lo tengas, acá aparece el botón para crear tu curso.',
  },
  vacioDeCursos: 'Creá tu primer curso y pasales el link.',
  verQueIncluye: 'Ver qué incluye',
} as const

/** EQB27.3 · Mandar la tarea cuando no hay a quién: en curso habla del curso; la particular, como siempre. */
export function detalleSinAlumnosAlMandar(modalidad: 'particular' | 'curso' | null | undefined): string {
  return modalidad === 'curso' ? vocabularioDe(modalidad)('Este grupo todavía no tiene alumnos. Te damos un link para que entren con su nombre.') : COMPARTIR_TAREA.mandar.detalleSinAlumnos
}

/** BA3 · Cuando la IA no responde (fallaron el proveedor principal y el de respaldo). */
export const IA_NO_DISPONIBLE = {
  docente: 'La IA no responde ahora; probá en unos minutos.',
  conBanco: 'Mientras tanto, podés armar la tarea con tu banco.',
  alumno: 'La ayuda no está disponible en este momento.',
} as const

/**
 * BC2 · Escuelas e institutos (detrás de MAESTRIA_INSTITUCIONES=1). La coordinación ve
 * agregados de los cursos de los docentes que se sumaron: nunca alumnos ni respuestas.
 */
export const INSTITUCION = {
  /** Borrador L37 (C514): falló el portapapeles, en la invitación y en el link del curso. */
  noPudimosCopiar: 'No pudimos copiarlo. Mantené apretado el link para copiarlo a mano.',
  /** Borrador L37 (C516): la docente a la que quitaron, en lugar del 404. */
  yaNoEsDocente: { detalle: (nombre: string) => `Ya no sos docente de ${nombre}. Tus grupos siguen en Cursos.`, irACursos: 'Ir a Cursos' },
  /** El renglón de «Mi cuenta», solo para quien integra una institución. */
  enCuenta: { titulo: 'Mi instituto', detalle: 'Los grupos de tu escuela o instituto, en conjunto.' },
  /** Borrador (L28), C448: la tarjeta de «Hoy» que lleva a la coordinación. */
  enHoy: { titulo: 'Coordinación de tu instituto', detalle: 'Las invitaciones a tus docentes y los totales de sus grupos.', /** Borrador (L37), C512: quien coordina y no tiene materias. */ darClases: 'Dar clases también: creá tu materia' },
  coordinacion: {
    titulo: (nombre: string) => `Coordinación de ${nombre}`,
    /** Borrador (L29), C455: en esta pantalla se dice «grupo». */
    detalle: 'Los grupos de los docentes que se sumaron, en conjunto. Solo se muestran totales: nunca nombres de alumnos ni sus respuestas.',
    /** Aprobado por Mauro (K5): en lugar de `detalle`, con MAESTRIA_COORDINACION_TOTALES_LINK=1. */
    detalleConTotales: 'Los grupos y los cursos con link de tus docentes, en conjunto. Solo totales: nunca nombres de alumnos ni sus respuestas.',
    // BG4 · Una sola explicación de la privacidad (antes eran dos notas).
    /** Borrador L54 (C665): la pantalla tiene «Generar link» y «Quitar»; lo de solo lectura son los números. */
    soloLectura: 'Los grupos y los totales son solo de lectura. Por privacidad, lo que viene de un grupo con menos de 5 alumnos se muestra en rangos, no en números exactos.',
    /** Borrador (L37), C515 */
    quienHaceQue: 'Los cursos con link los arma cada docente; los programas y el portal los maneja MaestrIA.',
    misCursos: 'Mis cursos del instituto',
    /** Borrador (L37), C513 */
    cursosTitulo: 'Grupos del instituto',
    /** Borrador (L28), C452: sin otros docentes, arriba de «Invitar». */
    empezaPorInvitar: 'Empezá por invitar a tus docentes.',
    // CP2 · Buscar un grupo cuando son muchos. Borrador (L29), C455.
    buscar: {
      etiqueta: 'Buscar un grupo',
      ayuda: 'Por grupo, materia o docente.',
      mostrando: (n: number, total: number) => `Mostrando ${n} de ${contar(total, 'grupo', 'grupos')}`,
      ninguno: (texto: string) => `Ningún grupo coincide con «${texto}».`,
      borrar: 'Borrar la búsqueda',
    },
    /** Borrador (L28), C450 */
    cursosVacio: { titulo: 'Todavía no hay grupos', detalle: 'Acá se cuentan los grupos donde tus docentes mandan tareas. Los cursos con link del programa todavía no aparecen.' },
    /** Aprobado por el consejo (L56), C675: sin grupos y con cursos con link abiertos, en lugar del vacío grande. */
    cursosVacioEnUnaLinea: 'Todavía no hay grupos.',
    /** Aprobado I2 (29/12): en lugar de `cursosVacio.detalle`, solo con MAESTRIA_COORDINACION_TOTALES_LINK=1. */
    cursosVacioConTotales: 'Acá se cuentan los grupos donde tus docentes mandan tareas. Los cursos con link se cuentan aparte, solo en totales.',
    /** Aprobado I2 (29/12) por el consejo: son rótulos de la sección que I2 prende, no texto de privacidad. Los totales de los cursos con link. Solo con la variable prendida. */
    totalesDeLink: {
      titulo: 'Totales de los cursos con link',
      /** Borrador L54 (C664): solo el número, también con menos de 5 alumnos. */
      abiertos: (n: number) => `Cursos con link abiertos: ${n}`,
      detalle: 'Sin nombres ni mails de alumnos. Cuenta a quienes eligieron compartir su avance, en cursos donde comparten 5 o más.',
      /** Aprobado por Mauro (K6): con menos de 3 cursos que llegan al mínimo. */
      vacio: 'Todavía no hay suficientes cursos para mostrar totales.',
      /** Borrador L62 (ux70): qué falta; los números salen de las constantes del umbral. */
      comoAparecen: (cursos: number, alumnos: number) => `Los totales aparecen cuando al menos ${contar(cursos, 'curso tenga', 'cursos tengan, cada uno,')} ${alumnos} o más alumnos que compartan su avance.`,
      /** Borrador L62 (ux70): sin ningún curso abierto. */
      sinCursos: 'Cada docente crea su curso y les pasa el link a sus alumnos.',
      /** Borrador L59 (K8): los cursos cerrados que están sumados. */
      cerrados: (n: number) => (n === 1 ? 'Incluye 1 curso cerrado.' : `Incluye ${n} cursos cerrados.`),
      /** Borrador L51 (C619): el total suma solo los cursos donde comparten 5 o más. */
      alumnos: 'Alumnos en cursos con 5 o más',
      practicas: 'Prácticas hechas',
      promedio: 'Nota promedio',
      /** Borrador L51 (C619): la nota va de 0 a 10. */
      nota: (promedio: string) => `${promedio} de 10`,
      /** Borrador L59 (K6): cada número pide 3 cursos. */
      sinDato: 'Se muestra cuando 5 o más practicaron en 3 cursos',
    },
    oculto: 'Oculto',
    ocultoAccesible: 'Oculto por privacidad',
    sinTotal: '—',
    // BG4 · Solo cuántos: no cuáles ni por qué, para no delatar al curso chico.
    ocultosConteo: (ocultos: number, total: number) => `${ocultos} de ${total} ${total === 1 ? 'dato oculto' : 'datos ocultos'}`,
    /** BJ8 · Cuántos datos salen en rango (no exactos). */
    enRangoConteo: (enRango: number, total: number) => `${enRango} de ${total} ${total === 1 ? 'dato' : 'datos'} en rango`,
    /** BJ8 · «de 0 a 9», con los dos bordes incluidos. */
    rango: (desde: number, hasta: number | null, conTope = false) =>
      hasta === null ? `${desde} o más` : conTope ? `menos de ${hasta + 1}` : `de ${desde} a ${hasta}`,
    rangoAccesible: (desde: number, hasta: number | null, conTope = false) =>
      `${hasta === null ? `${desde} o más` : conTope ? `Menos de ${hasta + 1}` : `Entre ${desde} y ${hasta}`}, en rango por privacidad`,
    porQueOcultos: { titulo: '¿Por qué hay datos en rango?', detalle: 'Un grupo con menos de 5 alumnos no muestra su número exacto: sus alumnos salen «de 0 a 9» y sus temas flojos, «menos de 10» o «10 o más». Con las entregas pasa lo mismo cuando entregaron menos de 5 alumnos, aunque el grupo sea más grande. Así nadie puede deducir el número exacto.' },
    porQueOcultosSinTemas: { titulo: '¿Por qué hay datos en rango?', detalle: 'Un grupo con menos de 5 alumnos no muestra su número exacto: sus alumnos salen «de 0 a 9». Con las entregas pasa lo mismo cuando entregaron menos de 5 alumnos, aunque el grupo sea más grande. Así nadie puede deducir el número exacto.' },
    casiTodoOculto: 'Casi todo está oculto. Los temas de todo el instituto, más abajo, sí cuentan los grupos con 5 alumnos o más.',
    irATemas: 'Ver los temas de todo el instituto',
    columnasAgregadas: { curso: 'Grupo', materia: 'Materia', docente: 'Docente', alumnos: 'Alumnos', tareas: 'Tareas', entregas: 'Entregas', temasFlojos: 'Temas flojos' },
    temasFlojosDelCurso: (cantidad: number) => (cantidad === 0 ? 'Ninguno' : cantidad === 1 ? '1 tema' : `${cantidad} temas`),
    totalVisible: 'Total visible',
    /** CG7c · La ayuda del total, en un desplegable. */
    totalVisibleAyuda: 'Suma de los números exactos: no incluye los grupos que se muestran en rango ni es el total del instituto',
    temasTitulo: 'Temas que más cuestan en todo el instituto',
    /** Borrador L54 (C664). */
    temasDetalle: 'Del tema con menos aciertos al que más. Se calcula con los grupos de tareas de 5 alumnos o más. Por eso puede no coincidir con la tabla de arriba. No incluye los cursos con link.',
    temasVacio: 'Todavía no hay temas con 5 alumnos o más para mostrar.',
    aciertos: (porcentaje: number, alumnos: number) => `${porcentaje} % de aciertos, ${contar(alumnos, 'alumno', 'alumnos')}`,
  },
  invitar: {
    titulo: 'Invitar a un docente',
    detalle: 'Generá un link y mandáselo. Sirve una sola vez y vence a los 7 días.',
    boton: 'Generar link',
    /** Aprobado por el consejo (L57): el link que suma como coordinación (solo el admin). */
    botonCoordinacion: 'Generar link de coordinación',
    esDeCoordinacion: 'Este link es de coordinación: quien lo acepte va a coordinar el instituto.',
    yaTieneCoordinacion: 'Este instituto ya tiene coordinación.',
    generando: 'Generando…',
    listo: 'Este es el link. Copialo ahora: no lo vas a poder ver de nuevo.',
    copiar: 'Copiar link',
    copiado: 'Link copiado',
    vence: (fecha: string) => `Vence el ${fecha}.`,
    /** Aprobado por el consejo (L56): al generar otro con uno a la vista. */
    anteriorSigue: 'El link anterior sigue valiendo hasta que lo revoques o venza.',
    /** Borrador L62 · El rótulo opcional de la invitación. */
    paraQuien: '¿Para quién es? (opcional)',
    paraQuienAyuda: 'Para reconocerla en la lista. No va en el link.',
    error: 'No pudimos generar el link. Probá de nuevo en un rato.',
    tope: 'Ya hay 20 invitaciones sin usar. Esperá a que se usen o venzan para generar otra.',
  },
  /** BG2 · Gestión de la coordinación: invitaciones pendientes y docentes. */
  gestion: {
    pendientes: {
      titulo: 'Invitaciones sin usar',
      detalle: 'No se muestra el link (se vio una sola vez al generarlo).',
      revocarAviso: 'Si alguien ya no tiene que sumarse, revocá su invitación.',
      vacio: 'No hay invitaciones sin usar.',
      creada: (fecha: string) => `Creada el ${fecha}`,
      /** Borrador L37 (C514) */
      momento: (dia: string, hora: string) => `${dia} a las ${hora}`,
      vence: (fecha: string) => `vence el ${fecha}`,
      vigente: 'Vigente',
      vencida: 'Vencida',
      /** Aprobado por el consejo (L56): marca la fila del link que está a la vista. */
      recienGenerada: 'La que acabás de generar',
      /** Borrador L62 */
      paraQuien: (nombre: string) => `Para: ${nombre}`,
      /** Aprobado por el consejo (L57). */
      deCoordinacion: 'De coordinación',
      revocar: 'Revocar',
      revocando: 'Revocando…',
      /** LS444 · Revocar pide confirmación y avisa al terminar. */
      revocarDialogo: {
        titulo: (creada: string) => `¿Revocar la invitación creada el ${creada}?`,
        detalle: 'El link deja de funcionar: si alguien todavía lo quiere usar, vas a tener que invitarlo de nuevo.',
        si: 'Sí, revocarla',
        no: 'No revocar',
        listo: 'Listo, revocaste la invitación.',
      },
      error: 'No pudimos revocarla. Probá de nuevo en un rato.',
    },
    docentes: {
      titulo: 'Docentes del instituto',
      /** Borrador (L37), C508 */
      detalle: 'Si quitás a un docente, sus grupos siguen siendo suyos; sus cursos del instituto se cierran.',
      coordinacion: 'Coordinación',
      quitar: 'Quitar',
      quitarA: (nombre: string) => `Quitar a ${nombre}`,
      noSePuede: 'No se puede quitar a la coordinación.',
      /** Borrador L63 (ux75-1) · Cuántos cursos del instituto tiene abiertos cada docente. Solo la cantidad. */
      cursosAbiertos: (n: number) => contar(n, 'curso abierto', 'cursos abiertos'),
      /** Borrador L59, K7 · Solo en la ficha del admin. */
      aCoordinacion: 'A coordinación se pasa solo con el link. Si sumaste a alguien por error, quitalo y mandale el link de coordinación.',
      error: 'No pudimos quitarlo. Probá de nuevo en un rato.',
    },
    confirmar: {
      titulo: (nombre: string) => `¿Quitar a ${nombre} del instituto?`,
      /** Borrador L62 (antes L37 C508, C679 y L59 O1; ux69). `n`: sus cursos abiertos; null si no se saben. `conTotales`: solo con MAESTRIA_COORDINACION_TOTALES_LINK=1. */
      /** `minimos` (L63, ux75-3): el umbral de los totales, para decirlo en general; nunca si esta persona lo mueve (sería decir quién participa). */
      detalle: (n: number | null, conTotales: boolean, minimos: { cursos: number; alumnos: number } | null = null) =>
        [
          n === 0
            ? 'No tiene cursos abiertos en el instituto.'
            : n === null
              ? 'Sus cursos del instituto se cierran para siempre: los alumnos de esos cursos salen, dejan de compartir su avance y el link deja de servir.'
              : `${n === 1 ? 'Se cierra' : 'Se cierran'} ${contar(n, 'curso', 'cursos')} del instituto para siempre: sus alumnos salen, dejan de compartir su avance y el link deja de servir.`,
          conTotales && n !== 0 ? 'Los cursos dejan de contar en los totales de la coordinación.' : null,
          /** Borrador L63 */
          conTotales && n !== 0 && minimos ? `Si quedan menos de ${contar(minimos.cursos, 'curso', 'cursos')} con ${minimos.alumnos} o más alumnos que comparten, los totales dejan de verse.` : null,
          'Sus grupos propios, con sus alumnos, no cambian.',
        ]
          .filter(Boolean)
          .join(' '),
      cancelar: 'Cancelar',
      confirmar: 'Sí, quitar',
      quitando: 'Quitando…',
      /** Borrador L46 (C580). */
      listo: (nombre: string) => `Listo, quitaste a ${nombre} del instituto.`,
    },
  },
  unirse: {
    /** Borrador L37 (C516): la bajada del ingreso cuando se llega desde el link de invitación. */
    sinSesion: 'Te invitaron a un instituto. Entrá con la cuenta con la que das clases.',
    /** Aprobado por el consejo (L57): lo que lee quien abre un link de coordinación. */
    coordinacion: {
      titulo: (nombre: string) => `Te invitaron a coordinar ${nombre}`,
      /** Aprobado por Mauro (K5). */
      detalle: 'Vas a poder invitar y quitar docentes y ver los totales del instituto, sin nombres de alumnos ni sus respuestas.',
      listo: (nombre: string) => `Listo, ya coordinás ${nombre}.`,
      ir: 'Ir a la coordinación',
      yaTiene: 'Este instituto ya tiene coordinación, así que este link no se puede usar. Pedí una invitación de docente.',
    },
    titulo: (nombre: string) => `Te invitaron a ${nombre}`,
    detalle: 'Quien administra el instituto en MaestrIA va a ver el conjunto de tus grupos: cuántos alumnos, cuántas entregas y qué temas cuestan más. No ve nombres de alumnos ni sus respuestas, y tus grupos siguen siendo tuyos.',
    /** Aprobado por Mauro (K5): solo con MAESTRIA_COORDINACION_TOTALES_LINK=1, después de `detalle`. */
    detalleTotales: 'De los cursos con link ve solo totales, sin nombres de alumnos.',
    boton: 'Sumarme',
    sumando: 'Sumándote…',
    /** Borrador L46 (C581). */
    listo: (nombre: string) => `Listo, ya sos docente de ${nombre}.`,
    /** Borrador L46 (C581). En «Hoy», C670: Aprobado por el consejo (L55). */
    armarPrimerCurso: 'Armar mi primer curso',
    /** ux57: en «Hoy», con cursos cerrados. Aprobado por el consejo (L55). */
    armarUnCurso: 'Armar un curso',
    irAlPanel: 'Ir a mi panel',
    // Borrador (CX2): para que Mauro lo apruebe. Para revisar con Mauro.
    comoAlumno: (accion: string) => `Tu cuenta está como alumno. Para sumarte, cambiala a docente desde el menú de tu cuenta («${accion}») y volvé a abrir este link.`,
    invalida: { titulo: 'Este link ya no sirve', detalle: 'Pudo haberse usado o vencido. Pedile a quien te invitó que te mande otro link.' },
    yaIntegra: 'Ya integrás un instituto. Para sumarte a otra, primero hablá con quien administra el tuyo.',
    error: 'No pudimos sumarte. Probá de nuevo en un rato.',
  },
  /** Los errores de las rutas de la API (BC2). Los códigos `ya_integra` e `invalida` los lee la pantalla y no cambian. */
  errores: {
    noAutorizado: 'No autorizado',
    faltanDatos: 'Faltan el nombre o el mail de la coordinación',
    sinDocente: 'No hay un docente con ese mail',
    yaIntegra: 'Ese docente ya integra una institución',
    noSePudoCrear: 'No se pudo crear: ¿la migración 066 corrió?',
    noPudimosCrear: 'No pudimos crear la institución',
    noPudimosInvitar: 'No pudimos generar la invitación',
    noPudimosSumar: 'No pudimos sumarte',
  },
} as const

/** AY2 y AY3 · Los avisos de seguimiento en la campanita del docente: el alumno que no entró y el examen cercano. */
export const AVISOS_SEGUIMIENTO = {
  invitado: {
    titulo: (nombre: string) => `${nombre} todavía no entró`,
    detalle: (grupo: string, dias: number) => `${grupo} · lo sumaste hace ${dias === 1 ? '1 día' : `${dias} días`}`,
    accion: 'Mandarle el link',
    /** El mensaje de WhatsApp (se escribe a mano: nada sale solo). */
    mensaje: (nombre: string | null, grupo: string, link: string) =>
      `${nombre ? `Hola ${nombre}` : 'Hola'}, te dejo el link para entrar a ${grupo} en MaestrIA:\n${link}\nCuando entres, elegí tu nombre en la lista.`,
  },
  examen: {
    cuando: { hoy: 'hoy', manana: 'mañana', elDia: (dia: string) => `el ${dia}` },
    titulo: (nombre: string, cuando: string, tema: string | null) => `${nombre} rinde ${cuando}${tema ? ` y le cuesta «${tema}»` : ''}`,
    detalleConTema: (tema: string) => `Su tema más flojo hoy: ${tema}`,
    detalleSinTema: 'Todavía no hay un tema flojo: mirá su ficha.',
    detalleSinEntrar: 'Todavía no entró: mandale el link.',
    accion: 'Ver su ficha',
  },
} as const

/** AY2 y AY3 · Los mails opcionales (apagados por defecto). Los textos los aprueba Mauro antes de prender nada. */
export const MAILS_SEGUIMIENTO = {
  /** Borrador (L48), J4: se manda una vez, 15 días antes. */
  institutoAlPlan: {
    asunto: (desde: string) => `Desde el ${desde}, tus cursos del instituto cuentan en tu plan`,
    preheader: (ultimo: string) => `Son gratis hasta el ${ultimo}.`,
    parrafos: (ultimo: string, desde: string) => [
      `Tus cursos del instituto son gratis hasta el ${ultimo}.`,
      // Borrador L51 · C620.
      `Desde el ${desde}, los alumnos de esos cursos cuentan en tu plan, y también las tareas que generes para ellos. Mirá si el tuyo te alcanza.`,
    ],
    boton: 'Ver planes',
  },
  invitado: {
    asunto: (n: number) => (n === 1 ? '1 alumno todavía no entró a MaestrIA' : `${n} alumnos todavía no entraron a MaestrIA`),
    titulo: (n: number) => (n === 1 ? 'Hay un alumno que no entró' : `Hay ${n} alumnos que no entraron`),
    intro: 'Hace más de 2 días que los sumaste y todavía no abrieron el link. No les escribimos nosotros: si querés, mandales el link vos.',
    boton: 'Ver quién falta',
  },
  examen: {
    asunto: (n: number) => (n === 1 ? '1 alumno rinde pronto' : `${n} alumnos rinden pronto`),
    titulo: (n: number) => (n === 1 ? 'Un alumno rinde pronto' : `${n} alumnos rinden pronto`),
    intro: 'Estos alumnos rinden en los próximos días. Mirá cuál es su tema más flojo y mandales práctica.',
    boton: 'Ver a mis alumnos',
    linea: (nombre: string, cuando: string, tema: string | null) => `${nombre} rinde ${cuando}${tema ? ` · le falta ${tema}` : ''}`,
  },
} as const

/** BU3 · /admin/embudo: la tabla por ángulo del anuncio (`utm_content` a1, a2, a3 del kit). */
export const EMBUDO_ANGULOS = {
  titulo: 'Costo por ángulo del anuncio',
  detalle:
    'Docentes agrupados por el ángulo de su primer link (el prefijo a1, a2 o a3 de utm_content). Cuentan registros, activados y primeros pagos de siempre; no cuentan admins, invitados ni datos de ejemplo.',
  columnas: { angulo: 'Ángulo', registros: 'Registros', activados: 'Activados', pagos: 'Pagos', gasto: 'Gasto', costoPorRegistro: 'Por registro', costoPorActivado: 'Por activado', costoPorPago: 'Por pago' },
  nombres: {
    a1: 'A1 · Llegá a clase sabiendo qué le falta',
    /** Borrador L60. */
    a2: 'A2 · Las tareas salen solo con tu OK',
    a3: 'A3 · Cada lunes, quién practicó y quién no',
    'sin-angulo': 'Sin ángulo (otros links)',
  },
  sinLa067: 'Falta la migración 067: sin ella no se guarda utm_content y no se puede separar por ángulo. Mientras tanto no hay tabla.',
  sinAngulos: 'Todavía no se registró nadie desde un link con ángulo (utm_content que empiece con a1, a2 o a3).',
  sinGasto:
    'No hay gasto que se pueda atribuir a un ángulo, y no se reparte por la mitad: el gasto se carga por campaña, y esas campañas no dicen el ángulo. Para ver el costo por ángulo, cargá el gasto de cada uno como una campaña aparte cuyo nombre lleve a1, a2 o a3 (por ejemplo AD-A1-FALTA).',
  gastoSinAtribuir: (monto: string) =>
    `Gasto cargado que no se puede atribuir a un solo ángulo (campañas que juntan ángulos, o gasto de todo el canal): ${monto}. No está en ninguna fila de arriba.`,
  periodo: 'Período: registros de siempre, gasto de todas las semanas cargadas.',
  conFiltro: 'Con el filtro puesto no se calcula el costo: el gasto cargado no se filtra por campaña ni anuncio. Quitá el filtro para verlo.',
  costosNota:
    'El gasto de un ángulo es todo lo cargado, de todas las semanas, en campañas cuyo nombre lleva ese ángulo. Sin gasto atribuible, o sin nadie en el hito, aparece «—».',
} as const

/** AW2 · Las cohortes del embudo por semana de registro y canal, y el gasto en anuncios. */
export const EMBUDO_HITOS = {
  titulo: 'Cohortes por semana y canal',
  /** Borrador L42 (C547). */
  detalle:
    'Docentes agrupados por la semana en que se registraron (de lunes a domingo) y el canal de su primer link. En cada hito: cuántos llegaron y, entre paréntesis, qué parte de los que se registraron esa semana. No cuentan admins, invitados ni datos de ejemplo.',
  sinLa064:
    'Todavía no hay hitos guardados: falta correr la migración 064. Mientras tanto la página muestra lo de siempre.',
  vacio: 'Todavía no hay docentes registrados para armar cohortes.',
  columnas: {
    semanaYCanal: 'Semana y canal',
    gasto: 'Gasto',
    costoPorRegistro: 'Por registro',
    costoPorActivado: 'Por activado',
    costoPorPago: 'Por pago',
  },
  hitos: {
    registro: 'Registro',
    primera_materia: '1.ª materia',
    primer_alumno: '1.er alumno',
    primera_tarea: '1.ª tarea',
    primera_entrega: '1.ª entrega',
    activado: 'Activado',
    primer_pago: '1.er pago',
  },
  sinDato: 'Sin dato',
  semanaDesde: (lunes: string) => `Desde el lunes ${lunes}`,
  costosNota:
    'Los costos son el gasto cargado de esa semana y canal dividido por los docentes que llegaron al hito. Sin gasto cargado, o sin nadie en el hito, aparece «—».',
  gasto: {
    titulo: 'Cargar el gasto de la semana',
    detalle:
      'El gasto en anuncios, en pesos. Elegí cualquier día de la semana: se guarda en su lunes. Dejá la campaña vacía para el gasto del canal que no es de una campaña en particular. Si cargás otra vez la misma semana, canal y campaña, se reemplaza el monto.',
    regla: 'Cada peso, una sola vez.',
    reglaDetalle:
      'En la fila del canal se suma todo: el gasto sin campaña más el de cada campaña. Por eso cargá cada peso o en una campaña o sin campaña, nunca en las dos.',
    campos: { semana: 'Un día de la semana', canal: 'Canal', campana: 'Campaña (opcional)', monto: 'Monto en pesos' },
    campanaAyuda: 'Por ejemplo AD-PRUEBA',
    guardar: 'Guardar el gasto',
    guardando: 'Guardando…',
    guardado: (monto: string, canal: string, semana: string, campana: string) =>
      `Listo: ${monto} en ${canal}${campana ? ` (campaña ${campana})` : ''}, semana del ${semana}.`,
    cargados: {
      titulo: 'Lo cargado (últimas 12 semanas)',
      vacio: 'Todavía no cargaste gasto en estas semanas.',
      columnas: { semana: 'Semana', canal: 'Canal', campana: 'Campaña', monto: 'Monto', quien: 'Quién', cuando: 'Cuándo', accion: 'Acción' },
      sinCampana: 'Todo el canal',
      quitar: 'Quitar',
      quitando: 'Quitando…',
      quitarEtiqueta: (semana: string, canal: string) => `Quitar el gasto de ${canal}, semana del ${semana}`,
      quitado: 'Listo, el gasto quedó quitado.',
      noEstaba: 'Ese gasto ya no estaba cargado.',
      confirmar: 'Sí, quitar',
      cancelar: 'Cancelar',
      /** LS444 · Diálogo de confirmación: dice qué gasto se quita. */
      confirmarDialogo: {
        titulo: (canal: string, semana: string) => `¿Quitar el gasto de ${canal}, semana del ${semana}?`,
        detalle: 'Deja de contar en el costo por alta. Si te equivocaste, lo cargás de nuevo.',
      },
    },
    errores: {
      pedido: 'Revisá la semana, el canal, la campaña (letras, números y guiones) y el monto (cero o más).',
      sinLa064: 'Falta correr la migración 064 para cargar gasto.',
      fallo: 'No se pudo guardar el gasto. Probá de nuevo.',
      falloQuitar: 'No se pudo quitar el gasto. Probá de nuevo.',
    },
  },
} as const

/** AY1 · El resumen del lunes: la tarjeta de «Para hoy» y el mail. Voseo, sin signos de más. */
export const RESUMEN_LUNES = {
  /** La tarjeta de «Para hoy» (solo los lunes). */
  tarjeta: { titulo: 'El resumen del lunes', boton: 'Ver la semana', etiqueta: 'Ver la semana en detalle' },
  /** El mail de los lunes (el de «Resumen de los lunes», ampliado). */
  mail: {
    preheader: 'Quién practicó, quién no y qué le falta a cada uno.',
    preheaderCursos: 'Cómo les fue a tus cursos con la última tarea.',
    boton: 'Ver la semana',
  },
  asunto: (practicaron: number, total: number) =>
    practicaron <= 0
      ? 'Esta semana nadie practicó'
      : practicaron === 1
        ? `Esta semana practicó 1 de tus ${contar(total, 'alumno', 'alumnos')}`
        : `Esta semana practicaron ${practicaron} de tus ${contar(total, 'alumno', 'alumnos')}`,
  asuntoCursos: 'Cómo les fue a tus cursos esta semana',
  /** El titular cuando ningún alumno practicó. */
  nadiePractico: 'Esta semana nadie practicó todavía.',
  encabezados: {
    practicaron: 'Practicaron:',
    sinPracticar: (nombres: string) => `Todavía no practicaron: ${nombres}.`,
    noEntraron: (nombres: string) => `Todavía no entraron: ${nombres}.`,
  },
  alumno: (nombre: string, tema: string | null, rinde: string | null) =>
    `${nombre}${tema ? `: le falta ${tema}.` : nombre.endsWith('.') ? '' : '.'}${rinde ? ` Rinde ${rinde}.` : ''}`,
  rinde: (dias: number) => (dias <= 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`),
  curso: (nombre: string, entregaron: number, noEntregaron: number) =>
    `${nombre}: ${entregaron === 1 ? '1 entregó la tarea' : `${entregaron} entregaron la tarea`}, ${noEntregaron === 1 ? '1 todavía no' : `${noEntregaron} todavía no`}.`,
  yMas: (n: number) => `y ${n} más.`,
} as const

/** AW3 · Aviso de cookies (solo aparece si el píxel de Meta está configurado). */
export const COOKIES = {
  etiqueta: 'Aviso de cookies',
  texto:
    'Usamos una cookie de Meta para medir si los anuncios funcionan. Si aceptás, también le avisamos a Meta cuando te registrás o pagás, con tu email convertido en un código que no se puede leer. Nunca enviamos datos de alumnos.',
  aceptar: 'Aceptar',
  rechazar: 'Rechazar',
  masInfo: 'Más información',
  cambiar: 'Cambiar mi elección de cookies',
} as const

/** AW3 · Sección de la política de privacidad sobre el píxel (borrador en docs/legal/privacidad-meta-borrador.md; Mauro lo aprueba). */
export const PRIVACIDAD_META = {
  titulo: 'Apéndice: Meta',
  parrafos: [
    'Si llegás a MaestrIA desde un anuncio de Facebook o Instagram, usamos el píxel de Meta para saber cuántas personas llegan, miran los precios o se registran. El píxel solo funciona en las páginas públicas de entrada (/profes, /precios e ingreso), nunca dentro de la aplicación ni en pantallas con datos de alumnos.',
    'El píxel se carga únicamente si aceptás la cookie. Tu elección se guarda en una cookie propia, llamada maestria_cookies, durante 180 días. Si rechazás, no cargamos nada de Meta. Podés cambiar de idea con el botón de más abajo: el aviso vuelve a aparecer y tu elección se actualiza.',
    'Cuando te registrás como docente, activás tu prueba o pagás, le enviamos ese hecho a Meta desde nuestro servidor (API de conversiones) junto con tu email convertido en una huella irreversible (hash SHA-256). Meta no recibe tu email en claro. Solo lo hacemos si aceptaste las cookies al registrarte (o aceptaste después y lo guardamos en tu cuenta); si rechazaste, no enviamos nada. Lo usamos para medir si los anuncios funcionan, no para otra cosa.',
    'Nunca enviamos a Meta datos de alumnos: ni nombres, ni respuestas, ni resultados, ni nada que salga de un aula.',
  ],
} as const

/** BG1 · Topes de IA por plan, en observación: se calcula quién los pasaría y no se bloquea a nadie. */
export const TOPES_POR_PLAN = {
  titulo: 'Topes por plan (observación)',
  detalle: 'Cuántos docentes pasarían cada tope propuesto. Solo se mide: no se bloquea a nadie. Los números de los topes son provisorios.',
  vacio: 'Todavía no hay consumo en este período.',
  ventanas: { dias7: 'Últimos 7 días', dias28: 'Últimos 28 días' },
  columnas: { plan: 'Plan', uso: 'Uso', activos: 'Docentes activos', pasarian: 'Pasarían el tope' },
  plan: { gratis: 'Gratis', pago: 'Pago' } as Record<string, string>,
  usoTotal: 'Todos los usos',
} as const

/** BA1 y BA2 · El gasto de IA: la alerta diaria por mail al admin y los cuadros de /admin. */
export const GASTO_IA = {
  mail: {
    asunto: (total: string, dia: string) => `Gasto de IA de ayer (${dia}): ${total}`,
    intro: (total: string, umbral: string, dia: string) => `Ayer (${dia}) se gastaron ${total} en IA y se pasó el umbral de ${umbral}.`,
    porUso: 'Por uso',
    topDocentes: 'Los 5 docentes que más gastaron',
    otros: (usd: string) => `Alumnos, invitados y otros: ${usd}`,
    sinDocentes: 'Ningún docente gastó ayer.',
    boton: 'Ver el gasto',
    pie: 'Es una alerta interna: llega una sola vez por día y solo a quienes están en ADMIN_EMAILS. Se apaga sacando MAESTRIA_MAIL_ALERTA_GASTO.',
    firma: 'MaestrIA',
  },
  panel: {
    titulo: 'Gasto de IA por día',
    detalle: 'Los últimos 14 días (día de Argentina), con lo que costó cada llamada según nuestras tarifas. Es una estimación: la factura real de los proveedores manda.',
    columnas: { dia: 'Día', total: 'Total', docentes: 'Docentes que usaron IA', porDocente: 'Por docente activo', alumnos: 'Alumnos e invitados', llamadas: 'Llamadas' },
    umbral: (usd: string) => `Alerta a partir de ${usd} por día.`,
  },
  tope: {
    titulo: 'Docentes que pasaron el tope diario',
    detalle: (usd: string) => `Los últimos 7 días, quienes gastaron más de ${usd} en un día. Solo se observa: a nadie se le bloquea nada.`,
    vacio: 'Nadie pasó el tope en los últimos 7 días.',
    columnas: { docente: 'Docente', dia: 'Día', gasto: 'Gasto', plan: 'Plan', llamadas: 'Llamadas' },
    plan: (nivel: number | null) => (nivel === null || nivel === 0 ? 'Gratis' : `Nivel ${nivel}`),
    sinNombre: 'Sin nombre',
  },
} as const

/** AZ2 · «Por tema» en Mi progreso: Bien, Regular, A reforzar o Sin datos (E9; EQD1.1: el alumno no lee «Flojo»), sin nota ni porcentaje. */
export const PROGRESO_POR_TEMA = {
  titulo: 'Cómo te va en cada tema',
  detalle: 'Mirá qué temas ya tenés firmes y cuáles conviene practicar. No lleva nota.',
  cargando: 'Buscando tus temas…',
  queCargamos: 'tus temas',
  estados: { bien: 'Bien', regular: 'Regular', a_reforzar: 'A reforzar', poco: 'Sin datos' },
  explicacion: {
    bien: 'Venís respondiendo bien.',
    regular: 'Venís bien, pero falta un poco más de práctica.',
    a_reforzar: 'Te cuesta un poco. Practicalo y mejorás.',
    poco: 'Todavía practicaste poco este tema.',
  },
  practicar: 'Practicar esto',
  /** El invitado llega desde «Mis tareas» (no tiene la barra del alumno). */
  pantalla: { titulo: 'Mi progreso', ver: 'Mi progreso', volver: 'Volver a mis tareas' },
  /** La procedencia del estado de un tema, en una línea chica (AO3). */
  origen: (tareas: number, practicas: number) => {
    const t = tareas === 1 ? '1 tarea' : `${tareas} tareas`
    if (tareas > 0 && practicas > 0) return `Viene de ${t} y tu práctica`
    if (tareas > 0) return `Viene de ${t}`
    return 'Viene de tu práctica'
  },
  verTodos: (n: number) => `Ver todos los temas (${n})`,
  verMenos: 'Ver menos temas',
  practicando: 'Armando tu práctica…',
  sinPractica: 'No se pudo armar la práctica. Probá de nuevo.',
  vacio: {
    titulo: 'Todavía no hay temas',
    detalle: 'Cuando hagas una tarea o practiques, tus temas aparecen acá con cómo te va en cada uno.',
    accion: 'Ir a mis tareas',
  },
} as const

/** AZ1 · La primera vez del alumno: tres pasos cortos, para alguien de 13 años. */
export const PRIMERA_VEZ = {
  titulo: 'Primeros pasos',
  paso: (n: number, total: number) => `Paso ${n} de ${total}`,
  pasos: [
    { titulo: 'Esto es MaestrIA', texto: 'Acá hacés las tareas que te manda tu profe. También podés practicar solo. Cada pregunta te dice si está bien.', textoSinGrupo: 'Acá armás tu plan para el examen y practicás solo. Cada pregunta te dice si está bien.', textoInvitado: 'Acá hacés las tareas que te manda tu profe. También podés practicar los temas de tu profe. Cada pregunta te dice si está bien.' },
    { titulo: 'Tus tareas están en «Mis tareas»', soloConGrupo: true, texto: 'Es la primera pantalla. Ahí aparece lo que tenés para hacer y hasta cuándo.' },
    { titulo: 'Si no sabés, pedí una pista', texto: 'En las tareas, si no sabés, tocá «Pedir una pista». Te ayuda a pensar, no te da la respuesta.' },
  ],
  siguiente: 'Siguiente',
  empezar: 'Empezar',
  saltear: 'Saltear',
} as const

/** AZ7c: los campos de respuesta escrita (placeholder y nombre accesible, que es el mismo texto). */
export const CAMPO_DE_RESPUESTA = {
  fraccion: 'Tu respuesta (una fracción, como 3/4)',
  numero: 'Tu respuesta (coma o fracción)',
  corta: { placeholder: 'Escribí tu respuesta…', nombre: 'Escribí tu respuesta' },
} as const

/** BD8 · Armar: el resumen de lo elegido en el encabezado de la materia (docente). */
export const ARMAR_TAREA = {
  /** BD15 · El paso de temas no repite el nombre de la materia: ya está en el encabezado de abajo. */
  pasoTemas: 'Armar la tarea',
  temasElegidos: (n: number) => (n === 0 ? 'Elegí al menos un tema' : contar(n, 'tema elegido', 'temas elegidos')),
  /** Borrador (L17) · En la tarjeta de la materia, sin tema elegido, cuando lo cargado del Banco alcanza. */
  conLasDelBanco: (n: number) => (n === 1 ? 'Con la pregunta del Banco' : `Con las ${n} del Banco`),
  /** CE2 · El cartel cuando se llega desde la ficha de un alumno. `temasEnFrase`: «Ecuaciones y Fracciones» o vacío. */
  paraAlumno: (nombre: string, temasEnFrase: string) => (temasEnFrase ? `Para ${nombre} · para repasar ${temasEnFrase}` : `Para ${nombre}`),
  paraAlumnoAyuda: 'Al mandarla, va a quedar elegido solo para esta persona.',
} as const

/** BD10 · La 404 propia: la pantalla a la que llega quien abre una dirección que no existe (o que no es para esa persona). */
export const NO_ENCONTRADA = {
  titulo: 'No encontramos esta página',
  detalle: 'Puede que el enlace esté mal escrito o que la página ya no exista. Volvé al inicio y seguí desde ahí.',
  irAlInicio: 'Ir al inicio',
  /** Título de la pestaña del navegador. */
  tituloPestana: 'Página no encontrada',
} as const

/** Borrador L44 · C569: en una pantalla de la docente, lo que ya no está se dice por su nombre y lleva a su lista. */
/** Borrador L51 (C645): títulos sin punto final, como los demás. */
export const NO_ENCONTRADA_DOCENTE = {
  alumno: { titulo: 'Ese alumno ya no está entre los tuyos', boton: 'Ver mis alumnos' },
  tarea: { titulo: 'Esa tarea ya no está', boton: 'Ver mis tareas' },
} as const

/**
 * LS390 · Cuando una pantalla se rompe al dibujarse (un error de render): la pantalla de error de cada sección, dentro de su
 * marco (la barra sigue). Sin detalles técnicos: el error va a Sentry, no a la pantalla.
 */
export const ERROR_DE_SECCION = {
  titulo: 'Algo se rompió de nuestro lado',
  detalle: 'Ya nos llegó el aviso. Probá de nuevo; si sigue igual, volvé al inicio y seguí desde ahí.',
  probarDeNuevo: 'Probar de nuevo',
  irAlInicio: 'Ir al inicio',
} as const

/** BD15 · La pestaña del grupo que se está mirando, en el título del navegador («Lengua · Tareas · MaestrIA»). */
export const TITULOS_PESTANAS_DEL_GRUPO = {
  alumnos: 'Alumnos',
  tareas: 'Tareas',
  temas: 'Temas',
  diagnosticos: 'Diagnósticos',
  practica: 'Práctica',
} as const

/** BV6 · La vista docente de ejemplo del instituto: datos inventados, siempre marcados como «Ejemplo». */
export const SEGUIMIENTO_EJEMPLO = {
  cartelEtiqueta: 'Ejemplo',
  cartel: 'Así vas a ver a tus alumnos. Los nombres y los números son inventados.',
  notaDeOrden: 'Primero, quienes más necesitan ayuda. Tocá una columna para ordenar.',
  institutoNoEncontrado: 'No encontramos ese instituto. Estás viendo materias de ejemplo.',
  titulo: 'Seguimiento de tus alumnos',
  detalle: (instituto: string) => `Cómo se ve el seguimiento en ${instituto}.`,
  detalleFicticio: 'Cómo se ve el seguimiento, con materias de ejemplo.',
  migasEtiqueta: 'Dónde estás',
  migaRaiz: 'Seguimiento',
  materiasTitulo: 'Materias',
  tarjetaDeMateria: (cursos: number, alumnos: number) => `${contar(cursos, 'curso', 'cursos')} · ${contar(alumnos, 'alumno', 'alumnos')}`,
  conTemaFlojo: (cuantos: number, total: number) => `${cuantos} de ${total} necesitan repasar algún tema`,
  cursosTitulo: (materia: string) => `Cursos de ${materia}`,
  cursoAlumnos: (n: number) => contar(n, 'alumno', 'alumnos'),
  temasFlojosDelCurso: 'Temas más flojos del curso:',
  temasFlojosItem: (tema: string, alumnos: number) => `${tema} (${alumnos} ${alumnos === 1 ? 'alumno' : 'alumnos'})`,
  sinTemasFlojos: 'Ningún tema flojo en este curso.',
  tablaEtiqueta: (curso: string) => `Alumnos de ${curso}`,
  columnas: { alumno: 'Alumno', practico: 'Prácticas', ultima: 'Última vez', temas: 'Temas' },
  ordenarPor: (columna: string) => `Ordenar por ${columna}`,
  ordenAyuda: 'Ordenados por quién necesita más ayuda',
  verFicha: (nombre: string) => `Ver la ficha de ${nombre}`,
  practicas: (n: number) => `${n} ${n === 1 ? 'práctica' : 'prácticas'}`,
  hace: (dias: number) => (dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`),
  bien: (n: number) => `${n} bien`,
  regular: (n: number) => `${n} regular`,
  flojos: (n: number) => (n === 1 ? '1 flojo' : `${n} flojos`),
  ficha: {
    etiqueta: (nombre: string) => `Ficha de ${nombre}`,
    cerrar: 'Cerrar la ficha',
    practico: (practicas: string, ultima: string) => `${practicas}. Última vez: ${ultima}.`,
    temasTitulo: 'Temas',
    nivel: { bien: 'Bien', regular: 'Regular', flojo: 'Flojo' },
    repasar: (tema: string) => `Conviene repasar: ${tema}`,
    todoBien: 'Va bien en todos los temas.',
  },
} as const

/**
 * BD11 · Los títulos de las pestañas del navegador. El `title.template` del
 * layout raíz les agrega « · MaestrIA», así que acá van sin la marca.
 * Los nombres de personas NUNCA entran acá: se arman en páginas que exigen sesión de docente (lib/titulos.ts).
 */
export const TITULOS = {
  /** BV3 · La portada de un instituto (`/i/<slug>`). */
  portal: 'Practicá con tu instituto',
  /** BW1b · Pedir una materia que el portal no tiene. */
  portalPedir: 'Pedí tu materia',
  hoy: 'Hoy',
  alumnos: 'Mis alumnos',
  cursos: 'Mis cursos',
  materias: 'Mis materias',
  tareas: 'Mis tareas',
  /** Ficha de un alumno sin nombre disponible. */
  ficha: 'Alumno',
  grupo: 'Grupo',
  /** LS469 · La ficha de un alumno que el docente agregó y todavía no entró. */
  invitacion: 'Alumno invitado',
  unirseAUnaInstitucion: 'Unirte a un instituto',
  seguimientoEjemplo: 'Seguimiento de ejemplo',
  progreso: 'Mi progreso',
  practicar: 'Practicar',
  banco: 'Banco',
  traerAlBanco: 'Traer al banco',
  calendario: 'Calendario',
  importar: 'Importar',
  correcciones: 'Correcciones',
  diagnostico: 'Diagnóstico',
  cargarDiagnostico: 'Cargar un diagnóstico',
  revisarTarea: 'Revisar una tarea',
  /** LS469 · Una por hoja: el título de la pestaña es también el nombre con que el navegador guarda el PDF. */
  imprimirExamen: 'Imprimir el examen',
  imprimirTarea: 'Imprimir la tarea',
  imprimirDiagnostico: 'Imprimir el diagnóstico',
  imprimirInforme: 'Informe para imprimir',
  consejos: 'Consejos',
  reporte: 'Tu reporte',
  autodidacta: 'Me preparo solo para un examen',
  unirseAUnGrupo: 'Unirte a un grupo',
  probar: 'Probar sin cuenta',
  ingresar: 'Ingresar',
  crearCuenta: 'Crear cuenta',
  admin: 'Administración',
  /** LS364 · Páginas que no tenían título propio. */
  pagar: 'Pagar',
  pagoRecibido: 'Gracias por tu pago',
  materiaPropia: 'Mi materia',
  /** Páginas de /admin que no son una sección de la barra. */
  adminPrograma: 'Programa',
  adminInstitucion: 'Instituto',
  adminInformeDelPiloto: 'Informe del piloto',
  adminAlumnosDelPrograma: 'Alumnos del programa',
  adminDocente: 'Docente',
} as const

/** BF3 · El filtro de /admin/embudo por campaña y por anuncio (UTM). */
export const EMBUDO_FILTRO = {
  titulo: 'Filtrar por campaña y anuncio',
  detalle: 'Muestra solo a los docentes que llegaron con esa campaña (utm_campaign) y ese anuncio (utm_content). Los datos de «Criterio de verificación» y de «Anuncios de Meta» no se filtran.',
  campana: 'Campaña',
  anuncio: 'Anuncio',
  todas: 'Todas',
  todos: 'Todos',
  aplicar: 'Filtrar',
  quitar: 'Quitar el filtro',
  activo: (campana: string | null, anuncio: string | null) =>
    `Mostrando solo ${[campana ? `la campaña «${campana}»` : null, anuncio ? `el anuncio «${anuncio}»` : null].filter(Boolean).join(' y ')}.`,
  sinLa064: 'Todavía no hay hitos guardados (falta la migración 064): no se puede filtrar.',
  sinLa067: 'Falta la migración 067: por ahora solo se filtra por campaña, no por anuncio.',
  sinCampanas: 'Todavía no se registró nadie con una campaña.',
  sinResultados: 'Nadie que se haya registrado con ese filtro.',
} as const

/** BK4 · Después de practicar: qué se movió, qué sigue costando y qué conviene hacer ahora. Sin racha, sin porcentaje, sin nota. */
export const MENSAJE_DE_PROGRESO = {
  titulo: 'Lo que se movió con tu práctica',
  /** Borrador L69 · Sin prácticas gratis y con el pase a la venta. */
  verElPase: 'Ver el pase de la materia',
  primera: 'Es tu primera práctica de esta materia, así que todavía no hay con qué comparar. Con las próximas vas a ver qué se mueve.',
  subio: (tema: string, nivel: string) => `${tema} subió a ${nivel}.`,
  bajo: (tema: string) => `${tema} bajó un nivel. Pasa cuando un tema todavía no está firme: con otra práctica se recupera.`,
  igual: 'Todavía no se movió ningún tema. Es normal: el cambio aparece después de varias prácticas.',
  /** BK5b: el título de la lista de lo que cuesta (hasta 3 viñetas más «y N más»). */
  sigueCostando: 'Lo que más te cuesta todavía:',
  yNMas: (n: number) => (n === 1 ? 'y 1 tema más' : `y ${n} temas más`),
  /** BK5b: si subieron más de 3, se nombran 3 y se cuenta el resto. */
  yNSubieronMas: (n: number) => (n === 1 ? 'y 1 tema más subió de nivel.' : `y ${n} temas más subieron de nivel.`),
  yNBajaronMas: (n: number) => (n === 1 ? 'y 1 tema más bajó un nivel.' : `y ${n} temas más bajaron un nivel.`),
  /** Borrador (L16) */
  ningunoCuesta: 'Ningún tema aparece como «A reforzar» por ahora.',
  queConviene: 'Lo que conviene ahora',
  poco: 'Falta poco para tu examen: un simulacro te muestra cómo venís.',
  practicar: (tema: string) => `Practicar ${tema}`,
  simulacro: 'Hacer el simulacro',
  plan: 'Volver a mi plan',
  /** Si el botón «Practicar <tema>» llega a la materia y no se puede armar la práctica. */
  temaNoEncontrado: 'No encontramos ese tema en tu materia. Elegilo desde «Elegí qué practicar».',
  sinPracticas: (tema: string) => `Ya usaste las prácticas gratis, así que no pudimos armar la práctica de ${tema}. Con el pase seguís practicando.`,
} as const

/** Borrador (L20) · Los dos estados de «pasó de… a…» van entre comillas: «A reforzar» ya lleva preposición. */
const nivelEnFrase = (nivel: string) => `«${nivel}»`

/** BI2 · El progreso de la materia que preparás solo: por unidad y por tema, sin nota. */
export const AUTODIDACTA_PROGRESO = {
  titulo: 'Cómo vas en cada unidad',
  /** LS353 · La materia no tiene unidades cargadas. */
  sinUnidades: 'Tu materia todavía no tiene unidades cargadas. Cuando las tenga, acá ves cómo vas en cada una.',
  detalle: 'Mirá en qué temas ya estás firme y en cuáles conviene practicar. No lleva nota.',
  /** Borrador (L16) · F3/C382: el alumno lee «A reforzar»; la docente sigue viendo «Flojo» (E9). */
  niveles: { bien: 'Bien', regular: 'Regular', flojo: 'A reforzar', sin_datos: 'Sin datos' },
  /** Borrador (L20) */
  ningunoFlojo: 'Por ahora no tenés temas para reforzar.',
  practicarTema: 'Practicar este tema',
  /** Borrador (L25) · C435: el tema cuyo botón ya está más arriba. */
  yaArriba: 'Lo practicás con el botón de arriba.',
  /** LS23 · el resto de los temas a reforzar, plegado. */
  verOtrosTemas: (n: number) => (n === 1 ? 'Ver el otro tema' : `Ver los otros ${n} temas`),
  practicarTemaDe: (tema: string) => `Practicar este tema: ${tema}`,
  /** Cuántas respuestas faltan para saber cómo va un tema. */
  faltan: (n: number) => (n === 1 ? 'Te falta 1 respuesta para saber cómo vas' : `Te faltan ${n} respuestas para saber cómo vas`),
  /** El resumen de una unidad. */
  resumen: (bien: number, total: number) => (total === 0 ? 'Sin temas' : `${bien} de ${total} ${total === 1 ? 'tema' : 'temas'} en Bien`),
  resumenSinDatos: (n: number) => (n === 1 ? '1 tema sin datos' : `${n} temas sin datos`),
  /** «Qué cambió» al volver de una práctica. */
  queCambioTitulo: 'Qué cambió con tu práctica',
  cambioSube: (tema: string, de: string, a: string) => `${tema} pasó de ${nivelEnFrase(de)} a ${nivelEnFrase(a)}`,
  cambioBaja: (tema: string, de: string, a: string) => `${tema} bajó de ${nivelEnFrase(de)} a ${nivelEnFrase(a)}. Con otra práctica lo recuperás.`,
  cambioConDatos: (tema: string, a: string) => `Ya sabemos cómo vas en ${tema}: ${a}`,
  sinCambios: 'Tus temas siguen igual. Con un poco más de práctica se nota el cambio.',
  /** Borrador (L25) · C436: practicó y ningún tema tiene nivel todavía. */
  sinNivelTodavia: 'Quedó anotado. Con otra práctica te decimos cómo vas en tus temas.',
  /** Borrador (L18) · C397: todo lo que cambió salía de «Sin datos». */
  /** Borrador L62 · Al volver otro día, sin una práctica recién hecha. */
  paraReforzar: (temas: string) => `Para reforzar: ${temas}.`,
  cambioParaReforzar: (temas: string) => `Con tu práctica, para reforzar: ${temas}.`,
  /** Borrador (L18) */
  practicarEstos: 'Practicar estos temas',
  /**
   * P3-17 (C299): la tarjeta «Tu avance». La cifra reutiliza `resumen(bien, total)` y la de
   * «sin datos», `resumenSinDatos(n)`: es la misma definición que el aviso «Todavía sin datos» de la página (nivel «Sin datos»).
   * No dice que el progreso «queda guardado».
   */
  avance: {
    titulo: 'Tu avance',
    /** Borrador (L16) */
    aReforzar: (n: number) => (n === 1 ? '1 tema a reforzar' : `${n} temas a reforzar`),
    enRegular: (n: number) => `${n} en Regular`,
    todoEnBien: 'Todos los temas están en Bien. Con repasos cortos se mantienen.',
    verPorUnidad: 'Ver cómo vas en cada unidad',
  },
} as const

/** EQD1.3 · Un tema de un alumno con más de una materia dice cuál es la suya; con una sola no llega `materia`. */
export const TEMA_CON_MATERIA = (tema: string, materia?: string | null) => (materia ? `${tema} (${materia})` : tema)

/** EQD2.5 · Lo que lee el alumno en lugar de la categoría de relleno de Moodle. */
export const TEMA_SIN_CATEGORIA = 'Sin tema'

/** BK1 · Leer el programa que sube un alumno (PDF, Word, escaneo o foto). */
export const LECTURA_DE_PROGRAMA = {
  noSePudoLeer: 'No pudimos leer este archivo. Probá con un PDF con texto o pegá los temas.',
  /** EQC14.5 · 422: el PDF pasa los topes de lectura. No se lee ninguna parte. */
  pdfConDemasiadasPaginas: (paginas: number, tope: number, comoSeguir: string) => `Tu PDF tiene ${contar(paginas, 'página', 'páginas')} y leemos hasta ${tope}. ${comoSeguir}`,
  pdfDemasiadoPesado: (comoSeguir: string) => `Este PDF es demasiado pesado para leerlo. ${comoSeguir}`,
  /** Cómo se sigue según la pantalla: con dónde pegar, en el asistente docente, o sin ninguna de las dos. */
  seguirPegando: 'Subí solo las páginas del programa o pegá el texto.',
  seguirAMano: 'Subí solo las páginas del programa o escribí los temas a mano.',
  seguirConMenos: 'Subí solo las páginas del programa.',
  /** La pantalla de subida del selector de currículum. */
  indicacionSuperior: 'Ingresá la carrera y subí el programa de la materia: PDF, Word o una imagen (JPG, PNG o WEBP).',
  etiquetaSuperior: 'Programa de la materia (PDF, Word o imagen JPG, PNG o WEBP)',
  botonSuperior: 'Subir programa (PDF, Word o imagen)',
  /** 400: el tipo no es ninguno de los que se leen. */
  tipoNoAceptado: 'Solo se aceptan PDF, Word (DOCX y DOC) o imágenes JPG, PNG o WEBP.',
  /** 400: una foto de iPhone en HEIC. */
  fotoDeIphone: 'Si es una foto de iPhone, sacala en JPG o mandá una captura.',
  /** 400: el contenido no es del tipo que dice la extensión. */
  archivoNoCoincide: 'El archivo no parece ser del tipo que dice su nombre. Probá con el original o con otro archivo.',
} as const

/** BJ5 · El aviso global cuando la sesión venció (una API respondió 401). */
export const SESION_VENCIDA = {
  etiqueta: 'Sesión',
  titulo: 'Tu sesión venció',
  detalle: 'Volvé a entrar para seguir. Lo que ya guardaste no se pierde.',
  accion: 'Volver a entrar',
  cerrar: 'Cerrar',
  /** EQD5.3 · Lo que no se pudo leer: nunca se dice «no estás en ningún grupo» ni «no tenés avisos» sin saberlo. */
  sinGrupos: 'Tu sesión venció, así que no pudimos leer tus grupos.',
  sinProgreso: 'Tu sesión venció, así que no pudimos leer tu progreso.',
  sinAvisos: 'Tu sesión venció, así que no pudimos leer tus avisos.',
  /** EQD4.4 · La tarea cerró mientras estaba sin sesión. */
  tareaCerrada: (n: number) => `Tu sesión venció y ${n === 1 ? 'la tarea ya cerró' : 'las tareas ya cerraron'}. Contale a tu docente.`,
  /** EQD4.4 · Varias esperando y algunas tareas ya cerradas: no se promete mandar todas. */
  entregasMezcladas: (cerradas: number) =>
    `${cerradas === 1 ? 'Una de tus tareas ya cerró' : `${cerradas} de tus tareas ya cerraron`}: contale a tu docente. Lo demás quedó en este equipo y se manda cuando vuelvas a entrar.`,
  /** EQD4.4 · La invitada del portal no tiene docente ni link personal. */
  detalleInvitadoDelPortal: 'Para seguir practicando, entrá de nuevo desde la página de tu instituto. Lo que respondiste queda en este equipo.',
  /** EQD5.2 · Sin grupo no se sabe si es del portal o salió de uno: algo que sirva a todas. */
  detalleInvitadoSinGrupo: 'Para seguir, volvé a entrar por el mismo link con el que llegaste. Lo que respondiste queda en este equipo.',
  /** El invitado no tiene cuenta: con su nombre entraría como otra persona, así que no hay botón (EQD4.4). */
  tituloInvitado: 'Tu sesión venció',
  detalleInvitado: 'Abrí tu link personal para seguir como vos; si no lo tenés, pedíselo a tu docente. Lo que respondiste queda en este equipo.',
  /** EQD4.4 · El alumno con cuenta: lo que no «guardó» él también está. */
  detalleAlumno: 'Volvé a entrar para seguir. Lo que respondiste queda en este equipo.',
  /** EQD4.4 · En la pregunta que no se llegó a corregir. */
  respuestaAnotada: 'Tu sesión venció. Tu respuesta queda anotada.',
  /** EQD6.2 · Con lo demás guardado: esta se vuelve a mandar al entrar. */
  volvesAEstaPregunta: 'Tu sesión venció. Al volver a entrar seguís en esta pregunta.',
  /** EQD6.2 · El invitado, con lo demás guardado. */
  vasAResponderDeNuevo: 'Tu sesión venció. Al volver vas a responder de nuevo esta pregunta.',
  detalleInvitadoEnLaPregunta: 'Abrí tu link personal para seguir como vos; si no lo tenés, pedíselo a tu docente.',
  detalleInvitadoDelPortalEnLaPregunta: 'Para seguir practicando, entrá de nuevo desde la página de tu instituto.',
  /** EQD6.2 · Junto a «Siguiente», en una respuesta corta. */
  siSeguisSinCalificar: 'Si seguís, esta respuesta queda sin calificar.',
  tareaSinGuardarInvitado: 'Para seguir, volvé a entrar por el mismo link con el que llegaste. Lo de esta vez no queda guardado.',
  /** EQD6.2 · El invitado cuando no hay dónde guardar: no se promete nada. */
  practicaSinGuardarInvitado: 'Para seguir practicando, volvé a entrar por el mismo link con el que llegaste. Lo de esta vez no queda guardado.',
  /** LS479 · Lo que dice un formulario cuando guardar dio «sesión vencida»: el texto sigue en pantalla, pero volver a entrar recarga la página. */
  sinGuardar: 'Tu sesión venció, así que no se pudo guardar. Lo que escribiste sigue en pantalla: copialo antes de volver a entrar.',
} as const

/** BR4 · La encuesta de «Me preparo solo»: tarjeta no bloqueante, una sola vez por materia y momento. */
/** BR12 · Las preguntas de la encuesta, en un solo lugar: las usan la tarjeta del alumno y el panel /admin/opiniones, y tienen que decir lo mismo. */
export const PREGUNTAS_DE_LA_ENCUESTA = {
  sirvio: '¿Te sirvieron estas prácticas?',
  recomendaria: '¿Recomendarías MaestrIA a un compañero?',
  ayudo: '¿MaestrIA te ayudó a prepararte?',
} as const

export const ENCUESTA = {
  cerrar: 'Ahora no',
  enviar: 'Enviar',
  enviando: 'Enviando…',
  gracias: 'Gracias por contarnos.',
  cerrada: 'Listo, no te lo volvemos a preguntar.',
  noSePudo: 'No se pudo guardar tu respuesta. Probá de nuevo.',
  puntajeAyuda: '1 = poco · 5 = mucho',
  puntaje: (n: number) => (n === 1 ? '1 de 5' : `${n} de 5`),
  comentarioEtiqueta: 'Si querés, contanos más (opcional)',
  segundaPractica: {
    titulo: PREGUNTAS_DE_LA_ENCUESTA.sirvio,
    cambiarias: '¿Qué cambiarías? (opcional)',
    recomendarias: PREGUNTAS_DE_LA_ENCUESTA.recomendaria,
    opciones: { si: 'Sí', tal_vez: 'Tal vez', no: 'No' },
  },
  postExamen: {
    titulo: PREGUNTAS_DE_LA_ENCUESTA.ayudo,
  },
} as const

/** BR4 · /admin/opiniones. */
export const OPINIONES_ADMIN = {
  titulo: 'Opiniones',
  detalle: 'Lo que contestan los alumnos que se preparan por su cuenta. El nombre solo aparece si el alumno aceptó compartir.',
  faltaMigracion: 'Falta correr la migración 072 para ver las opiniones.',
  noSePudo: 'No se pudieron leer las opiniones.',
  ninguna: 'Todavía no hay opiniones.',
  exportar: 'Exportar CSV',
  /** BR10 · punto 22: el CSV tampoco lleva el nombre de quien no aceptó (`opinionesACsv` usa `nombreVisible`). */
  csvSinNombre: 'El archivo tampoco lleva nombre si la persona no aceptó compartir.',
  porPregunta: 'Promedio por pregunta',
  preguntaSirvio: `${PREGUNTAS_DE_LA_ENCUESTA.sirvio} (después de la 2.ª práctica)`,
  preguntaAyudo: `${PREGUNTAS_DE_LA_ENCUESTA.ayudo} (después del examen)`,
  sinDato: '—',
  recomendaria: PREGUNTAS_DE_LA_ENCUESTA.recomendaria,
  recomendariaOpciones: { si: 'Sí', tal_vez: 'Tal vez', no: 'No' },
  porMateria: 'Promedio por materia',
  columnas: { materia: 'Materia', sirvio: '¿Te sirvió?', ayudo: '¿Te ayudó?', respuestas: 'Respuestas (en total)' },
  pocasRespuestas: 'Con menos de 3 respuestas no mostramos el promedio.',
  /** BR10 · punto 21: cada promedio dice cuántas personas lo contestaron. */
  conRespuestas: (promedio: string, n: number) => `${promedio} · ${n === 1 ? '1 respuesta' : `${n} respuestas`}`,
  pocasPorPregunta: (n: number) => `Pocas respuestas (${n})`,
  totalRecomendaria: (n: number) => (n === 1 ? 'En total: 1 respuesta' : `En total: ${n} respuestas`),
  comentarios: 'Comentarios',
  sinComentarios: 'Nadie dejó comentarios todavía.',
  /** Borrador L42 (C551): de a 20. */
  verMas: 'Ver más comentarios',
  anonimo: 'Sin nombre',
  cerradas: (n: number) => (n === 1 ? '1 persona cerró la tarjeta sin contestar' : `${n} personas cerraron la tarjeta sin contestar`),
  momento: { segunda_practica: 'Después de la 2.ª práctica', post_examen: 'Después del examen' },
} as const

/** BR3 · «Compartir con tu profe», desde la materia de «Me preparo solo» que vino de un programa compartido. */
export const COMPARTIR_PROGRESO = {
  titulo: 'Compartir con tu profe',
  estaCompartiendo: 'Estás compartiendo tu progreso con el profe que te pasó este link.',
  noEstaCompartiendo: 'No estás compartiendo tu progreso. Solo contás en los números, sin tu nombre.',
  queVe: COMPARTIR_QUE_VE,
  noVe: COMPARTIR_NO_VE,
  si: 'Sí',
  no: 'No',
  grupo: 'Compartir con tu profe: sí o no',
  guardando: 'Guardando…',
  avisoSi: 'Listo: tu profe ve tu progreso.',
  avisoNo: 'Listo: dejaste de compartir. Tu profe ya no ve tu progreso.',
  programaYaNoEsta: 'El programa ya no está; podés dejar de compartir.',
  /** BR8 · Quien ya contestó ve una línea con su estado y «Cambiar», que abre el control completo. */
  lineaSi: 'Compartís tu progreso con tu profe.',
  lineaNo: 'No compartís tu progreso con tu profe.',
  cambiar: 'Cambiar',
  /** BR12 · Cierra el control abierto con «Cambiar» sin cambiar nada. */
  dejarloAsi: 'Dejarlo así',
  noSePudo: 'No se pudo guardar el cambio. Probá de nuevo.',
} as const

/** BR3 · El detalle de los alumnos de un programa compartido, en /admin/programas/<slug>. */
export const ALUMNOS_DEL_PROGRAMA = {
  titulo: 'Cómo les va a los alumnos',
  numeros: 'De todos, sin nombre',
  entraron: 'Entraron',
  diagnostico: 'Hicieron el diagnóstico',
  practicaron: 'Practicaron 2 o más veces',
  rindieron: 'Rindieron',
  embudo: (aceptaron: number, entraron: number) => `${aceptaron} de ${entraron} aceptaron compartir su progreso; abajo ves solo a esas personas.`,
  soloAceptaron: (aceptaron: number) => (aceptaron === 0 ? 'Nadie aceptó compartir todavía: no mostramos más números para no señalar a nadie.' : aceptaron === 1 ? 'Estos números cuentan solo a la persona que aceptó compartir.' : `Estos números cuentan solo a las ${aceptaron} personas que aceptaron compartir.`),
  soloAceptaronEtiqueta: ' (de los que aceptaron)',
  aceptaronNumero: 'Aceptaron compartir',
  detalle: 'De los que aceptaron compartir',
  ninguno: 'Todavía nadie aceptó compartir su progreso.',
  faltaMigracion: 'Falta correr la migración 071 para ver a los alumnos.',
  sinNombre: 'Sin nombre',
  columnas: { examen: 'Examen', practicas: 'Prácticas y trabajos prácticos', progreso: 'Progreso', ultimoUso: 'Último uso', resultado: 'Resultado del examen' },
  sinFecha: 'Sin fecha',
  nivel: { bien: 'Bien', regular: 'Regular', flojo: 'Flojo', sin_datos: 'Sin datos' },
  resultadoValor: { aprobo: 'Aprobó', no_aprobo: 'No aprobó', no_rindio: 'No rindió', sin_respuesta: 'Sin respuesta', todaviaNoRindio: 'Todavía no rindió' },
  /** BR10 · punto 20: «Rindieron» cuenta a todos, el detalle solo a quienes aceptaron. */
  rindieronAclaracion: '«Rindieron» cuenta a todos; el detalle de abajo solo muestra a quienes aceptaron compartir.',
  sinDato: '—',
} as const

/**
 * LS201 · nombres accesibles que antes eran `aria-label` literales en el JSX.
 * Regla WCAG 2.5.3: si el control muestra un texto, ese texto va al principio del nombre.
 */
export const ETIQUETAS_ACCESIBLES = {
  /**
   * LS373 · Un botón o enlace repetido en una lista («Reabrir», «Borrar», «Cerrar»…) dice sobre qué actúa. Empieza igual que el texto
   * visible (WCAG 2.5.3) y suma de qué es: «Reabrir: Matemática 3.º A». Lo visible no cambia.
   */
  conContexto: (accion: string, de: string) => `${accion}: ${de}`,
  /** EQC14.3 · Botones que se repiten en cada pregunta: el texto visible va primero. */
  dePregunta: (accion: string, numero: number) => `${accion} (pregunta ${numero})`,
  /** LS373 · El «de qué» de un botón por pregunta cuando la pregunta no tiene nombre propio. */
  deLaPregunta: (n: number) => `pregunta ${n}`,
  /** El logo es un enlace con el nombre de la marca y su destino. */
  irAlInicio: 'MaestrIA, ir al inicio',
  /** Logo suelto de la ayuda pública: el texto visible del logo es «MaestrIA». */
  logo: 'MaestrIA',
  /** Ícono de la ficha del alumno. */
  cuentaVerificada: 'Cuenta verificada',
  /** Cuadro de texto del formulario de reporte (no tiene rótulo visible aparte del título). */
  descripcionDelProblema: 'Descripción del problema',
  /** Barra de enlaces legales del pie. */
  legales: 'Legales',
  /** Pantalla de ingreso de desarrollo. */
  filtrarPorRol: 'Filtrar por rol',
  /** LS201b · medidor de aciertos de una pregunta en el informe del grupo. */
  aciertos: (porcentaje: number) => `${porcentaje}% de aciertos`,
  /** LS201b · opciones de una pregunta que el docente edita: la letra visible (A, B, C…) va en el nombre. */
  opcion: {
    marcarCorrecta: (letra: string) => `Marcar la opción ${letra} como correcta`,
    texto: (letra: string) => `Texto de la opción ${letra}`,
  },
  /** LS337 · filtros de «Mis materias»: la pista dentro del campo desaparece al escribir, el nombre no. Empiezan igual que la pista. */
  filtrosDeMaterias: {
    nombre: 'Filtrar por nombre',
    nivel: 'Filtrar por nivel',
    carrera: 'Filtrar por carrera',
    tipoDePreguntas: 'Tipo de preguntas',
    creadasDesde: 'Materias creadas desde',
  },
  /** LS337b · pregunta calculada: los dos extremos del rango de una variable se anuncian distinto (la etiqueta visible es de los dos). */
  rangoDeVariable: {
    minimo: (nombre: string) => `Mínimo de ${nombre}`,
    maximo: (nombre: string) => `Máximo de ${nombre}`,
  },
  /** LS337 · cuadro opcional del aviso «pedir otra pregunta» en la revisión del cuestionario. */
  motivoDeRegeneracion: 'Qué no te convenció (opcional)',
  /** LS348 · verdadero/falso con la respuesta enviada: la tilde y la cruz también se dicen con palabras (igual que en la opción múltiple). */
  verdaderoFalso: {
    correcta: (opcion: string) => `${opcion} (correcta)`,
    incorrecta: (opcion: string) => `${opcion} (tu respuesta, incorrecta)`,
  },
  /**
   * LS352 · La corrección dicha con palabras: se agrega al nombre de un elemento (o va como texto oculto dentro de él) cuando la respuesta
   * ya se envió, para que no dependa solo del color o del ícono. La opción múltiple y verdadero/falso tienen los suyos arriba.
   */
  correccion: {
    correcta: '(correcta)',
    sobraba: '(la marcaste y no era correcta)',
    bien: '(bien)',
    mal: '(incorrecto)',
    /** EQC7.1 · Enviada y sin corregir: ni bien ni mal. */
    sinCorregir: '(tu respuesta, sin corregir)',
  },
  /** LS348 · botón de la «x» de un aviso emergente (solo tiene el ícono). */
  cerrarAviso: 'Cerrar aviso',
} as const

/** LS413: el contador «N de M» bajo un campo con tope (components/sistema/contador-de-caracteres.tsx). */
export const CONTADOR_DE_CARACTERES = {
  visible: (largo: number, max: number) => `${largo} de ${max}`,
  cerca: (max: number) => `Te estás acercando al máximo de ${contar(max, 'carácter', 'caracteres')}.`,
  alTope: (max: number) => `Llegaste al máximo de ${contar(max, 'carácter', 'caracteres')}.`,
} as const

/** EQC1.6 · No bajó el código de la capa del cuestionario (components/app-guards.tsx). */
export const CAPA_QUE_NO_ABRIO = {
  mensaje: 'No pudimos abrirlo. Revisá tu conexión o recargá la página.',
  reintentar: 'Probar de nuevo',
  recargar: 'Recargar la página',
  salir: 'Salir',
} as const

/** LS446: el aviso al salir de la app con cambios sin guardar (components/sistema/aviso-de-cambios-sin-guardar.tsx). */
export const CAMBIOS_SIN_GUARDAR = {
  titulo: 'Tenés cambios sin guardar',
  detalle: 'Si salís ahora, se pierde lo que escribiste y todavía no guardaste.',
  seguir: 'Seguir editando',
  salir: 'Salir sin guardar',
} as const

/** Borrador (L47), C589: salir por un link de la app mientras se arman las preguntas. */
export const GENERANDO_PREGUNTAS = {
  titulo: '¿Salís ahora?',
  detalle: 'Se están armando tus preguntas. Si salís, se cortan.',
  seguir: 'Seguir acá',
  salir: 'Salir igual',
} as const

/** EQB7.5 (LS479): el aviso de un borrador local en un formulario largo del docente (components/sistema/aviso-de-borrador.tsx). */
export const BORRADOR_LOCAL = {
  etiqueta: 'Borrador guardado en este dispositivo',
  titulo: (fecha: string) => `Tenés cambios sin guardar del ${fecha}`,
  detalle: 'Quedaron guardados solo en este dispositivo, por si se cortó la sesión o cerraste la pantalla.',
  recuperar: 'Recuperarlos',
  descartar: 'Descartar',
} as const

/** EQB29.3 (H7) · Con un borrador sin decidir (materia nueva, o al editar desde EQB30.1) se pregunta antes de mostrar los pasos. */
export const BORRADOR_AL_ABRIR = {
  titulo: (fecha: string) => `Dejaste una materia sin terminar el ${fecha}`,
  detalle: 'Quedó guardada solo en este dispositivo. Si empezás de nuevo, se borra.',
  seguir: 'Seguir donde quedé',
  empezar: 'Empezar de nuevo',
  /** EQB30.1 · Al editar, «Empezar de nuevo» vuelve a lo que la materia ya tiene guardado. */
  editar: {
    titulo: (fecha: string) => `Dejaste cambios sin guardar en esta materia el ${fecha}`,
    detalle: 'Quedaron guardados solo en este dispositivo. Si empezás de nuevo, se borran y la materia queda como estaba guardada.',
  },
} as const

/** EQB29.3 (H11) · En Armar, cuando quedó una tarea en «Sin terminar». */
export const TAREA_SIN_TERMINAR = {
  etiqueta: 'Tarea sin terminar',
  texto: 'Tenés una tarea sin terminar.',
  seguir: 'Seguir revisando',
} as const

/** LS404: lo que dice el servidor cuando un texto de un campo no se puede guardar (lib/texto-de-campo.ts). */
export const TEXTO_DE_CAMPO = {
  controles: 'Ese texto tiene caracteres que no se pueden guardar. Escribilo de nuevo.',
  largo: (max: number) => `Puede tener hasta ${contar(max, 'carácter', 'caracteres')}.`,
  vacio: 'Este campo no puede quedar vacío.',
  tipo: 'Ese campo tiene que ser un texto.',
} as const

/** LS273: topes al guardar materias y cuestionarios del docente (los dice el servidor; la pantalla no los pasa de largo). */
export const TOPES_DOCENTE_TEXTOS = {
  preguntas: (max: number) => `Un cuestionario lleva hasta ${contar(max, 'pregunta', 'preguntas')}.`,
  titulo: (max: number) => `El título puede tener hasta ${contar(max, 'carácter', 'caracteres')}.`,
  temas: (max: number) => `Elegí hasta ${contar(max, 'tema', 'temas')}.`,
  nombreDeMateria: (max: number) => `El nombre de la materia puede tener hasta ${contar(max, 'carácter', 'caracteres')}.`,
  unidades: (max: number) => `Una materia lleva hasta ${contar(max, 'unidad', 'unidades')}.`,
  peso: 'Lo que querés guardar pesa demasiado. Probá con menos contenido.',
} as const

/** LS450 · Los enlaces que abren otra pestaña lo dicen (lector de pantalla), y a dónde van cuando el texto no alcanza. */
export const ENLACE_EXTERNO = {
  aviso: 'se abre en otra pestaña',
  conDestino: (destino: string) => `${destino}, se abre en otra pestaña`,
}

/** LS488 · Textos que estaban escritos dentro de los componentes: la misma redacción, ahora en un solo lugar. */
export const TEXTOS_SUELTOS = {
  tuRespuesta: 'Tu respuesta',
  respuestaCorrecta: 'Respuesta correcta',
  preparandoTuCuestionario: 'Preparando tu cuestionario',
  marcarComoCorrecta: 'Marcar como respuesta correcta',
  campoNoSePudoMostrar: 'No se pudo mostrar el campo de respuesta para esta pregunta. Ya nos avisamos del problema.',
  reintentarCuestionario: 'Reintentar cuestionario',
  generarCuestionario: 'Generar cuestionario',
  /** EQB9.4b · Lo ve la docente; el alumno, en la práctica libre, ve `generarCuestionario`. */
  generarLaTarea: 'Generar la tarea',
} as const

/** LS496 · El panel «Reportar un problema» (botón flotante). */
export const REPORTAR_PANEL = {
  titulo: 'Reportar un problema',
  detalle: 'Lo leemos a mano. No hace falta que des detalles técnicos.',
  gracias: 'Gracias. Quedó registrado.',
  graciasDetalle: 'No vas a recibir una respuesta automática, pero lo vamos a leer.',
  cerrar: 'Cerrar',
  ejemplo: '¿Qué pasó? Por ejemplo: la pregunta tiene dos respuestas correctas.',
  seAdjunta: 'Se adjunta automáticamente la página en la que estás',
  seAdjuntaCierre: ', más tu usuario y tu rol.',
} as const

/**
 * LS496 · La ayuda y los avisos del campo de respuesta numérica. Las frases se parten donde el código y los ejemplos
 * (<code>) van en el medio; cada pedazo se escribe tal cual se lee.
 */
export const RESPUESTA_NUMERICA = {
  leimos: 'Leímos:',
  fraccionConBarra: 'Escribí la fracción con la barra:',
  oMixto: ', o el número mixto con un espacio:',
  decimales: 'Decimales con coma o con punto:',
  puntoMiles: '. El punto con tres cifras después cuenta como miles:',
  esMilQuinientos: 'es mil quinientos.',
  noEntendimos: 'No entendimos ese número. Podés escribirlo con coma (',
  conPunto: '), con punto (',
  comoFraccion: ') o como fracción (',
  mixto: '; el número mixto, con un espacio (',
  respuestaCorrecta: 'Respuesta correcta:',
  /** Borrador L63 (ux84) · Los botones bajo el campo: el teclado numérico del iPhone no trae estos signos. */
  signoMenos: '−, signo menos',
  barraDeFraccion: '/, barra de fracción',
} as const

/** LS496 · «Explicar mi error» y el desafío de revancha. */
export const EXPLICACION_Y_REVANCHA = {
  pregunta: 'Pregunta:',
  explicacionDe: 'Explicación de MaestrIA:',
  tomarRevancha: 'Tomarme la revancha (1 pregunta nueva)',
  entendidoSeguir: 'Entendido, seguir',
  creandoDetalle: 'La IA está creando una situación nueva para poner a prueba si dominaste este concepto.',
  desafio: 'Desafío de Revancha ·',
  verificar: 'Verificar Revancha',
  superaste: 'Lo superaste',
  superasteDetalle: 'Demostraste que superaste la confusión. Este tema ya lo tenés más firme.',
  volverAlCuestionario: 'Volver al cuestionario',
  cerca: 'Estuviste muy cerca',
  cercaDetalle: 'Guardamos este tema en tus consejos, dentro de Mi progreso, para que lo repases cuando quieras.',
} as const

/** LS496 · Elegir temas para generar un cuestionario de una materia. */
export const ELEGIR_TEMAS_DE_LA_MATERIA = {
  completado: 'completado',
  temasSeleccionados: (n: number) => contar(n, 'tema seleccionado', 'temas seleccionados'),
  titulo: 'Elegir temas para el cuestionario',
  /** EQB9.4b · Lo ve la docente; el alumno ve `titulo`. */
  tituloDocente: 'Elegir temas para la tarea',
  detalle: 'Elegí los temas que quieras incluir.',
  /** Borrador (L17) · La bajada cuando lo cargado del Banco ya alcanza y no hay tema elegido. */
  detalleOpcional: 'Ya podés seguir. Elegir temas es opcional.',
} as const

/** LS496 · La pantalla de resultados de un cuestionario. */
export const PANTALLA_DE_RESULTADOS = {
  /** EQC1.10 · Al guardar, el resultado cambió por otra cosa: se dice, sin inventar el motivo. */
  cambioAlGuardar: (nota: string, porAhora: boolean) => `Actualizamos tu resultado con lo que quedó guardado: tu nota${porAhora ? ' por ahora' : ''} es ${nota} de 10.`,
  /** EQC1.10 · Al guardar, el servidor corrigió lo que había quedado sin calificar. */
  actualizado: (nota: string, porAhora: boolean) => `Al guardar corregimos lo que faltaba: tu nota${porAhora ? ' por ahora' : ''} es ${nota} de 10.`,
  correctasDeTotal: (correctas: number, total: number) => `${correctas} de ${total} correctas`,
  porcentajeDeAciertos: (porcentaje: number) => `${porcentaje}% de aciertos`,
  /** EQE2.1 · Respuestas que la IA dio por parciales: por qué la nota no coincide con la cuenta de correctas. */
  parcialesEnLaNota: (n: number) => (n === 1 ? '1 respuesta quedó parcial: suma la mitad en la nota.' : `${n} respuestas quedaron parciales: cada una suma la mitad en la nota.`),
  parcialEnLaNota: (puntaje: number) => `Quedó parcial: suma ${parteDeLaPregunta(puntaje)} en la nota.`,
  /** EQB33.1 · Con respuestas sin calificar, sobre cuántas se calcula. */
  porcentajeSobreCalificadas: (porcentaje: number, calificadas: number) =>
    `${porcentaje}% de aciertos sobre ${calificadas === 1 ? 'la única calificada' : `las ${calificadas} calificadas`}`,
  /** EQB33.1 · Cortas que la IA no pudo corregir: en una tarea las revisa la docente. */
  esperanATuDocente: (n: number) => (n === 1 ? '1 espera que tu docente la corrija' : `${n} esperan que tu docente las corrija`),
  quedaronSinCalificar: (n: number) => (n === 1 ? '1 quedó sin calificar' : `${n} quedaron sin calificar`),
  /** EQB36.1 · La tarea sin nada calificado: el encabezado, sin nota. Abajo va `MI_PROGRESO.esperaATuDocente`. */
  sinCorregir: { titulo: 'Tarea entregada', subtitulo: 'Vas a ver tu nota cuando esté corregida.' },
  /** EQD3.1 · Terminada pero sin mandar. `detalleConNota`: la nota todavía no se ve en la pantalla. */
  sinMandar: {
    tarea: {
      titulo: 'Falta mandar tu tarea',
      detalle: 'Quedó guardada en este equipo. En cuanto se pueda la mandamos.',
      detalleConNota: 'Quedó guardada en este equipo. En cuanto se pueda la mandamos y vas a ver tu nota.',
      detalleSinSesion: 'Quedó guardada en este equipo. Volvé a entrar y la mandamos.',
      /** La tarea tiene fecha: pasado el cierre el servidor no la acepta. */
      detalleSinSesionConCierre: 'Quedó guardada en este equipo. Volvé a entrar antes de que cierre y la mandamos.',
    },
    practica: {
      titulo: 'Falta mandar tu resultado',
      detalle: 'Quedó guardado en este equipo. En cuanto se pueda lo mandamos.',
      detalleSinSesion: 'Quedó guardado en este equipo. Volvé a entrar y lo mandamos.',
    },
    /** EQD4.3 · Un invitado vuelve a ser la misma persona con su link personal: solo entonces se manda. */
    invitado: {
      titulo: (tarea: boolean) => (tarea ? 'Tu tarea no se mandó' : 'Tu resultado no se mandó'),
      detalle: (tarea: boolean, conCierre: boolean = false) =>
        `Tu sesión venció. Quedó ${tarea ? 'guardada' : 'guardado'} en este equipo: si tenés tu link personal, entrá con él${conCierre ? ' antes de que cierre' : ''} y ${tarea ? 'la' : 'lo'} mandamos. Si no, avisale a tu docente.`,
    },
    /** No se pudo escribir en el equipo: solo vive mientras la pantalla siga abierta. */
    soloAbierta: 'No cierres esta pantalla: se manda en cuanto se pueda.',
    soloAbiertaSinSesion: 'Tu sesión venció y no se pudo guardar en este equipo. Avisale a tu docente.',
  },
  /** EQD3.1 · El primer envío de una tarea todavía está en viaje. */
  mandando: { titulo: 'Mandando tu tarea…', subtitulo: 'Puede tardar unos segundos.' },
  /** EQD3.1 · El servidor no la aceptó; el motivo va justo abajo. */
  noEntregada: { titulo: 'Tu tarea no se entregó', subtitulo: 'Abajo está el motivo.' },
  /** EQC1.14 · La docente sacó todas las preguntas contestadas; el aviso de abajo da el detalle. */
  tareaCambiada: { titulo: 'Este intento no quedó registrado', subtitulo: 'La tarea ahora tiene otras preguntas.' },
  correctas: 'Correctas',
  incorrectas: 'Incorrectas',
  ver: 'Ver',
  respuestasCorrectas: 'Respuestas Correctas',
  tema: (tema: string) => `Tema: ${tema}`,
  tuRespuestaDos: 'Tu respuesta:',
  correcta: 'Correcta:',
  revanchaDeTodo: 'Tomar revancha de todo el cuestionario',
  volverAIntentar: 'Volver a intentar',
  historial: 'Historial',
  continuar: 'Continuar',
  /** EQC1.2 · El encabezado de una tarea con nota, según cómo salió. */
  aSeguirPracticando: {
    titulo: (esPrimario: boolean) => (esPrimario ? 'A no desanimarse' : 'Seguí practicando'),
    subtitulo: (esPrimario: boolean) =>
      esPrimario ? 'Cada error es una oportunidad para aprender. Mirá tus recomendaciones abajo.' : 'Repasá los temas que te salieron mal.',
  },
  buenTrabajo: {
    titulo: (esPrimario: boolean) => (esPrimario ? 'Muy bien hecho' : 'Buen trabajo'),
    subtitulo: (esPrimario: boolean) =>
      esPrimario ? 'Estás aprendiendo muchísimo. Mirá los detalles para perfeccionarlo.' : 'Gran avance en la materia.',
  },
  excelente: {
    titulo: (esPrimario: boolean) => (esPrimario ? 'Espectacular' : 'Excelente trabajo'),
    subtitulo: (esPrimario: boolean) => (esPrimario ? 'Dominaste este cuestionario por completo.' : '¡Te salió muy bien!'),
  },
  /** EQC1.2 · «Volver a intentar»: el diálogo y el aviso de que no se pudo armar. */
  elegiDeQuePracticar: 'Elegí de qué querés practicar de nuevo: teoría, ejercicios o las dos.',
  noSeArmoElNuevo: 'No pudimos armar el cuestionario nuevo',
  revisaTuConexion: 'Revisá tu conexión y probá de nuevo.',
} as const

/** EQB36.1b · Lo lee la docente donde iría la nota de un intento sin nada calificado. */
export const FALTA_CORREGIR = 'Falta corregir'
/** EQB37.1 · Nombre accesible del link de «Falta corregir»: a quién o a qué tarea lleva. */
export const faltaCorregirDe = (de: string) => `${FALTA_CORREGIR}: ir a las respuestas de ${de}`

/** LS496 · La ficha de un alumno dentro de un grupo (ventana). */
export const FICHA_DEL_ALUMNO_EN_EL_GRUPO = {
  entroConSuNombre: 'Entró con su nombre',
  actividad: 'Actividad de este alumno dentro del grupo.',
  precisionPorTema: 'Precisión por tema',
  sinRespuestas: 'Todavía no respondió preguntas en este grupo.',
  cuestionariosResueltos: (n: number) => `Cuestionarios resueltos (${n})`,
  sinResueltos: 'Todavía no resolvió ninguno.',
  cuestionario: 'Cuestionario',
  nota: 'Nota',
  aciertos: 'Aciertos',
  fecha: 'Fecha',
  intento: (n: number) => ` · intento ${n}`,
  errores: 'Errores que detectó MaestrIA',
} as const

/** LS503 · Textos de el motor del cuestionario (alumno y vista previa del docente), antes escritos en el componente. Misma redacción. */
export const MOTOR_DEL_CUESTIONARIO = {
  /** Borrador L63 · En la barra, cuando la devolución quedó debajo: baja hasta ella. */
  verLaExplicacion: 'Ver la explicación',
  /** Borrador L63 (ux, BAJA 1) · En la barra, tras errar una de opción múltiple: cuál marcó (su opción queda tapada). */
  marcaste: (letra: string) => `Marcaste la ${letra}.`,
  si: 'Si',
  no: 'No',
  cambiosNoGuardados: 'Los cambios de esta pregunta no fueron guardados. ¿Continuar?',
  cambiosSinGuardar: 'Cambios sin guardar',
  explicarConIa: 'Explicar con IA',
  /** BX4 · Con el botón de seguir deshabilitado en una respuesta escrita: qué falta. */
  escribiTuRespuesta: 'Escribí tu respuesta para seguir',
  /** EQD3.2 · Lo mismo en los demás tipos de pregunta. */
  elegiUnaOpcion: 'Elegí una opción para seguir',
  elegiAlMenosUna: 'Elegí al menos una opción para seguir',
  completaTodo: 'Completá todos los huecos para seguir',
  uniTodo: 'Uní todos los elementos para seguir',
  noEntendimosEseNumero: 'No entendimos ese número',
  revancha: 'Revancha',
  siguiente: 'Siguiente',
  volverAlEditor: 'Volver al editor',
  anterior: 'Anterior',
  respuestaIncorrecta: 'Respuesta incorrecta',
  reintentarCorreccion: 'Reintentar la corrección',
  noCuentaComoError: 'No cuenta como error en tu nota.',
  sinCalificar: 'Sin calificar',
  correcto: 'Correcto',
  explicacionEjemplo: 'Qué se le muestra al alumno después de responder.',
  explicacion: 'Explicación',
  editaOpciones: 'Editá el texto de cada opción abajo y tocá su letra para marcar cuál es la correcta.',
  preguntaEnunciado: 'Pregunta / Enunciado',
  salirSinGuardar: 'Salir sin guardar',
  guardar: 'Guardar',
  editarPregunta: 'Editar Pregunta',
  volverAlEditorTitulo: 'Volver al Editor',
  vistaPrevia: 'Modo Vista Previa (Docente) — Estás simulando la experiencia del alumno.',
} as const

/** LS503 · Textos de «Mis materias» y el armado de un cuestionario, antes escritos en el componente. Misma redacción. */
export const MIS_MATERIAS_ARMAR = {
  sinNivel: 'Sin nivel',
  sinAnio: 'Sin año',
  noEspecificado: 'No especificado',
  sinUnidades: 'Esta materia todavía no tiene unidades cargadas.',
  sinTemas: 'Sin temas.',
  temarioCompleto: 'Temario completo',
  metodologia: 'Metodología de enseñanza',
  unidades: 'Unidades',
  enfoque: 'Enfoque',
  complejidad: 'Complejidad',
  cambiarMateria: 'Cambiar materia',
  elegiLosTemas: 'Elegí los temas que va a cubrir.',
  /** Borrador L63 · Con las preguntas ya cargadas (repaso o Banco). */
  revisaLoCargado: 'Revisá que sea lo que querés mandar.',
  elegiUnaDeTusMaterias: 'Elegí una de tus materias para armar la tarea.',
  elegiUnaMateria: 'Elegí una materia',
  ayudaParaCrear: 'Ayuda para crear',
  misMaterias: 'Mis materias',
  teoriaYEjercicios: 'Teoría y ejercicios',
  ejercicios: 'Ejercicios',
  teoria: 'Teoría',
  tipoDePreguntasTodos: 'Tipo de preguntas (todos)',
  soloMisMaterias: 'Mostrar solo mis materias',
} as const

/** LS503 · Textos de la revisión de un cuestionario por el docente, antes escritos en el componente. Misma redacción. */
export const REVISION_DEL_CUESTIONARIO = {
  noSePudoGuardar: 'No se pudo guardar',
  terminarDeEditar: 'Terminar de editar esta pregunta',
  editarElTexto: 'Editar el texto de esta pregunta',
  listo: 'Listo',
  editar: 'Editar',
  verdadero: 'Verdadero',
  falso: 'Falso',
  soloIrreducible: ' (sólo la fracción irreducible)',
  enunciado: 'Enunciado',
  opcionesMarcaLaCorrecta: 'Opciones — marcá la correcta',
  respuestaCorrecta: 'Respuesta correcta',
  respuestaNumerica: 'Respuesta correcta (número o fracción: 3/4)',
  tolerancia: 'Tolerancia (opcional)',
  respuestasAceptadas: 'Respuestas aceptadas — una por línea',
  explicacion: 'Explicación',
  alumnos: (n: number) => contar(n, 'alumno', 'alumnos'),
  intentos: (n: number) => contar(n, 'intento', 'intentos'),
  /** EQC12.2 · Concuerda con cuántos alumnos. */
  yaLoRindieron: (n: number) => (n === 1 ? 'ya la rindió, con' : 'ya la rindieron, con'),
  enTotal: 'en total.',
  soloFraccionIrreducible: 'Sólo vale la fracción irreducible',
  acepta: 'Acepta:',
  correcta: 'Correcta:',
  salirSinGuardar: 'Salir sin guardar',
  seguirEditando: 'Seguir editando',
  siSalisAhora: 'Si salís ahora se pierden las ediciones y las preguntas rehechas que aceptaste.',
  tenesCambios: 'Tenés cambios sin guardar',
  guardarComoCopia: 'Guardar como copia',
  cancelar: 'Cancelar',
  /** EQC13.1 */
  /** EQE2.3 (G4) */
  seRecalculan: 'Cambiaste la respuesta correcta: al guardar se recalculan las notas de quienes ya la rindieron, y van a ver la nueva.',
  /** EQE2.3 · También cambió lo que se leía: lo que respondieron era sobre otra pregunta. */
  noSeRecalculan: (n: number) =>
    n === 1
      ? 'En una pregunta cambió más que cuál es la correcta (el enunciado, las opciones, el gráfico o el tipo): quienes ya la respondieron conservan su nota.'
      : `En ${n} preguntas cambió más que cuál es la correcta (el enunciado, las opciones, el gráfico o el tipo): quienes ya las respondieron conservan su nota.`,
  copiaDetalle: 'Guardar como copia conserva la versión anterior, y hace que los grupos pasen a usar la versión corregida de acá en adelante.',
  notasQuietas: 'Las notas ya puestas no se mueven.',
  /** EQC12.3 · La particular no tiene grupos. */
  copiaDetalleParticular: 'Guardar como copia conserva la versión anterior, y hace que tus alumnos pasen a ver la versión corregida de acá en adelante.',
  yaFueRendido: 'Esta tarea ya fue rendida',
  usarLaNueva: 'Usar la nueva',
  pedirOtra: 'Pedir otra',
  descartar: 'Descartar y quedarme con la actual',
  propuesta: 'Propuesta',
  actual: 'Actual',
  todaviaNoSeAplico: 'Todavía no se aplicó. Compará con la actual y decidí.',
  preguntaNueva: 'Pregunta nueva',
  regenerar: 'Rehacer',
  motivoEjemplo: 'Por ejemplo: el enunciado es ambiguo, o dos opciones son correctas.',
  regenerarDetalle: 'Si querés, contá qué no te convenció. Va al pedido para que la nueva no repita el problema — pero es opcional: podés rehacerla sin dar motivo.',
  regenerarEstaPregunta: 'Rehacer esta pregunta',
  quitar: 'Quitar',
  quitarEstaPregunta: 'Quitar esta pregunta de la tarea',
  pedirOtraPregunta: 'Pedir otra pregunta sobre el mismo tema',
  regenerada: 'rehecha',
  editada: 'editada',
  borrasteTodas: 'Borraste todas las preguntas. Volvé atrás para descartar, o guardá si es lo que querías.',
  guardar: 'Guardar',
  todoGuardado: 'Todo guardado',
  cambiosSinGuardar: 'Cambios sin guardar',
  volver: 'Volver',
} as const

/** LS503 · Textos de el selector de nivel, carrera, materia y temas, antes escritos en el componente. Misma redacción. */
export const ELEGIR_NIVEL_Y_MATERIA = {
  temas: (n: number) => contar(n, 'tema', 'temas'),
  de: 'de',
  empezarLaPractica: 'Empezar la práctica',
  generarElCuestionario: 'Generar el cuestionario',
  tiposDePregunta: 'Tipos de pregunta',
  dificultad: 'Dificultad',
  cantidadDePreguntas: 'Cantidad de preguntas:',
  tipoDeCuestionario: 'Tipo de cuestionario',
  parametros: 'Parámetros del cuestionario',
  configuracion: 'Configuración',
  anioEjemplo: 'Ej: 1er año, 3er año…',
  anioDeLaCarrera: 'Año de la carrera',
  carreraEjemplo: 'Ej: Ingeniería en Sistemas, Licenciatura en Enfermería…',
  nombreDeLaCarrera: 'Nombre de la carrera',
  datosDeLaCarrera: 'Datos de la carrera',
  nivelSuperiorTerciario: 'Nivel Superior / Terciario',
  configurarCuestionario: 'Configurar cuestionario',
  sinTemasDeLaMateria: 'No hay temas cargados para esta materia todavía.',
  seleccionaLosTemasDetalle: 'Elegí uno o más temas. Podés seleccionar ejes completos.',
  seleccionaLosTemas: 'Seleccioná los temas',
  sinMateriasDelNivel: 'No hay materias cargadas para este nivel todavía.',
  queMateriaDetalle: 'Seleccioná la materia para ver los ejes y temas.',
  queMateria: '¿Qué materia?',
  sinContenidosDelNivel: 'No hay contenidos cargados para este nivel todavía.',
  carreraNoEstaEnLaLista: 'Mi carrera no está en la lista — subir mi programa',
  queCarreraDetalle: 'Elegí tu carrera para ver las materias de su plan de estudios.',
  queCarrera: '¿Qué carrera cursás?',
  nivelSuperior: 'Nivel Superior',
  queNivelDetalle: 'Elegí en qué nivel estás.',
  queNivel: '¿Qué nivel querés trabajar?',
  volver: 'Volver',
} as const

/** Lo que ve la docente del curso: el comienzo del consentimiento, igual en sus dos versiones. */
const loQueVeTuDocente = (docente: string, curso: string) =>
  `Tu docente ${docente} (${curso}) va a ver tu nombre, cuántas prácticas hiciste, si practicaste esta semana, hace una o dos semanas o hace más, y en qué temas vas bien, regular o flojo. No ve tus respuestas, tus preguntas ni tus notas.`

/**
 * BZ2 · Los cursos del instituto (docs/decisiones/bz0-institucional-2.md). Vocabulario: «curso» (de un instituto), «link», «docente».
 * El texto del consentimiento dice EXACTAMENTE lo que ve la docente; si cambia, sube `CONSENTIMIENTO_CURSO_VERSION` (lib/cursos-institucion.ts).
 */
export const CURSOS_INSTITUTO = {
  /** Borrador L54 (C662) · Para quien era de un curso que se cerró: en el link y en su materia. */
  cerrado: {
    titulo: 'Este curso se cerró',
    detalle: 'Tu docente ya no ve tu avance. Tus resultados siguen siendo tuyos.',
    /** Borrador L59 (O2): la casilla que queda para quien sumaba en los totales al cierre. */
    totales: {
      casilla: 'Seguir sumando en los totales de la coordinación',
      suma: 'Son números de todos los cursos juntos: la coordinación no ve tu nombre ni tus respuestas.',
      noSuma: 'Tu práctica ya no suma en esos totales.',
    },
  },
  /** La pantalla de la docente: /teacher/institucion/cursos. */
  docente: {
    titulo: 'Cursos del instituto',
    /** BZ5: «Docente en {instituto}» bajo el título. */
    instituto: (nombre: string) => `Docente en ${nombre}`,
    /** El renglón de «Mi cuenta» que lleva a la pantalla. */
    /** Borrador (L48), J4: el aviso en «Hoy» de que los cursos van a contar en el plan. */
    finDelPiloto: {
      titulo: 'Tus cursos del instituto van a contar en tu plan',
      // Borrador L51 · C620.
      detalle: (ultimo: string, desde: string) => `Son gratis hasta el ${ultimo}. Desde el ${desde}, los alumnos de esos cursos cuentan en tu plan, y también las tareas que generes para ellos.`,
      verPlanes: 'Ver planes',
    },
    enCuenta: { titulo: 'Cursos del instituto', detalle: 'Armá un curso con link para tus alumnos y mirá a quienes comparten su avance.' },
    /** BZ5: el acceso discreto desde «Hoy» del docente. */
    enHoy: {
      titulo: 'Cursos del instituto',
      detalle: 'Tus cursos, sus links y el avance de quienes lo comparten.',
      /** CR2: la sugerencia de temas de un curso venció hace poco. */
      vencida: (curso: string) => `La sugerencia de temas a ${curso} venció.`,
      vencidas: (n: number) => `Venció la sugerencia de temas de ${contar(n, 'curso', 'cursos')}.`,
      /** Borrador (L21): el link de un curso está por vencer o venció hace poco. */
      linkPorVencer: (curso: string, fecha: string) => `El link de ${curso} vence el ${fecha}.`,
      linkVencido: (curso: string) => `El link de ${curso} venció.`,
      linksPorVencer: (n: number) => `Revisá los links de ${contar(n, 'curso', 'cursos')}: vencieron o están por vencer.`,
      /** Borrador (L46), C579: «Esta semana» de quien solo tiene cursos del instituto. */
      avanceEnSeguimiento: 'El avance de tus cursos del instituto está en su seguimiento.',
      /** Borrador (L46), C579. */
      verSeguimiento: 'Ver seguimiento',
    },
    /** CR2: el estado de la sugerencia de temas en la lista de cursos. */
    sugerencia: {
      vigente: (fecha: string) => `Sugeriste temas hasta el ${fecha}.`,
      vencida: (fecha: string) => `Tu sugerencia de temas venció el ${fecha}.`,
      deNuevo: 'Sugerir de nuevo',
      deNuevoDe: (curso: string) => `Sugerir de nuevo temas a ${curso}`,
    },
    /** Aprobado por el consejo (L55), C669. */
    detalle: 'Armá un curso sobre un programa de tu instituto y pasales el link a tus alumnos. Para sumarse entran con una cuenta de Google, y ellos deciden si comparten su avance con vos.',
    nota: 'Acá no ves quién se sumó: solo ves a quienes eligieron compartir con vos, y eso va a estar en el seguimiento.',
    sinProgramas: 'Todavía no hay programas de nivel Superior publicados para tu instituto. Cuando haya, vas a poder armar un curso.',
    vacio: { titulo: 'Todavía no armaste ningún curso', detalle: 'Elegí un programa y poné un nombre para crear el primero.' },
    /** Borrador (L37), C510: la lista plegada de los cursos cerrados. */
    cerrados: {
      titulo: (n: number) => `Cerrados (${n})`,
      sinAbiertos: { titulo: 'No tenés cursos abiertos', detalle: 'Elegí un programa y poné un nombre para crear uno nuevo.' },
      cerrado: (fecha: string, motivo?: string) => (motivo ? `Cerrado el ${fecha}: ${motivo}.` : `Cerrado el ${fecha}.`),
      motivos: { archivo: 'se archivó el programa', vos: 'lo cerraste vos' },
    },
    crear: {
      titulo: 'Crear un curso',
      nombre: 'Nombre del curso',
      nombreAyuda: 'Por ejemplo: «Análisis I, comisión B». Lo ven tus alumnos al sumarse.',
      programa: 'Programa',
      elegirPrograma: 'Elegí un programa',
      boton: 'Crear curso',
      creando: 'Creando…',
      errorNombre: 'Escribí un nombre para el curso.',
      errorPrograma: 'Elegí un programa.',
      tope: (n: number) => `Llegaste al máximo de ${contar(n, 'curso abierto', 'cursos abiertos')}. Cerrá alguno para armar otro.`,
      error: 'No pudimos crear el curso. Probá de nuevo.',
      listo: (nombre: string) => `Curso «${nombre}» creado. Copiá el link ahora.`,
    },
    link: {
      vigente: (vence: string) => `El link sirve hasta el ${vence}.`,
      /** Borrador (L21): faltan 5 días o menos. */
      porVencer: (vence: string) => `El link vence el ${vence}. Armá uno nuevo y volvé a pasarlo.`,
      vencido: 'El link ya no sirve. Armá uno nuevo para que tus alumnos puedan sumarse.',
      copiar: 'Copiar link',
      copiado: 'Link copiado',
      nuevo: 'Nuevo link',
      /** Borrador (L28), C453: antes de matar un link vigente. */
      confirmar: { titulo: (curso: string) => (curso ? `¿Armar un link nuevo para «${curso}»?` : '¿Armar un link nuevo?'), detalle: 'El que ya pasaste deja de servir. No saca a nadie que ya se sumó.', si: 'Sí, armar uno nuevo', no: 'Cancelar' },
      generando: 'Armando el link…',
      listo: 'Este es el link del curso. Copialo ahora: después no lo podés volver a ver, pero podés armar uno nuevo.',
      etiqueta: 'Link del curso',
      aviso: 'Un link nuevo deja de servir al anterior. No saca a nadie que ya se sumó.',
      error: 'No pudimos armar el link. Probá de nuevo.',
    },
    cerrar: {
      boton: 'Cerrar curso',
      titulo: (nombre: string) => `¿Cerrar el curso «${nombre}»?`,
      detalle: 'El link deja de servir y todos tus alumnos salen del curso: dejás de ver su avance. Sus resultados siguen siendo suyos. Un curso cerrado no se vuelve a abrir.',
      /** Borrador L59 (K8): se suma al detalle solo si la coordinación ve totales de los cursos con link. */
      sigueContando: 'La coordinación lo sigue contando en sus totales, marcado como cerrado.',
      /** Borrador L59 (K12): Aula, cuando el total entra pero un curso no. */
      cortoPorCurso: (porCurso: number) => `Tu plan alcanza para ${contar(porCurso, 'alumno', 'alumnos')} por curso.`,
      /** Borrador L59 (K12). */
      fueraDelCupo: (n: number) => (n === 1 ? '1 alumno queda fuera del cupo.' : `${n} alumnos quedan fuera del cupo.`),
      /** Borrador L59 (K12): solo en el gratis, donde pasarse del cupo vence el plan y frena el envío. */
      sinTareas: 'Hasta que amplíes el plan no vas a poder mandar tareas nuevas.',
      /** Borrador L59 (O3): en un plan pago pasado de cupo, a los que quedan afuera no les llegan tareas nuevas. */
      sinTareasParaLosDeAfuera: (n: number) =>
        n === 1
          ? 'Ese alumno no va a recibir tareas nuevas hasta que amplíes el plan. Lo que ya tiene lo sigue viendo.'
          : `Esos ${n} alumnos no van a recibir tareas nuevas hasta que amplíes el plan. Lo que ya tienen lo siguen viendo.`,
      /** Borrador L59 (K12): en lugar de `sinTareas` si le quedan otros cursos del instituto abiertos (a esos sí les puede mandar). */
      sinTareasFueraDelInstituto: 'Hasta que amplíes el plan no vas a poder mandar tareas nuevas fuera de los cursos del instituto.',
      confirmar: 'Sí, cerrar el curso',
      cancelar: 'Cancelar',
      cerrando: 'Cerrando…',
      listo: (nombre: string) => `Listo: cerraste el curso «${nombre}».`,
      error: 'No pudimos cerrar el curso. Probá de nuevo.',
      /** Borrador L53: varias materias en una frase. */
      materias: (nombres: string[]) => nombres.join(' y '),
      /** Borrador (L48), J5: lo que cambia en el plan al cerrar. */
      /** Borrador L51 · C614. */
      pasanAlPlan: (n: number, materia: string) =>
        n === 1 ? `1 alumno sigue en el grupo de tareas de ${materia} y pasa a contar en tu plan.` : `${n} alumnos siguen en el grupo de tareas de ${materia} y pasan a contar en tu plan.`,
      cortoPorCupo: (cupo: number, total: number) => `Tu plan alcanza para ${contar(cupo, 'alumno', 'alumnos')}: con estos serían ${total}.`,
      cortoEnElGratis: (particulares: number, porCurso: number) => `Tu plan alcanza para ${contar(particulares, 'alumno particular', 'alumnos particulares')} y un curso de hasta ${porCurso}: con estos no alcanza.`,
      /** Borrador L63 (ux74): con alguien afuera, el cupo y quién queda afuera en una frase. */
      cortoEnElGratisConAfuera: (particulares: number, porCurso: number, fuera: number) =>
        `Tu plan alcanza para ${contar(particulares, 'alumno particular', 'alumnos particulares')} y un curso de hasta ${porCurso}, así que ${contar(fuera, 'queda afuera', 'quedan afuera')}.`,
      verPlanes: 'Ver planes',
    },
    quitar: {
      /** El nombre accesible del botón: empieza por lo que dice el botón. */
      boton: (nombre: string) => `Quitar a ${nombre}`,
      corto: 'Quitar',
      titulo: (nombre: string) => `¿Quitar a ${nombre} del curso?`,
      detalle: 'Deja de aparecer en tu seguimiento. Sus resultados siguen siendo suyos. Con el mismo link puede volver a sumarse; un link nuevo lo evita.',
      nuevoLink: 'Quitar y armar un link nuevo',
      soloQuitar: 'Solo quitar',
      cancelar: 'Cancelar',
      error: 'No pudimos quitar al alumno. Probá de nuevo.',
    },
  },
  /** La pantalla del alumno: /i/<slug>/c/<token>. */
  sumarse: {
    titulo: 'Sumarte a un curso',
    invitado: 'Guardá tu progreso con Google para sumarte',
    /** Borrador (L28), C451: el título sin cuenta nombra el curso y la materia, no a la docente. */
    invitadoTitulo: (curso: string, materia?: string) => `Sumate al curso «${curso}»${materia ? ` de ${materia}` : ''}`,
    /** Borrador (L28), C451 */
    invitadoDetalle: 'Entrá con Google para sumarte. Tu docente ve tu avance solo si después vos querés.',
    /** Borrador L66 · Solo si este navegador ya practicó sin cuenta. «Puede»: con otro nombre se pregunta antes (C203). */
    practicaDeInvitado: 'Al sumarte, lo que practicaste en este navegador puede pasar a tu cuenta. Si tu nombre en Google es otro, primero te preguntamos.',
    entrar: 'Entrar con Google',
    sumarte: (curso: string, docente: string) => `Sumarte a ${curso} con ${docente}`,
    detalle: 'Al sumarte no compartís nada: vas a poder elegir después, desde tu materia, si tu docente ve tu avance. Podés salir del curso cuando quieras.',
    boton: 'Sumarme',
    sumando: 'Sumándote…',
    dejarElAnterior: (anterior: string) => `Vas a dejar el curso ${anterior}.`,
    yaEstas: 'Ya estás en este curso.',
    /** BZ5 (P1-4): el link que no sirve (vencido, renovado, de un curso cerrado o mal copiado): no dice cuál. */
    linkNoSirve: { titulo: 'Este link no sirve', detalle: 'Puede haber vencido, haberse renovado o estar mal copiado. Pedile a tu docente un link nuevo.', irAlInicio: 'Ir al inicio' },
    irAMiMateria: 'Ir a mi materia',
    /** L55 (C668, aprobado por el consejo): mientras se prepara la cuenta de quien ya estaba en el curso. */
    abriendoTuMateria: 'Abriendo tu materia…',
    /** Borrador (L19) */
    verTusCursos: 'Ver tus cursos',
    esTuCurso: 'Este es tu propio curso: no te podés sumar como alumno.',
    lleno: 'Este curso ya no tiene lugar. Avisale a tu docente.',
    error: 'No pudimos sumarte. Probá de nuevo.',
  },
  /** La casilla del curso en la materia: lo que ve la docente, palabra por palabra. */
  consentimiento: {
    titulo: (curso: string) => `Compartir con tu docente: ${curso}`,
    texto: (docente: string, curso: string) => `${loQueVeTuDocente(docente, curso)} La coordinación del instituto no ve nada.`,
    /** Borrador (E11): texto de privacidad, lo aprueba Mauro. Cuando la docente del curso además coordina el instituto. */
    textoSiCoordina: (docente: string, curso: string) => `${loQueVeTuDocente(docente, curso)} Tu docente además coordina el instituto: fuera de tu docente, nadie del instituto ve esto.`,
    /** Aprobado I2 (29/12): en lugar de `texto`, solo con MAESTRIA_COORDINACION_TOTALES_LINK=1. */
    textoConTotales: (docente: string, curso: string) => `${loQueVeTuDocente(docente, curso)} La coordinación del instituto ve solo totales de los cursos con link, sin nombres ni mails de alumnos.`,
    casilla: 'Compartir mi avance con mi docente',
    /** Aprobado I2 (29/12): el texto cambió entre que lo leyó y que marcó la casilla (409). No se guardó nada. */
    textoCambio: 'El texto de arriba cambió mientras tenías la página abierta, así que no guardamos nada. Leelo de nuevo y, si estás de acuerdo, marcá la casilla.',
    estaCompartiendo: 'Estás compartiendo tu avance con tu docente.',
    noEstaCompartiendo: 'No estás compartiendo nada: tu docente no ve que estás en el curso.',
    dejar: 'Dejar de compartir',
    salir: 'Salir del curso',
    salirTitulo: (curso: string) => `¿Salir del curso «${curso}»?`,
    salirDetalle: 'Tu docente deja de ver tu avance. Tus resultados siguen siendo tuyos y podés volver a sumarte con el link.',
    salirConfirmar: 'Sí, salir del curso',
    cancelar: 'Cancelar',
    guardando: 'Guardando…',
    avisoSi: 'Listo: tu docente ve lo que dice arriba.',
    /** CH8a: con la fila a la vista, lo que ve es eso que tenés encima. */
    avisoSiConFila: 'Listo: tu docente ve esto, con tu nombre.',
    avisoNo: 'Listo: dejaste de compartir. Tu docente ya no ve tu avance.',
    salirTituloCorto: 'Saliste del curso',
    avisoSalio: 'Saliste del curso. Tus resultados siguen en tu materia, y podés volver a sumarte con el link.',
    volverAMisMaterias: 'Volver a mis materias',
    /** BZ5: la alumna recién sumada que todavía no decidió. */
    recienSumada: { titulo: (curso: string) => `Te sumaste a «${curso}».`, detalle: 'Todavía no compartís nada.', ancla: 'Ver la casilla', irAlDiagnostico: 'Ir al diagnóstico' },
    sinDocente: 'Este curso ya no tiene docente: no se comparte nada con nadie. Podés salir cuando quieras.',
    /**
     * CG5 · «Así te ve tu docente»: la MISMA fila que ve la docente en su seguimiento (misma función), también antes de compartir (C38).
     * No toca `texto` de arriba (subiría `CONSENTIMIENTO_CURSO_VERSION`). Nunca se vende como anónimo: la docente te ve con tu nombre.
     */
    comoTeVe: {
      titulo: 'Así te ve tu docente',
      abrir: 'Ver cómo te ve tu docente',
      siComparte: 'Esto es lo que tu docente ve de vos ahora, con tu nombre.',
      noComparte: 'Si marcás la casilla, tu docente va a ver esto. Ahora no ve nada.',
      nota: 'Es lo mismo que ve en su seguimiento: no ve tus respuestas, tus preguntas ni tus notas, ni la fecha exacta de tu última práctica.',
      filaEtiqueta: 'Tu fila en el seguimiento de tu docente',
    },
    error: 'No se pudo guardar el cambio. Probá de nuevo.',
  },
  /**
   * CI3 · La sugerencia de la docente en la materia de la alumna. La ven todas las del curso, compartan o no, y no dice cuántas la ven ni
   * quién la practicó. No toca `consentimiento.texto` (subiría `CONSENTIMIENTO_CURSO_VERSION`).
   */
  sugerencia: {
    etiqueta: 'Sugerencia de tu docente',
    titulo: (docente: string, temas: readonly string[]) => `${docente} sugiere practicar: ${temas.join(' · ')}.`,
    practicar: 'Practicar estos temas',
    nota: 'Tu docente solo ve lo que compartís con la casilla de abajo.',
    sinPracticas: 'Ahora no podés pedir otra práctica.',
  },
} as const

/**
 * BZ3 · El seguimiento real de un curso del instituto (docs/decisiones/bz0-institucional-2.md). Solo se ve a quienes eligieron compartir:
 * nunca «entraron», «no comparten» ni el total de inscriptos. La actividad va en tramos, nunca la fecha.
 */
export const SEGUIMIENTO_CURSO = {
  titulo: 'Seguimiento de tus cursos',
  detalle: 'Acá ves a quienes eligieron compartir su avance con vos, y solo lo que aceptaron compartir.',
  selectorEtiqueta: 'Tus cursos',
  verSeguimiento: 'Ver seguimiento',
  verSeguimientoDe: (curso: string) => `Ver seguimiento de ${curso}`,
  comparten: (n: number) => (n === 1 ? '1 comparte' : `${n} comparten`),
  sinNadie: 'Todavía nadie comparte su avance con vos en este curso.',
  sinNadieDetalle: 'Cuando alguien elija compartir, aparece acá.',
  /** Aprobado por el consejo (L55), C673b. */
  sinCursosAbiertos: { titulo: 'No tenés cursos abiertos', detalle: 'Armá uno para ver quiénes comparten su avance con vos.', enlace: 'Ir a tus cursos' },
  sinPracticas: 'Todavía no practicó',
  /** Borrador (L13.4): con 0 prácticas y temas con nivel. */
  soloOtras: 'Estos temas salen de su diagnóstico o de un simulacro.',
  /** Borrador (L13.4): con menos alumnos que comparten que el mínimo, en lugar de «Temas para reforzar». */
  reforzarConPocos: (minimo: number, puedeArmar: boolean) => `Cuando compartan ${minimo} o más, acá aparecen los temas para reforzar${puedeArmar ? ' y podés armar una tarea con ellos' : ''}.`,
  /** Borrador (L13.2): para que Mauro lo apruebe. De «Temas para reforzar» o de la sugerencia vigente a Armar. */
  armar: {
    boton: 'Armar una tarea con estos temas',
    botonDe: (curso: string) => `Armar una tarea con estos temas: ${curso}`,
    botonSugeridos: 'Armar una tarea con los temas sugeridos',
    botonSugeridosDe: (curso: string) => `Armar una tarea con los temas sugeridos: ${curso}`,
    notaSugerencia: 'La tarea empieza con los temas que sugeriste.',
    /** Borrador (L28), C447. */
    notaNoLlega: 'No les llega sola a los alumnos del curso.',
  },
  sinCursosVisibles: { titulo: 'Ninguno de tus cursos se puede ver ahora', detalle: 'Puede ser que el programa ya no esté asignado a tu instituto o que se haya despublicado. Revisá tus cursos o armá uno nuevo.', enlace: 'Ir a tus cursos' },
  noEsAnonimo: 'Ves el nombre de cada persona: es lo que cada una aceptó compartir con vos. La coordinación del instituto no ve nada de esto.',
  /** Borrador (E11): texto de privacidad, lo aprueba Mauro. Cuando quien mira es la coordinación, que además es la docente del curso. */
  noEsAnonimoSiCoordina: 'Ves el nombre de cada persona: es lo que cada una aceptó compartir con vos como su docente. Fuera de vos, nadie del instituto ve esto.',
  /** Aprobado I2 (29/12): en lugar de `noEsAnonimo`, solo con MAESTRIA_COORDINACION_TOTALES_LINK=1. */
  noEsAnonimoConTotales: 'Ves el nombre de cada persona: es lo que cada una aceptó compartir con vos. La coordinación del instituto ve solo totales de los cursos con link, sin nombres ni mails de alumnos.',
  tablaEtiqueta: (curso: string) => `Alumnos de ${curso} que comparten su avance`,
  columnas: { alumno: 'Alumno', practicas: 'Prácticas', actividad: 'Actividad', temas: 'Temas', acciones: 'Acciones' },
  sinNombre: 'Alumno sin nombre',
  practicas: (n: number) => `${n} ${n === 1 ? 'práctica' : 'prácticas'}`,
  practicasYTramo: (n: number, tramo: string) => `${n} ${n === 1 ? 'práctica' : 'prácticas'} · ${tramo}`,
  tramos: { esta_semana: 'Esta semana', '1_2_semanas': 'Hace 1–2 semanas', mas_de_2: 'Más de 2 semanas', sin_actividad: 'Sin actividad' },
  bien: (n: number) => `${n} bien`,
  regular: (n: number) => `${n} regular`,
  flojos: (n: number) => (n === 1 ? '1 flojo' : `${n} flojos`),
  /** Aprobado por el consejo (L55), C671: debajo de los chips. */
  temasSinDatos: (n: number) => `${n} sin datos`,
  /** Aprobado por el consejo (L55), ux57: vale también con muchas respuestas mal. */
  pocasRespuestas: '«Bien» aparece recién cuando hay varias respuestas correctas en un tema.',
  /** Aprobado por el consejo (L55), C672: la actividad de quien hizo algo y ninguna práctica; «Solo…» solo si es lo único que hizo. */
  soloHizo: { diagnostico: 'Solo diagnóstico', simulacro: 'Solo simulacro', otro: 'Sin prácticas todavía' },
  verTemas: 'Ver temas',
  ocultarTemas: 'Ocultar temas',
  sinTemas: 'Todavía no hay temas con datos.',
  /** CG4: el resumen de UNA unidad de UN alumno («1 flojo · 2 regular»); solo cuenta lo que ya se ve de esa persona. */
  resumenDeUnidad: (flojos: number, regular: number, bien: number) =>
    [flojos > 0 && (flojos === 1 ? '1 flojo' : `${flojos} flojos`), regular > 0 && `${regular} regular`, bien > 0 && `${bien} bien`].filter(Boolean).join(' · '),
  nivel: { bien: 'Bien', regular: 'Regular', flojo: 'Flojo' },
  reforzarTitulo: 'Temas para reforzar en el curso',
  reforzarDetalle: 'Temas donde menos de la mitad de quienes ya respondieron va bien.',
  /** CJ3 · «El curso por unidad»: solo con lo que la docente ya ve con nombre; con menos de 5 que la practicaron, sin números. */
  porUnidad: {
    titulo: 'El curso por unidad',
    detalle: 'Con lo que ya ves de quienes comparten, unidad por unidad.',
    linea: (titulo: string, practicaron: number, conFlojo: number) =>
      `${titulo.replace(/^(Unidad \d+): /, '$1 · ')}: la practicaron ${practicaron}; ${conFlojo === 0 ? 'ninguno con tema flojo' : `${conFlojo} con algún tema flojo`}`,
    conPocos: (titulos: readonly string[]) => `Con menos de 5 que la practicaron: ${titulos.map((t) => t.replace(/^(Unidad \d+): /, '$1 · ')).join('; ')}`,
  },
  /** CM2 · «Ordenar por»: reordena lo que la docente ya ve; sin orden por prácticas ni puestos. */
  orden: {
    etiqueta: 'Ordenar por',
    opciones: { nombre: 'Nombre', flojos: 'Más temas flojos primero', actividad: 'Menos actividad primero' },
  },
  /** CN2 · «Buscar por nombre»: con más de 8 que comparten; solo achica la lista, los conteos del curso no cambian. */
  buscar: {
    etiqueta: 'Buscar por nombre',
    ayuda: 'Parte del nombre; sin importar mayúsculas ni tildes.',
    mostrando: (n: number, total: number) => `Mostrando ${n} de ${total}`,
    ninguno: (texto: string) => `Nadie del curso coincide con «${texto}».`,
    borrar: 'Borrar la búsqueda',
  },
  quitado: (nombre: string) => `Quitaste a ${nombre} del curso.`,
  linkNuevo: { titulo: 'Link nuevo del curso', detalle: 'Copialo ahora: después no lo podés volver a ver.', etiqueta: 'Link del curso', vence: (v: string) => `Sirve hasta el ${v}.`, copiar: 'Copiar link', copiado: 'Link copiado' },
  /** BZ5: el nombre de la lista de alumnos en tarjetas (celular). */
  listaEtiqueta: (curso: string) => `Alumnos de ${curso} que comparten su avance`,
  /** CI3 · «Sugerir temas para practicar»: de la docente al curso, hasta 3 temas, vence a los 7 días. */
  sugerir: {
    titulo: 'Sugerir temas para practicar',
    detalle: 'Elegí hasta 3 temas del programa. Cada alumno los ve en su materia.',
    gruposEtiqueta: 'Temas del programa',
    contador: (n: number, max: number) => `Elegiste ${n} de ${max}`,
    precargado: 'Marcamos los temas para reforzar del curso. Podés cambiarlos.',
    sugerir: 'Sugerir al curso',
    guardando: 'Guardando…',
    cancelar: 'Cancelar',
    cambiar: 'Cambiar',
    quitar: 'Quitar sugerencia',
    sugeriste: (temas: readonly string[], hasta: string) => `Sugeriste: ${temas.join(' · ')} (hasta el ${hasta})`,
    privacidad: 'Lo ven todos los del curso en su materia, compartan o no. No vas a saber quién lo practicó: solo ves lo que ya te comparten.',
    guardada: 'Listo: el curso ya ve tu sugerencia.',
    quitada: 'Quitaste la sugerencia.',
    deshacer: 'Deshacer',
    deshacerNota: 'Se sugieren de nuevo los mismos temas y los 7 días cuentan desde ahora.',
    deshecha: 'Volvió la sugerencia. El curso la ve de nuevo.',
    errorAlDeshacer: 'No pudimos volver a sugerirlo. Probá de nuevo.',
    sinTemas: 'El programa de este curso no tiene temas para sugerir.',
    error: 'No pudimos guardar la sugerencia. Probá de nuevo.',
    errorAlQuitar: 'No pudimos quitar la sugerencia. Probá de nuevo.',
    /** CO2 · La última sugerencia ya venció: se ofrece repetirla o elegir otros temas. */
    vencio: (temas: readonly string[], fecha: string) => `Tu última sugerencia (${temas.join(' · ')}) venció el ${fecha}.`,
    sugerirDeNuevo: 'Sugerir de nuevo',
    elegirOtros: 'Elegir otros temas',
    /** CO6b · La anterior venció y ya no quedan esos temas en el programa. */
    vencioSinTemas: 'Tu sugerencia anterior venció y ya no quedan esos temas en el programa.',
  },
} as const

/** Borrador (L15) · Los saltos de «Corregir respuestas» cuando hay largas y cortas. */
export const ANCLAS_DE_CORRECCIONES = {
  irA: 'Ir a',
  tituloDeLargas: 'Respuestas largas',
  largas: (n: number) => contar(n, 'larga', 'largas'),
  cortas: (n: number) => contar(n, 'corta', 'cortas'),
} as const

/** CE5 · La revisión de correcciones, filtrada por un alumno y una tarea (desde su ficha o la planilla de la tarea). */
export const REVISION_DEL_ALUMNO = {
  titulo: (alumno: string, tarea: string) => `Respuestas de ${alumno} en «${tarea}»`,
  verTodas: 'Ver las de todos',
  /** Borrador (L15) · Filtrada solo por alumno: todo lo pendiente, en todas sus tareas. */
  tituloDelAlumno: (alumno: string) => `Lo que falta corregir de ${alumno}`,
  verTodo: 'Ver todo',
  todoCorregido: (alumno: string) => `Ya está todo corregido de ${alumno}`,
  /** Borrador (L17) · El título cuando se corrige lo último sin recargar. */
  yaCorregisteTodo: (alumno: string) => `Ya corregiste todo lo de ${alumno}`,
  /** Borrador (L17) · Con el filtro por alumno, y junto al aviso final. */
  volverALaFicha: (alumno: string) => `Volver a la ficha de ${alumno}`,
  queCargamos: 'las respuestas de ese alumno',
  alumnoSinResultado: 'No encontramos a ese alumno entre los tuyos.',
  vacio: (alumno: string) => `No hay respuestas para mirar de ${alumno} en esta tarea: lo que respondió quedó bien o se corrige solo.`,
  sinResultado: 'No encontramos esa tarea entre las tuyas, o ese alumno todavía no la entregó.',
  /** CH8b · Enlace bajo el filtro que baja a «Lo que erró». */
  irALoQueError: (n: number) => `Ir a lo que erró (${n})`,
  /** CE7a · Las preguntas cerradas que erró en esa tarea (solo lectura). */
  erradas: {
    titulo: 'Lo que erró en esta tarea',
    detalle: 'Las preguntas de opción múltiple, verdadero o falso y numéricas que respondió mal. Se corrigen solas: acá solo las mirás.',
    cuenta: (n: number) => contar(n, 'pregunta errada', 'preguntas erradas'),
    marco: 'Lo que marcó',
    sinRespuesta: 'No respondió',
    /** CH3 · Falta el dato guardado, no la respuesta del alumno. */
    sinDato: 'No quedó guardado lo que marcó',
    /** CH8b · La correcta que no se pudo reconstruir, y de quién es la falta. */
    correctaNoDisponible: 'No disponible',
    sinDatoNota: 'Este intento se guardó sin esa respuesta. No es algo que hizo el alumno.',
    correcta: 'La correcta',
    tema: (t: string) => `Tema: ${t}`,
    /** CO3 · Abre Armar con estas preguntas y el alumno elegido; no se genera ni se manda nada. */
    armarRepaso: (n: number) => (n === 1 ? 'Armarle un repaso con esta (1)' : `Armarle un repaso con estas (${n})`),
    armarRepasoAyuda: (nombre: string | null) => `Se abre Armar con estas preguntas y con ${nombre?.trim() || 'el alumno'} elegido. Podés sumar o sacar antes de mandar.`,
    /** Borrador (L17) · La misma pregunta errada en varios intentos va en una sola tarjeta, con la respuesta más nueva. */
    veces: (n: number) => `La erró ${contar(n, 'vez', 'veces')}`,
    marcoLaUltima: 'La última vez que la erró marcó',
    /** Borrador (L17) · El botón cuenta menos que las tarjetas: alguna ya no coincide con el cuestionario. */
    seAbreCon: (n: number, total: number) => `Se abre con ${n} de las ${total}: las que ya no están en la tarea no entran.`,
  },
} as const

/**
 * Borrador (CY2): para que Mauro lo apruebe.
 * Lo que el admin mira del piloto: el pozo de invitados en «Costo de IA» y los cursos de cada docente en la ficha del instituto.
 */
export const ADMIN_EL_PILOTO = {
  invitados: {
    etiqueta: 'Invitados (24 h)',
    /** `pct` ya viene redondeado; `pozo` ya viene formateado en dólares. */
    pista: (pct: number, pozo: string) => `${pct} % de ${pozo}`,
    alcanzado: (variable: string) =>
      `Se alcanzó el pozo de invitados: los invitados reciben 429 hasta que se libere la ventana de 24 h. Los demás usuarios siguen igual. Para subirlo, cambiá ${variable}.`,
  },
  cursos: {
    resumen: (abiertos: number, seSumaron: number, comparten: number) =>
      `${contar(abiertos, 'curso abierto', 'cursos abiertos')} · ${contar(seSumaron, 'alumno se sumó', 'alumnos se sumaron')} · ${contar(comparten, 'comparte su avance', 'comparten su avance')}`,
    sinLinkVigente: 'Ningún curso tiene el link vigente: venció o lo revocó.',
    sinCursos: 'Todavía no armó ningún curso.',
  },
} as const

/**
 * COM2g (textos aprobados por Mauro el 22/12, E12). La sección «Banco de preguntas» de `/admin/programas/[clave]`: solo la ve el admin,
 * y solo con un programa de un instituto, la migración 080 y `MAESTRIA_BANCO_DEL_PROGRAMA=1`. Voseo.
 * El botón «Armar banco» existe solo con `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`. Ningún precio vive acá: los montos llegan ya calculados.
 */
export const BANCO_DEL_PROGRAMA = {
  titulo: 'Banco de preguntas',
  detalle: 'Preguntas ya verificadas que se muestran a las alumnas sin usar IA.',
  sinTope: 'El armado desde acá está apagado: falta la variable MAESTRIA_BANCO_TOPE_USD_POR_LOTE (el tope de gasto por lote). Podés ver el stock y retirar preguntas.',
  unidad: (numero: number, nombre: string) => `Unidad ${numero} · ${nombre}`,
  stock: (activas: number, retiradas: number) => `${contar(activas, 'activa', 'activas')} · ${contar(retiradas, 'retirada', 'retiradas')}`,
  /** La meta a la vista: «Tiene 24 de 30 preguntas. Faltan 6.» */
  faltan: (tiene: number, meta: number, faltan: number) => `Tiene ${tiene} de ${contar(meta, 'pregunta', 'preguntas')}. ${faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}.`,
  completa: 'La unidad está completa.',
  sinTemas: 'Esta unidad no tiene temas.',
  sinTemaTitulo: 'Sin tema en el temario',
  sinTemaDetalle: 'Preguntas de un tema que se renombró o se quitó del temario. No se sirven, pero siguen guardadas.',
  armar: 'Armar banco',
  armarUnidad: (numero: number) => `Armar banco de la unidad ${numero}`,
  dialogo: {
    titulo: (numero: number, nombre: string) => `¿Armar el banco de la unidad ${numero} · ${nombre}?`,
    detalle: (pedidas: number) => `${pedidas === 1 ? 'Se pide 1 pregunta nueva' : `Se piden ${pedidas} preguntas nuevas`} para completar la unidad. Esto llama a la IA y gasta. No se gasta nada hasta que confirmes.`,
    estimadoMediana: (monto: string) => `Estimado, caso típico: ${monto}`,
    estimadoP90: (monto: string) => `Estimado, caso caro: ${monto}`,
    // Borrador (L12): para que Mauro lo apruebe.
    sinMedir: 'Todavía no hay lotes medidos con el modelo actual: el estimado es aproximado y puede quedar corto.',
    tope: (monto: string) => `Tope de este lote: ${monto}. Cuando se llegue a ese monto, se frena: las preguntas que ya se generaron quedan guardadas.`,
    // Borrador (L9): para que Mauro lo apruebe. Solo si no se pudo leer lo gastado.
    topeDiario: (monto: string) => `Tope de IA de todo el proyecto en 24 horas: ${monto}.`,
    // Borrador (L12): para que Mauro lo apruebe.
    pozo: (gastado: string, diario: string, queda: string) => `IA de todo el proyecto en las últimas 24 horas: ya se gastaron ${gastado} de ${diario}. Quedan ${queda}.`,
    // Borrador (L9): para que Mauro lo apruebe.
    quedaria: (monto: string) => `Si este lote llega a su tope, quedan ${monto} para el resto de las 24 horas.`,
    confirmar: 'Confirmar y armar',
    cancelar: 'Cancelar',
    armando: 'Armando…',
  },
  resultado: {
    terminado: (nuevas: number, gastado: string) => `Lote terminado: ${contar(nuevas, 'pregunta nueva', 'preguntas nuevas')}. Gastado: ${gastado}.`,
    cortado: (nuevas: number, gastado: string, faltan: number) =>
      `El lote se cortó: ${contar(nuevas, 'pregunta nueva', 'preguntas nuevas')}. Gastado: ${gastado}. ${faltan === 1 ? 'Falta 1 pregunta' : `Faltan ${faltan} preguntas`}: podés volver a armar la unidad.`,
    fallido: 'El lote falló. Lo que ya entró quedó guardado; revisá el stock antes de volver a armar.',
    // Borrador (L13.3): para que Mauro lo apruebe.
    descartadas: (total: number, detalle: string, despues: number) => `${contar(total, 'descartada', 'descartadas')}: ${detalle} (después de verificar: ${despues}).`,
    motivos: {
      verificador: 'no pasaron el verificador',
      vencido: 'sin verificar a tiempo',
      dedup: 'repetidas',
      bw0: 'piden algo que no se ve',
      tipoNoPedido: 'de otro tipo',
      reglas: 'no cumplen las reglas del banco',
      yaEnElBanco: 'ya estaban en el banco',
      sobrante: 'de más',
      otros: 'otros motivos',
    } as Record<string, string>,
  },
  // Borrador (L9): para que Mauro lo apruebe.
  ultimoLote: {
    linea: (estado: string, nuevas: number, gastado: string, cuando: string) => `Último lote: ${estado} · ${contar(nuevas, 'pregunta nueva', 'preguntas nuevas')} · gastado ${gastado} · ${cuando}`,
    estados: { corriendo: 'corriendo', terminado: 'terminado', cortado: 'cortado', fallido: 'falló' },
    corriendo: (hora: string) => `Hay un lote corriendo desde las ${hora}. Hasta que termine no se puede armar otro.`,
    volverALeer: 'Volver a leer',
    volverALeerDe: (numero: number) => `Volver a leer el estado del lote (unidad ${numero})`,
    /** Borrador L39 (C525): debajo de un lote que no terminó (falló o se cortó). */
    revisar: 'Falló: revisá el stock antes de volver a armar.',
  },
  errores: {
    generico: 'No se pudo armar el banco. No se confirmó ningún gasto.',
    // Borrador (L9): para que Mauro lo apruebe.
    sinSaber: 'No sabemos cómo terminó el lote: puede haber gastado. Mirá el último lote antes de volver a armar.',
    // Borrador (L9): para que Mauro lo apruebe.
    sinMargen: (gastado: string, diario: string, lote: string) =>
      `No hay margen: en las últimas 24 horas ya se gastaron ${gastado} de ${diario} y este lote puede gastar hasta ${lote}. Armalo más tarde o subí AI_DAILY_BUDGET_USD por un rato.`,
    yaCorriendo: 'Ya hay un lote corriendo para este programa. Esperá a que termine.',
    estimadoCambio: (monto: string) => `El estimado cambió: ahora es ${monto} en el caso caro. Volvé a abrir el armado para verlo antes de confirmar.`,
    sinPermiso: 'Solo el admin puede armar el banco.',
    apagado: 'El armado del banco está apagado en este entorno.',
    /** Borrador L63 · Sale antes de abrir el lote: no se llamó a ninguna IA. */
    proveedor: 'No se armó el banco y no se gastó nada: con la configuración actual no se usaría Claude. Revisá la clave y los modelos de IA.',
    retirar: 'No se pudo retirar la pregunta.',
    // Borrador (L12): para que Mauro lo apruebe.
    retirarVarias: 'No se pudieron retirar las preguntas. Probá de nuevo.',
    /** COM9d. */
    reactivar: 'No se pudo reactivar la pregunta.',
    pedidoInvalido: 'El pedido no es válido.',
  },
  retirar: {
    boton: 'Retirar',
    botonDe: (clave: string) => `Retirar la pregunta ${clave}`,
    /** COM9a: el nombre de lo que se pierde es el enunciado, recortado (sin el id técnico). */
    titulo: (enunciado: string) => `¿Retirar «${enunciado.length > 60 ? `${enunciado.slice(0, 57).trimEnd()}…` : enunciado}»?`,
    detalle: 'Deja de servirse a las alumnas. No se borra: queda guardada como retirada.',
    confirmar: 'Sí, retirar',
    cancelar: 'Cancelar',
    retirando: 'Retirando…',
    retirada: 'Pregunta retirada.',
  },
  preguntas: {
    resumen: (n: number) => `Ver ${contar(n, 'pregunta', 'preguntas')}`,
    clave: (id: number, huella: string) => `#${id} · ${huella.slice(0, 8)}`,
    vacia: 'Este tema no tiene preguntas activas.',
    tipos: { multiple_choice: 'Opción múltiple', true_false: 'Verdadero o falso', numeric: 'Numérica', short_answer: 'Respuesta corta' } as Record<string, string>,
    primeras: (n: number) => `Se ven las primeras ${n}.`,
    /** COM9d: lo que el admin ve debajo del enunciado. */
    respuesta: (texto: string) => `Respuesta correcta: ${texto}`,
    sinRespuesta: 'Respuesta correcta: no se puede mostrar para este tipo.',
    verdadero: 'Verdadero',
    falso: 'Falso',
  },
  /** COM9d: las retiradas de un tema, plegadas, con vuelta. */
  retiradas: {
    resumen: (n: number) => `Ver ${contar(n, 'retirada', 'retiradas')}`,
    reactivar: 'Reactivar',
    reactivarDe: (clave: string) => `Reactivar la pregunta ${clave}`,
    reactivando: 'Reactivando…',
    reactivada: 'Pregunta reactivada: se sirve otra vez a las alumnas.',
    /** Borrador L39 (C527). */
    motivo: (motivo: string) => `Motivo: ${motivo}`,
    sinMotivo: 'Motivo: sin anotar',
    primeras: (n: number) => `Se ven las primeras ${n}.`,
  },
  // Borrador (L12): para que Mauro lo apruebe. Desde acá hasta el final del bloque.
  lista: 'Preguntas del banco',
  filtros: {
    tipo: 'Tipo de pregunta',
    tema: 'Tema',
    todosLosTipos: 'Todos los tipos',
    todosLosTemas: 'Todos los temas',
    resultado: (activas: number, retiradas: number) => `Con este filtro: ${contar(activas, 'activa', 'activas')} y ${contar(retiradas, 'retirada', 'retiradas')}.`,
    soloListadas: 'El filtro busca en las preguntas listadas: hay temas con más.',
    nada: 'No hay preguntas con este filtro.',
    quitar: 'Quitar filtros',
  },
  completaVista: {
    ver: 'Ver completa',
    ocultar: 'Ocultar',
    verDe: (clave: string) => `Ver completa la pregunta ${clave}`,
    ocultarDe: (clave: string) => `Ocultar la pregunta ${clave}`,
    noSePuede: 'Esta pregunta no se puede mostrar completa.',
  },
  varias: {
    elegir: 'Elegir',
    elegirDe: (clave: string) => `Elegir la pregunta ${clave}`,
    elegidas: (n: number) => contar(n, 'pregunta elegida', 'preguntas elegidas'),
    retirar: (n: number) => `Retirar ${n}`,
    quitar: 'Quitar selección',
    // Borrador (L13.4): lo que se ve en el botón; el nombre accesible sigue siendo `quitar`.
    quitarCorto: 'Quitar',
    titulo: (n: number, de: string) => `¿Retirar ${contar(n, 'pregunta', 'preguntas')} de «${de}»?`,
    detalle: 'Dejan de servirse a las alumnas. No se borran: quedan guardadas como retiradas.',
    motivo: 'Motivo',
    motivos: { clave: 'La respuesta correcta está mal', confusa: 'El enunciado es confuso', repetida: 'Está repetida', tema: 'No corresponde al tema', otro: 'Otro' },
    detalleOtro: 'Escribí el motivo',
    faltaMotivo: 'Elegí un motivo.',
    faltaDetalle: 'Escribí el motivo.',
    demasiadas: (maximo: number) => `Se pueden retirar hasta ${maximo} por vez.`,
    confirmar: 'Sí, retirar',
    cancelar: 'Cancelar',
    retirando: 'Retirando…',
    retiradas: (n: number) => (n === 0 ? 'No se retiró ninguna: ya estaban retiradas.' : n === 1 ? 'Se retiró 1 pregunta.' : `Se retiraron ${n} preguntas.`),
  },
} as const

/**
 * COM4c · Los tres pases del instituto. Los nombres son de Mauro (21/12, `docs/tandas/tanda-com-2026-12-21.md`): «Una materia por mesa»,
 * «Todas mis materias de esta mesa» y «Cuatrimestral (todas, todo el cuatrimestre)». El paréntesis del tercero va aparte, como
 * descripción. Los textos los aprobó Mauro el 22/12 (E12 y E13).
 */
export const PASES_DEL_INSTITUTO = {
  /** Texto de Mauro (21/12): el nombre de cada pase. Si quiere otro nombre, se cambia solo acá. */
  nombres: {
    mesa_materia: 'Una materia por mesa',
    mesa_todas: 'Todas mis materias de esta mesa',
    cuatrimestral: 'Cuatrimestral',
  },
  /** COM4c: qué cubre cada uno. */
  descripciones: {
    mesa_materia: 'Esta materia, hasta que termine la mesa.',
    mesa_todas: 'Todas tus materias del instituto, hasta que termine la mesa.',
    cuatrimestral: 'Todas tus materias del instituto, durante todo el cuatrimestre.',
  },
  /** COM4c: lo que se lee en Mercado Pago y en el resumen. «Pase · Todas mis materias de esta mesa · hasta el {fecha}»: la del turno del calendario o, sin turno, examen + 7 (E13). */
  descripcionDelCobro: (nombre: string, hasta: string) => `Pase · ${nombre} · hasta el ${hasta}`,
  /** COM4d: la caja de los pases en la materia del instituto. */
  caja: {
    titulo: 'Pases de tu instituto',
    /** La fecha límite de cada pase, con `fechaCompletaDeDiaAR`. */
    vale: (fecha: string) => `Vale hasta el ${fecha}`,
    sacar: 'Sacar este pase',
    sacarAria: (nombre: string) => `Sacar este pase: ${nombre}`,
    /** Solo para lectores de pantalla: qué es cada precio cuando hay uno tachado. */
    precioDeLista: 'Precio de lista',
    precioConBeneficio: 'Precio con el beneficio',
    /** El invitado ve las ofertas, pero para pagar tiene que entrar con su cuenta. */
    invitado: 'Para sacar el pase, entrá con tu cuenta de Google. Lo que practicaste viene con vos.',
    entrar: 'Entrar con Google',
    /** Debajo del botón de pagar: el efectivo se acredita cuando se acredita el pago (C283). */
    efectivo: 'Si pagás en efectivo, el pase se activa cuando se acredita el pago, en uno o dos días hábiles.',
    /** Con el pase del instituto ya vigente. */
    vigente: {
      mesa_todas: (fecha: string) => `Tenés el pase de todas tus materias de esta mesa hasta el ${fecha}.`,
      cuatrimestral: (fecha: string) => `Tenés el pase de todas tus materias del cuatrimestre hasta el ${fecha}.`,
    },
  },
} as const

/** COM7 · El informe del piloto para el instituto: solo números, sin nombres, para imprimir o guardar en PDF. */
export const INFORME_DEL_PILOTO = {
  enlace: 'Informe del piloto',
  de: (instituto: string) => `Informe del piloto de ${instituto}`,
  nota: 'Datos agregados, sin nombres. Un número de 1 a 4 se muestra como <5.',
  volver: 'Volver al instituto',
  imprimir: 'Imprimir o guardar en PDF',
  ayudaImprimir: 'Se abre la ventana de impresión del navegador: elegí «Guardar como PDF».',
  generado: (fecha: string) => `Generado el ${fecha}`,
  periodo: {
    piloto: (desde: string, hasta: string) => `Todo el piloto, del ${desde} al ${hasta}`,
    turno: (nombre: string, desde: string, hasta: string) => `${nombre}, del ${desde} al ${hasta}`,
    ultimosDias: (desde: string, hasta: string) => `Los últimos 90 días, del ${desde} al ${hasta}. El instituto no tiene calendario todavía.`,
    elegir: 'Ver un turno',
    todo: 'Todo el piloto',
  },
  faltaMigracion: 'Falta correr la migración 071 para armar el informe.',
  /** Borrador L62 (L62-5). */
  sinDatoCursos: 'sin dato (falta la 076)',
  sinDatoTareas: 'sin dato (los cursos no están activados)',
  actividad: { titulo: 'El instituto', docentes: 'Docentes', abiertos: 'Cursos abiertos hoy', cerrados: 'Cursos cerrados en el período', tareas: 'Tareas mandadas en el período', notaTareas: 'Cuenta las tareas de los grupos armados desde el programa del instituto.' },
  vacio: 'Ninguna materia de este instituto empezó en este período.',
  materias: 'Materias',
  columnas: {
    entraron: 'Entraron',
    practicaron: 'Practicaron',
    dosOMas: 'Practicaron 2 o más veces',
    practicasPorAlumno: 'Prácticas por estudiante',
    tp: 'Entregaron el trabajo práctico',
  },
  practicasAyuda: 'Mediana entre quienes practicaron; se muestra con 5 o más.',
  sinPracticas: 'Nadie practicó todavía',
  temasFlojos: 'Los temas más flojos',
  temasAyuda: 'Solo temas que contestaron 5 o más personas distintas.',
  sinTemas: 'Ningún tema llegó todavía a 5 personas.',
  tema: (tema: string, aciertos: number, respuestas: number) => `${tema}: ${aciertos} % de aciertos en ${contar(respuestas, 'respuesta', 'respuestas')}`,
  opinion: 'La opinión',
  opinionAyuda: 'Promedio de 1 a 5, con 3 respuestas o más. Sin comentarios.',
  segundaPractica: 'Después de la segunda práctica',
  postExamen: 'Después del examen',
  respuestas: (n: number | string) => (typeof n === 'number' ? contar(n, 'respuesta', 'respuestas') : `${n} respuestas`),
  promedio: (p: string) => `promedio ${p}`,
  pocasRespuestas: 'pocas respuestas para promediar',
  aprobados: 'Resultado del examen',
  aprobe: 'Aprobaron',
  noAprobe: 'No aprobaron',
  noRendi: 'No rindieron',
} as const

/** COM9b · El cuestionario a pantalla completa se anuncia como diálogo (lo lee el lector de pantalla). */
export const CUESTIONARIO_A_PANTALLA = {
  etiqueta: 'Cuestionario',
} as const


/** EQB23.3 · La X de la cabecera fija de Crear materia. */
export const CABECERA_DE_CREAR_MATERIA = {
  cerrar: 'Cerrar',
}

/** EQB23.3 · El aviso de Armar recién creada la primera materia. */
export const MATERIA_CREADA_EN_ARMAR = {
  etiqueta: 'Materia creada',
  texto: 'Materia creada. Ahora elegí los temas de tu primera tarea.',
  entendido: 'Entendido',
}

/** EQB28.3 · El alumno de una docente de curso entra «al curso». La frase legal (`LegalNotice`) no cambia. */
export const GRUPO_DE_CURSO = {
  entrar: 'Entrar al curso',
  entrarComo: (nombre: string) => `Entrar al curso como ${nombre}`,
} as const

/**
 * C497 · El contador del gratis con curso: cuántos alumnos hay y hasta cuántos entran con el link. El cupo por nombre se
 * explica en el diálogo de importar; acá sólo se nombra cuando es el motivo del aviso. Borrador (L35)
 */
export const CONTADOR_DE_CURSO = {
  porTipo: (porNombre: number, cupo: number, porLink: number, porCurso: number) => {
    const base = `${contar(porNombre + porLink, 'alumno', 'alumnos')} ${vocabularioDe('curso')('en tu grupo')} (entran hasta ${porCurso} con el link) · ${PLAN.contador.gratis}`
    if (porNombre > cupo) return `${base} (cargaste ${porNombre} por nombre; el plan gratis permite ${cupo})`
    return porLink >= porCurso ? `${base} (el link ya está completo)` : base
  },
} as const

/**
 * EQB28.3 · «Cómo hago» con la modalidad de quien mira (lib/como-hago.ts, `accionesPara`). Se escribe con
 * «grupo» y `vocabularioDe` lo pasa a «curso».
 */
export const COMO_HAGO_POR_MODALIDAD = {
  mandarTarea: {
    titulo: 'Mandar una tarea a un grupo',
    boton: '«Mandar a mi curso»',
    texto: 'Tocá este botón para mandarle la tarea a tu grupo.',
    particular: {
      titulo: 'Mandar una tarea a mis alumnos',
      boton: '«Mandar a mis alumnos» (o «Mandar a mi alumno», si es uno)',
      texto: 'Tocá este botón para mandarles la tarea a tus alumnos.',
    },
  },
  /** EQB32.2 · Las que en curso se hacen desde «Cursos»: la particular entra a su materia desde «Alumnos». */
  particular: {
    'crear-grupo': {
      titulo: 'Pasarles el link a mis alumnos',
      boton: `«${MIS_GRUPOS.verLink}»`,
      texto: 'Tocá este botón: cada materia tiene su link, para pasarles a tus alumnos. Si al entrar no ves tu materia, sumá un alumno.',
      aviso: 'El link es de la materia: primero creá una.',
    },
    'importar-alumnos': {
      boton: '«Importar una lista» (dentro de la materia)',
      texto: `Tocá «${MIS_GRUPOS.verLink}» y abrí tu materia. Adentro, en la lista de alumnos, está «Importar una lista»: pegás los nombres o subís un CSV.`,
    },
    'en-vivo': {
      boton: '«rindiendo ahora» (en la tarea abierta de tu materia, pestaña Tareas)',
      texto: `Tocá «${MIS_GRUPOS.verLink}», abrí tu materia y entrá a la pestaña «Tareas»: en la tarea abierta, «rindiendo ahora» te muestra a cada alumno pregunta por pregunta.`,
    },
    'descargar-notas': {
      titulo: 'Descargar las notas de mis alumnos',
      boton: '«Descargar notas» (en la pestaña Alumnos de tu materia)',
      texto: `Tocá «${MIS_GRUPOS.verLink}» y abrí tu materia. En la pestaña «Alumnos» está «Descargar notas»: baja un archivo CSV que se abre en Excel o Google Sheets.`,
    },
    'imprimir-informe': {
      titulo: 'Imprimir el informe de la materia',
      boton: '«Imprimir informe» (en el botón de los tres puntos de tu materia)',
      texto: `Tocá «${MIS_GRUPOS.verLink}» y abrí tu materia. En el botón de los tres puntos está «Imprimir informe»: podés imprimirlo o guardarlo como PDF. Viene con un plan pago.`,
    },
    'cerrar-tarea': {
      boton: '«Cerrar tarea» (en la tarea de tu materia, pestaña Tareas)',
      texto: `Tocá «${MIS_GRUPOS.verLink}», abrí tu materia y entrá a la pestaña «Tareas»: en cada tarea que sigue abierta está «Cerrar tarea», y en una cerrada o vencida, «Reabrir».`,
    },
    'quien-falta': {
      boton: '«Quién falta» (en la tarea de tu materia, pestaña Tareas)',
      texto: `Tocá «${MIS_GRUPOS.verLink}», abrí tu materia y entrá a la pestaña «Tareas»: en la tarea, «Quién falta» lista a los que no la hicieron y «${MENSAJES_WHATSAPP.botones.recordarATodos}» arma el mensaje para mandarlo por WhatsApp.`,
    },
  },
} as const

/** EQB36.2 · El globo de «Crear grupo»: sin materias, el botón pide crear una antes que nada. */
export const COMO_HAGO_CREAR_GRUPO =
  'Tocá este botón. Si todavía no tenés materias, primero creás una; después elegís la materia, le ponés un nombre y te damos el link para pasarles.'

/** EQB34.2 · «Mostrame dónde» sobre la lista de grupos, cuando todavía no hay ninguno (en curso, `vocabularioDe` dice «cursos»). */
export const SIN_GRUPOS_PARA_ABRIR = 'Todavía no tenés grupos abiertos: primero creá uno.'

/** EQB29.1 · El muro del alta cuando ya se eligió el curso. */
export const CURSO_DEL_ALTA = {
  buscando: 'Buscando el curso…',
  sinLinkTitulo: (curso: string) => `${curso} todavía no recibe alumnos por link`,
  porNombre: (n: number) => `Con el plan gratis podés cargar ${contar(n, 'alumno', 'alumnos')} por nombre.`,
  /** EQB29.1b · El alta de una materia sin curso: no hay link propio y el de otra materia no sirve. */
  sinCursoTitulo: 'Esta materia todavía no tiene curso',
  sinCurso: 'Primero creá el curso de esta materia: ahí te mostramos cómo sumar a tus alumnos.',
  crearCurso: 'Crear el curso',
} as const

/** EQB29.1 · Una tarea sin destinatarios: en curso se escribe con «grupo» y `vocabularioDe` lo pasa a «curso». */
export const SIN_DESTINATARIOS = {
  grupo: (v: Vocabulario) => v('Todavía no hay alumnos en este grupo.'),
  particular: 'Todavía no hay alumnos.',
  /** EQB29.1b · Mandada a alumnos elegidos que ya no están, en un grupo que sí tiene otros. */
  seFueron: (v: Vocabulario) => v('Los alumnos a los que la mandaste ya no están en este grupo.'),
  seFueronParticular: 'Los alumnos a los que la mandaste ya no están.',
  /** EQB36.3c · En la tarjeta y en «Quién hizo», cuando ya no queda ningún destinatario en el grupo. */
  elAlumnoNoEsta: (v: Vocabulario) => v('El alumno ya no está en el grupo.'),
  losAlumnosNoEstan: (v: Vocabulario) => v('Los alumnos ya no están en el grupo.'),
  elAlumnoNoEstaParticular: 'El alumno ya no está.',
  losAlumnosNoEstanParticular: 'Los alumnos ya no están.',
} as const

/** EQB39.3 · «Cómo hago» · quitar un alumno. En curso, `vocabularioDe` pasa «grupos» a «cursos». */
export const COMO_HAGO_QUITAR_ALUMNO = {
  titulo: 'Quitar un alumno',
  boton: `«${MIS_ALUMNOS.quitarAlumno.boton}» (dentro de la ficha del alumno)`,
  texto: `Tocá el nombre del alumno para abrir su ficha. Al final está «${MIS_ALUMNOS.quitarAlumno.boton}». No se borra nada de lo que respondió.`,
  particular: {
    boton: `«${MIS_ALUMNOS.quitarAlumno.botonParticular}» (dentro de la ficha del alumno)`,
    texto: `Tocá el nombre del alumno para abrir su ficha. Al final está «${MIS_ALUMNOS.quitarAlumno.botonParticular}». No se borra nada de lo que respondió.`,
  },
} as const

/** EQB39.2 · Una nota con respuestas todavía sin corregir es parcial: se dice, al docente y al alumno. */
const faltan = (n: number) => (n === 1 ? 'falta 1' : `faltan ${n}`)
export const NOTA_PARCIAL = {
  porCorregir: (n: number) => `${faltan(n)} por corregir`,
  /** Borrador (L14) · El enlace al lado de «falta N por corregir» en la ficha. */
  corregirlas: (n: number) => (n === 1 ? 'Corregirla' : 'Corregirlas'),
  /** El nombre del link empieza por lo que se ve. */
  irA: (n: number, de: string) => `${faltan(n)} por corregir: ir a las respuestas de ${de}`,
  columnaCsv: 'Por corregir',
  porAhora: 'Nota por ahora',
  tuDocente: (n: number) => `${faltan(n)} que corrige tu docente`,
  /** L8-0a, Borrador para revisar con Mauro · «Mi progreso» sin ninguna nota a la vista: la frase se entiende sola. */
  sinNota: (n: number) => `Tu docente todavía tiene que corregir ${n === 1 ? '1 respuesta' : `${n} respuestas`}.`,
  resumen: (bien: number, calificadas: number, n: number) => `Por ahora: ${bien} de ${calificadas} bien en lo corregido; ${faltan(n)} que corrige tu docente`,
  encabezado: { titulo: 'Tarea entregada', subtitulo: 'La nota puede cambiar cuando tu docente corrija lo que falta.' },
} as const

/** EQC1.2 · La explicación de un error y la revancha: en los resultados, en el cuestionario y en la ventana. */
export const VENTANA_DE_EXPLICACION = {
  titulo: 'Explicación paso a paso',
  detalle: 'El ejercicio explicado según tu nivel',
  tituloRevancha: 'Modo revancha inmediata',
  detalleRevancha: 'Demostrá que superaste esta duda con una pregunta nueva',
  revanchaSuperada: 'Revancha superada',
  noSeArmoLaRevancha: 'No pudimos armar la revancha',
  probaEnUnRato: PRACTICA_EXTRA.falloDetalle,
  noSeCargo: 'No se pudo cargar la explicación. Por favor intentá de nuevo.',
  probarDeNuevo: 'Probar de nuevo',
  /** El tipo de error que queda en «Mis consejos» cuando la IA no dice cuál fue. */
  errorSinTipo: 'Confusión conceptual',
} as const

/** EQC1.2 · El diálogo que elige de qué practicar. Los nombres de los modos son los de «Mis materias». */
export const DIALOGO_DE_ENFOQUE = {
  titulo: 'Elegir tipo de cuestionario',
  detalle: 'Elegí si querés preguntas de teoría, de ejercicios o de las dos.',
  teorico: { titulo: MIS_MATERIAS_ARMAR.teoria, detalle: 'Conceptos, definiciones, propiedades y fundamentos.' },
  practico: { titulo: MIS_MATERIAS_ARMAR.ejercicios, detalle: 'Resolución de ejercicios, cuentas y aplicación directa.' },
  mixto: { titulo: MIS_MATERIAS_ARMAR.teoriaYEjercicios, detalle: 'Combina ejercicios teóricos y prácticos.' },
} as const

/** EQC1.2 · Botones y etiqueta del cuestionario que habían quedado en el componente («Siguiente» está en `MOTOR_DEL_CUESTIONARIO`). */
export const BOTONES_DEL_CUESTIONARIO = {
  verificar: 'Verificar',
  verResultados: 'Ver resultados',
  previsualizacion: (tema: string) => `Previsualización - ${tema}`,
} as const

/** EQB40.1 · Lo que acompaña a la nota parcial en la hoja, el desglose de «Quién falta» y los temas flojos. */
export const NOTA_PARCIAL_EN_DETALLE = {
  enLaHoja: (nota: string, n: number) => `${nota} (${NOTA_PARCIAL.porCorregir(n)})`,
  /** Sin saber quién empezó: los dos grupos suman el total. */
  faltanSinEstado: (total: number, sinHacer: number, sinEntrar: number) =>
    `Quién falta (${total}): ${[
      sinHacer > 0 ? `${sinHacer} no la ${sinHacer === 1 ? 'hizo' : 'hicieron'}` : null,
      `${sinEntrar} ${sinEntrar === 1 ? 'todavía no entró' : 'todavía no entraron'}`,
    ].filter(Boolean).join(' y ')}.`,
  minimoDeTemaFlojo: (minimo: number) => `Un tema aparece como flojo con ${contar(minimo, 'respuesta', 'respuestas')} o más.`,
  /** EQB40.1b · CSV de «Quién hizo». */
  columnaDelPromedio: 'Por corregir en el promedio',
  /** EQB40.1b · Informe a la familia. */
  paraLaFamilia: (n: number) => `La nota puede cambiar: falta que su docente corrija ${n === 1 ? '1 respuesta' : `${n} respuestas`}.`,
} as const

/** EQB40.2 · Se quiso revisar la corta de alguien que la docente sacó del grupo. */
export const CORTA_DE_QUIEN_SE_FUE = {
  grupo: (v: Vocabulario) => v('Este alumno ya no está en el grupo.'),
  particular: 'Este alumno ya no está.',
} as const

/** EQB40.3 · «Esta semana»: el link del curso cuando entregaron todos. */
export const ESTA_SEMANA_SIN_FALTANTES = { verQuien: 'Ver quién la hizo' } as const

/** EQB40.3 · «Mis tareas» del alumno, según cómo da clases su docente. */
export const MIS_TAREAS_SEGUN_DOCENTE = {
  practicarElTemario: {
    curso: 'Cuando te mande una, aparece acá con la fecha. Mientras tanto podés practicar el temario de tu curso.',
    particular: 'Cuando te mande una, aparece acá con la fecha. Mientras tanto podés practicar el temario de tu materia.',
  },
  /** Ya no está en ninguno porque su docente la quitó. */
  sacada: {
    curso: 'Tu docente te sacó del curso',
    particular: 'Tu docente te sacó de la materia',
    grupo: 'Tu docente te sacó del grupo',
    detalle: 'Lo que hiciste quedó guardado. Si creés que es un error, hablale a tu docente.',
  },
  /** Sin ningún grupo no hay «otro»: el cuadro del código dice solo eso. */
  sumarmeSinNada: { etiqueta: 'Sumarme con un código', boton: 'Entrar' },
} as const

/**
 * L11-2 · «De dónde salen las preguntas»: el banco del programa como fuente al armar una tarea (C327, C328).
 * Borrador (L11): para que Mauro lo apruebe (todo el bloque).
 */
export const BANCO_EN_ARMAR = {
  titulo: 'De dónde salen las preguntas',
  mezcla: { titulo: 'Mezcla: banco del programa e IA', detalle: 'Primero las del banco del programa que encajan. La IA arma solo las que faltan, sin repetirlas.' },
  solo: { titulo: 'Solo del banco del programa, sin IA', detalle: 'Preguntas ya verificadas del programa del instituto.' },
  ia: { titulo: 'Con IA', detalle: 'Todas nuevas, como siempre.' },
  buscando: 'Buscando en el banco del programa…',
  /** Borrador (L28), C453: con `usadas` (se descontaron las de tus tareas) se aclara. */
  hay: (n: number, usadas = false) => {
    const sinContar = usadas ? ', sin contar las que ya usaste' : ''
    return n === 0
      ? `El banco del programa no tiene preguntas para estos temas y formatos${sinContar}.`
      : `En el banco del programa hay ${contar(n, 'pregunta', 'preguntas')} para estos temas y formatos${sinContar}.`
  },
  reparto: (banco: number, ia: number) => {
    const delBanco = `${banco === 1 ? 'Va' : 'Van'} ${banco} del banco del programa`
    const deLaIA = ia === 1 ? '1' : `las ${ia}`
    if (ia === 0) return `${delBanco}. No se usa IA.`
    if (banco === 0) return `La IA arma ${deLaIA}.`
    return `${delBanco} y la IA arma ${ia}.`
  },
  /** Borrador (L28), C453. */
  noAlcanza: (hay: number, pedidas: number, usadas = false) =>
    `El banco del programa tiene ${hay} para estos temas y formatos${usadas ? ', sin contar las que ya usaste' : ''}, y pediste ${pedidas}.`,
  bajarA: (n: number) => `Bajar a ${n}`,
  pasarAMezcla: 'Pasar a Mezcla',
  /** Borrador L62 (ux71): dice qué hacer. */
  noLlegaAlMinimo: (min: number) => `Solo con el banco no se llega a ${contar(min, 'pregunta', 'preguntas')}, el mínimo de una tarea. Sumá temas o formatos, o pasá a Mezcla.`,
  motivoNoAlcanza: 'Bajá la cantidad o pasá a Mezcla para seguir',
  /** Borrador (L13.4): debajo del mínimo no se ofrece «Bajar a N». */
  motivoSoloPasarAMezcla: 'Pasá a Mezcla para seguir',
  /** Borrador (L13.4). */
  reintentar: 'Reintentar',
  enfoqueDeLaIA: 'Enfoque de las que arma la IA',
  /** Borrador (L27), C446: con 0 («Solo del banco» sin ninguna) no se nombra una cantidad. */
  revisar: (n: number) => (n === 0 ? 'Revisar las preguntas' : n === 1 ? 'Revisar la pregunta' : `Revisar las ${n} preguntas`),
  noSePudoLeer: 'No pudimos leer el banco del programa. Con Mezcla, la IA arma todas.',
  /** L11-3 · El puente desde «Mis cursos». Borrador (L11): para que Mauro lo apruebe. */
  curso: {
    armar: 'Armar una tarea con este programa',
    armarDe: (curso: string) => `Armar una tarea con este programa: ${curso}`,
    preparando: 'Preparando la materia…',
    error: 'No pudimos preparar la materia. Probá de nuevo.',
    /** Borrador L63 (ux79). */
    seImprimen: 'Las tareas se imprimen o se exportan: todavía no les llegan solas.',
  },
} as const

/** L13.1-a · «¿Cuándo rendís?»: la materia con cuenta y sin fecha de examen. Borrador (L13.1): para que Mauro lo apruebe. */
export const AUTODIDACTA_SIN_FECHA = {
  titulo: '¿Cuándo rendís?',
  detalle: 'Poné la fecha del examen y te armamos un plan día por día hasta ese día, empezando por lo que tenés que reforzar.',
  mesa: (nombre: string, desde: string, hasta: string) => `${nombre}: del ${desde} al ${hasta}. Elegí el día que rendís esta materia.`,
  boton: 'Poner la fecha',
  todaviaNo: 'Todavía no sé',
  listo: (fecha: string) => `Listo: tu plan va hasta el ${fecha}.`,
  enLaLista: 'Poné la fecha y te armamos el plan',
} as const

/**
 * L13.1 · La portada de vuelta y el link del portal que se comparte (C337 a C339).
 * Borrador (L13.1): para que Mauro lo apruebe (todo el bloque).
 */
export const PORTAL_VUELTA = {
  // titulo y detalle: cambiado en L13.4 (sale sin haber practicado: no da por hecho que haya avance).
  titulo: 'Guardá tu materia',
  detalle: 'Por ahora está guardada solo en este navegador. Si borrás los datos o entrás desde otro celular, empezás de cero. Con Google la tenés en cualquier lado.',
  boton: 'Guardar con Google',
  cerrar: 'Ahora no',
  compartir: 'Pasale el link a alguien de tu curso',
  copiado: 'Link copiado',
  /** L13.4: sin portapapeles; el link va a continuación. */
  copiaEsteLink: 'Copiá este link:',
  metaTitulo: (instituto: string) => `Practicá con ${instituto}`,
  metaDescripcion: (instituto: string) => `Practicá con los programas de las materias de ${instituto}. No hace falta cuenta.`,
  /** Borrador L62 · La vista previa del link en WhatsApp: la imagen y la descripción que acompaña (le habla al alumno). */
  // Espacio duro: en la imagen, «cuenta.» no queda sola en el último renglón.
  ogBajada: 'Preguntas del programa de tu materia, con explicación. Sin\u00a0cuenta.',
  /** Borrador L62 · Lo mismo para el link de un curso (`/i/<slug>/c/<token>`), que sí pide entrar con Google. */
  ogBajadaDelCurso: 'Sumate al curso de tu materia. Entrás con tu cuenta de\u00a0Google.',
  /** Borrador L62 · La imagen cuando no se sabe de qué instituto es. */
  ogSinInstituto: 'Practicá con tu instituto',
  /** Borrador L63 (ux80-3) · El título de la vista previa del link de un curso. */
  ogTituloDelCurso: (instituto: string) => `Sumate al curso de ${instituto}`,
} as const

const DIAS_DE_LA_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const

/** EQC11.1 · La entrega que se rechazó sin que nadie la viera (Mis tareas). No promete que la docente pueda verla ni reabrirla. */
export const ENTREGA_SIN_GUARDAR = {
  region: 'Entregas que no se guardaron',
  entendido: 'Entendido',
  cuando: (dia: number, fecha: string, hora: string) => `el ${DIAS_DE_LA_SEMANA[dia]} ${fecha} a las ${hora}`,
  motivos: {
    vencida: 'la tarea ya venció',
    sin_intentos: 'ya no te quedaban intentos',
    cerrada: 'tu docente la cerró',
    programada: 'la tarea todavía no está abierta',
    cambiada: 'tu docente la cambió y las preguntas que respondiste ya no están',
    no_esta: 'la tarea ya no está entre las tuyas',
    plazo: 'pasaron más de 14 días sin que volvieras a entrar',
    otro: 'no la pudimos registrar',
  },
  frase: (titulo: string | null, materia: string | null, motivo: string, cuando: string | null): string => {
    const que = titulo ? `«${titulo}»` : materia ? `una tarea de ${materia}` : 'una tarea'
    const terminada = cuando ? ` La terminaste ${cuando}.` : ''
    return `Tu entrega de ${que} no se guardó: ${motivo}.${terminada} Contale a tu docente.`
  },
}

/** EQD3.2 · Una fórmula más ancha que la pantalla. `etiqueta` es su nombre al enfocarla con el teclado. */
export const FORMULA_ANCHA = {
  desliza: 'Deslizá para ver la fórmula entera',
  etiqueta: 'Fórmula ancha',
} as const

/** EQD7.2 · Al corregir, antes de confirmar. EQE2.1: cuánto suma, de 0 a 1. */
export const CUENTA_EN_LA_NOTA = {
  suma: (puntaje: number) => (puntaje > 0 ? `Esta respuesta va a sumar ${parteDeLaPregunta(puntaje)} en la nota.` : 'Esta respuesta no va a sumar en la nota.'),
} as const

/** EQD7.2 (revisión) · Importar sin materia: creada, se vuelve a traer las preguntas. */
export const SEGUIR_CON_IMPORTAR = {
  texto: 'Materia creada. Ya podés traer las preguntas de Moodle.',
  seguir: 'Traer las preguntas',
  despues: 'Ahora no',
} as const

/** EQD7.2 · «Crear curso» sin materia: creada la materia, se sigue con el curso. */
export const SEGUIR_CON_EL_CURSO = {
  texto: 'Materia creada. Ya podés crear el curso.',
  seguir: 'Crear el curso',
  despues: 'Ahora no',
} as const

/** EQD8.2 · «Mis tareas» vacía, para la docente que está en la vista de alumno. */
export const VISTA_PREVIA_SIN_TAREAS = {
  titulo: 'Acá tus alumnos ven sus tareas',
  detalle: `Para ver una de las tuyas como la ve un alumno, entrá a Tareas, tocá «${MIS_TAREAS.mas}» en la tarea y elegí «${MIS_TAREAS.verComoAlumno}».`,
  accion: 'Ir a Tareas',
} as const

/** Borrador L47 · C587: lo que le falta a una pregunta para poder mandarse (lo usan el editor y las rutas). */
export const COMPLETAR_PREGUNTA = {
  enunciado: 'Completá el enunciado.',
  opcion: (letra: string) => `Completá la opción ${letra}.`,
  correcta: 'Marcá la respuesta correcta.',
  respuesta: 'Completá la respuesta correcta.',
  /** Borrador L49 · C598: la numérica vacía o ilegible. */
  numero: 'Escribí un número o una fracción, por ejemplo 5, 0,5 o 3/4.',
  par: (n: number) => `Completá el par ${n}.`,
  items: 'Completá los elementos en orden.',
  texto: 'Completá el texto con huecos.',
  palabras: 'Completá la palabra de cada hueco.',
  formula: 'Completá la fórmula.',
  enLaPregunta: (n: number, mensaje: string) => `Pregunta ${n}: ${mensaje.charAt(0).toLowerCase()}${mensaje.slice(1)}`,
} as const

/** Borrador L49 · C603: debajo del campo de la respuesta numérica, en el editor de la docente. */
export const EDITOR_NUMERICO = {
  ayudaDeMiles: 'El punto con tres cifras después cuenta como miles: 1.500 es mil quinientos.',
} as const

/** Borrador L48 · J3: lo que no se hace con la materia de un curso del instituto. */
export const MATERIA_DEL_INSTITUTO = {
  noSeEdita: 'Esta materia es de tu curso del instituto: el nombre y el programa vienen de ahí y no se cambian.',
  sinGrupos: 'Esta materia es de tu curso del instituto: no se le crean grupos aparte.',
  /** Borrador L51 · C617. */
  chip: 'Programa del instituto',
} as const

/** Borrador L50 · C605: la tarjeta del portal en la pantalla de la coordinación. */
export const PORTAL_DE_LA_COORDINACION = {
  titulo: 'Portal de tu instituto',
  copiar: 'Copiar el link',
  verComoAlumno: 'Ver como lo ve un alumno',
  sinPublicar: 'Tu portal todavía no está publicado. Escribinos para activarlo.',
  /** Aprobado por el consejo (L56). C678. */
  materias: (publicadas: number, pedidas: number) =>
    `${publicadas} ${publicadas === 1 ? 'materia publicada' : 'materias publicadas'}${pedidas ? ` · ${pedidas} ${pedidas === 1 ? 'pedida' : 'pedidas'}, en revisión` : ''}`,
} as const

/**
 * Borrador L61 (M2) · /cursos: solo lo que hace hoy el plan Aula (lib/planes.ts). Sin precios.
 * O4 (Mauro): el gratis de 35 es solo del curso del instituto; el de quien da clases en un curso se decide antes del 15/2.
 * Hasta entonces esta página no promete nada gratis.
 */
export const CURSOS_LANDING = {
  titulo: 'Armá la práctica de tu curso con el programa',
  bajada: 'Cargás el programa de tu materia y MaestrIA arma las tareas. Podés revisarlas antes de mandarlas.',
  descripcion: 'Tareas armadas con el programa de tu materia para todo tu curso, y los totales del curso tema por tema.',
  pasos: [
    'Cargá el programa de tu materia y elegí los temas.',
    'Tu curso entra con el link o el código, cada uno con su nombre.',
    'Mirá los totales del curso tema por tema y decidí qué repasar.',
  ],
  empezar: 'Armar la práctica de mi curso',
  planAula: (porCurso: number) =>
    `El plan Aula suma el informe del curso para imprimir y la exportación a Moodle, en cursos de hasta ${contar(porCurso, 'alumno', 'alumnos')}.`,
} as const

/** Borrador L63 · La descripción de un gráfico para el lector de pantalla. */
export const GRAFICO = {
  noIncluido: 'no incluido',
}
