/**
 * Reglas del sistema de diseño que se pueden comprobar leyendo el repo.
 *
 * Son chequeos léxicos, mismo enfoque que tests/migrations.test.ts: no prueban
 * que una pantalla se vea bien, prueban que no se cuele lo que el sistema
 * prohíbe (design-reference/README.md, "Las tres reglas que más se incumplen").
 *
 * Desde el bloque 6 el alcance es toda la app: `app/` y `components/` enteros,
 * menos los primitivos vendored de `components/ui/`. El pase que llevó las
 * pantallas viejas a los tokens está en scripts/codemod-tokens.py.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COLOR_DE_BARRA_DEL_NAVEGADOR } from '@/lib/tema'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

const ZONAS_REDISENADAS = ['app', 'components', 'lib/textos.ts', 'lib/navegacion.ts']

/** Los primitivos de shadcn son vendored: no se reescriben ni se revisan acá. */
const VENDORED = 'components/ui/'

/**
 * Lo que queda afuera, y por qué. La lista no crece sin un motivo escrito.
 */
const FUERA_DE_ALCANCE = [
  // Es la paleta: el único lugar donde los hexadecimales son el contenido.
  'app/tokens.css',
  // Conecta roles con tokens y anula las sombras del tema; tiene su propio test abajo.
  'app/globals.css',
  // Se muestra cuando la hoja de estilos no cargó: no hay variables que leer.
  'app/global-error.tsx',
]

/** Las rutas de la API no dibujan nada: sus cadenas son prompts y mensajes, no interfaz. */
const NO_ES_INTERFAZ = 'app/api/'

function archivosDe(ruta: string): string[] {
  const absoluta = join(RAIZ, ruta)
  if (statSync(absoluta).isFile()) return [ruta]
  return readdirSync(absoluta).flatMap((nombre) => archivosDe(join(ruta, nombre)))
}

/**
 * Archivos que viven en una zona rediseñada pero todavía traen la presentación
 * vieja, movida tal cual al partir app/(app)/teacher/page.tsx. Cada uno sale
 * de esta lista cuando su bloque lo rehace; la lista sólo puede achicarse.
 */
const TODAVIA_VIEJOS: string[] = [
]

const FUENTES = ZONAS_REDISENADAS.flatMap(archivosDe)
  // En Windows `join` devuelve barras invertidas.
  .map((ruta) => ruta.split('\\').join('/'))
  .filter(
    (ruta) =>
      /\.(tsx?|css)$/.test(ruta) &&
      !/\.test\.tsx?$/.test(ruta) &&
      !TODAVIA_VIEJOS.includes(ruta) &&
      !FUERA_DE_ALCANCE.includes(ruta) &&
      !ruta.startsWith(VENDORED) &&
      !ruta.startsWith(NO_ES_INTERFAZ),
  )

/** Saca comentarios: una regla citada en un comentario no es una violación. */
function sinComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function infractores(patron: RegExp): string[] {
  return FUENTES.filter((ruta) => patron.test(sinComentarios(leerFuente(join(RAIZ, ruta), 'utf8'))))
}

