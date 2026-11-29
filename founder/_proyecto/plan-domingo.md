# MaestrIA · Plan del domingo 29/11

Orden: **0 seguridad → 1 Mónica prueba → 2 feedback a la tanda AG → 3 lanzar la cadena con equipo → 4 claves para email y Claude mientras trabajan.**

---

## Paso 0 · Seguridad (urgente, 15 min, antes que todo)
El repo `Malejo01/maestria` es **público** y tiene dos secretos en archivos versionados:

| Archivo | Qué hay | Desde |
|---|---|---|
| `.mcp.json` y `.vscode/mcp.json` | una **clave de API de Neon** (`napi_…`): permite manejar toda tu cuenta de Neon, incluido borrar la base | 06/08 |
| `scripts/lib/staging-branch.test.ts` | una connection string con usuario `neondb_owner`, contraseña con formato real (`npg_…`) y el host de la **branch de producción** (`ep-twilight-smoke`) | 15/08 |

Sacarlos del repo no alcanza (quedan en el historial público): **hay que rotarlos.**

### 0.1 · Revocar la clave de API de Neon
🔗 https://console.neon.tech/app/settings/api-keys
1. Buscá la clave que usa el MCP del repo (la de agosto) → **Revoke**.
2. **Create new API key** → copiala a un lugar seguro. No la pegues en el repo ni en el chat.
3. En tu PC, en `C:\Programacion\Math Malejo\MalejoMath\.mcp.json` y `.vscode\mcp.json`, reemplazá la vieja por la nueva (esos archivos dejan de versionarse en el paso 0 de la cadena).

### 0.2 · Cambiar la contraseña de la base de producción
🔗 https://console.neon.tech/app/projects/noisy-smoke-23995229 → **Branches** → `main` (producción) → **Roles** → `neondb_owner` → **Reset password**.
Neon te muestra la connection string nueva. Inmediatamente:
1. 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/settings/environment-variables → editá `DATABASE_URL` y `DATABASE_URL_UNPOOLED` (y las `POSTGRES_*` / `PG*` si tienen la contraseña) con la nueva.
2. 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/deployments → último de producción → ⋯ → **Redeploy**.
3. En tu PC, lo mismo en `.env.local` (las mismas variables).
4. Probá https://maestria-edu.vercel.app/teacher : si carga tus materias, quedó bien.

Entre el reset y el redeploy la app no puede leer la base (1–2 minutos). Hacelo antes de que entre tu mamá.

### 0.3 · Opcional: repo privado
🔗 https://github.com/Malejo01/maestria/settings → *Danger Zone* → **Change visibility** → Private. Vercel sigue desplegando igual. Si lo querés público por el portfolio, dejalo así: con lo rotado ya no hay riesgo.

---

## Paso 1 · Mónica prueba la app (30–45 min)
Que use **su celular**, sin ayuda. Vos mirás y anotás; si se traba más de 2 minutos, ayudala y anotá dónde.

**Consigna para ella:** «Imaginate que das clases particulares de matemática y tenés 2 alumnos que rinden en diciembre. Probá esta página para ver si te sirve.»

| # | Tarea | Qué mirás |
|---|---|---|
| 1 | Entrar a **maestria-edu.vercel.app** y crear su cuenta como profe | ¿entiende la portada? ¿elige bien el rol? |
| 2 | Cargar su materia (con el botón de **materia de ejemplo**, o un PDF que le pases) | ¿encuentra dónde? ¿entiende el armado del temario? |
| 3 | Agregar a un alumno («Juan Pérez, prepara la mesa de Matemática de 3.º») | ¿entiende los campos? ¿qué hace con el link? |
| 4 | Armar una tarea, revisarla y mandársela | ¿entiende «Revisá y aprobá»? ¿sabe cómo mandarla? |
| 5 | Abrir el link de la tarea **como alumno** (en tu celular) y resolverla | ¿el alumno entiende qué hacer? |
| 6 | Volver como profe y ver cómo le fue a Juan | ¿encuentra «Esta semana» o la ficha? |
| 7 | Encontrar cuánto cuesta para más alumnos | ¿llega a precios? ¿entiende la oferta? |

