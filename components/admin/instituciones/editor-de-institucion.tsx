'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Copy, X } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Campo, Etiqueta } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Insignia } from '@/components/sistema/insignia'
import { useAvisoTemporal } from '@/hooks/use-aviso-temporal'
import { normalizarCarreras, slugDeInstitutoValido, sugerirSlugDeInstituto } from '@/lib/portal-institucion'
import { ADMIN_INSTITUCIONES as T, PROGRAMAS_ADMIN } from '@/lib/textos'
import { pedirAlAdmin } from './pedido'

export interface ProgramaParaAsignar {
  id: number
  nombre: string
  carrera: string
  estado: 'publicado' | 'borrador' | 'archivado'
}

export interface InstitucionParaEditar {
  id: number
  nombre: string
  slug: string | null
  descripcion: string
  portalActivo: boolean
  carreras: string[]
  programaIds: number[]
}

/** Mueve un elemento una posición (-1 arriba, 1 abajo); sin cambios si se sale del rango. */
function mover<T>(lista: readonly T[], i: number, paso: -1 | 1): T[] {
  const j = i + paso
  if (j < 0 || j >= lista.length) return [...lista]
  const copia = [...lista]
  ;[copia[i], copia[j]] = [copia[j], copia[i]]
  return copia
}

/**
 * BV2 · El editor de un instituto: datos y carreras, programas asignados, la llave del portal y el link para copiar.
 * Cada bloque guarda por su cuenta. `base` es el origen del pedido (en staging, el link abre en staging).
 */
