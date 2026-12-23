import { expect, type Locator, type Page } from '@playwright/test'

/**
 * BW1 · La portada del portal (`/i/<slug>`) va por pasos: carrera -> «¿De qué año querés practicar?» -> materias.
 * Estas ayudas la recorren; las usan los specs que entran al portal para abrir una materia.
 */
export const CARRERAS_DEMO = ['Profesorado de Educación Primaria (ficticio)', 'Profesorado de Matemática (ficticio)']
const ANIO = /^(\d\.(er|º) año|Otras materias)$/

export const botonDeCarrera = (p: Page, c: string) => p.getByRole('button', { name: new RegExp(c.replace(/[()]/g, '\\$&')) })
export const volverA = (p: Page, destino: 'carrera' | 'anio') =>
  p.getByRole('button', { name: destino === 'carrera' ? 'Volver a elegir la carrera' : 'Volver a elegir el año' })
export const tarjeta = (p: Page, nombre: string) => p.getByRole('button', { name: new RegExp(`^${nombre}`) })

/**
 * Recorre todos los pasos desde el de la carrera. Con `hasta`, se queda en el año donde aparece esa materia y devuelve `[hasta]`.
 * Con `alVer`, llama a esa función en cada año (para revisar lo que se ve) antes de volver.
 */
export async function recorrerPasos(
  p: Page,
  opciones: { hasta?: string; materias?: string[]; carreras?: string[]; alVer?: (p: Page) => Promise<void>; tocar?: (l: Locator) => Promise<void> } = {},
): Promise<string[]> {
  const { hasta, materias = [], carreras = CARRERAS_DEMO, alVer, tocar = (l: Locator) => l.click() } = opciones
  const vistas: string[] = []
  // Con una sola carrera y un solo año, la portada muestra las materias directo (sin pasos): no hay nada que tocar.
  await p.getByRole('heading', { level: 1 }).first().waitFor()
  if (hasta && (await tarjeta(p, hasta).count()) && !(await botonDeCarrera(p, carreras[0]).count())) return [hasta]
  for (const c of carreras) {
    await tocar(botonDeCarrera(p, c))
    const cuantos = await p.getByRole('button', { name: ANIO }).count()
    for (let i = 0; i < cuantos; i++) {
      await tocar(p.getByRole('button', { name: ANIO }).nth(i))
      await expect(volverA(p, 'anio')).toBeVisible()
      if (hasta && (await tarjeta(p, hasta).count())) return [hasta]
      for (const m of materias) if (await tarjeta(p, m).count()) vistas.push(m)
      await alVer?.(p)
      await tocar(volverA(p, 'anio'))
    }
    await tocar(volverA(p, 'carrera'))
  }
  return vistas
}

/** Desde el paso de la carrera, llega al año de la materia (queda lista para tocar su tarjeta). */
export async function llegarA(p: Page, materia: string, opciones: { carreras?: string[]; tocar?: (l: Locator) => Promise<void> } = {}) {
  const [encontrada] = await recorrerPasos(p, { hasta: materia, ...opciones })
  expect(encontrada, `la materia «${materia}» no aparece en ningún año`).toBe(materia)
}
