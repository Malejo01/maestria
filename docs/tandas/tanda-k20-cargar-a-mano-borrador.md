# Tanda K20 · «Cargar a mano» un programa compartido (borrador de tanda; va después de L60 y L61, M4.1)

Decisión de Mauro: K20 (`decisiones-mauro-2026-12-29.md`), el editor vacío y sin IA. El mapa se hizo el 30/12, solo leyendo.

**Lo que ya existe:** el editor completo de `/admin/programas/[id]` (`components/admin/editor-de-programa.tsx`) para datos, unidades y temas, publicar y archivar, con el `PATCH /api/admin/programas/[clave]` y su `validarTemario`. `crearBorrador` (`lib/programas-compartidos-server.ts`) inserta sin IA. La institución se asigna aparte, desde `/admin/instituciones/[id]`. No hace falta tocar `lib/lectura-programa*.ts`, que es de B.

| Ítem | Qué | Dónde | Criterio de aceptación |
|---|---|---|---|
| K20-1 | Ruta `POST /api/admin/programas/manual` | `app/api/admin/programas/manual/route.ts` (nuevo) | El orden es: `getAdminViewer` y 404; `.json().catch`; `validarDatosDelPrograma` con nombre, sin carrera, sin año y nivel Superior; `crearBorrador` con un temario sembrado y válido («Unidad nueva» con «Tema nuevo»), sin perfil y sin archivo, y con `creadoPor` del admin. El test cubre: 404 sin admin y sin llamar a `crearBorrador`, 400 sin nombre, 409 con `sin_migracion` y el caso feliz. Un cuerpo basura da menos de 500. |
| K20-2 | Botón «Cargar a mano» | `components/admin/cargar-a-mano.tsx` (nuevo), `app/admin/programas/page.tsx` (al lado de `<SubirProgramas />`) | Pide el nombre de la materia y, si sale bien, lleva a `/admin/programas/{id}`. Usa `pedirJson`. Va la fila en `tests/topes-de-campo.test.ts` y el mock en `page.test.tsx`. Los textos van en `PROGRAMAS_ADMIN`, marcados «Aprobado por el consejo» porque son del admin. |
| K20-3 | Publicar valida lo guardado | `app/api/admin/programas/[clave]/route.ts` | Un `PATCH {estado:'publicado'}` sin `temario` hoy publica lo guardado sin validarlo. Ahora corre `validarTemario(actual.temario)` y da 400 si no pasa. |

**Verificación:** vitest de lo tocado, la suite completa y un e2e corto en :3100, con el admin de staging que carga a mano, publica y ve el programa en `/admin/programas`. Sin IA.
