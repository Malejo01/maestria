import { z } from 'zod'

/** Un id de ruta válido es un entero positivo escrito solo con dígitos ("abc", "1.5", "-3" o "0" no lo son). */
export function idPositivoDeRuta(valor: string): number | null {
  if (!/^\d+$/.test(valor)) return null
  const n = Number(valor)
  return esIdDeLaBase(n) ? n : null
}

/**
 * LS298 · Los ids de la base son int4: uno más grande no puede existir, y mandarlo a una consulta da un error de
 * Postgres («out of range for type integer») que la ruta devolvía como 500. Se corta antes: 400 o 404.
 */
export const ID_MAXIMO_DE_LA_BASE = 2_147_483_647

/** Un entero positivo que entra en un int4. Lo usan las rutas en vez de `Number.isInteger(n) && n > 0`. */
export function esIdDeLaBase(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= ID_MAXIMO_DE_LA_BASE
}

/**
 * LS335 · El id de la base que viene en un segmento de la ruta, o null. A diferencia de `idPositivoDeRuta` no exige
 * que sean solo dígitos (`Number('1e3')` pasa): es el comportamiento que tenían las copias de cada ruta.
 */
export function idDeLaBaseDeRuta(valor: string): number | null {
  const id = Number(valor)
  return esIdDeLaBase(id) ? id : null
}

/** LS298b · Largo máximo de un id de usuario (texto). Los reales miden menos de 40. */
export const ID_DE_TEXTO_MAXIMO = 200

/**
 * Un id de texto (de usuario) que puede existir: de 1 a 200 caracteres y sin caracteres de control. Con un NUL
 * (\u0000) Postgres falla («invalid byte sequence») y la ruta lo devolvía como 500; con miles de caracteres es basura.
 */
export function esIdDeTexto(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.length > 0 && valor.length <= ID_DE_TEXTO_MAXIMO && !/[\u0000-\u001f\u007f]/.test(valor)
}

/**
 * LS354 · El id de usuario que viaja en la URL de una página (`/teacher/alumnos/<id>`), ya decodificado, o null si es basura:
 * un `%` mal escapado (`decodeURIComponent` lanza URIError y la página daba 500), un NUL o un largo absurdo. La página llama a
 * `notFound()` con el null.
 */
export function idDeTextoDeRuta(crudo: string): string | null {
  let valor: string
  try {
    valor = decodeURIComponent(crudo)
  } catch {
    return null
  }
  return esIdDeTexto(valor) ? valor : null
}

/** El mismo chequeo para un esquema zod de cuerpo. */
export const idDeTextoSchema = z.string().refine(esIdDeTexto, 'Id inválido')
