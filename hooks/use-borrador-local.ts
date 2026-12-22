'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { almacenDelNavegador, barrerVencidos, borrar as borrarGuardado, guardar, leer, type BorradorLocal } from '@/lib/borrador-local'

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
