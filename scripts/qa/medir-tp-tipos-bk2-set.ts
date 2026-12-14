// Generado para BK2: los datos del set (consignas y respuestas ficticias).
export interface ConsignaDelSet {
  id: string
  materia: string
  tema: string
  tipo: 'caso' | 'planificacion' | 'procedimiento' | 'comentario'
  enunciado: string
  guia: string
  criterios: string[]
}
export const CONSIGNAS_BK2: ConsignaDelSet[] = [
  {
    id: 'k1',
    materia: 'Didáctica de la Lengua',
    tema: 'La intervención docente ante el error de lectura',
    tipo: 'caso',
    enunciado: 'Analizá este caso: en 1.º grado, durante la lectura de un cuento, Mateo lee «el pato» donde dice «el gato». La maestra le dice «no, mirá mejor» y pasa al siguiente alumno. Describí qué ocurrió, interpretalo con lo que sabés de la alfabetización inicial y proponé cómo intervendrías.',
    guia: 'Mateo anticipa por el contexto y por la primera letra o el parecido, sin controlar con el resto de la palabra (estrategias de lectura). El error es informativo. La intervención «mirá mejor» no le da una pista para revisar. Propuesta: volver sobre el texto, preguntar «¿empieza con la letra de pato?», apoyarse en la ilustración y en el sentido, y validar lo que sí hizo.',
    criterios: ['Describe con precisión lo que hizo el alumno y lo que hizo la maestra', 'Interpreta el error con conceptos de la alfabetización inicial (estrategias de lectura, anticipación)', 'Propone una intervención concreta y fundamentada'],
  },
  {
    id: 'k2',
    materia: 'Didáctica de la Lengua',
    tema: 'Planificación de la enseñanza de la escritura',
    tipo: 'planificacion',
    enunciado: 'Planificá una actividad de 40 minutos para 3.º grado sobre la escritura de la descripción de un animal. Incluí el propósito, los momentos de la clase, la actividad concreta para los alumnos y cómo verías si aprendieron.',
    guia: 'Propósito claro (que los alumnos describan un animal con características y comparaciones). Inicio: leer una descripción modelo. Desarrollo: escribir en parejas con una lista de aspectos a incluir, con borrador y revisión. Cierre: lectura en voz alta y puesta en común. Evaluación: lista de cotejo con las características incluidas y la revisión del borrador.',
    criterios: ['Formula un propósito o aprendizaje esperado', 'Organiza la clase en momentos (inicio, desarrollo, cierre)', 'Describe la actividad concreta que hacen los alumnos', 'Indica cómo se vería si aprendieron'],
  },
  {
    id: 'k3',
    materia: 'Física I',
    tema: 'Movimiento rectilíneo uniformemente variado',
    tipo: 'procedimiento',
    enunciado: 'Un auto parte del reposo y acelera a 2 m/s² durante 8 s. Calculá, mostrando los pasos y las fórmulas que usás, la velocidad final y la distancia recorrida en esos 8 s.',
    guia: 'v = v0 + a·t = 0 + 2·8 = 16 m/s. d = v0·t + ½·a·t² = ½·2·64 = 64 m (o d = v_media·t = 8·8 = 64 m). Las unidades: m/s y m.',
    criterios: ['Plantea la fórmula de la velocidad final y reemplaza los datos', 'Calcula la velocidad final correcta (16 m/s)', 'Plantea y calcula la distancia correcta (64 m)', 'Muestra los pasos y las unidades'],
  },
  {
    id: 'k4',
    materia: 'Historia Argentina',
    tema: 'La Revolución de Mayo',
    tipo: 'comentario',
    enunciado: 'Fragmento: «Durante el verano de 1810 las noticias de España llegaban tarde y desordenadas. En el Cabildo, vecinos y comerciantes discutían quién debía gobernar mientras el rey estuviera ausente. Algunos pedían esperar; otros, actuar sin demora.» Comentá el fragmento: cuál es su idea central, en qué contexto se ubica y cómo se relaciona con la Revolución de Mayo.',
    guia: 'Idea central: la crisis de autoridad por la ausencia del rey y el debate sobre quién gobierna. Contexto: invasión napoleónica a España, caída de la Junta Central, noticias que llegan a Buenos Aires en mayo de 1810. Relación: de ese debate sale el Cabildo Abierto del 22 de mayo y la Primera Junta.',
    criterios: ['Identifica la idea central del fragmento (crisis de autoridad, quién gobierna)', 'Ubica el contexto (invasión francesa a España, ausencia del rey)', 'Relaciona el fragmento con el Cabildo Abierto y la Primera Junta'],
  },
]