**Qué anotar por tarea:** ✅ / dudó / se trabó · qué dijo en voz alta (pedile que piense en voz alta) · qué esperaba que pasara · cuánto tardó.

**Ojo:** entra a producción con su cuenta real de Google: va a aparecer en `/admin` como docente. Está bien; si después querés, se borra desde el admin.

Pasame lo anotado como venga (texto, audio transcripto, fotos de pantalla) y lo convierto en `docs/tandas/feedback-primera-usuaria-2026-11-29.md`, que la tanda AG trabaja primero.

---

## Paso 2 · Lanzar la cadena con el equipo de agentes
1. Revisá las tandas en el proyecto: AE, AD, AF, AG (UX y navegación) y AH (email y Claude).
2. **Abrí una sesión nueva** de Claude Code en el repo (para que tome `.claude/settings.local.json`) y pegá el mensaje de `claude/prompt-cadena-ae-ah-maestria-29-11.md`.
3. **Verificación del equipo:** a los pocos minutos el lead tiene que decir que creó el equipo con 3 teammates (programador, qa, ux-ui). Si dice que trabaja solo, cortalo y avisame.
4. Si el feedback de tu mamá llega después de lanzar, igual sirve: lo dejo en el archivo y AG lo toma cuando llegue (es la 4.ª tanda).

---

## Paso 3 · Mientras trabajan: claves para email y Claude
La tanda AH usa estas claves; si no están cuando llegue, se marca como bloqueada y no pasa nada.

### 3.1 · Email con Resend (para «Entrar con mi email»)
1. 🔗 https://resend.com/signup → cuenta gratis (3.000 mails por mes).
2. **Domains → Add domain** → `malejo.com.ar` (ya está en Vercel, con los DNS de Vercel).
3. Resend te da 3 o 4 registros (MX, TXT de SPF, TXT de DKIM). Cargalos en 🔗 https://vercel.com/lizarraga-mauros-projects/~/domains/malejo.com.ar → **DNS Records → Add**. Copiá nombre, tipo y valor tal cual. Volvé a Resend → **Verify** (tarda de minutos a 1 hora).
4. **API Keys → Create API key** → permiso *Sending access*, dominio `malejo.com.ar`.
5. Cargala en:
   - Vercel (Production y Preview): `AUTH_RESEND_KEY` = la clave · `AUTH_EMAIL_FROM` = `MaestrIA <hola@malejo.com.ar>`
   - tu `.env.local`: las mismas dos líneas.

### 3.2 · Claude
**Antes de decidir, mirá los números del 23/11** (`docs/calidad/gemini-vs-claude-2026-11-23.md`): Claude Haiku costó lo mismo que Gemini, pero tardó 4 veces más (29 s contra 7,7 s por cuestionario) y funcionó 35 de 40 veces contra 40 de 40. Por eso la tanda AH **no cambia el modelo por defecto**: arma el lugar único para elegir modelo por uso, pone a Claude como **respaldo automático** cuando Gemini falla (el riesgo de quedarse sin crédito) y vuelve a medir por uso. Con esa tabla decidís qué usos pasan a Claude. Si terminás los 10 pares a ciegas del 23/11, sumalos a la decisión.
1. 🔗 https://console.anthropic.com/settings/billing → cargá crédito y poné un **límite mensual** (por ejemplo USD 10).
2. 🔗 https://console.anthropic.com/settings/keys → **Create Key** (nombre `maestria`).
3. `ANTHROPIC_API_KEY` ya está en Vercel desde noviembre: si la creaste de nuevo, reemplazala. Sumala también a tu `.env.local`.
4. Alternativa: tu `.env.local` ya tiene `AI_GATEWAY_API_KEY` (el AI Gateway de Vercel). Con eso se puede usar Claude sin otra clave; la tanda elige uno y lo documenta.

### 3.3 · Otros que podés hacer hoy
- **Mercado Pago de prueba** (para la prueba que quedó bloqueada en AC7): credenciales `TEST-` y comprador de prueba. Pasos exactos en `docs/informes/tanda-ac-2026-11-28.md`, AC7.
- **Issue #22** (qué reemplaza la práctica de invitado): leerlo y contestar.
- **Meta:** ver si aprobaron el anuncio de clases para sumar Instagram.
