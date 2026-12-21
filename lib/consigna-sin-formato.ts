/**
 * BW0 · Consignas que dependen de algo que no se ve.
 *
 * Caso real (Lengua): «Indicá en cada caso si la palabra subrayada presenta polisemia u
 * homonimia…» y en pantalla no había nada subrayado (toda la consigna salía en negrita). El
 * alumno no puede ni contestar. Lo mismo vale para «la imagen», «el gráfico», «el mapa» o «el
 * siguiente texto» cuando el texto no está escrito en la consigna.
 *
 * Guardia barata, sin IA, para después de generar: devuelve el problema o null. Quien llama
 * descarta la pregunta (cuestionario: el bucle pide otra; trabajo práctico: se saca la consigna).
 *
 * Criterio: conservador. Sólo cae lo que pide MIRAR algo que no está. Se queda lo que habla del
 * recurso en abstracto («el mapa conceptual que armaste», «¿para qué sirve subrayar?»,
 * «los títulos de libros se escriben en cursiva», «el gráfico de f(x) = 2x + 1» con la función escrita).
 */

export type ProblemaDeFormato = 'subrayado' | 'estilo' | 'color' | 'recurso-visual' | 'texto-ausente'

export const MOTIVO_DE_FORMATO: Record<ProblemaDeFormato, string> = {
  subrayado: 'pide mirar algo subrayado',
  estilo: 'pide mirar algo en negrita, cursiva o resaltado',
  color: 'pide mirar algo en un color',
  'recurso-visual': 'pide mirar una imagen, gráfico, mapa o tabla que no está',
  'texto-ausente': 'remite a un texto que no está escrito en la consigna',
}

const L = String.raw`\p{L}`
/** Palabra completa, con acentos. */
const pal = (fuente: string) => new RegExp(String.raw`(?<![${L}])(?:${fuente})(?![${L}])`, 'iu')

const SUBRAYADO = [
  // «la palabra subrayada», «lo subrayado», «las subrayadas». «el subrayado» (sustantivo) no cae.
  pal(String.raw`subrayad(?:a|as|os)`),
  /(?<![\p{L}])(?<!(?:el|del|un|al|ese|este|el uso del)\s)subrayado(?![\p{L}])/iu,
  // «Subrayá el verbo», «subraye cada…»: el alumno no puede subrayar.
  pal(String.raw`subray(?:á|a|e|en)\s+(?:la|el|las|los|cada|todas?|todos?)`),
]

const NORMA = /(?:se\s+(?:escrib|usa|utiliz|emplea|pon|coloca|marca|resalta)\w*|va(?:n)?|deben?|suele\w*|corresponde|pone[ns]?|poner|aplica[nr]?|convierte[n]?|convertir|formatea[nr]?|cambia[nr]?)\s+(?:[\p{L}\p{N}]+\s+){0,3}$/iu

const RESALTADO = [pal(String.raw`resaltad(?:a|as|o|os)`), pal(String.raw`resalt(?:á|a|e)\s+(?:la|el|las|los|cada)`), pal(String.raw`destacad(?:a|as|o|os)\s+en\s+(?:negrita|color|rojo|azul|verde|amarillo)`)]

const COLORES = String.raw`(?:rojo|roja|azul|verde|amarillo|amarilla|naranja|violeta|celeste|rosa|gris|marr[oó]n|negro|negra|color)`
const REFERENCIA = String.raw`(?:palabras?|frases?|expresi(?:ón|ones)|oraci(?:ón|ones)|textos?|fragmentos?|t[eé]rminos?|verbos?|sustantivos?|adjetivos?|partes?|letras?|n[uú]meros?|datos?|lo|los|las|marcad[oa]s?|escrit[oa]s?|resaltad[oa]s?|cuadrad[oa]s?|recuadros?|casillas?|celdas?|columnas?|filas?|renglon(?:es)?|rengl[oó]n|l[ií]neas?|t[ií]tulos?|c[ií]rculos?|flechas?)`

/** Mira lo que está antes del match: «los títulos se escriben en cursiva» es una norma, no una consigna. */
function esNorma(texto: string, indice: number): boolean {
  return NORMA.test(texto.slice(Math.max(0, indice - 40), indice))
}

