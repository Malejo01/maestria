'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { SessionContext, useSession } from 'next-auth/react'
import { almacenDelNavegador, barrerVencidos, borrar as borrarGuardado, guardar, leer, type BorradorLocal } from '@/lib/borrador-local'
import { alternarAprobada, claveDePregunta } from '@/lib/revisa-y-aproba'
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

  return { borradorEncontrado: encontrado, recuperar, descartar, borrar }
}

const SIN_SESION = createContext<undefined>(undefined)

const claveDeAprobada = (id: string) => `aprobada-${id}`
/** Lo que se leyó al aprobar: sin el id ni el origen, que no cambian lo que dice la pregunta. */
const loQueSeAprobo = (pregunta: Question) => stableStringify({ ...pregunta, id: '', origin: '' })

/**
 * EQB15.1 · Las preguntas aprobadas en «Revisá y aprobá» quedan en el borrador local, una entrada por pregunta (así valen en las dos
 * pantallas), y se vuelven a marcar al recargar si la pregunta sigue diciendo lo mismo. Las editadas cuentan como revisadas al abrir.
 * `olvidar` las borra del dispositivo (se guardó o se mandó) sin tocar lo que se ve. Sin sesión quedan solo en la pantalla.
 */
export function useAprobadasLocales(preguntas: readonly Question[]) {
  // Se lee el contexto y no `useSession`, que rompe sin `SessionProvider`.
  const duenio = useContext(SessionContext ?? SIN_SESION)?.data?.user?.id ?? null
  const [aprobadas, setAprobadas] = useState<Set<string>>(
    () => new Set(preguntas.flatMap((p, i) => (p.origin === 'editada' ? [claveDePregunta(p, i)] : []))),
  )
  const actuales = useRef(preguntas)
  const miradas = useRef(new Set<string>())
  useEffect(() => {
    actuales.current = preguntas
  })

  // Cuando aparece una pregunta (al abrir, o porque recién llegó), ¿ya estaba aprobada?
  const ids = preguntas.map((p) => p.id ?? '').join('|')
  useEffect(() => {
    if (!duenio) return
    const t = setTimeout(() => {
      const almacen = almacenDelNavegador()
      const halladas: string[] = []
      for (const p of actuales.current) {
        if (!p.id || miradas.current.has(p.id)) continue
        miradas.current.add(p.id)
        if (leer<string>(almacen, duenio, claveDeAprobada(p.id))?.valor === loQueSeAprobo(p)) halladas.push(p.id)
      }
      if (halladas.length > 0) setAprobadas((antes) => new Set([...antes, ...halladas]))
    }, 0)
    return () => clearTimeout(t)
  }, [duenio, ids])

  const olvidar = useCallback(
    (lista: readonly Question[]) => {
      if (!duenio) return
      for (const p of lista) if (p.id) borrarGuardado(almacenDelNavegador(), duenio, claveDeAprobada(p.id))
    },
    [duenio],
  )

  const alternar = (pregunta: Question, clave: string) => {
    const aprobar = !aprobadas.has(clave)
    setAprobadas((antes) => alternarAprobada(antes, clave))
    if (!duenio || !pregunta.id) return
    if (aprobar) guardar(almacenDelNavegador(), duenio, claveDeAprobada(pregunta.id), loQueSeAprobo(pregunta))
    else olvidar([pregunta])
  }

  /** La pregunta cambió por otra (se rehace): deja de contar. */
  const desaprobar = (pregunta: Question, clave: string) => {
    setAprobadas((antes) => (antes.has(clave) ? alternarAprobada(antes, clave) : antes))
    olvidar([pregunta])
  }

  return { aprobadas, setAprobadas, alternar, desaprobar, olvidar }
}
