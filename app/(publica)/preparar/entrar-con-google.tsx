'use client'

import { useState, type MouseEvent } from 'react'
import Link from 'next/link'
import { signIn } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { recordarCodigo, recordarVieneDePreparar } from '@/lib/codigo-del-link'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { INGRESO, PREPARAR as T } from '@/lib/textos'

/**
 * BI7c · «Entrá con Google» de /preparar, directo al proveedor: sin la pantalla
 * intermedia de /sign-in. Antes de salir deja marcado el rol alumno (para que la
 * bienvenida no lo pregunte), que viene a preparar un examen y el código del
 * link. La declaración de mayor de 18 sigue en /autodidacta, así que no se
 * saltea. Sin JavaScript, el link lleva a /sign-in como antes.
 */
export function EntrarConGoogle({ codigo, hrefDeRespaldo, vuelta }: { codigo: string | null; hrefDeRespaldo: string; vuelta: string }) {
  const [abriendo, setAbriendo] = useState(false)

  function entrar(evento: MouseEvent) {
    evento.preventDefault()
    if (abriendo) return
    setAbriendo(true)
    guardarRolElegido('alumno')
    try {
      recordarVieneDePreparar(localStorage)
      recordarCodigo(sessionStorage, localStorage, codigo)
    } catch {
      /* sin almacenamiento: el código igual viaja en el callbackUrl */
    }
    void signIn('google', { callbackUrl: vuelta })
  }

  return (
    <Boton asChild className="w-full" disabled={abriendo}>
      <Link href={hrefDeRespaldo} onClick={entrar} aria-disabled={abriendo}>
        {abriendo && <Cargando />}
        {abriendo ? INGRESO.abriendoGoogle : T.entrar}
      </Link>
    </Boton>
  )
}
