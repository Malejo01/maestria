'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useSession } from 'next-auth/react'

/** Cuánto se espera, como máximo, a que la sesión termine de leerse. */
const ESPERA_MAXIMA_MS = 8000

/**
 * Pide que el JWT se vuelva a armar leyendo la base.
 *
 * El rol, `isOnboarded`, el nivel y el año viajan cacheados en el token
 * (callback `jwt` de auth.ts), y auth.ts los re-lee de la base sólo cuando el
 * disparador es `'update'`.
 *
 * ─── Por qué existe este hook y no se llama a `update()` directo ─────────────
 * En Auth.js v5, `useSession().update()` SIN argumento no dispara nada: hace
 * un GET común de la sesión y devuelve el token tal como estaba
 * (node_modules/next-auth/react.js: `typeof data === "undefined" ? undefined :
 * { body: … }`). Sólo con un argumento hace el POST que el servidor marca como
 * `trigger: 'update'`.
 *
 * El repo llamaba a `update()` pelado en tres lugares —al terminar la
 * bienvenida, al cambiar de rol y al detectar un perfil desactualizado— y en
 * los tres el token quedaba viejo sin avisar. No se notaba porque la barra
 * vieja leía el rol de otra fuente y el gate de onboarding tenía un
 * `forceOnboarded` que tapaba el síntoma. Se notó el 15/11/2026, cuando la
 * raíz del sitio pasó a decidir por el rol del token: la persona elegía
 * "Soy alumno" y quedaba en "Preparando tu cuenta…" para siempre.
 *
 * Es la misma familia de falla que docs/deuda-tecnica.md §6: algo que no
 * funciona y se ve igual que si funcionara.
 *
 * El objeto vacío no lleva datos a propósito. auth.ts no confía en lo que
 * manda el cliente: ignora el cuerpo y lee todo de la base.
 */
export function useRefrescarSesion(): () => Promise<void> {
  const { update, status } = useSession()

  // Siempre la `update` del último render. next-auth la recrea cada vez que
  // cambia su estado interno, y la del primer render nace con `loading: true`
  // adentro: llamada más tarde, sale por su `if (loading) return` sin hacer
  // nada. Guardarla una sola vez (un useCallback con dependencias vacías) fue
  // el segundo intento de este arreglo, y fallaba en silencio igual que el
  // `update()` sin argumento. Lo mostró la pestaña de red: después de guardar
  // el rol no salía ningún POST a /api/auth/session.
  const ultima = useRef(update)
  const cargando = useRef(status === 'loading')
  /** Cada espera se resuelve con «¿hay que llamar a update?». */
  const esperando = useRef<Array<(llamar: boolean) => void>>([])
  useEffect(() => {
    ultima.current = update
    cargando.current = status === 'loading'
    if (status !== 'loading') {
      // AU7: quien llamó mientras la sesión se estaba leyendo sigue ahora. Si
      // terminó sin sesión no hay JWT que refrescar: se suelta sin llamar a update.
      const pendientes = esperando.current
      esperando.current = []
      pendientes.forEach((seguir) => seguir(status === 'authenticated'))
    }
  }, [update, status])

  // Al desmontar no queda nadie esperando ni timers vivos.
  useEffect(() => {
    return () => {
      const pendientes = esperando.current
      esperando.current = []
      pendientes.forEach((seguir) => seguir(false))
    }
  }, [])

  // La función que se devuelve sí es estable, para poder usarla en efectos.
  return useCallback(async () => {
    // AU7: por el camino de la portada la bienvenida guarda el rol apenas monta,
    // con la sesión aún en `loading`; ahí `update` sale sin hacer nada y el JWT
    // quedaba con `role: null`. Se espera a que next-auth termine de leerla
    // (con un tope, para no colgar el guardado si la lectura nunca vuelve).
    if (cargando.current) {
      const llamar = await new Promise<boolean>((resolver) => {
        const terminar = (valor: boolean) => {
          clearTimeout(tope)
          resolver(valor)
        }
        const tope = setTimeout(() => {
          esperando.current = esperando.current.filter((f) => f !== terminar)
          console.warn(`[sesion] La sesión no terminó de leerse en ${ESPERA_MAXIMA_MS} ms; se intenta refrescar igual.`)
          // Por si ya cargó y el efecto todavía no lo anotó: se intenta con la última update.
          resolver(true)
        }, ESPERA_MAXIMA_MS)
        esperando.current.push(terminar)
      })
      if (!llamar) return
    }
    await ultima.current({})
  }, [])
}
