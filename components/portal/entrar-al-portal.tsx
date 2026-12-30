'use client'

import { useEffect, useId, useState, type FormEvent } from 'react'
import { useSoloSiSigue } from '@/components/autodidacta/guardar-progreso'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import Link from 'next/link'
import { GoogleNoAbre } from '@/components/entrada/ingreso-en-app'
import { linkAlIngreso, type IngresoEnApp } from '@/lib/app-de-meta'
import { mensajeDeFalla } from '@/lib/falla-de-red'
import { INGRESO, PORTAL } from '@/lib/textos'

/** El enlace discreto de «Ya tengo cuenta» (el aspecto del de las pantallas de entrada; no se importa de ahí porque ese archivo trae su h1). */
const CLASE_ENLACE = 'inline-flex min-h-11 items-center justify-center rounded-sm cuerpo-s font-semibold text-accion hover:text-accion-hover disabled:text-texto-suave'

/** L19-b · La vuelta de Google: la portada en el mismo paso. Solo viajan `carrera` y `anio`. */
function vueltaAlPaso(slug: string): string {
  const actual = new URLSearchParams(window.location.search)
  const paso = new URLSearchParams()
  for (const clave of ['carrera', 'anio']) {
    const valor = actual.get(clave)
    if (valor) paso.set(clave, valor)
  }
  const resto = paso.toString()
  return `/i/${slug}${resto ? `?${resto}` : ''}`
}

/** Vive dentro del diálogo: al cerrarlo se desmonta y el aviso sin red no queda para la materia siguiente. */
function YaTengoCuenta({ slug, abierto, ocupado, alCambiar, ingresoEnApp }: { slug: string; abierto: boolean; ocupado: boolean; alCambiar: (abriendo: boolean) => void; ingresoEnApp: IngresoEnApp }) {
  // `abierto` además del desmontaje: el diálogo sigue montado mientras dura su animación de cierre.
  const { exigir } = useSoloSiSigue(abierto)
  const { entrar, abriendo, sinRed } = useEntrarConGoogle(vueltaAlPaso(slug), exigir)
  useEffect(() => {
    alCambiar(abriendo)
    return () => alCambiar(false)
  }, [abriendo, alCambiar])
  // L60-7b: adentro de Instagram o Facebook la cuenta se abre desde /sign-in, con el email primero. El diálogo solo se dibuja en
  // el navegador: la vuelta puede leer la URL.
  if (ingresoEnApp === 'con-email') {
    return (
      <>
        <GoogleNoAbre conEmail />
        {abierto && (
          <Link href={linkAlIngreso(vueltaAlPaso(slug))} data-ingreso-por-email className={CLASE_ENLACE}>
            {PORTAL.portada.yaTengoCuenta}
          </Link>
        )}
      </>
    )
  }
  return (
    <>
      {ingresoEnApp && <GoogleNoAbre conEmail={false} />}
      <button type="button" className={CLASE_ENLACE} disabled={ocupado || abriendo} onClick={entrar}>
        {abriendo ? INGRESO.abriendoGoogle : PORTAL.portada.yaTengoCuenta}
      </button>
      {sinRed && <p role="alert" className="cuerpo-s text-flojo">{PORTAL.errores.sinRed}</p>}
    </>
  )
}

/**
 * BV4 · «¿Cómo te llamás?»: el diálogo que se abre al tocar una materia sin haber entrado. Pide solo el nombre (`POST
 * /api/i/<slug>/entrar`), después arma la materia (`onEntrar` hace el resto y lleva al navegador a `/autodidacta/<id>`).
 * El foco arranca en el campo (Radix), Escape cierra y devuelve el foco a la tarjeta que lo abrió.
 */
export function EntrarAlPortal({
  abierto,
  slug,
  materia,
  alCerrar,
  alEntrar,
  ingresoEnApp = null,
}: {
  ingresoEnApp?: IngresoEnApp
  abierto: boolean
  slug: string
  /** El nombre de la materia que tocó (va en el botón). */
  materia: string
  alCerrar: () => void
  /** Ya entró (hay cookie): sigue con la materia. Devuelve un texto de error, o null si salió bien. */
  alEntrar: (nombre: string) => Promise<string | null>
}) {
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [abriendo, setAbriendo] = useState(false)
  /** L19-b · «Ya tengo cuenta» está abriendo Google: no se entra además por nombre. */
  const [yendoAGoogle, setYendoAGoogle] = useState(false)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (ocupado || yendoAGoogle) return
    const limpio = nombre.trim()
    if (!limpio) {
      setError(PORTAL.errores.nombreVacio)
      return
    }
    setError(null)
    setOcupado(true)
    let salioBien = false
    try {
      const respuesta = await fetch(`/api/i/${encodeURIComponent(slug)}/entrar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: limpio }),
      })
      if (!respuesta.ok) {
        setError(respuesta.status === 429 ? PORTAL.errores.tope : respuesta.status === 400 ? PORTAL.errores.nombreVacio : PORTAL.errores.red)
        return
      }
      const fallo = await alEntrar(limpio)
      if (fallo) setError(fallo)
      else salioBien = true
    } catch (causa) {
      setError(mensajeDeFalla(causa, PORTAL.errores.red, PORTAL.errores.sinRed))
    } finally {
      // L19-a · Si salió bien, el diálogo queda ocupado hasta que cambia la pantalla: un segundo toque no vuelve a entrar.
      if (salioBien) setAbriendo(true)
      else setOcupado(false)
    }
  }

  return (
    <Dialog open={abierto} onOpenChange={(valor) => !valor && !ocupado && alCerrar()}>
      <DialogContent className="rounded-lg border-borde sm:max-w-[420px]">
        <DialogTitle className="text-texto">{PORTAL.entrar.titulo}</DialogTitle>
        <DialogDescription className="text-texto-suave">{PORTAL.entrar.ayuda}</DialogDescription>
        <p className="cuerpo-s text-texto-suave" data-otro-celular="">{PORTAL.entrar.otroCelular}</p>
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          <Campo
            id={`${id}-nombre`}
            etiqueta={PORTAL.entrar.campo}
            name="nombre"
            type="text"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value)
              setError(null)
            }}
            autoComplete="given-name"
            autoCapitalize="words"
            enterKeyHint="go"
            maxLength={80}
            aria-required="true"
            error={error ?? undefined}
          />
          <Boton type="submit" ancho disabled={ocupado || yendoAGoogle} aria-busy={ocupado || undefined}>
            {abriendo ? PORTAL.portada.abriendo : ocupado ? PORTAL.entrar.entrando : PORTAL.entrar.boton(materia)}
          </Boton>
          <YaTengoCuenta ingresoEnApp={ingresoEnApp} slug={slug} abierto={abierto} ocupado={ocupado} alCambiar={setYendoAGoogle} />
        </form>
      </DialogContent>
    </Dialog>
  )
}
