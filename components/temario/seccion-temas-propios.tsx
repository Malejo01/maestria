'use client'

import type { ReactNode } from 'react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Plus, Upload } from 'lucide-react'
import { SUBIR_PROGRAMA, WIZARD_TEMARIO } from '@/lib/textos'
import { SeccionPlegable, Superficie } from './temario-ui'

const T = WIZARD_TEMARIO.propios

/**
 * «Agregar temas personalizados»: una unidad a mano o un archivo. En modo
 * «subir el programa» (AE3) está el archivo, siempre abierto, y debajo las
 * salidas para quien no lo tiene (L14-b).
 * `importador` es el ProgramFileImport ya armado por el wizard.
 */
export function SeccionTemasPropios({
  modoSubirPrograma,
  abierta,
  onAlternar,
  onUnidadNueva,
  mostrandoImportador,
  onAlternarImportador,
  importador,
  sinArchivo = false,
  onPlanOficial = null,
  onEscribir,
}: {
  modoSubirPrograma: boolean
  abierta: boolean
  onAlternar: () => void
  onUnidadNueva: () => void
  mostrandoImportador: boolean
  onAlternarImportador: () => void
  importador: ReactNode
  /** AS4: el lector de archivos ya está en pantalla arriba, no se ofrece un segundo. */
  sinArchivo?: boolean
  /** L14-b: «Usar el plan oficial». `null` si el nivel y el año no tienen plan cargado. */
  onPlanOficial?: (() => void) | null
  /** L14-b: «Escribirlo yo». */
  onEscribir?: () => void
}) {
  if (modoSubirPrograma) {
    // AE3: en una materia vacía el archivo va primero: sin encabezado, sin ocultar, siempre abierto.
    return (
      <Superficie>
        <p className="cuerpo-s text-texto-suave">{SUBIR_PROGRAMA.explicacion}</p>
        {importador}
        <div className="flex flex-col gap-2 border-t border-borde pt-3">
          <p className="nota text-texto-suave">{SUBIR_PROGRAMA.sinArchivoPregunta}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {onPlanOficial && (
              <Boton variante="secundario" onClick={onPlanOficial}>
                {SUBIR_PROGRAMA.usarElPlan}
              </Boton>
            )}
            <Boton variante="secundario" onClick={onEscribir}>
              {SUBIR_PROGRAMA.escribirlo}
            </Boton>
          </div>
        </div>
      </Superficie>
    )
  }

  return (
    <SeccionPlegable titulo={T.titulo} detalle={T.detalle} abierta={abierta} onAlternar={onAlternar}>
      <div>
        <Boton variante="secundario" onClick={onUnidadNueva}>
          <Plus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.unidadNueva}
        </Boton>
      </div>

      {!sinArchivo && (
        <div className="flex flex-col gap-3 border-t border-borde pt-3">
          <div>
            <Boton variante="secundario" aria-expanded={mostrandoImportador} onClick={onAlternarImportador}>
              <Upload aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {mostrandoImportador ? T.ocultarArchivo : T.mostrarArchivo}
            </Boton>
          </div>
          {mostrandoImportador && (
            <div className="flex flex-col gap-3">
              <p className="nota text-texto-suave">{T.nota}</p>
              {importador}
            </div>
          )}
        </div>
      )}
    </SeccionPlegable>
  )
}
