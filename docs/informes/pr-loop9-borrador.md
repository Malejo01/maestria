# Borrador del cuerpo de la PR loop9/integracion → main

`loop9/integracion` sale de `main` (con la #591 ya publicada) más `loop9/pre`. Este cuerpo se completa al cerrar la rama: la verificación de abajo es la de `loop9/pre`.

## loop9: el banco del programa en Armar para la docente del instituto, el banco confiable, que la alumna vuelva y la segunda etapa del instituto

**Sin migraciones nuevas.** Una variable nueva, opcional: `MAESTRIA_BANCO_EN_ARMAR=1`.

### Pasos para publicar, en orden

1. **Respaldo:** el de siempre, antes del merge ([docs/backups.md](../backups.md)). Esta PR no cambia el esquema.
2. **Variables en Vercel Production** (antes del merge, para que el deploy las tome):
   - `MAESTRIA_BANCO_EN_ARMAR=1` prende el banco del programa en Armar para la docente del instituto (L11), el puente «Armar una tarea con este programa» desde «Mis cursos» y el botón del seguimiento (L13.2-a). Necesita también `MAESTRIA_BANCO_DEL_PROGRAMA=1`, que ya está. Sin ella, la docente no ve nada nuevo y la práctica de las alumnas queda igual que hoy (C335).
   - Ninguna otra. `MAESTRIA_BANCO_REPOSICION` (L12.4) queda apagada: para prenderla hace falta la migración 085, que no está en esta PR.
3. **Merge** y esperar el deploy READY.
4. **Scripts para correr después** (desde la carpeta con los `.env`):
   - **F2, las filas `pending` viejas de `ai_usage_log`:** primero `npx tsx scripts/cerrar-pending-ai-usage.ts --env=production` (en seco, solo cuenta) y después, si el número cierra, con `--aplicar`. Cerrar las `pending` de `quiz_generation` devuelve cupo del plan gratis a quien las tenga (`lib/planes-server.ts` cuenta `status <> 'error'`).
   - **F8, la muestra de calidad del banco (la corre Claude, hasta USD 2):** `npx tsx scripts/medir-banco-del-programa.ts --env=production --estimar` y después `--correr --tope-usd=2`. Solo lee. El JSON con el detalle va a la carpeta temporal del sistema, nunca al repo.
5. **Comprobar** (solo lectura): con la variable prendida, una docente de un curso del instituto ve «Mis cursos» → «Armar una tarea con este programa», y en Armar el bloque «De dónde salen las preguntas» con «Mezcla» elegida.

### Qué entra

| Ítem | Qué cambia |
|---|---|
| F1 | La invitada del portal genera con el año del programa (L9-5 opción a) |
| F2 | Script para cerrar las filas `pending` viejas de `ai_usage_log`: staging por defecto, en seco sin `--aplicar` |
| F8 / L12.3 | Script de la muestra de calidad del banco, solo lectura, con tope de gasto |
| L12.1 | El estimador del banco calibra con los lotes reales (el de producción subestimaba unas 2,5 veces) y el diálogo muestra el pozo de 24 h |
| L12.2 | En el admin del banco: filtros por tipo y tema, «Ver completa» y retirar varias a la vez |
| L12.4 | La reposición del banco, escrita y apagada (necesita la 085) |
| L11 | El banco del programa en Armar: «Mezcla» por defecto, «Solo del banco» y «Con IA»; el puente desde «Mis cursos»; la práctica de las alumnas no repite lo que ya respondieron en tareas (solo con la llave) |
| L13.1 | Que la alumna vuelva: «¿Cuándo rendís?» en la materia con cuenta y sin fecha (con la mesa del instituto como pista), «Que no se te pierda lo que practicaste» en la portada del portal, el link del portal con el nombre del instituto y «Pasale el link» |
| L13.2 | El instituto, segunda etapa: la fila de la alumna muestra sus temas aunque solo haya hecho el diagnóstico, «Armar una tarea con estos temas» desde el seguimiento, y el Corte 7 de los supuestos con sus guardias |
| Nota 9 de B | El único error de ESLint del proyecto |

### Verificación local (las ramas de integración no tienen CI)

- **Suite completa sobre `loop9/pre`** (`7dcaa6c1`, con L11, L12, L13.1 y L13.2): 17496 en verde y ninguno en rojo (1491 archivos).
- **Build** en verde sobre el mismo commit (incluye el chequeo de tipos).
- **e2e sin IA en staging** (un solo dev server en :3100 con `MAESTRIA_BANCO_EN_ARMAR=1` y las llaves de instituciones): L11 7/7, L12.2 2/2, L13.1-c 9/9 y L13.2-c 8/8, todos con 0 pedidos a la IA y limpieza de sus datos `eqa-`.

### Para Mauro

- **Textos en Borrador** para aprobar: `BANCO_EN_ARMAR`, `pozo`, «Borrador (L12)» del admin del banco, `AUTODIDACTA_SIN_FECHA`, `PORTAL_VUELTA` y `SEGUIMIENTO_CURSO.armar`.
- Las decisiones abiertas de L11, L13.1 y L13.2 están en «Para Mauro» del [informe](loop-2026-12-19.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
