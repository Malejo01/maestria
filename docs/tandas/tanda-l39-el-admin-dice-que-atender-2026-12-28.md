# Tanda L39 · El admin dice qué atender (28/12)

**De dónde sale:** del recorrido de ux-ui por el admin como `stg-admin-qa`.
- **Anchos:** 1280 y 390 px.
- **Capturas:** en el scratchpad, en `admin-ux/`.
- **Sin migraciones ni IA.** Los textos van en Borrador L39.

**Fuera de esta tanda:**
- el diálogo y el tope de «Armar banco», que no se vieron porque en `:3100` falta la variable;
- el modo oscuro;
- Docentes, Opiniones, Embudo, Uso de IA, Códigos y el informe del piloto.

## Decisiones del consejo

| Decisión | Qué cambia |
|---|---|
| C523 | «Para devolver» va arriba de todo en `/admin/planes`, con `pagosParaDevolver()`, y también suma en las alertas del sistema (`alertasDelSistema`). |
| C524 | La portada del admin abre con «Para atender»: un enlace por cada cosa (pagos para devolver, pagos para revisar, pedidos de materia sin publicar, lotes del banco que no terminaron en 7 días, el respaldo sin configurar). Si no hay nada: «No hay nada pendiente.» |
| C525 | Un lote `fallido` o `cortado` se ve en `text-flojo`, con «Falló: revisá el stock antes de volver a armar.». En el encabezado del programa va un ancla «Ir al banco de preguntas». Salud suma «Lotes del banco que no terminaron (7 días)». |
| C526 | Salud con 0 generaciones dice «No hubo generaciones en las últimas 24 h.». El aviso de la migración 049 sale solo si falla la consulta porque faltan columnas. |
| C527 | Una pregunta retirada muestra su motivo, o «Motivo: sin anotar» si no lo tiene. El retiro de a una también pide el motivo, con las mismas opciones que el retiro en tanda. |
| C528 | Un borrador pedido por un alumno lo dice en el detalle («Lo pidió un alumno el {fecha}…»). La lista tiene una sección «Pedidos de materia» arriba, y la tarjeta de la portada los cuenta. |
| C529 | Ningún diálogo del admin deja el foco en el `h1`: retirar, armar el banco y los de instituciones (guardar programas, apagar, link) lo devuelven a su botón. |
| C530 | Asignar programas a un instituto tiene dos grupos, «De este instituto» y «Para sumar», y «Buscar materia». Los que ya están en otro instituto van plegados. El aviso nombra el instituto: «Se cierran para siempre N cursos de «{instituto}» armados sobre este programa…». |
| C531 | En `/admin/planes`: un buscador por nombre o mail, el formulario plegado detrás de «Acreditar un pago» y una confirmación antes de acreditar. Además, tres textos: «1 vence», la fecha en formato argentino en «Docentes que pasaron el tope diario» y el nombre de `MAESTRIA_BANCO_TOPE_USD_POR_LOTE` en el aviso del armado apagado. |

## Ítems

### L39-a · Lo que hay que atender (C523, C524, C525 en Salud y en la portada, C526 y C531)
**Archivos:**
- `app/admin/page.tsx`;
- `app/admin/planes/page.tsx`;
- `components/admin/acreditar-plan.tsx`;
- `app/admin/salud/page.tsx`;
- `lib/salud.ts`;
- `lib/salud-server.ts`, con la lectura de lotes de 7 días, con `LIMIT`;
- `components/admin/docentes-sobre-el-tope.tsx`;
- sus tests;
- `lib/textos.ts`.

**Aceptación:** un test por decisión. Hay que probar estos casos:
- un pago para devolver aparece en Planes aunque haya más de 10 pagos más nuevos;
- la portada cuenta y enlaza cada cosa;
- con 0 generaciones no se nombra la 049;
- acreditar pide confirmar.

**Verificación:** `npx vitest run app/admin components/admin lib/salud tests --maxWorkers=2`, `tsc` y eslint.

### L39-b · El banco y los pedidos (C525 en el programa, C527, C528 y C529 en el banco)
**Archivos:**
- `components/admin/banco-del-programa.tsx`;
- `lib/programas-compartidos-banco-server.ts` y `lib/programas-compartidos-banco.ts`, para traer `retirada_motivo`;
- la ruta del retiro de a una, para que acepte el motivo con las mismas opciones validadas;
- `app/admin/programas/[clave]/page.tsx`, para el encabezado y el ancla;
- `app/admin/programas/page.tsx`;
- sus tests;
- `lib/textos.ts`.

**Aceptación:** un test por decisión.

**Verificación:** la de L39-a, más `lib/programas-compartidos*` y `app/api/admin`.

### L39-c · Instituciones (C529 en instituciones y C530)
**Archivos:** `components/admin/instituciones/editor-de-institucion.tsx`, su test y `lib/textos.ts`.

**Aceptación:**
- un test por decisión;
- Esc en «Guardar programas» devuelve el foco a ese botón;
- el aviso nombra el instituto de los cursos;
- la búsqueda filtra.

**Verificación:** `npx vitest run components/admin app/admin tests --maxWorkers=2`, `tsc` y eslint.

## Archivos en común
- **`lib/textos.ts`:** lo tocan los tres ítems, cada uno en su bloque.
- **Orden de integración:** a, b, c.
