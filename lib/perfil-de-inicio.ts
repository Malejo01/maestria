import type { Modalidad } from '@/lib/modalidad'

/**
 * AN1 · El perfil del inicio del docente: qué lista ve primero. Es una
 * PREFERENCIA DE VISTA, separada de la modalidad (lib/modalidad.ts), que es la
 * que decide el cupo y el plan: elegir un perfil acá no cambia ninguno de los dos.
 *
 *  - alumnos: «Mis alumnos».
 *  - cursos:  «Mis cursos».
 *  - ambos:   las dos entradas en la barra.
 *
 * Sin preferencia guardada arranca según la modalidad (particular → alumnos;
 * curso o sin dato → cursos), así que a nadie se le pregunta de nuevo.
 *
 * Se guarda en el navegador (localStorage) y en una cookie con sólo el nombre
 * del perfil: la barra se dibuja en el servidor y necesita saberlo en el primer
 * pintado, sin desajuste de hidratación.
 */
export const PERFILES = ['alumnos', 'cursos', 'ambos'] as const
export type PerfilDeInicio = (typeof PERFILES)[number]

export const CLAVE_DE_PERFIL = 'maestria:inicio'
export const COOKIE_DE_PERFIL = 'maestria_inicio'

export function normalizarPerfil(valor: unknown): PerfilDeInicio | null {
  const limpio = typeof valor === 'string' ? valor.trim().toLowerCase() : valor
  return (PERFILES as readonly unknown[]).includes(limpio) ? (limpio as PerfilDeInicio) : null
}

export function perfilPorDefecto(modalidad: Modalidad | null | undefined): 'alumnos' | 'cursos' {
  return modalidad === 'particular' ? 'alumnos' : 'cursos'
}

export function perfilEfectivo(modalidad: Modalidad | null | undefined, guardado: PerfilDeInicio | null | undefined): PerfilDeInicio {
  return guardado ?? perfilPorDefecto(modalidad)
}

/** Qué lista abre «Alumnos/Cursos» cuando la URL no dice (`?vista=`). */
export function vistaPorDefecto(perfil: PerfilDeInicio, modalidad: Modalidad | null | undefined): 'alumnos' | 'grupos' {
  const base = perfil === 'ambos' ? perfilPorDefecto(modalidad) : perfil
  return base === 'alumnos' ? 'alumnos' : 'grupos'
}

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

function almacenDelNavegador(): Almacen | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** Lo que dice una cookie «a=b; c=d», o null. */
export function perfilDeLaCookie(cookie: string | null | undefined): PerfilDeInicio | null {
  const par = (cookie ?? '').split(';').map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE_DE_PERFIL}=`))
  return normalizarPerfil(par?.slice(COOKIE_DE_PERFIL.length + 1))
}

/**
 * La cookie es la fuente (la usa el servidor para dibujar la barra). Si no hay
 * cookie pero sí localStorage, se reescribe la cookie con ese valor, sin recargar.
 */
export function leerPerfilGuardado(
  almacen: Almacen | null = almacenDelNavegador(),
  cookie: string | null = typeof document === 'undefined' ? null : document.cookie,
): PerfilDeInicio | null {
  const deLaCookie = perfilDeLaCookie(cookie)
  if (deLaCookie) return deLaCookie
  let guardado: PerfilDeInicio | null = null
  try {
    guardado = normalizarPerfil(almacen?.getItem(CLAVE_DE_PERFIL))
  } catch {
    /* sin storage: no hay nada que recuperar */
  }
  if (guardado) escribirCookie(guardado)
  return guardado
}

export function cookieDePerfil(perfil: PerfilDeInicio, seguro = false): string {
  return `${COOKIE_DE_PERFIL}=${perfil}; path=/; max-age=31536000; samesite=lax${seguro ? '; secure' : ''}`
}

function escribirCookie(perfil: PerfilDeInicio): void {
  try {
    if (typeof document === 'undefined') return
    // Secure sólo en https: en http (desarrollo) el navegador la descartaría.
    document.cookie = cookieDePerfil(perfil, typeof location !== 'undefined' && location.protocol === 'https:')
  } catch {
    /* sin cookies: vale en esta visita */
  }
}

/** Guarda en localStorage y en la cookie. Nada de esto puede romper la pantalla. */
export function guardarPerfil(perfil: PerfilDeInicio, almacen: Almacen | null = almacenDelNavegador()): void {
  try {
    almacen?.setItem(CLAVE_DE_PERFIL, perfil)
  } catch {
    /* sin storage: vale por la cookie */
  }
  escribirCookie(perfil)
}
