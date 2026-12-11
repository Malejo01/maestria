import { codigoValido, normalizarCodigo } from '@/lib/codigos-descuento'

/**
 * BI4 · El código que llega en el link `/preparar?codigo=XXXX` (puro).
 *
 * Viaja en la URL hasta el ingreso (va dentro del `callbackUrl`) y, una vez
 * adentro, queda en `sessionStorage` de esa pestaña hasta que el alumno ve el
 * pase de su materia. Nada de esto decide un descuento: el monto y la validez
 * los calcula siempre el servidor con `validarCodigo`.
 */
export const CLAVE_DEL_CODIGO = 'maestria:codigo-del-link'

/** El código del link, normalizado; null si no viene o no tiene forma de código. */
export function codigoDelLink(valor: unknown): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor
  if (typeof texto !== 'string') return null
  const codigo = normalizarCodigo(texto)
  return codigoValido(codigo) ? codigo : null
}

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

/** Lo guarda en la pestaña. Un código sin forma de código no se guarda. */
export function guardarCodigo(almacen: Almacen | null | undefined, valor: unknown): string | null {
  const codigo = codigoDelLink(valor)
  if (!codigo || !almacen) return null
  try {
    almacen.setItem(CLAVE_DEL_CODIGO, codigo)
  } catch {
    /* modo privado o almacenamiento lleno: el link sigue funcionando sin el código guardado */
  }
  return codigo
}

export function codigoGuardado(almacen: Almacen | null | undefined): string | null {
  try {
    return codigoDelLink(almacen?.getItem(CLAVE_DEL_CODIGO))
  } catch {
    return null
  }
}

/** Cuánto dura el código guardado en el navegador (otra pestaña, otro día): 7 días. */
export const VIGENCIA_DEL_CODIGO_MS = 7 * 24 * 60 * 60 * 1000

/** La marca «viene de preparar» dura 2 horas: lo que tarda el alta, no más. */
export const VIGENCIA_DE_LA_MARCA_MS = 2 * 60 * 60 * 1000

/** localStorage, o null si el navegador no lo deja tocar (SecurityError, modo privado, servidor). */
export function almacenLocal(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** sessionStorage, o null si no está disponible. */
export function almacenSesion(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

type AlmacenCompleto = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Lo guarda también en el almacenamiento duradero (localStorage), con vencimiento. */
export function guardarCodigoConVencimiento(almacen: Almacen | null | undefined, valor: unknown, ahora: number = Date.now()): string | null {
  const codigo = codigoDelLink(valor)
  if (!codigo || !almacen) return null
  try {
    almacen.setItem(CLAVE_DEL_CODIGO, JSON.stringify({ codigo, vence: ahora + VIGENCIA_DEL_CODIGO_MS }))
  } catch {
    /* sin almacenamiento duradero: queda el de la pestaña */
  }
  return codigo
}

/** Lee el guardado duradero; vencido, roto o con forma rara vale null. */
export function codigoDuradero(almacen: Almacen | null | undefined, ahora: number = Date.now()): string | null {
  try {
    const crudo = almacen?.getItem(CLAVE_DEL_CODIGO)
    if (!crudo) return null
    const dato = JSON.parse(crudo) as { codigo?: unknown; vence?: unknown }
    if (typeof dato.vence !== 'number' || dato.vence <= ahora) return null
    return codigoDelLink(dato.codigo)
  } catch {
    return null
  }
}

/** Guarda en la pestaña y en el almacenamiento duradero. */
export function recordarCodigo(sesion: Almacen | null | undefined, duradero: Almacen | null | undefined, valor: unknown, ahora: number = Date.now()): string | null {
  const codigo = guardarCodigo(sesion, valor)
  guardarCodigoConVencimiento(duradero, valor, ahora)
  return codigo
}

/** Primero la pestaña; si no está, el duradero (si no venció). */
export function leerCodigo(sesion: Almacen | null | undefined, duradero: Almacen | null | undefined, ahora: number = Date.now()): string | null {
  return codigoGuardado(sesion) ?? codigoDuradero(duradero, ahora)
}

/** Se borra de los dos lugares al canjearlo. */
export function olvidarCodigo(sesion: Partial<AlmacenCompleto> | null | undefined, duradero: Partial<AlmacenCompleto> | null | undefined): void {
  for (const a of [sesion, duradero]) {
    try {
      a?.removeItem?.(CLAVE_DEL_CODIGO)
    } catch {
      /* nada que borrar */
    }
  }
}

/** Quien entra desde /preparar viene «a preparar un examen»: se recuerda hasta que termine el alta. */
export const CLAVE_VIENE_DE_PREPARAR = 'maestria:viene-de-preparar'

export function recordarVieneDePreparar(almacen: Almacen | null | undefined, ahora: number = Date.now()): void {
  try {
    almacen?.setItem(CLAVE_VIENE_DE_PREPARAR, String(ahora + VIGENCIA_DE_LA_MARCA_MS))
  } catch {
    /* sin almacenamiento: se ve la bienvenida de siempre */
  }
}

export function vieneDePreparar(almacen: Almacen | null | undefined, ahora: number = Date.now()): boolean {
  try {
    const vence = Number(almacen?.getItem(CLAVE_VIENE_DE_PREPARAR))
    return Number.isFinite(vence) && vence > ahora
  } catch {
    return false
  }
}

export function olvidarVieneDePreparar(almacen: Partial<AlmacenCompleto> | null | undefined): void {
  try {
    almacen?.removeItem?.(CLAVE_VIENE_DE_PREPARAR)
  } catch {
    /* nada */
  }
}

/** Qué bienvenida le toca a un alumno: la de siempre (3 pantallas) o la única de quien viene a preparar un examen. */
export function bienvenidaDelAlumno(viene: boolean): 'preparar' | 'completa' {
  return viene ? 'preparar' : 'completa'
}

/**
 * LS168 · ¿La pantalla en la que está es la vuelta de Google a /preparar? Es la señal que sobrevive cuando Google se abre en otro
 * navegador (por ejemplo, desde el de WhatsApp) y las marcas de localStorage no están: el `callbackUrl` es /preparar?codigo=…
 * Sólo decide qué bienvenida se ve; no toca el rol.
 */
export function esVueltaDePreparar(pathname: string | null | undefined): boolean {
  return pathname === '/preparar' || pathname === '/preparar/'
}

/** A dónde va la persona después de entrar: el paso del programa, con el código si lo hay. */
export function destinoDelPrograma(codigo: string | null): string {
  return codigo ? `/autodidacta?codigo=${encodeURIComponent(codigo)}` : '/autodidacta'
}

/** El ingreso con Google que vuelve a `/preparar` (con el código si lo hay). */
export function linkDeEntrada(codigo: string | null): string {
  const vuelta = codigo ? `/preparar?codigo=${encodeURIComponent(codigo)}` : '/preparar'
  return `/sign-in?rol=alumno&callbackUrl=${encodeURIComponent(vuelta)}`
}
