/**
 * BI0 · Los tres programas FICTICIOS de un profesorado de primaria. Datos inventados: instituto,
 * docente y cargas horarias no existen. La bibliografía cita obras públicas del área, sin copiar texto.
 * Es la fuente única: `generar.mjs` saca de acá el .md, el PDF y el DOCX.
 */
const INSTITUTO = 'Instituto de Formación Docente N.º 000 (ficticio)'
const CARRERA = 'Profesorado de Educación Primaria'
const DOCENTE = 'Docente Prueba AE (ficticio)'

export const PROGRAMAS = [
  {
    archivo: 'didactica-de-la-matematica',
    formatos: ['pdf', 'docx'],
    materia: 'Didáctica de la Matemática',
    instituto: INSTITUTO,
    carrera: CARRERA,
    curso: 'Segundo año · Régimen anual · 4 horas cátedra semanales',
    docente: DOCENTE,
    fundamentacion: [
      'La enseñanza de la matemática en la escuela primaria exige que el futuro docente comprenda cómo se construyen los conceptos y no solo cómo se resuelven las cuentas. Esta materia propone analizar situaciones de enseñanza, producciones de los alumnos y errores frecuentes, para tomar decisiones didácticas fundadas.',
      'Se trabaja desde la resolución de problemas como punto de partida del aprendizaje, con la lectura de propuestas curriculares y el análisis de secuencias para los dos ciclos de la escuela primaria.',
    ],
    objetivos: [
      'Analizar el sentido de los conocimientos matemáticos que se enseñan en la escuela primaria.',
      'Diseñar situaciones problemáticas adecuadas a distintos grados y anticipar las estrategias de los alumnos.',
      'Interpretar errores y producciones infantiles como fuente de información para la enseñanza.',
      'Planificar y evaluar secuencias de enseñanza de la matemática.',
    ],
    unidades: [
      {
        titulo: 'El número y el sistema de numeración',
        temas: [
          'Usos sociales del número: contar, ordenar, medir y codificar',
          'Los números naturales: recitado, conteo y comparación de cantidades',
          'El sistema de numeración decimal: agrupamientos y valor posicional',
          'Escritura y lectura de números de distinta cantidad de cifras',
          'Los sistemas de numeración no posicionales: el sistema romano',
          'Errores frecuentes en la apropiación de la numeración escrita',
        ],
        bibliografia: [
          'Brousseau, G. (2007). Iniciación al estudio de la teoría de las situaciones didácticas. Libros del Zorzal.',
          'Lerner, D. y Sadovsky, P. (1994). El sistema de numeración: un problema didáctico. En Parra, C. y Saiz, I. (comps.), Didáctica de matemáticas. Paidós.',
        ],
      },
      {
        titulo: 'Las operaciones con números naturales',
        temas: [
          'Sentidos de la suma y de la resta: problemas de cambio, composición y comparación',
          'Sentidos de la multiplicación: proporcionalidad, organizaciones rectangulares y combinatoria',
          'Sentidos de la división: reparto, partición y medida',
          'Cálculo mental y estrategias de cálculo aproximado',
          'Los algoritmos convencionales y su construcción en el aula',
          'La tabla pitagórica y el repertorio multiplicativo',
        ],
        bibliografia: [
          'Vergnaud, G. (1991). El niño, las matemáticas y la realidad. Trillas.',
          'Parra, C. (1994). Cálculo mental en la escuela primaria. En Parra, C. y Saiz, I. (comps.), Didáctica de matemáticas. Paidós.',
        ],
      },
      {
        titulo: 'Fracciones y decimales en la escuela primaria',
        temas: [
          'Los números racionales: por qué las fracciones son un problema de enseñanza',
          'Fracciones para repartir y para medir',
          'Equivalencia y comparación de fracciones',
          'Operaciones con fracciones: suma y resta con distintos denominadores',
          'Expresiones decimales: relación con la fracción decimal y con el dinero',
          'Orden y densidad de los decimales: ideas erróneas habituales',
        ],
        bibliografia: [
          'Brousseau, G.; Brousseau, N. y Warfield, V. (2014). Teaching Fractions through Situations: A Fundamental Experiment. Springer.',
          'Centeno Pérez, J. (1988). Números decimales: ¿por qué? ¿para qué? Síntesis.',
        ],
      },
      {
        titulo: 'Geometría, medida y planificación de la enseñanza',
        temas: [
          'Figuras y cuerpos geométricos: propiedades y construcciones con instrumentos',
          'Los niveles de razonamiento geométrico de Van Hiele',
          'Magnitudes y medida: longitud, capacidad, peso y tiempo',
          'Perímetro y área: la distinción entre ambos conceptos',
          'Planificación anual y secuencias didácticas en matemática',
          'Evaluación en matemática: criterios, instrumentos y devolución a los alumnos',
        ],
        bibliografia: [
          'Itzcovich, H. (2005). Iniciación al estudio didáctico de la Geometría. Libros del Zorzal.',
          'Chevallard, Y.; Bosch, M. y Gascón, J. (1997). Estudiar matemáticas: el eslabón perdido entre enseñanza y aprendizaje. ICE-Horsori.',
        ],
      },
    ],
    evaluacion: [
      'Dos parciales escritos con resolución y análisis de problemas.',
      'Un trabajo práctico grupal: diseño de una secuencia de cinco clases para un grado a elección.',
      'Observación de una clase de matemática y registro escrito.',
      'Para promocionar se requiere asistencia del 80 % y nota final de 7 o más. Quien no promociona rinde examen final oral.',
    ],
  },
  {
    archivo: 'psicologia-educacional',
    formatos: ['docx'],
    materia: 'Psicología Educacional',
    instituto: INSTITUTO,
    carrera: CARRERA,
    curso: 'Primer año · Régimen cuatrimestral · 3 horas cátedra semanales',
    docente: DOCENTE,
    fundamentacion: [
      'La materia ofrece a los futuros docentes un marco para comprender cómo aprenden los niños y cómo la escuela interviene en ese aprendizaje. Se estudian las grandes teorías del desarrollo y del aprendizaje y se las pone en diálogo con situaciones escolares.',
    ],
    objetivos: [
      'Comparar los aportes de las principales teorías psicológicas sobre el desarrollo y el aprendizaje.',
      'Reconocer la incidencia del contexto social y cultural en las trayectorias escolares.',
      'Analizar situaciones de aula desde categorías psicoeducativas.',
    ],
    unidades: [
      {
        titulo: 'El desarrollo cognitivo',
        temas: [
          'La psicología educacional como campo de conocimiento',
          'La teoría de Piaget: esquemas, asimilación y acomodación',
          'Los estadios del desarrollo cognitivo',
          'La teoría sociocultural de Vigotsky: mediación y zona de desarrollo próximo',
          'Diferencias entre las posturas de Piaget y de Vigotsky',
        ],
        bibliografia: [
          'Piaget, J. (1991). Seis estudios de psicología. Ariel.',
          'Vigotsky, L. S. (1979). El desarrollo de los procesos psicológicos superiores. Crítica.',
        ],
      },
      {
        titulo: 'Teorías del aprendizaje',
        temas: [
          'El conductismo: condicionamiento y refuerzo',
          'El aprendizaje significativo de Ausubel',
          'El aprendizaje por descubrimiento de Bruner',
          'Las concepciones de los alumnos y el cambio conceptual',
          'La motivación y las atribuciones en el aprendizaje escolar',
        ],
        bibliografia: [
          'Ausubel, D.; Novak, J. y Hanesian, H. (1983). Psicología educativa: un punto de vista cognoscitivo. Trillas.',
          'Bruner, J. (1988). Desarrollo cognitivo y educación. Morata.',
        ],
      },
      {
        titulo: 'El sujeto del aprendizaje en el contexto escolar',
        temas: [
          'La escuela como contexto de desarrollo',
          'Fracaso escolar y trayectorias educativas',
          'Diversidad y necesidades educativas en el aula',
          'Los vínculos en el aula: la autoridad pedagógica y la convivencia',
        ],
        bibliografia: [
          'Baquero, R. (1996). Vigotsky y el aprendizaje escolar. Aique.',
          'Terigi, F. (2009). Las trayectorias escolares: del problema individual al desafío de la política educativa. Ministerio de Educación.',
        ],
      },
    ],
    evaluacion: [
      'Un parcial escrito domiciliario sobre las unidades 1 y 2.',
      'Un análisis de caso escolar por escrito, con categorías de la materia.',
      'Coloquio final integrador. Asistencia mínima del 75 %.',
    ],
  },
  {
    archivo: 'alfabetizacion-inicial',
    formatos: ['pdf'],
    materia: 'Alfabetización Inicial',
    instituto: INSTITUTO,
    carrera: CARRERA,
    curso: 'Tercer año · Régimen anual · 4 horas cátedra semanales',
    docente: DOCENTE,
    fundamentacion: [
      'Alfabetizar es una de las tareas centrales de la escuela primaria. La materia aborda cómo los niños se apropian del sistema de escritura y del lenguaje escrito, y qué situaciones de enseñanza favorecen esa apropiación en el primer ciclo.',
    ],
    objetivos: [
      'Conocer las hipótesis que los niños elaboran sobre el sistema de escritura.',
      'Planificar situaciones de lectura y escritura con sentido para el primer ciclo.',
      'Evaluar los avances de los alumnos y organizar intervenciones docentes pertinentes.',
    ],
    unidades: [
      {
        titulo: 'La construcción del sistema de escritura',
        temas: [
          'Concepto de alfabetización inicial y alfabetización avanzada',
          'Los niveles de conceptualización de la escritura: presilábico, silábico, silábico-alfabético y alfabético',
          'Las escrituras espontáneas de los niños',
          'El nombre propio como palabra estable',
          'La conciencia fonológica y su relación con la escritura',
        ],
        bibliografia: [
          'Ferreiro, E. y Teberosky, A. (1979). Los sistemas de escritura en el desarrollo del niño. Siglo XXI.',
          'Ferreiro, E. (1997). Alfabetización: teoría y práctica. Siglo XXI.',
        ],
      },
      {
        titulo: 'La enseñanza de la lectura y la escritura',
        temas: [
          'Los métodos de alfabetización: sintéticos, analíticos y su discusión',
          'El docente como lector y escritor en el aula',
          'La lectura a través del docente y la lectura por sí mismos',
          'La escritura a través del docente: el dictado al maestro',
          'Las propuestas de escritura en pequeños grupos',
          'La organización de la biblioteca del aula',
        ],
        bibliografia: [
          'Lerner, D. (2001). Leer y escribir en la escuela: lo real, lo posible y lo necesario. Fondo de Cultura Económica.',
          'Kaufman, A. M. (1998). Alfabetización temprana... ¿y después? Santillana.',
        ],
      },
      {
        titulo: 'Planificación y evaluación de la alfabetización',
        temas: [
          'Las secuencias y los proyectos de lectura y escritura',
          'Las actividades habituales: la agenda y la correspondencia escolar',
          'Ortografía y reflexión sobre el lenguaje en el primer ciclo',
          'Los registros de seguimiento de los alumnos',
          'La evaluación diagnóstica y los informes a las familias',
        ],
        bibliografia: [
          'Castedo, M.; Molinari, C. y Siro, A. (1999). Enseñar y aprender a leer. Novedades Educativas.',
          'Teberosky, A. y Tolchinsky, L. (1995). Más allá de la alfabetización. Santillana.',
        ],
      },
    ],
    evaluacion: [
      'Un parcial escrito por cuatrimestre.',
      'Un portafolio con planificaciones y producciones de niños analizadas (con nombres ficticios).',
      'Examen final oral para quienes no promocionen. Asistencia mínima del 80 %.',
    ],
  },
]
