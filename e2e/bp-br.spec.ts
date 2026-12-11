import { expect, test } from '@playwright/test'
import { entrarConId, IA_REAL, sqlDeStaging } from './ayudas'
import { guardarMedidas, segundos, vigilar } from './bp-ayudas'

/**
 * BP / BR5 · Recorrido de BR: programas compartidos por link. ESQUELETO: la parte de BR1 (admin) está escrita contra los textos de
 * `br/br1-admin-programas`; lo que depende de BR2 (entrar por el link), BR3 (compartir el progreso) y BR4 (la encuesta) está como
 * `test.fixme` con los pasos del plan (docs/tandas/tanda-br-2026-12-11.md, BR5) y se completa cuando esas ramas estén en la que sirve :3000.
 *
 *   BP_BR_ADMIN_ID=<id de un usuario de staging cuyo email esté en ADMIN_EMAILS del dev server> \
 *   npx playwright test e2e/bp-br.spec.ts --workers=1 --reporter=line          (IA simulada: la lectura de los 3 programas se intercepta)
 *   BP_IA_REAL=1 BP_BR_ADMIN_ID=… npx playwright test e2e/bp-br.spec.ts …     (la lectura de los 3 programas es real: unos USD 0,05 cada uno)
 *
 * Sin `BP_BR_ADMIN_ID` todo se saltea: la app no tiene ingreso de admin de prueba y no se toca `.env*` (igual que `aw4-hitos`).
 * Datos: solo los programas ficticios de `qa-fixtures/programas-terciario/`; lo cargado se borra al final (tabla de programas compartidos
 * de la migración 071) por el nombre del archivo.
 * Capturas: `docs/capturas/br5/`.
 */
/**
 * Los textos de `PROGRAMAS_ADMIN` (lib/textos.ts de `br/br1-admin-programas`), copiados porque esa rama todavía no está en ésta y `tsc`
 * no compilaría el import. Cuando BR1 esté mergeada: `import { PROGRAMAS_ADMIN } from '../lib/textos'` y borrar esta constante.
 */
const PROGRAMAS_ADMIN = {
  titulo: 'Programas',
  faltaMigracion: 'Falta correr la migración 071 en esta base.',
  subir: { etiqueta: 'Archivos de programas', boton: 'Leer programas', resumen: (ok: number) => (ok === 1 ? 'Se leyó 1 programa. Revisalo antes de publicar.' : `Se leyeron ${ok} programas. Revisalos antes de publicar.`) },
  lista: { abrir: 'Revisar' },
  editor: { nombreDeUnidad: (n: number) => `Nombre de la unidad ${n}`, guardar: 'Guardar cambios', guardado: 'Guardado.' },
  estado: { publicar: 'Publicar', publicado: 'Publicado. Ya podés pasar el link.' },
  compartir: { codigo: 'Código de descuento (opcional)', copiarLink: 'Copiar link', copiarMensaje: 'Copiar mensaje para WhatsApp', copiado: 'Copiado.' },
} as const

const ADMIN_ID = process.env.BP_BR_ADMIN_ID ?? ''
const DIR = 'docs/capturas/br5'
const PROGRAMAS = [
  'qa-fixtures/programas-terciario/didactica-de-la-matematica.pdf',
  'qa-fixtures/programas-terciario/psicologia-educacional.docx',
  'qa-fixtures/programas-terciario/alfabetizacion-inicial.pdf',
]

test.describe.configure({ mode: 'serial' })
test.skip(!ADMIN_ID, 'BP_BR_ADMIN_ID sin definir: hace falta una cuenta de ADMIN_EMAILS que exista en staging')

