'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Campo } from '@/components/sistema/campo'
import { sugerirSlugDeInstituto } from '@/lib/portal-institucion'
import { ADMIN_INSTITUCIONES as T } from '@/lib/textos'
import { pedirAlAdmin } from './pedido'
import { useDevolverElFoco } from './use-devolver-el-foco'

/** BV2 · Alta de un instituto: nombre y link (sugerido desde el nombre, editable). El portal arranca apagado; después se abre el editor. */
export function NuevaInstitucion() {
  const router = useRouter()
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTocado, setSlugTocado] = useState(false)
  const [error, setError] = useState('')
  const [errorDeSlug, setErrorDeSlug] = useState('')
  const [creando, setCreando] = useState(false)
  const volverA = useDevolverElFoco(creando)

  async function crear(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setErrorDeSlug('')
    volverA(`${id}-boton`)
    setCreando(true)
    const r = await pedirAlAdmin('/api/admin/instituciones/portal', 'POST', { nombre, slug, descripcion: '', carreras: [] }, T.errores.noSePudoGuardar)
    if (r.ok && typeof r.datos?.id === 'number') {
      router.push(`/admin/instituciones/${r.datos.id}`)
      return
    }
    if (r.campo === 'slug') setErrorDeSlug(r.error ?? '')
    else setError(r.error ?? '')
    setCreando(false)
  }

  return (
    <form onSubmit={crear} className="space-y-3" noValidate>
      <Campo
        id={`${id}-nombre`} required
        etiqueta={T.datos.nombre}
        value={nombre}
        maxLength={120}
        autoComplete="off"
        onChange={(e) => {
          setNombre(e.target.value)
          if (!slugTocado) setSlug(sugerirSlugDeInstituto(e.target.value))
        }}
      />
      <Campo
        id={`${id}-slug`} required
        etiqueta={T.datos.slug}
        ayuda={T.datos.slugAyuda}
        value={slug}
        maxLength={40}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        error={errorDeSlug}
        onChange={(e) => {
          setSlugTocado(true)
          setSlug(e.target.value)
        }}
      />
      <Boton id={`${id}-boton`} type="submit" disabled={creando}>
        {creando ? T.nueva.creando : T.nueva.boton}
      </Boton>
      <p role="status" aria-live="polite" className="cuerpo-s text-flojo">
        {error}
      </p>
    </form>
  )
}
