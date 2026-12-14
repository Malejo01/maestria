import { describe, expect, it } from 'vitest'
import { LARGO_TEMA_CORTO_ALUMNO, LARGO_TEMA_EN_BOTON, temaCortoParaAlumno } from './tema-corto'

const CASOS: Array<[string, string]> = [
  ['Clasificación biológica inicial: Semejanzas y diferencias entre vertebrados e invertebrados.', 'Clasificación biológica inicial'],
  ['Resistencia de los objetos según el material del cual están conformados.', 'Resistencia de los objetos según el material…'],
  ['Diversidad de plantas: Adaptaciones a los ambientes terrestres, acuáticos y aeroterrestres. Ciclo de vida.', 'Diversidad de plantas'],
  ['Sistemas del cuerpo humano: Localización y función general de órganos de sostén, digestivo, circulatorio, respiratorio, excretor y nervioso.', 'Sistemas del cuerpo humano'],
  ['El Sistema Solar: Clasificación astronómica de astros (Sol como estrella, planetas, satélites, cometas).', 'El Sistema Solar'],
  ['Niveles de organización biológica: Celular, tisular, de órganos, de aparatos, de individuo, población, comunidad, ecosistema y biosfera.', 'Niveles de organización biológica'],
  ['Energía: Fuentes (renovables, no renovables) y formas de energía. Transformación y degradación en la vida cotidiana.', 'Energía'],
  ['Modelo cinético corpuscular: Movimiento térmico, fuerzas de atracción y repulsión en la explicación de sólidos, líquidos y gases.', 'Modelo cinético corpuscular'],
  ['Diversidad ambiental en Salta: Ambientes de la Puna, Cordillera Oriental (valles y quebradas), Sierras Subandinas y Chaco Salteño.', 'Diversidad ambiental en Salta'],
  ['Las autonomías provinciales (1820-1850): El militarismo, surgimiento de caudillos, unitarios y federales.', 'Las autonomías provinciales'],
  ['La organización del Estado Nacional (1853-1880): Presidencias de Urquiza, Mitre, Sarmiento, Avellaneda.', 'La organización del Estado Nacional'],
  ['La crisis del 30 y sus consecuencias en Argentina: Caída del modelo agroexportador e inicio de la industrialización sustitutiva (ISI).', 'La crisis del 30 y sus consecuencias…'],
  ['Teatro: estructura dramática (acción cotidiana e imaginaria, sujeto, roles conocidos, argumento, cuentos breves).', 'Teatro'],
  ['Folklore: ornamentos. Folklore material: comidas y bebidas tradicionales.', 'Folklore'],
  ['Números racionales: expresiones decimales finitas y periódicas; su relación con fracciones', 'Números racionales'],
  ['Unidad III — Números racionales', 'Números racionales'],
  ['Unidad 3: Números racionales', 'Números racionales'],
  ['Ecuaciones (1.er grado) y sistemas', 'Ecuaciones y sistemas'],
  ['Función $f(x)=x^2: y$ y su gráfico: parábola', 'Función $f(x)=x^2: y$ y su gráfico'],
  ['Necesidades colectivas', 'Necesidades colectivas'],
  ['Educación sistemática actual vs. asistemática indígena', 'Educación sistemática actual vs. asistemática…'],
]

describe('temaCortoParaAlumno', () => {
  it.each(CASOS)('«%s»', (largo, corto) => {
    expect(temaCortoParaAlumno(largo)).toBe(corto)
  })

  it('nunca pasa del largo máximo ni deja un conector colgando', () => {
    for (const [largo] of CASOS) {
      const corto = temaCortoParaAlumno(largo)
      expect(corto.length).toBeLessThanOrEqual(LARGO_TEMA_CORTO_ALUMNO)
      expect(corto).not.toMatch(/(?:^|\s)(?:y|de|del|la|el|en|con|a|los|las)…?$/iu)
      expect(corto).not.toMatch(/[:;,]$/)
    }
  })

  it('es estable: un nombre corto queda igual', () => {
    expect(temaCortoParaAlumno('Fracciones equivalentes')).toBe('Fracciones equivalentes')
    expect(temaCortoParaAlumno(temaCortoParaAlumno(CASOS[3][0]))).toBe(temaCortoParaAlumno(CASOS[3][0]))
  })

  it('nunca devuelve un $ sin cerrar', () => {
    const largo = 'Cálculo del área bajo la curva $\int_0^1 x^2 \, dx$ con sumas de Riemann y límites'
    const corto = temaCortoParaAlumno(largo)
    expect((corto.match(/\$/g) ?? []).length % 2).toBe(0)
  })

  it('vacío o nulo da vacío y no rompe con decimales', () => {
    expect(temaCortoParaAlumno('')).toBe('')
    expect(temaCortoParaAlumno(null)).toBe('')
    expect(temaCortoParaAlumno('Números 3.5 y 2.5 en la recta')).toBe('Números 3.5 y 2.5 en la recta')
  })
})

describe('LS16 · el tema en un botón de práctica', () => {
  it('con LARGO_TEMA_EN_BOTON un tema de 70 caracteres entra entero; con el largo de siempre se corta', () => {
    const tema = 'Distinción del tipo de número en función de su representación decimal'
    expect(temaCortoParaAlumno(tema).endsWith('…')).toBe(true)
    expect(temaCortoParaAlumno(tema, LARGO_TEMA_EN_BOTON)).toBe(tema)
  })
})
