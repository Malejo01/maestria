'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Campo, CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import type { CursoDeLaDocente, ProgramaParaCurso } from '@/lib/cursos-institucion-server'
import { LARGO_MAXIMO_NOMBRE_DE_CURSO } from '@/lib/cursos-institucion'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { CURSOS_INSTITUTO as T, SEGUIMIENTO_CURSO as S } from '@/lib/textos'

/**
 * BZ2 · La docente arma sus cursos del instituto: crea uno sobre un programa de su instituto (Superior, publicado), copia el link
 * (se muestra UNA vez: después solo «Nuevo link»), lo renueva y cierra el curso.
 *
 * Acá NO se muestra quién se sumó ni cuántos son: eso es el seguimiento (BZ3) y solo de quienes comparten con ella.
 */
type LinkNuevo = { url: string; vence: string }

export function CursosDocente({ cursosIniciales, programas }: { cursosIniciales: CursoDeLaDocente[]; programas: ProgramaParaCurso[] }) {
  const [cursos, setCursos] = useState(cursosIniciales)
  const [links, setLinks] = useState<Record<number, LinkNuevo>>({})
  const [copiado, setCopiado] = useState<number | null>(null)
  const [nombre, setNombre] = useState('')
  const [programaId, setProgramaId] = useState('')
  const [errorDeCrear, setErrorDeCrear] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [ocupadoLink, setOcupadoLink] = useState<number | null>(null)
  const [errorDeLink, setErrorDeLink] = useState<{ id: number; texto: string } | null>(null)
  const [aCerrar, setACerrar] = useState<CursoDeLaDocente | null>(null)
  const [cerrando, setCerrando] = useState(false)
  const [errorDeCerrar, setErrorDeCerrar] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')

  const idNombre = useId()
  const idPrograma = useId()
  const idCrear = useId()
  const urlDe = (slug: string, token: string) => `${window.location.origin}/i/${slug}/c/${token}`

  async function crear(evento: React.FormEvent) {
    evento.preventDefault()
    setErrorDeCrear(null)
    if (!nombre.trim()) return setErrorDeCrear(T.docente.crear.errorNombre)
    if (!programaId) return setErrorDeCrear(T.docente.crear.errorPrograma)
    setCreando(true)
    const res = await pedirJson<{ id: number; token: string; slug: string; venceEl: string }>('/api/teacher/institucion/cursos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: nombre.trim(), programaId: Number(programaId) }),
    })
    setCreando(false)
    if ('error' in res) return setErrorDeCrear(res.noEncontrado ? T.docente.crear.error : res.error)
    const programa = programas.find((p) => p.id === Number(programaId))
    setCursos((previos) => [{ id: res.data.id, nombre: nombre.trim(), programaId: Number(programaId), programa: programa?.nombre ?? '', linkVigente: true, venceEl: res.data.venceEl, creadoEl: new Date().toISOString() }, ...previos])
    setLinks((previos) => ({ ...previos, [res.data.id]: { url: urlDe(res.data.slug, res.data.token), vence: fechaLargaAR(res.data.venceEl) } }))
    setNombre('')
    setProgramaId('')
  }

  async function renovar(curso: CursoDeLaDocente) {
    setOcupadoLink(curso.id)
    setErrorDeLink(null)
    setCopiado(null)
    const res = await pedirJson<{ token: string; slug: string; venceEl: string }>(`/api/teacher/institucion/cursos/${curso.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'renovar_link' }),
    })
    setOcupadoLink(null)
    if ('error' in res) return setErrorDeLink({ id: curso.id, texto: T.docente.link.error })
    setLinks((previos) => ({ ...previos, [curso.id]: { url: urlDe(res.data.slug, res.data.token), vence: fechaLargaAR(res.data.venceEl) } }))
    setCursos((previos) => previos.map((c) => (c.id === curso.id ? { ...c, linkVigente: true, venceEl: res.data.venceEl } : c)))
  }

  async function copiar(id: number, url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(id)
    } catch {
      setCopiado(null)
    }
  }

  async function cerrar() {
    if (!aCerrar) return
    setCerrando(true)
    setErrorDeCerrar(null)
    const res = await pedirJson<{ ok: true }>(`/api/teacher/institucion/cursos/${aCerrar.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accion: 'cerrar' }),
    })
    setCerrando(false)
    if ('error' in res) return setErrorDeCerrar(T.docente.cerrar.error)
    const cerrado = aCerrar
    setCursos((previos) => previos.filter((c) => c.id !== cerrado.id))
    setACerrar(null)
    setAviso(T.docente.cerrar.listo(cerrado.nombre))
  }

  return (
    <div className="space-y-6" data-cursos-docente>
      <section aria-labelledby={idCrear} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
        <h2 id={idCrear} className="titulo-m text-texto">{T.docente.crear.titulo}</h2>
        {programas.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.docente.sinProgramas}</p>
        ) : (
          <form onSubmit={crear} className="space-y-3" noValidate>
            <Campo id={idNombre} autoComplete="off" required aria-invalid={Boolean(errorDeCrear) && !nombre.trim()} etiqueta={T.docente.crear.nombre} ayuda={T.docente.crear.nombreAyuda} maxLength={LARGO_MAXIMO_NOMBRE_DE_CURSO} value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <div className="space-y-1">
              <Etiqueta htmlFor={idPrograma}>{T.docente.crear.programa}</Etiqueta>
              <select id={idPrograma} required aria-required="true" aria-invalid={Boolean(errorDeCrear) && !programaId} className={CLASES_DE_CAMPO} value={programaId} onChange={(e) => setProgramaId(e.target.value)}>
                <option value="">{T.docente.crear.elegirPrograma}</option>
                {programas.map((p) => (
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                ))}
              </select>
            </div>
            {errorDeCrear && <p role="alert" className="cuerpo-s text-flojo">{errorDeCrear}</p>}
            <Boton type="submit" variante="principal" disabled={creando}>{creando ? T.docente.crear.creando : T.docente.crear.boton}</Boton>
          </form>
        )}
      </section>

      <div role="status" className="cuerpo-s text-texto empty:sr-only">{aviso}</div>

      {cursos.length === 0 ? (
        <EstadoVacio titulo={T.docente.vacio.titulo} detalle={T.docente.vacio.detalle} nivel="h2" />
      ) : (
        <ul role="list" className="space-y-4">
          {cursos.map((curso) => {
            const link = links[curso.id]
            return (
              <li key={curso.id} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-curso={curso.id}>
                <div>
                  <h2 className="titulo-s text-texto">{curso.nombre}</h2>
                  <p className="nota text-texto-suave">{curso.programa}</p>
                </div>
                {link ? (
                  <div className="space-y-2">
                    <p className="cuerpo-s text-texto">{T.docente.link.listo}</p>
                    <input readOnly value={link.url} aria-label={T.docente.link.etiqueta} onFocus={(e) => e.currentTarget.select()} className="cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-base px-3 text-texto" />
                    <p className="nota text-texto-suave">{T.docente.link.vigente(link.vence)}</p>
                    <Boton variante="principal" onClick={() => void copiar(curso.id, link.url)}>
                      {copiado === curso.id ? T.docente.link.copiado : T.docente.link.copiar}
                    </Boton>
                  </div>
                ) : (
                  <p className="cuerpo-s text-texto-suave">{curso.linkVigente && curso.venceEl ? T.docente.link.vigente(fechaLargaAR(curso.venceEl)) : T.docente.link.vencido}</p>
                )}
                <p className="nota text-texto-suave">{T.docente.link.aviso}</p>
                {errorDeLink?.id === curso.id && <p role="alert" className="cuerpo-s text-flojo">{errorDeLink.texto}</p>}
                <div className="flex flex-wrap gap-2">
                  <Boton variante="principal" asChild>
                    <Link href={`/teacher/institucion/seguimiento?curso=${curso.id}`} aria-label={S.verSeguimientoDe(curso.nombre)}>{S.verSeguimiento}</Link>
                  </Boton>
                  <Boton variante="secundario" disabled={ocupadoLink === curso.id} onClick={() => void renovar(curso)}>
                    {ocupadoLink === curso.id ? T.docente.link.generando : T.docente.link.nuevo}
                  </Boton>
                  <Boton variante="secundario" onClick={() => setACerrar(curso)}>{T.docente.cerrar.boton}</Boton>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmarAccion
        abierto={aCerrar !== null}
        titulo={T.docente.cerrar.titulo(aCerrar?.nombre ?? '')}
        detalle={T.docente.cerrar.detalle}
        textoConfirmar={T.docente.cerrar.confirmar}
        textoCancelar={T.docente.cerrar.cancelar}
        textoOcupado={T.docente.cerrar.cerrando}
        ocupado={cerrando}
        error={errorDeCerrar}
        alConfirmar={() => void cerrar()}
        alCancelar={() => {
          setACerrar(null)
          setErrorDeCerrar(null)
        }}
      />
    </div>
  )
}