export const RESPUESTAS_BK2: { consignaId: string; esperado: 'logrado' | 'en_proceso' | 'inicial'; texto: string }[] = [
  { consignaId: 'k1', esperado: 'logrado', texto: 'Mateo anticipó la palabra por el contexto de la historia y por el parecido con «gato» (misma estructura, termina en «-ato»), pero no controló con la letra inicial: está usando estrategias de anticipación sin verificar. Es un error informativo, no una falta. La maestra le dijo «mirá mejor» sin darle una pista para revisar, y eso no lo ayuda. Yo volvería sobre la palabra con él: «¿con qué letra empieza pato?», le pediría que mire la ilustración y que compare con lo que dice, y reconocería que acertó por el sentido para que aprenda a verificar.' },
  { consignaId: 'k1', esperado: 'logrado', texto: 'El alumno leyó por anticipación: usó la ilustración y el sentido del cuento y completó con una palabra parecida. Eso muestra que está comprendiendo, aunque no revisó las letras. La docente corrigió pero no le dio herramientas. Interpreto el error como parte del proceso de alfabetización: pone en juego estrategias de lectura que hay que articular (indicios gráficos y contexto). Propondría preguntarle cómo sabe que dice «pato», releer juntos señalando con el dedo y contrastar «pato» y «gato» con tarjetas, para que verifique la primera letra.' },
  { consignaId: 'k1', esperado: 'logrado', texto: 'Lo que ocurrió: Mateo sustituyó «gato» por «pato» y la maestra lo corrigió de forma general. Lo veo como una hipótesis de lectura: se apoyó en el sentido y en la forma de la palabra pero no en la primera letra. Es una oportunidad para trabajar la verificación. Intervendría preguntando «¿esta letra suena como en pato?», usando el cuento para ver si tiene sentido y celebrando que anticipó bien el contenido, antes de pedirle que controle con las letras.' },
  { consignaId: 'k1', esperado: 'en_proceso', texto: 'Mateo leyó mal una palabra porque no se fijó bien en las letras. La maestra le dijo que mire mejor, lo cual está bien porque tiene que prestar atención. Yo le haría leer de nuevo el cuento más despacio y le pediría que se concentre en cada palabra.' },
  { consignaId: 'k1', esperado: 'en_proceso', texto: 'El alumno se equivocó entre pato y gato porque son parecidas. La docente hizo bien en corregirlo, aunque podría haber explicado un poco más. Propondría ejercicios de lectura de palabras parecidas para que las distinga, y que lea en voz alta todos los días.' },
  { consignaId: 'k1', esperado: 'en_proceso', texto: 'Mateo anticipa por la imagen del cuento y por eso dice pato. La maestra no le dio una pista. Yo le diría que mire la primera letra, aunque no sé bien cómo explicar por qué cometió el error.' },
  { consignaId: 'k1', esperado: 'inicial', texto: 'No hay ningún problema en el caso: Mateo leyó bien y la maestra hizo lo correcto al seguir con el siguiente alumno para no perder tiempo.' },
  { consignaId: 'k1', esperado: 'inicial', texto: 'El error es de Mateo porque no estudió en casa. Lo mejor es que la maestra lo mande a repetir la lectura y que los padres lo ayuden con tarea.' },
  { consignaId: 'k2', esperado: 'logrado', texto: 'Propósito: que los alumnos escriban la descripción de un animal incluyendo características físicas, hábitat y alguna comparación. Inicio (10 min): leo una descripción modelo de un yaguareté y entre todos marcamos qué aspectos describe. Desarrollo (20 min): en parejas eligen un animal y completan un cuadro con aspectos (cómo es, dónde vive, qué come), redactan un borrador y lo revisan con una lista de control. Cierre (10 min): leemos algunos textos en voz alta y los chicos descubren qué animal es. Evaluación: lista de cotejo con los aspectos incluidos y la mejora entre borrador y versión final.' },
  { consignaId: 'k2', esperado: 'logrado', texto: 'Aprendizaje esperado: escribir una descripción organizada de un animal. Inicio: muestro dos imágenes y los chicos dicen cómo es cada animal; luego leemos una descripción y destacamos los adjetivos. Desarrollo: cada alumno elige un animal, armamos una lista de preguntas guía (tamaño, color, hábitat, alimentación), escriben un primer borrador y se lo intercambian para recibir sugerencias. Cierre: reescritura y exposición en el mural. Para ver si aprendieron uso una grilla: ¿incluye al menos tres características?, ¿usa adjetivos?, ¿ordena las ideas?' },
  { consignaId: 'k2', esperado: 'logrado', texto: 'Propósito: que usen adjetivos y comparaciones para describir. Inicio: adivinanza con un animal para recuperar saberes. Desarrollo: leen una descripción modelo, la analizan en grupo y escriben la propia con un esquema (qué es, cómo es, dónde vive) y la revisan con una lista. Cierre: lectura compartida. Observaré en la revisión si incluyen las partes y si mejoran el borrador, y registro en una planilla quién logró cada aspecto.' },
  { consignaId: 'k2', esperado: 'en_proceso', texto: 'Voy a hacer que los chicos escriban la descripción de un animal. Primero les muestro una foto y después ellos escriben en el cuaderno cómo es. Al final leen lo que escribieron.' },
  { consignaId: 'k2', esperado: 'en_proceso', texto: 'El propósito es que aprendan a describir. Les doy una hoja con un animal, lo observan y escriben una descripción. Después la corrijo yo.' },
  { consignaId: 'k2', esperado: 'inicial', texto: 'Les voy a dictar una descripción de un animal para que la copien en el cuaderno, y así aprenden a escribir. Para evaluar les pongo una nota.' },
  { consignaId: 'k2', esperado: 'inicial', texto: 'Planificación: los chicos juegan al ahorcado con nombres de animales durante toda la clase.' },
  { consignaId: 'k3', esperado: 'logrado', texto: 'Datos: v0 = 0, a = 2 m/s², t = 8 s. Velocidad final: v = v0 + a·t = 0 + 2 m/s² · 8 s = 16 m/s. Distancia: d = v0·t + ½·a·t² = 0 + ½ · 2 · 8² = 1 · 64 = 64 m. Respuesta: la velocidad final es 16 m/s y recorrió 64 m.' },
  { consignaId: 'k3', esperado: 'logrado', texto: 'Uso el MRUV. v = a·t = 2 · 8 = 16 m/s. Para la distancia calculo la velocidad media (0 + 16)/2 = 8 m/s y multiplico por el tiempo: 8 m/s · 8 s = 64 m. Verifico con d = ½·a·t² = ½·2·64 = 64 m, da lo mismo. Velocidad final 16 m/s, distancia 64 m.' },
  { consignaId: 'k3', esperado: 'logrado', texto: 'Parte del reposo, entonces v0 = 0. Con v = v0 + a t: v = 2·8 = 16 m/s. Con x = ½ a t²: x = 0,5 · 2 · 64 = 64 m. Ambas con unidades del SI: m/s y m.' },
  { consignaId: 'k3', esperado: 'en_proceso', texto: 'v = 2 · 8 = 16 m/s y la distancia es 64 m.' },
  { consignaId: 'k3', esperado: 'en_proceso', texto: 'Uso v = v0 + a·t = 2·8 = 16 m/s. La distancia es d = ½·a·t² = ½·2·8² = 1·16 = 16 m. Respuesta: 16 m/s y 16 m.' },
  { consignaId: 'k3', esperado: 'en_proceso', texto: 'Primero la velocidad: v = a·t = 16 m/s. Después la distancia: d = v·t = 16 · 8 = 128 m. Entonces recorrió 128 metros.' },
  { consignaId: 'k3', esperado: 'inicial', texto: 'La velocidad es 2 + 8 = 10 m/s y la distancia es 10 · 8 = 80 m.' },
  { consignaId: 'k3', esperado: 'inicial', texto: 'No se puede calcular porque no dan la velocidad inicial ni la masa del auto.' },
  { consignaId: 'k4', esperado: 'logrado', texto: 'La idea central del fragmento es la crisis de autoridad: sin el rey, nadie sabe quién debe gobernar y hay posturas enfrentadas entre esperar y actuar. El contexto es la crisis de la monarquía española por la invasión napoleónica, que genera noticias tardías y confusas en el Río de la Plata en 1810. Se relaciona con la Revolución de Mayo porque ese debate en el Cabildo desemboca en el Cabildo Abierto del 22 de mayo y en la formación de la Primera Junta, que gobierna en nombre del rey cautivo.' },
  { consignaId: 'k4', esperado: 'logrado', texto: 'El texto muestra el debate sobre el gobierno en ausencia del monarca: unos prefieren esperar noticias y otros decidir ya. Lo ubico en la crisis de España tras la invasión francesa de 1808 y la caída de la Junta Central, que dejó sin legitimidad a las autoridades virreinales. Anticipa lo que pasó en mayo: el Cabildo Abierto, la discusión sobre quién podía reasumir el poder y la creación de la Primera Junta el 25 de mayo.' },
  { consignaId: 'k4', esperado: 'logrado', texto: 'Idea central: la discusión entre vecinos y comerciantes sobre quién gobierna cuando el rey no está. Contexto: la invasión napoleónica a España y la demora de las noticias que llegaban a Buenos Aires. Relación: es el escenario previo a la Revolución de Mayo; de ese debate salió el Cabildo Abierto y la Primera Junta, aunque todavía se juraba fidelidad a Fernando VII.' },
  { consignaId: 'k4', esperado: 'en_proceso', texto: 'El fragmento habla de que en el Cabildo discutían quién tenía que gobernar porque el rey no estaba. Tiene que ver con la Revolución de Mayo porque después se hizo la Primera Junta.' },
  { consignaId: 'k4', esperado: 'en_proceso', texto: 'Cuenta que había discusiones en 1810 y que las noticias de España llegaban tarde. Es importante porque fue un momento clave de la historia argentina.' },
  { consignaId: 'k4', esperado: 'inicial', texto: 'El fragmento trata sobre la Revolución Francesa de 1789 y la toma de la Bastilla, que cambió la monarquía.' },
  { consignaId: 'k4', esperado: 'inicial', texto: 'Está lindo el texto, me gustó cómo está escrito. Habla de noticias y de gente.' },
]