function hayEstiloVisible(texto: string): boolean {
  for (const m of texto.matchAll(new RegExp(String.raw`(?<![${L}])en\s+(?:negritas?|cursivas?|it[aá]licas?|bastardillas?)(?![${L}])`, 'giu'))) {
    if (!esNorma(texto, m.index ?? 0)) return true
  }
  return false
}

function hayColorVisible(texto: string): boolean {
  const patrones = [
    new RegExp(String.raw`(?<![${L}])${REFERENCIA}\s+(?:(?:que\s+(?:está|están|aparece|aparecen)|escrit[oa]s?)\s+)?(?:en|de)\s+${COLORES}(?![${L}])`, 'giu'),
    new RegExp(String.raw`(?<![${L}])(?:marcad|pintad|coloread|subrayad)[oa]s?\s+(?:en|de|con)\s+${COLORES}(?![${L}])`, 'giu'),
  ]
  return patrones.some((p) => [...texto.matchAll(p)].some((m) => !esNorma(texto, m.index ?? 0)))
}

// ── Recursos visuales ────────────────────────────────────────────────────────
const VISUALES = String.raw`(?:imagen|im[aá]genes|gr[aá]fico|gr[aá]fica|mapa|tabla|esquema|diagrama|dibujo|fotograf[ií]a|foto|ilustraci[oó]n|infograf[ií]a|caricatura|historieta|vi[nñ]eta|afiche|cartel)`
/** Se nombran sólo con una marca de «mirá lo de arriba»: son palabras con muchos usos. */
const VISUALES_AMBIGUOS = String.raw`(?:figura|cuadro|plano)`
const MARCA = String.raw`(?:siguiente|adjunt[ao]s?|de\s+arriba|de\s+abajo|anterior|a\s+continuaci[oó]n|que\s+(?:ves|se\s+muestra|aparece|sigue|se\s+presenta|se\s+ve|acompa[nñ]a)|mostrad[ao]|presentad[ao])`
const ART = String.raw`(?:la|el|las|los|esta|este|estas|estos)`
const VERBO_MIRAR = String.raw`(?:observ|mir|analiz|interpret|le|consider|examin|identific|complet|us|utiliz)(?:á|a|é|e|ando|ando)`
const PREPOSICION_MIRAR = String.raw`(?:seg[uú]n|de\s+acuerdo\s+con|a\s+partir\s+de|observando|mirando|teniendo\s+en\s+cuenta|con\s+ayuda\s+de|con\s+base\s+en)`

/** «el mapa conceptual», «la tabla periódica», «la imagen poética»: hablan del recurso, no remiten a uno. */
const NO_ES_DEICTICO = String.raw`(?!\s+(?:conceptual(?:es)?|mental(?:es)?|peri[oó]dica|de\s+verdad|de\s+multiplicar|po[eé]tica|sensorial|visual(?:es)?|literaria|p[uú]blica|corporal|de\s+marca|que\s+(?:arm|constru|dibuj|hic|cre|elabor)\w*))`

function remiteAUnRecurso(texto: string): { nombre: string; indice: number }[] {
  const salida: { nombre: string; indice: number }[] = []
  const cierre = String.raw`(?![${L}])`
  const patrones = [
    // «el siguiente gráfico», «la imagen adjunta», «el gráfico que ves»
    new RegExp(String.raw`(?<![${L}])${ART}\s+(?:siguiente\s+)?(${VISUALES}|${VISUALES_AMBIGUOS})\s+${MARCA}${cierre}`, 'giu'),
    new RegExp(String.raw`(?<![${L}])(?:siguiente|presente|adjunt[ao])\s+(${VISUALES}|${VISUALES_AMBIGUOS})${cierre}${NO_ES_DEICTICO}`, 'giu'),
    // «Observá el mapa», «según la tabla», «a partir del gráfico»
    new RegExp(String.raw`(?<![${L}])(?:(?:${VERBO_MIRAR}|${PREPOSICION_MIRAR})\s+${ART}|(?:a\s+partir|con\s+ayuda)\s+del)\s+(${VISUALES})${cierre}${NO_ES_DEICTICO}(?!\s+de\s+[A-ZÁÉÍÓÚÑ])`, 'giu'),
  ]
  for (const p of patrones) for (const m of texto.matchAll(p)) salida.push({ nombre: (m[1] ?? '').toLowerCase(), indice: m.index ?? 0 })
  return salida
}

