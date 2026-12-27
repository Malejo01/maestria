'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { SessionContext, useSession } from 'next-auth/react'
import { almacenDelNavegador, barrerVencidos, borrar as borrarGuardado, guardar, leer, type BorradorLocal } from '@/lib/borrador-local'
import { alternarAprobada } from '@/lib/revisa-y-aproba'
import { stableStringify } from '@/lib/stable-json'
import type { Question } from '@/lib/types'

/** Cuánto se espera sin escribir antes de guardar. */
export const ESPERA_DEL_BORRADOR_MS = 800

interface Opciones<T> {
  /** El formulario está abierto: recién ahí se busca un borrador y se guarda. */
  activo?: boolean
  /** Hay algo escrito que difiere de lo de partida. Sin esto no se guarda (no se pisa un borrador con un formulario vacío). */
  sucio?: boolean
  /** Qué hacer con el valor al «Recuperarlos» (reponer los campos). */
  alRecuperar?: (valor: T) => void
  /** Qué se abrió: si al volver es otra (la materia cambió en el servidor), el borrador se descarta en silencio. */
  firma?: string
  /** La forma que tiene que tener lo guardado; si no coincide (un borrador viejo o roto) se descarta en silencio. */
  validar?: (valor: unknown) => boolean
}

/**
 * EQB7.5 (LS479) · Guarda en el dispositivo lo que la docente va escribiendo y, al volver a entrar, ofrece recuperarlo.
 *
 * Mientras haya un borrador por decidir no se guarda nada (el formulario recién abierto lo pisaría). Con `borrar()` (envío exitoso)
 * se borra y no se vuelve a guardar. Al desmontar se guarda lo que estaba esperando el retardo.
 */
export function useBorradorLocal<T>(clave: string, valor: T, { activo = true, sucio = true, alRecuperar, firma, validar }: Opciones<T> = {}) {
  // El id sale de la sesión (llega del servidor en el primer render): nada de pedir `/api/student/viewer` en pantallas del docente.
  // Sin sesión (un invitado) no hay dueño y no se guarda nada.
  const { data: sesion } = useSession()
  const duenio = sesion?.user?.id ?? null
  const [encontrado, setEncontrado] = useState<BorradorLocal<T> | null>(null)
  const [revisado, setRevisado] = useState(false)
  const cerrado = useRef(false)
  const pendiente = useRef<(() => void) | null>(null)
  const texto = JSON.stringify(valor)
  const ultimo = useRef(valor)
  const validarRef = useRef(validar)

  useEffect(() => {
    ultimo.current = valor
    validarRef.current = validar
  })

  // Al abrir, ¿hay un borrador de esta persona?
  useEffect(() => {
    if (!activo || !duenio) return
    // Se lee el almacén fuera del render y fuera del cuerpo del efecto: el aviso aparece un instante después de abrir.
    const t = setTimeout(() => {
      const almacen = almacenDelNavegador()
      barrerVencidos(almacen, duenio)
      setEncontrado(leer<T>(almacen, duenio, clave, new Date(), { firma, validar: validarRef.current }))
      setRevisado(true)
    }, 0)
    return () => clearTimeout(t)
  }, [activo, duenio, clave, firma])

  const puedeGuardar = activo && sucio && Boolean(duenio) && revisado && !encontrado

  useEffect(() => {
    if (!puedeGuardar || cerrado.current || !duenio) {
      pendiente.current = null
      return
    }
    const correr = () => {
      pendiente.current = null
      if (!cerrado.current) guardar(almacenDelNavegador(), duenio, clave, ultimo.current, new Date(), firma)
    }
    pendiente.current = correr
    const t = setTimeout(correr, ESPERA_DEL_BORRADOR_MS)
    return () => clearTimeout(t)
  }, [puedeGuardar, texto, duenio, clave, firma])

  // Al irse (se desmonta, o `activo` pasa a falso: se cerró el formulario sin enviar), lo que esperaba el retardo se guarda igual.
  useEffect(() => () => pendiente.current?.(), [activo])

  const recuperar = useCallback(() => {
    if (!encontrado) return null
    const v = encontrado.valor
    setEncontrado(null)
    alRecuperar?.(v)
    return v
  }, [encontrado, alRecuperar])

  const descartar = useCallback(() => {
    if (duenio) borrarGuardado(almacenDelNavegador(), duenio, clave)
    setEncontrado(null)
  }, [duenio, clave])

  /** El envío salió bien: se borra y no se guarda más. */
  const borrar = useCallback(() => {
    cerrado.current = true
    pendiente.current = null
    if (duenio) borrarGuardado(almacenDelNavegador(), duenio, clave)
    setEncontrado(null)
  }, [duenio, clave])

  /** EQD5.1 · Ya no hay nada sin guardar, pero se sigue en la pantalla: se borra y lo próximo que se escriba vuelve a guardarse. */
  const limpiar = useCallback(() => {
    if (encontrado) return
    pendiente.current = null
    if (duenio) borrarGuardado(almacenDelNavegador(), duenio, clave)
  }, [encontrado, duenio, clave])

  return { borradorEncontrado: encontrado, recuperar, descartar, borrar, limpiar }
}

