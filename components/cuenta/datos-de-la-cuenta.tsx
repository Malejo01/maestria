'use client'

import { useId, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { Cargando } from '@/components/sistema/cargando'
import { useEnvioUnico } from '@/hooks/use-envio-unico'
import { useRefrescarSesion } from '@/hooks/use-refrescar-sesion'
import { pedirJson } from '@/lib/pedir-json'
import { DATOS_DE_LA_CUENTA as T } from '@/lib/textos'

/** EQE2.2 (G3) · El nombre (se puede cambiar) y el email (solo lectura) de la cuenta, en «Mi cuenta». */
export function DatosDeLaCuenta({ nombre, email, esDocente }: { nombre: string; email: string | null; esDocente: boolean }) {
  const refrescar = useRefrescarSesion()
  const router = useRouter()
  const { enviar, ocupado } = useEnvioUnico()
  const [valor, setValor] = useState(nombre)
  const [error, setError] = useState<string | null>(null)
  const [guardado, setGuardado] = useState(false)
  const id = useId()

  function guardar(evento: FormEvent) {
    evento.preventDefault()
    void enviar(async () => {
      setError(null)
      setGuardado(false)
      const resultado = await pedirJson<{ profile: { displayName: string } }>('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: valor }),
      })
      if ('error' in resultado) {
        setError(resultado.error || T.fallo)
        return
      }
      setValor(resultado.data.profile.displayName)
      // El nombre viaja en el JWT: sin refrescarlo el menú seguiría mostrando el viejo.
      await refrescar()
      router.refresh()
      setGuardado(true)
    })
  }

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <h2 id={`${id}-titulo`} className="cuerpo-l text-texto">
        {T.titulo}
      </h2>
      <form onSubmit={guardar} noValidate className="space-y-3">
        <Campo
          id={`${id}-nombre`}
          etiqueta={T.nombre}
          ayuda={esDocente ? T.ayudaDocente : T.ayudaAlumno}
          error={error ?? undefined}
          value={valor}
          maxLength={80}
          autoComplete="name"
          autoCapitalize="words"
          required
          onChange={(e) => {
            setValor(e.target.value)
            setGuardado(false)
          }}
        />
        <Boton type="submit" disabled={ocupado} aria-busy={ocupado || undefined}>
          {ocupado && <Cargando />}
          {ocupado ? T.guardando : T.guardar}
        </Boton>
        <p role="status" className="nota text-texto">
          {guardado ? T.guardado : ''}
        </p>
      </form>
      <Campo id={`${id}-email`} type="email" inputMode="email" autoComplete="email" etiqueta={T.email} ayuda={T.ayudaEmail} value={email ?? ''} placeholder={T.sinEmail} readOnly />
    </section>
  )
}
