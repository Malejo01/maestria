'use client'

import { useEffect, useRef, useState } from 'react'
import { signIn } from 'next-auth/react'
import { hayConexionParaEntrar } from '@/lib/hay-conexion-para-entrar'

/**
 * EQC8.5 · Entrar con Google sin salir de la app si no hay red. `abriendo` se prende en el mismo toque (no se puede repetir) y
 * `sinRed` pide mostrar el aviso de conexión. `antes` corre solo cuando de verdad se va a Google (marcas que viajan con la ida).
 */
export function useEntrarConGoogle(callbackUrl: string, antes?: () => void) {
  const [abriendo, setAbriendo] = useState(false)
  const [sinRed, setSinRed] = useState(false)
  const enCurso = useRef(false)

  // Volver «atrás» desde Google puede traer la página como estaba: el botón no queda trabado.
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      enCurso.current = false
      setAbriendo(false)
    }
    window.addEventListener('pageshow', alVolver)
    return () => window.removeEventListener('pageshow', alVolver)
  }, [])

  async function entrar() {
    if (enCurso.current) return
    enCurso.current = true
    setAbriendo(true)
    setSinRed(false)
    const soltar = () => {
      enCurso.current = false
      setAbriendo(false)
      setSinRed(true)
    }
    if (!(await hayConexionParaEntrar())) return soltar()
    try {
      antes?.()
      await signIn('google', { callbackUrl })
    } catch {
      soltar()
    }
  }

  return { entrar: () => void entrar(), abriendo, sinRed }
}