/** La consigna trae el contenido del recurso escrito: la función de un gráfico, las filas de una tabla. */
function recursoEscrito(nombre: string, texto: string): boolean {
  if (/gr[aá]fic[oa]|figura|plano/.test(nombre)) return /=/.test(texto) || /\bf\s*\(\s*\w\s*\)/i.test(texto)
  if (/tabla|cuadro|esquema|diagrama/.test(nombre)) return /\|/.test(texto) || texto.split('\n').filter((l) => l.trim()).length >= 3
  return false
}

// ── Texto al que se remite sin traerlo ───────────────────────────────────────
const TEXTOS = String.raw`(?:texto|fragmento|poema|p[aá]rrafo|cuento|relato|art[ií]culo|noticia|cita|extracto|pasaje|versos?|di[aá]logo|epígrafe|carta)`
const MARCA_TEXTO = String.raw`(?:siguiente|presente|anterior|de\s+arriba|a\s+continuaci[oó]n|adjunto)`

function remiteATextoAusente(texto: string): boolean {
  const cierre = String.raw`(?![${L}])`
  const patrones = [
    new RegExp(String.raw`(?<![${L}])${ART}\s+${MARCA_TEXTO}\s+${TEXTOS}${cierre}`, 'iu'),
    new RegExp(String.raw`(?<![${L}])(?:${ART}|del|al)\s+${TEXTOS}\s+${MARCA_TEXTO}${cierre}`, 'iu'),
    new RegExp(String.raw`(?<![${L}])(?:(?:seg[uú]n|de\s+acuerdo\s+con|a\s+partir\s+de)\s+${ART}|a\s+partir\s+del)\s+${TEXTOS}${cierre}(?!\s+(?:de|del|titulad|[«"“]))`, 'iu'),
  ]
  if (!patrones.some((p) => p.test(texto))) return false
  return !traeTextoCitado(texto)
}

/** Hay un texto escrito en la consigna: entre comillas, después de «:» o en otra línea. */
function traeTextoCitado(texto: string): boolean {
  return /[«"“][^»"”]{15,}[»"”]/u.test(texto) || /:\s*\S[\s\S]{39,}/u.test(texto) || /\n[^\n]{40,}/u.test(texto)
}

/** Sin los asteriscos del Markdown, para que «**subrayada**» se lea igual que «subrayada». */
const sinMarcas = (t: string) => t.replace(/[*_`]+/g, '')

/** null si la consigna se entiende tal como está escrita; si no, qué es lo que no se ve. */
export function problemaDeFormato(consigna: unknown): ProblemaDeFormato | null {
  if (typeof consigna !== 'string' || !consigna.trim()) return null
  const texto = sinMarcas(consigna)
  if (SUBRAYADO.some((p) => p.test(texto))) return 'subrayado'
  if (RESALTADO.some((p) => p.test(texto)) || hayEstiloVisible(texto)) return 'estilo'
  if (hayColorVisible(texto)) return 'color'
  for (const r of remiteAUnRecurso(texto)) {
    if (!recursoEscrito(r.nombre, texto)) return 'recurso-visual'
  }
  if (remiteATextoAusente(texto)) return 'texto-ausente'
  return null
}

export const consignaSinFormato = (consigna: unknown): boolean => problemaDeFormato(consigna) === null

/**
 * Regla para el prompt de generación (cuestionario y trabajo práctico): evitar el problema de raíz.
 * La guardia de arriba agarra lo que se escape.
 */
export const REGLA_SIN_FORMATO = `CONSIGNAS QUE SE ENTIENDEN SOLAS (la pantalla no muestra formato ni archivos):
- Nunca pidas mirar algo subrayado, en negrita, en cursiva, resaltado o en color, ni una imagen, un gráfico, un mapa, un esquema o una tabla que no esté escrito completo en la consigna.
- Para señalar una palabra o una frase, ponela entre comillas: «la palabra "banco"», no «la palabra subrayada».
- Si la consigna se apoya en un texto, un fragmento o un poema, escribilo entero dentro de la consigna; nunca digas «el siguiente texto» sin incluirlo.
- Si necesitás un gráfico o una tabla, describilo con palabras o escribí la función, los datos o las filas.`