const SIN_SESION = createContext<undefined>(undefined)

/** Lo que dice la pregunta: sin el id ni el origen. */
export const contenidoDePregunta = (pregunta: Question) => stableStringify({ ...pregunta, id: '', origin: '' })

/** FNV-1a: alcanza para distinguir preguntas, no es un hash criptográfico. */
function huella(texto: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i += 1) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

/** La entrada de una pregunta aprobada. Lleva lo que dice: «q1» se repite en todas las tareas. */
const claveDeAprobada = (pregunta: Question) => `aprobada-${pregunta.id ?? ''}-${huella(contenidoDePregunta(pregunta))}`

/** Borra las aprobaciones locales de estas preguntas (la tarea ya se mandó). Sin sesión no hay nada guardado. */
export function useOlvidarAprobadas() {
  // Se lee el contexto y no `useSession`, que rompe sin `SessionProvider`.
  const duenio = useContext(SessionContext ?? SIN_SESION)?.data?.user?.id ?? null
  return useCallback(
    (lista: readonly Question[]) => {
      if (!duenio) return
      for (const p of lista) borrarGuardado(almacenDelNavegador(), duenio, claveDeAprobada(p))
    },
    [duenio],
  )
}

/**
 * EQB15.1 · Las preguntas aprobadas en «Revisá y aprobá» quedan en el borrador local, una entrada por pregunta (así valen en las dos
 * pantallas), y se vuelven a marcar al recargar. Las editadas cuentan como revisadas al abrir. Las entradas se borran al mandar
 * (`olvidar`) y al quitar o rehacer la pregunta (`soltar`); las huérfanas vencen como cualquier borrador. Sin sesión quedan solo en la
 * pantalla. `claves` identifica cada pregunta en la pantalla (sin repetidas), en el mismo orden que `preguntas`.
 */
export function useAprobadasLocales(preguntas: readonly Question[], claves: readonly string[]) {
  // Se lee el contexto y no `useSession`, que rompe sin `SessionProvider`.
  const duenio = useContext(SessionContext ?? SIN_SESION)?.data?.user?.id ?? null
  const [aprobadas, setAprobadas] = useState<Set<string>>(() => new Set(claves.filter((_, i) => preguntas[i].origin === 'editada')))
  const actuales = useRef({ preguntas, claves })
  const miradas = useRef(new Set<string>())
  useEffect(() => {
    actuales.current = { preguntas, claves }
  })

  // Cuando aparece una pregunta (al abrir, o porque recién llegó), ¿ya estaba aprobada?
  const firma = claves.join('|')
  useEffect(() => {
    if (!duenio) return
    const t = setTimeout(() => {
      const almacen = almacenDelNavegador()
      barrerVencidos(almacen, duenio)
      const halladas: string[] = []
      actuales.current.preguntas.forEach((p, i) => {
        const clave = actuales.current.claves[i]
        if (miradas.current.has(clave)) return
        miradas.current.add(clave)
        if (leer(almacen, duenio, claveDeAprobada(p))) halladas.push(clave)
      })
      if (halladas.length > 0) setAprobadas((antes) => new Set([...antes, ...halladas]))
    }, 0)
    return () => clearTimeout(t)
  }, [duenio, firma])

  const olvidar = useOlvidarAprobadas()

  /** La pregunta dejó de estar (se quitó o se rehízo): se borra su entrada, salvo que otra igual la siga usando. */
  const soltar = useCallback(
    (pregunta: Question, restantes: readonly Question[]) => {
      const suya = claveDeAprobada(pregunta)
      if (!restantes.some((p) => claveDeAprobada(p) === suya)) olvidar([pregunta])
    },
    [olvidar],
  )

  const alternar = (pregunta: Question, clave: string) => {
    const aprobar = !aprobadas.has(clave)
    setAprobadas((antes) => alternarAprobada(antes, clave))
    if (!duenio) return
    if (aprobar) guardar(almacenDelNavegador(), duenio, claveDeAprobada(pregunta), true)
    else olvidar([pregunta])
  }

  const desaprobar = useCallback((clave: string) => {
    setAprobadas((antes) => (antes.has(clave) ? alternarAprobada(antes, clave) : antes))
  }, [])

  return { aprobadas, setAprobadas, alternar, desaprobar, soltar, olvidar }
}