describe('sistema de diseño — lo ya rediseñado', () => {
  it('hay fuentes que revisar (si esto da 0, el test no está mirando nada)', () => {
    expect(FUENTES.length).toBeGreaterThan(10)
  })

  it('ningún hexadecimal suelto: todo color es un token', () => {
    expect(infractores(/#[0-9a-fA-F]{3,8}\b/)).toEqual([])
  })

  it('ningún color en rgb(), hsl() u oklch() escrito a mano', () => {
    expect(infractores(/\b(rgba?|hsla?|oklch)\(/)).toEqual([])
  })

  it('bordes, no sombras', () => {
    expect(infractores(/\bshadow-(?!none)|box-shadow|drop-shadow/)).toEqual([])
  })

  it('sin degradés', () => {
    expect(infractores(/bg-gradient|bg-linear|linear-gradient|radial-gradient/)).toEqual([])
  })

  it('contraste AA: un fondo tenue de un color no lleva texto de ese mismo color (en claro da menos de 4,5:1)', () => {
    // Medido con app/tokens.css, en claro, para texto de 12 a 14 px sobre las tres superficies: color/10 da 4,0 a 4,5:1; color/15 y color/20, 3,5 a 4,2:1
    // (primario, flojo y logrado dan parecido). En oscuro pasan (4,2 a 7:1, salvo /20 sobre superficie-suave). Por eso el texto va en `text-texto` (más de 12:1)
    // y el color queda en el borde o en un ícono. Se mira el mismo className: cualquier opacidad y también `text-[var(--accion)]`.
    const color = '(?:primary|accion|flojo|logrado)'
    const fondo = new RegExp(String.raw`bg-${color}/(?:\d+|\[[^\]]+\])`)
    const texto = new RegExp(String.raw`(?<![-:/\w])text-(?:${color}|\[var\(--(?:accion|flojo|logrado)\)\])(?![-/\w])`)
    const mismo = (codigo: string) => (codigo.match(/(?:"[^"\n]*"|'[^'\n]*'|`[^`]*`)/g) ?? []).some((c) => fondo.test(c) && texto.test(c))
    expect(FUENTES.filter((ruta) => mismo(sinComentarios(leerFuente(join(RAIZ, ruta), 'utf8'))))).toEqual([])
  })

  it('nunca rojo: lo flojo es naranja y sale del token', () => {
    expect(infractores(/\b(text|bg|border)-(red|rose|pink)-\d/)).toEqual([])
  })

  it('toda animación es de Framer Motion: ni animate-* de Tailwind ni @keyframes', () => {
    expect(infractores(/\banimate-(spin|pulse|bounce|ping|shake|in|out)\b|@keyframes/)).toEqual([])
  })

  // Lo que se mueve SIN pasar por Framer Motion no puede consultar
  // useReducedMotion(): tiene su propia forma de respetar la preferencia, y
  // estos dos tests son los que la sostienen (accesibilidad.md, "Movimiento").
  it('el papel picado no se dispara con prefers-reduced-motion', () => {
    const conConfetti = FUENTES.filter((ruta) => /\bconfetti\(/.test(sinComentarios(leerFuente(join(RAIZ, ruta), 'utf8'))))
    expect(conConfetti.length).toBeGreaterThan(0)
    for (const ruta of conConfetti) {
      const codigo = sinComentarios(leerFuente(join(RAIZ, ruta), 'utf8'))
      const llamadas = codigo.match(/\bconfetti\(\{[\s\S]*?\}\)/g) ?? []
      expect(llamadas.length, ruta).toBeGreaterThan(0)
      for (const llamada of llamadas) expect(llamada, ruta).toContain('disableForReducedMotion: true')
    }
  })

  it('globals.css apaga las transiciones y animaciones de CSS con prefers-reduced-motion', () => {
    const css = sinComentarios(leerFuente(join(RAIZ, 'app/globals.css'), 'utf8'))
    const bloque = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/)?.[0] ?? ''
    expect(bloque).toContain('transition-duration: 0.01ms !important')
    expect(bloque).toContain('animation-duration: 0.01ms !important')
  })

  it('nada de role="button" sobre un div o un span', () => {
    expect(infractores(/role=["']button["']/)).toEqual([])
  })

  it('nunca emojis en la interfaz', () => {
    expect(infractores(/\p{Extended_Pictographic}/u)).toEqual([])
  })
})

describe('tokens', () => {
  const tokens = leerFuente(join(RAIZ, 'app/tokens.css'), 'utf8')

  /** Valor de un token dentro del bloque que arranca en `selector`. */
  function valor(selector: string, token: string): string | undefined {
    const desde = tokens.indexOf(selector)
    const bloque = tokens.slice(desde, tokens.indexOf('}', desde))
    return bloque.match(new RegExp(`--${token}:\\s*([^;]+);`))?.[1]?.trim()
  }

  it('el color de la barra del navegador es el espejo de superficie-base en cada modo', () => {
    expect(COLOR_DE_BARRA_DEL_NAVEGADOR.claro).toBe(valor('[data-theme="claro"]', 'superficie-base'))
    expect(COLOR_DE_BARRA_DEL_NAVEGADOR.oscuro).toBe(valor('[data-theme="oscuro"]', 'superficie-base'))
  })

  it('app/tokens.css sigue siendo el archivo generado, sin ediciones a mano encima', () => {
    expect(tokens.startsWith('/* MaestrIA — generado desde tokens.json.')).toBe(true)
  })

  it('globals.css no define ningún color propio: sólo conecta roles con tokens', () => {
    const globals = sinComentarios(leerFuente(join(RAIZ, 'app/globals.css'), 'utf8'))
    expect(globals).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(globals).not.toMatch(/\boklch\(/)
  })
})

/**
 * H2: la regla de emojis de B3 ("en la interfaz, ninguno; sólo dentro del
 * contenido que genera la IA para Primario") miraba `app/` y `components/`,
 * pero hay textos de interfaz que se arman en `lib/`: el aviso de tope de la
 * IA (lib/ai-rate-limit.ts), los cortes, los textos. Por ahí se coló el 🌱 del
 * tope de Primario, con un test que lo exigía.
 *
 * Acá se mira todo `lib/` y `hooks/`, menos lo que es contenido o pedido a la
 * IA —los prompts, que sí llevan emojis de ejemplo para Primario— y las
 * herramientas de QA, que no le muestran nada a nadie.
 */
const LIB_QUE_NO_ES_INTERFAZ = [
  // Arma los prompts por nivel (con los emojis de ejemplo de Primario) y
  // `quitarEmojis`, que los nombra para sacarlos.
  'lib/education-context.ts',
  // Prompts de generación.
  'lib/quiz-generation.ts',
  // Agentes y reportes de QA: corren a mano, no llegan a la interfaz.
  'lib/qa/',
]

/** Símbolos que son contenido y no emoji para esta regla (voz-y-textos.md, "Emojis"). */
const SIMBOLOS_DE_CONTENIDO = /[↔©™]/gu

const FUENTES_LIB = ['lib', 'hooks']
  .flatMap(archivosDe)
  .map((ruta) => ruta.split('\\').join('/'))
  .filter(
    (ruta) =>
      /\.tsx?$/.test(ruta) &&
      !/\.test\.tsx?$/.test(ruta) &&
      !LIB_QUE_NO_ES_INTERFAZ.some((fuera) => ruta === fuera || (fuera.endsWith('/') && ruta.startsWith(fuera))),
  )

describe('emojis — los textos de interfaz que viven en lib/ (H2)', () => {
  it('hay archivos que revisar', () => {
    expect(FUENTES_LIB).toContain('lib/ai-rate-limit.ts')
    expect(FUENTES_LIB).toContain('lib/textos.ts')
  })

  it('ninguno, tampoco en lib/ ni en hooks/', () => {
    const conEmoji = FUENTES_LIB.filter((ruta) =>
      /\p{Extended_Pictographic}/u.test(
        sinComentarios(leerFuente(join(RAIZ, ruta), 'utf8')).replace(SIMBOLOS_DE_CONTENIDO, ''),
      ),
    )
    expect(conEmoji).toEqual([])
  })
})

/**
 * Tanda AF — las pantallas que terminan de pasar al sistema nuevo.
 *
 * La regla de arriba ya mira todo `app/` y `components/`; esto fija QUÉ pantallas
 * son, para que un renombre o un movimiento de archivo no las saque de la mira
 * sin que nadie lo note, y suma lo que la regla léxica no ve (patrones viejos).
 *
 * tw-animate-css se queda: lo usan los primitivos de `components/ui/`
 * (`data-[state=open]:animate-in`, `zoom-in`, `fade-in`: dialog, sheet, select,
 * popover, tooltip, toast, accordion, drawer...) y algunos componentes. Sacarlo
 * quita la animación de entrada y salida de los diálogos sin que falle nada.
 */
const PANTALLAS_AF = [
  'components/docente/mis-grupos.tsx',
  'components/teacher-subject-wizard.tsx',
  'components/docente/mis-materias.tsx',
  'components/quiz-engine.tsx',
  'components/results-screen.tsx',
  'app/(app)/practicar/practicar-cliente.tsx',
  'app/(app)/history/page.tsx',
]

/**
 * Los `<Card ...>` cuyas props llevan onClick u onDoubleClick. Recorre las props
 * respetando las llaves (un `=>` o un `>` dentro de `{}` no cierra la etiqueta).
 */
function tarjetasConClic(codigo: string): string[] {
  const halladas: string[] = []
  for (const inicio of codigo.matchAll(/<Card\b/g)) {
    let i = (inicio.index ?? 0) + 5
    let profundidad = 0
    while (i < codigo.length) {
      const c = codigo[i]
      if (c === '{') profundidad++
      else if (c === '}') profundidad--
      else if (c === '>' && profundidad === 0 && codigo[i - 1] !== '=') break
      i++
    }
    const props = codigo.slice((inicio.index ?? 0), i)
    if (/\bon(Double)?Click\b/.test(props)) halladas.push(props.slice(0, 60))
  }
  return halladas
}

const leer = (ruta: string) => sinComentarios(leerFuente(join(RAIZ, ruta), 'utf8'))

describe('sistema de diseño — las pantallas de la tanda AF', () => {
  it.each(PANTALLAS_AF)('%s está dentro de lo que se revisa', (ruta) => {
    expect(FUENTES).toContain(ruta)
  })

  it('ninguna de las pantallas está en TODAVIA_VIEJOS', () => {
    for (const ruta of PANTALLAS_AF) expect(TODAVIA_VIEJOS).not.toContain(ruta)
  })

  it('AF4: ninguna fuente importa ni nombra math-background (el fondo es el plano de la superficie)', () => {
    const conFondoViejo = FUENTES.filter((ruta) => /math-background|MathBackground/.test(leer(ruta)))
    expect(conFondoViejo).toEqual([])
  })

  it('AF4: components/math-background.tsx ya no existe', () => {
    expect(existsSync(join(RAIZ, 'components/math-background.tsx'))).toBe(false)
  })

  it('AF3: Mis materias no usa un Card con onClick ni onDoubleClick (la tarjeta es un botón de verdad)', () => {
    expect(tarjetasConClic(leer('components/docente/mis-materias.tsx'))).toEqual([])
  })

  it('AF3: el detector de Card con onClick funciona (un Card con onClick se detecta)', () => {
    expect(tarjetasConClic('<Card className="a" onClick={() => x()}>')).toHaveLength(1)
    expect(tarjetasConClic('<Card\n  key={1}\n  className={`${a ? 1 : 2}`}\n  onDoubleClick={() => y()}\n>')).toHaveLength(1)
    expect(tarjetasConClic('<Card className="a"><button onClick={() => x()} /></Card>')).toEqual([])
  })
})

/**
 * LS178 · Las pantallas de «programas compartidos» (tanda BR). La regla léxica de arriba ya mira todo `app/` y `components/`; esto
 * fija QUÉ pantallas son, para que un movimiento de archivo no las saque de la mira, y comprueba que sus textos viven en `lib/textos.ts`.
 *
 * Las de BR2, BR3 y BR4 se suman a esta lista cuando entren a `loop4` (hoy están en sus ramas; se las revisó con las mismas reglas y pasan):
 *  - `app/(publica)/preparar/pagina-del-programa.tsx`, `app/(publica)/preparar/empezar-con-el-programa.tsx` (BR2);
 *  - `components/admin/alumnos-del-programa.tsx`, `components/autodidacta/compartir-con-profe.tsx` (BR3);
 *  - `components/autodidacta/encuesta.tsx`, `app/admin/opiniones/page.tsx` (BR4).
 */
const PANTALLAS_BR = [
  'app/admin/programas/page.tsx',
  'app/admin/programas/[clave]/page.tsx',
  'components/admin/subir-programas.tsx',
  'components/admin/editor-de-programa.tsx',
  'components/admin/compartir-programa.tsx',
]

describe('sistema de diseño — las pantallas de la tanda BR (LS178)', () => {
  it.each(PANTALLAS_BR)('%s está dentro de lo que se revisa', (ruta) => {
    expect(FUENTES).toContain(ruta)
  })

  it('ninguna está en TODAVIA_VIEJOS', () => {
    for (const ruta of PANTALLAS_BR) expect(TODAVIA_VIEJOS).not.toContain(ruta)
  })

  it('sus textos van en lib/textos.ts: ni un rótulo ni un aria-label en español escrito en el archivo', () => {
    // Texto de JSX entre una etiqueta que abre y una que cierra, con inicial mayúscula (los genéricos y las flechas no cuentan).
    const conLiteral = PANTALLAS_BR.filter((ruta) => /(aria-label|placeholder|title)="[^"]*[a-záéíóú]{3,}|(?<![=\-])>\s*[A-ZÁÉÍÓÚ¿¡][^<>{}();=]*[a-záéíóú]{3,}[^<>{}]*<\//.test(leer(ruta)))
    expect(conLiteral).toEqual([])
  })
})

/**
 * COM4b · La sección «Calendario» del admin de institutos. Valores solo de tokens (la regla léxica de arriba ya mira todo `components/`),
 * textos en `lib/textos.ts` y, si algún día se anima con Framer Motion, con `useReducedMotion`.
 */
const PANTALLAS_COM4B = ['components/admin/instituciones/calendario-del-instituto.tsx']

describe('sistema de diseño — el calendario del instituto (COM4b)', () => {
  it.each(PANTALLAS_COM4B)('%s está dentro de lo que se revisa y no es de lo viejo', (ruta) => {
    expect(FUENTES).toContain(ruta)
    expect(TODAVIA_VIEJOS).not.toContain(ruta)
  })

  it('sin hexadecimales, sombras, degradés ni rojo escrito, ni texto de interfaz en el archivo', () => {
    for (const ruta of PANTALLAS_COM4B) {
      const fuente = leer(ruta)
      expect(fuente, ruta).not.toMatch(/#[0-9a-fA-F]{3,8}\b|shadow-\[|gradient|\bred-\d|rgb\(|hsl\(/)
      expect(/(aria-label|placeholder|title)="[^"]*[a-záéíóú]{3,}|(?<![=\-])>\s*[A-ZÁÉÍÓÚ¿¡][^<>{}();=]*[a-záéíóú]{3,}[^<>{}]*<\//.test(fuente), ruta).toBe(false)
    }
  })

  it('si usa Framer Motion, usa useReducedMotion', () => {
    for (const ruta of PANTALLAS_COM4B) {
      const fuente = leer(ruta)
      if (/framer-motion/.test(fuente)) expect(fuente, ruta).toContain('useReducedMotion')
    }
  })
})

/**
 * COM7 · El informe del piloto para el instituto: una hoja imprimible hecha con tokens (sin librería de PDF). Lo que es de pantalla
 * (volver, turnos, el botón) lleva `print:hidden`, cada materia no se parte entre páginas y nada trae un color, una sombra ni un texto escritos.
 */
const PANTALLAS_COM7 = [
  'app/admin/instituciones/[id]/informe/page.tsx',
  'components/admin/instituciones/informe-del-piloto.tsx',
  'components/admin/instituciones/imprimir-el-informe.tsx',
]

describe('sistema de diseño — el informe del piloto (COM7)', () => {
  it.each(PANTALLAS_COM7)('%s está dentro de lo que se revisa y no es de lo viejo', (ruta) => {
    expect(FUENTES).toContain(ruta)
    expect(TODAVIA_VIEJOS).not.toContain(ruta)
  })

  it('sin hexadecimales, sombras, degradés ni rojo escrito, ni texto de interfaz en el archivo', () => {
    for (const ruta of PANTALLAS_COM7) {
      const fuente = leer(ruta)
      expect(fuente, ruta).not.toMatch(/#[0-9a-fA-F]{3,8}\b|shadow-\[|gradient|\bred-\d|rgb\(|hsl\(/)
      expect(/(aria-label|placeholder|title)="[^"]*[a-záéíóú]{3,}|(?<![=\-])>\s*[A-ZÁÉÍÓÚ¿¡][^<>{}();=]*[a-záéíóú]{3,}[^<>{}]*<\//.test(fuente), ruta).toBe(false)
    }
  })

  it('la hoja de impresión: lo de pantalla no sale en el papel, la página no tiene tope de ancho y cada materia entera', () => {
    const hoja = leer('components/admin/instituciones/informe-del-piloto.tsx')
    expect(hoja).toContain('print:hidden')
    expect(hoja).toContain('print:break-inside-avoid')
    expect(leer('components/admin/instituciones/imprimir-el-informe.tsx')).toContain('print:hidden')
    expect(leer('app/admin/instituciones/[id]/informe/page.tsx')).toContain('print:max-w-none')
  })

  it('no usa una librería de PDF', () => {
    for (const ruta of PANTALLAS_COM7) expect(leer(ruta), ruta).not.toMatch(/jspdf|pdfkit|pdf-lib|react-pdf|puppeteer/i)
  })

  it('si usa Framer Motion, usa useReducedMotion', () => {
    for (const ruta of PANTALLAS_COM7) {
      const fuente = leer(ruta)
      if (/framer-motion/.test(fuente)) expect(fuente, ruta).toContain('useReducedMotion')
    }
  })
})