test.describe('BR5 · Mauro (admin, 1280 × 800)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('BR1 · carga 3 programas de una vez, corrige una unidad, publica y copia el link con código', async ({ page }) => {
    test.setTimeout(IA_REAL ? 600_000 : 180_000)
    const { consola, cincoXX } = vigilar(page)
    const medidas: Record<string, unknown> = { persona: 'Mauro (admin)', ancho: 1280, iaReal: IA_REAL }
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    const sql = await sqlDeStaging()
    // `programas_compartidos` existe con la migración 071: sin ella, la pantalla lo dice y el recorrido no tiene qué probar.
    await entrarConId(page, ADMIN_ID)
    await page.goto('/admin/programas')
    await expect(page.getByRole('heading', { name: PROGRAMAS_ADMIN.titulo, level: 1 })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText(PROGRAMAS_ADMIN.faltaMigracion), 'falta correr la migración 071 en staging').toHaveCount(0)
    await page.screenshot({ path: `${DIR}/01-admin-programas-1280.png` })

    try {
      // 1 · Tres archivos de una vez. La lectura es la de BK1: con IA simulada el servidor de :3000 tiene que estar con la lectura simulada
      // (no hay forma de interceptarla desde acá sin conocer la forma de la respuesta de BR1: se ajusta en la primera corrida).
      const t = Date.now()
      await page.getByLabel(PROGRAMAS_ADMIN.subir.etiqueta).setInputFiles(PROGRAMAS)
      await page.getByRole('button', { name: PROGRAMAS_ADMIN.subir.boton }).click()
      await expect(page.getByText(PROGRAMAS_ADMIN.subir.resumen(PROGRAMAS.length))).toBeVisible({ timeout: IA_REAL ? 480_000 : 120_000 })
      medidas.segundosDeLaLecturaDeLosTres = segundos(t)
      await page.screenshot({ path: `${DIR}/02-tres-programas-leidos-1280.png` })

      // 2 · El primero: corrige el nombre de una unidad y lo guarda.
      await page.getByRole('link', { name: PROGRAMAS_ADMIN.lista.abrir }).first().click()
      await expect(page.getByLabel(PROGRAMAS_ADMIN.editor.nombreDeUnidad(1))).toBeVisible({ timeout: 60_000 })
      await page.getByLabel(PROGRAMAS_ADMIN.editor.nombreDeUnidad(1)).fill('Unidad 1 corregida a mano')
      await page.getByRole('button', { name: PROGRAMAS_ADMIN.editor.guardar }).click()
      await expect(page.getByText(PROGRAMAS_ADMIN.editor.guardado)).toBeVisible({ timeout: 30_000 })

      // 3 · Publica, le suma un código y copia el link y el mensaje.
      await page.getByRole('button', { name: PROGRAMAS_ADMIN.estado.publicar, exact: true }).click()
      await expect(page.getByText(PROGRAMAS_ADMIN.estado.publicado)).toBeVisible({ timeout: 30_000 })
      await page.getByLabel(PROGRAMAS_ADMIN.compartir.codigo).fill('INSTITUTO-BR5')
      await page.getByRole('button', { name: PROGRAMAS_ADMIN.compartir.copiarLink }).click()
      await expect(page.getByText(PROGRAMAS_ADMIN.compartir.copiado)).toBeVisible()
      const link = await page.evaluate(() => navigator.clipboard.readText())
      expect(link).toMatch(/\/preparar\?programa=[a-z0-9-]+&codigo=INSTITUTO-BR5$/i)
      medidas.linkCopiado = link.replace(/^https?:\/\/[^/]+/, '')
      await page.getByRole('button', { name: PROGRAMAS_ADMIN.compartir.copiarMensaje }).click()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(link)
      await page.screenshot({ path: `${DIR}/03-publicado-con-link-1280.png` })

      medidas.erroresDeConsola = consola
      medidas.respuestas5xx = cincoXX
      guardarMedidas('br5-mauro', medidas)
      expect(cincoXX, 'respuestas 5xx').toEqual([])
    } finally {
      // Lo que se cargó en esta corrida se identifica por el archivo de origen (los tres son ficticios).
      await sql`DELETE FROM programas_compartidos WHERE archivo_nombre = ANY(${PROGRAMAS.map((p) => p.split('/').at(-1))}::text[])`.catch(() => {})
    }
  })
})

/**
 * BR2 · Agus (390 × 844): abre `/preparar?programa=<slug>&codigo=…` (el que publicó Mauro) → «Entrá con Google» (ingreso de desarrollo) →
 * «¿Cuándo rendís?» (fecha) → acepta compartir (BR3) → diagnóstico sin nota → 2 prácticas → le aparece la encuesta (BR4) y la contesta →
 * vuelve a abrir el link y cae en la MISMA materia (no se duplica). Medir clics, tiempos y dudas; capturas a 390 en `docs/capturas/br5/agus/`.
 * Falta: BR2 (la página del link) y BR3 (la casilla), BR4 (la tarjeta de la encuesta).
 */
test.fixme('BR5 · Agus (390): el link → Google → «¿Cuándo rendís?» → compartir → diagnóstico → 2 prácticas → encuesta → reabre el link', async () => {})

/**
 * BR3 · Una segunda alumna (390) que NO marca «Compartir mi progreso»: entra y hace el diagnóstico igual; Mauro (admin) la ve solo en los
 * números (cuántos entraron / hicieron el diagnóstico) y no por nombre en `/admin/programas/<slug>`; Agus, que aceptó, sí aparece con nombre.
 * Falta: BR2 y BR3.
 */
test.fixme('BR5 · Segunda alumna (390): no comparte; Mauro la ve solo en los números', async () => {})

/**
 * BR2 · Un link archivado y un slug inventado (sin sesión, 390): `/preparar?programa=<archivado>` y `/preparar?programa=no-existe-zzz` muestran
 * «Este link ya no está activo. Pedile uno nuevo a tu profe», sin 5xx ni la materia. Se archiva con «Archivar» de BR1.
 * Falta: BR2.
 */
test.fixme('BR5 · Un link archivado y un slug inventado: «Este link ya no está activo»', async () => {})