export function EditorDeInstitucion({ institucion, programas, base }: { institucion: InstitucionParaEditar; programas: ProgramaParaAsignar[]; base: string }) {
  const router = useRouter()
  const id = useId()
  const idNueva = `${id}-nueva`
  const idNombre = `${id}-nombre`
  const idSlug = `${id}-slug`
  const idDescripcion = `${id}-descripcion`
  const idCarreras = `${id}-carreras`
  const apagarAviso = useAvisoTemporal(2500)
  const [nombre, setNombre] = useState(institucion.nombre)
  const [slug, setSlug] = useState(institucion.slug ?? '')
  const [guardadoSlug, setGuardadoSlug] = useState(institucion.slug)
  const [descripcion, setDescripcion] = useState(institucion.descripcion)
  const [carreras, setCarreras] = useState(institucion.carreras)
  const [nueva, setNueva] = useState('')
  const [errorDeSlug, setErrorDeSlug] = useState('')
  const [asignados, setAsignados] = useState<number[]>(institucion.programaIds)
  const [activo, setActivo] = useState(institucion.portalActivo)
  const [aviso, setAviso] = useState('')
  const [errorGeneral, setErrorGeneral] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const sugerido = sugerirSlugDeInstituto(nombre)
  const link = guardadoSlug ? `${base.replace(/\/+$/, '')}/i/${guardadoSlug}` : ''

  function avisar(texto: string) {
    setAviso(texto)
    apagarAviso(() => setAviso(''))
  }

  async function guardar(url: string, metodo: 'PATCH' | 'PUT', cuerpo: unknown, listo: string): Promise<boolean> {
    setErrorGeneral('')
    setErrorDeSlug('')
    setOcupado(true)
    const r = await pedirAlAdmin(url, metodo, cuerpo, T.errores.noSePudoGuardar)
    setOcupado(false)
    if (!r.ok) {
      if (r.campo === 'slug') setErrorDeSlug(r.error ?? '')
      else setErrorGeneral(r.error ?? '')
      return false
    }
    avisar(listo)
    router.refresh()
    return true
  }

  async function guardarDatos(e: React.FormEvent) {
    e.preventDefault()
    if (!slugDeInstitutoValido(slug.trim())) {
      setErrorDeSlug(T.errores.datos)
      return
    }
    const ok = await guardar(`/api/admin/instituciones/portal/${institucion.id}`, 'PATCH', { nombre, slug: slug.trim(), descripcion, carreras }, T.datos.guardado)
    if (ok) setGuardadoSlug(slug.trim())
  }

  function agregarCarrera() {
    setCarreras(normalizarCarreras([...carreras, nueva]))
    setNueva('')
  }

  async function cambiarLlave(siguiente: boolean) {
    const ok = await guardar(`/api/admin/instituciones/portal/${institucion.id}/llave`, 'PUT', { activo: siguiente }, T.llave.cambiado)
    if (ok) setActivo(siguiente)
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      avisar(T.link.copiado)
    } catch {
      avisar(T.link.noSePudoCopiar)
    }
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby={`${id}-datos`} className="space-y-4 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-datos`} className="titulo-m text-texto">
          {T.datos.titulo}
        </h2>
        <form onSubmit={guardarDatos} className="space-y-4" noValidate>
          <Campo id={idNombre} required etiqueta={T.datos.nombre} value={nombre} maxLength={120} autoComplete="off" onChange={(e) => setNombre(e.target.value)} />
          <div className="space-y-2">
            <Campo
              id={idSlug} required
              etiqueta={T.datos.slug}
              ayuda={T.datos.slugAyuda}
              value={slug}
              maxLength={40}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              error={errorDeSlug}
              onChange={(e) => setSlug(e.target.value)}
            />
            {sugerido && sugerido !== slug && slugDeInstitutoValido(sugerido) && (
              <Boton type="button" variante="secundario" onClick={() => setSlug(sugerido)}>
                {T.datos.slugUsar}: {sugerido}
              </Boton>
            )}
          </div>
          <Campo
            id={idDescripcion} autoComplete="off"
            etiqueta={T.datos.descripcion}
            multilinea
            rows={3}
            value={descripcion}
            maxLength={600}
            onChange={(e) => setDescripcion(e.target.value)}
          />

          <div className="space-y-2">
            <Etiqueta id={idCarreras}>{T.carreras.titulo}</Etiqueta>
            <p className="nota text-texto-suave">{T.carreras.detalle}</p>
            {carreras.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.carreras.vacia}</p>
            ) : (
              <ol role="list" aria-labelledby={idCarreras} className="space-y-2">
                {carreras.map((c, i) => (
                  <li key={c} className="flex items-center gap-2" data-carrera={c}>
                    <span className="cuerpo-s min-w-0 flex-1 break-words text-texto">{c}</span>
                    <Boton type="button" variante="icono" aria-label={T.carreras.subir(c)} disabled={i === 0} onClick={() => setCarreras(mover(carreras, i, -1))}>
                      <ArrowUp aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                    <Boton type="button" variante="icono" aria-label={T.carreras.bajar(c)} disabled={i === carreras.length - 1} onClick={() => setCarreras(mover(carreras, i, 1))}>
                      <ArrowDown aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                    <Boton type="button" variante="icono" aria-label={T.carreras.quitar(c)} onClick={() => setCarreras(carreras.filter((_, j) => j !== i))}>
                      <X aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                    </Boton>
                  </li>
                ))}
              </ol>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <Campo
                id={idNueva}
                className="min-w-0 flex-1"
                etiqueta={T.carreras.nueva}
                value={nueva}
                maxLength={120}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(e) => setNueva(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    agregarCarrera()
                  }
                }}
              />
              <Boton type="button" variante="secundario" disabled={!nueva.trim()} onClick={agregarCarrera}>
                {T.carreras.agregar}
              </Boton>
            </div>
          </div>

          <Boton type="submit" disabled={ocupado}>
            {ocupado ? T.datos.guardando : T.datos.guardar}
          </Boton>
        </form>
      </section>

      <section aria-labelledby={`${id}-programas`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-programas`} className="titulo-m text-texto">
          {T.asignar.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.asignar.detalle}</p>
        {programas.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.asignar.vacia}</p>
        ) : (
          <ul role="list" className="space-y-2">
            {programas.map((p) => (
              <li key={p.id}>
                <label className="flex min-h-11 items-start gap-3 rounded-md border border-borde p-3">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-5 shrink-0"
                    checked={asignados.includes(p.id)}
                    onChange={(e) => setAsignados(e.target.checked ? [...asignados, p.id] : asignados.filter((x) => x !== p.id))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="cuerpo-s block font-semibold text-texto">{p.nombre}</span>
                    <span className="nota block text-texto-suave">{p.carrera || PROGRAMAS_ADMIN.lista.sinCarrera}</span>
                    {p.estado === 'borrador' && <span className="nota block font-semibold text-texto">{T.asignar.borrador}</span>}
                  </span>
                  <Insignia tono={p.estado === 'publicado' ? 'logrado' : p.estado === 'borrador' ? 'borrador' : 'apagado'}>{PROGRAMAS_ADMIN.estados[p.estado]}</Insignia>
                </label>
              </li>
            ))}
          </ul>
        )}
        <Boton disabled={ocupado} onClick={() => guardar(`/api/admin/instituciones/portal/${institucion.id}/programas`, 'PUT', { programaIds: asignados }, T.asignar.guardado)}>
          {T.asignar.guardar}
        </Boton>
      </section>

      <section aria-labelledby={`${id}-portal`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={`${id}-portal`} className="titulo-m text-texto">
          {T.llave.titulo}
        </h2>
        <p className="cuerpo-s text-texto" data-portal-activo={activo}>
          {activo ? T.llave.prendido : T.llave.apagado}
        </p>
        {!guardadoSlug && <p className="nota text-texto-suave">{T.llave.necesitaSlug}</p>}
        <Boton variante={activo ? 'secundario' : 'principal'} disabled={ocupado || (!activo && !guardadoSlug)} onClick={() => cambiarLlave(!activo)}>
          {activo ? T.llave.apagar : T.llave.prender}
        </Boton>
        {link && (
          <div className="space-y-2">
            <p className="nota font-semibold text-texto">{T.link.titulo}</p>
            <p className="cuerpo-s break-all rounded-md bg-superficie-base p-3 text-texto" data-link-del-portal>
              {link}
            </p>
            <Boton variante="secundario" onClick={copiar}>
              <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
              {T.link.copiar}
            </Boton>
          </div>
        )}
      </section>

      <div role="status" aria-live="polite" className="nota text-texto-suave">
        {aviso}
      </div>
      <p role="alert" className="cuerpo-s text-flojo">
        {errorGeneral}
      </p>
    </div>
  )
}
