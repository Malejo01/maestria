'use client'

import { useId, useState, type FormEvent } from 'react'
import { signIn } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { mensajeDeFalla } from '@/lib/falla-de-red'
import { PORTAL } from '@/lib/textos'

/** El enlace discreto de «Ya tengo cuenta» (el aspecto del de las pantallas de entrada; no se importa de ahí porque ese archivo trae su h1). */
const CLASE_ENLACE = 'inline-flex min-h-11 items-center justify-center rounded-sm cuerpo-s font-semibold text-accion hover:text-accion-hover disabled:text-texto-suave'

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
}: {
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

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (ocupado) return
    const limpio = nombre.trim()
    if (!limpio) {
      setError(PORTAL.errores.nombreVacio)
      return
    }
    setError(null)
    setOcupado(true)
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
    } catch (causa) {
      setError(mensajeDeFalla(causa, PORTAL.errores.red, PORTAL.errores.sinRed))
    } finally {
      setOcupado(false)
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
          <Boton type="submit" ancho disabled={ocupado} aria-busy={ocupado || undefined}>
            {ocupado ? PORTAL.entrar.entrando : PORTAL.entrar.boton(materia)}
          </Boton>
          <button type="button" className={CLASE_ENLACE} disabled={ocupado} onClick={() => void signIn('google', { callbackUrl: `/i/${slug}` })}>
            {PORTAL.portada.yaTengoCuenta}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
