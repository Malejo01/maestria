# MaestrIA · Pasos manuales del domingo 29/11 (en orden)

Todos los comandos son para **PowerShell**, parado en el repo. Ninguno muestra una clave en pantalla: las piden con `Read-Host -AsSecureString` y las copian al portapapeles cuando hay que pegarlas en Vercel. **No pegues ninguna clave en el chat.**

---

## Paso 0 · Seguridad (15 min, antes de que entre tu mamá)

### 0.1 · Clave de API de Neon nueva
1. 🔗 https://console.neon.tech/app/settings/api-keys
2. La clave vieja (la de agosto) → **Revoke**.
3. **Create new API key** → nombre `maestria-mcp` → copiala.
4. Ponela en tus archivos locales (pega la clave cuando la pida; no se ve):
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
$s = Read-Host "Pegá la API key NUEVA de Neon" -AsSecureString
$k = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
foreach ($f in '.mcp.json', '.vscode\mcp.json') {
  $t = [IO.File]::ReadAllText("$PWD\$f")
  $t = [regex]::Replace($t, 'napi_[A-Za-z0-9]+', $k)
  [IO.File]::WriteAllText("$PWD\$f", $t, (New-Object Text.UTF8Encoding $false))
}
$k = $null; "Listo: .mcp.json y .vscode\mcp.json con la clave nueva"
```
No hagas `git add` de esos dos archivos: el paso 0 de la cadena los saca del repo.

### 0.2 · Contraseña nueva de la base de producción
1. 🔗 https://console.neon.tech/app/projects/noisy-smoke-23995229/branches → branch **main** (producción) → pestaña **Roles & Databases** → `neondb_owner` → ⋯ → **Reset password** → copiá la contraseña nueva.
   *Desde acá la app no puede leer la base hasta el punto 4 (2–3 minutos).*
2. Actualizá tu `.env.local` (deja una copia de respaldo fuera del repo):
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
Copy-Item .env.local "C:\Programacion\Math Malejo\env.local.bak-29-11"
$viejo = ((Get-Content .env.local | Where-Object { $_ -match '^PGPASSWORD=' } | Select-Object -First 1) -replace '^PGPASSWORD=', '').Trim('"')
$s = Read-Host "Pegá la contraseña NUEVA de Neon" -AsSecureString
$nuevo = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
$t = [IO.File]::ReadAllText("$PWD\.env.local")
"Reemplazos: " + ([regex]::Matches($t, [regex]::Escape($viejo))).Count
[IO.File]::WriteAllText("$PWD\.env.local", $t.Replace($viejo, $nuevo), (New-Object Text.UTF8Encoding $false))
$viejo = $null; $nuevo = $null
```
   Tiene que decir **Reemplazos: 8** o parecido (una por cada variable que tiene la contraseña). Si dice 0, avisame antes de seguir.
3. Pasalas a Vercel, una por una. Abrí 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/settings/environment-variables y corré:
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
$vars = 'DATABASE_URL','DATABASE_URL_UNPOOLED','POSTGRES_URL','POSTGRES_URL_NON_POOLING','POSTGRES_URL_NO_SSL','POSTGRES_PRISMA_URL','POSTGRES_PASSWORD','PGPASSWORD'
foreach ($v in $vars) {
  $l = Get-Content .env.local | Where-Object { $_ -match "^$v=" } | Select-Object -First 1
  if (-not $l) { "$v no está en .env.local: saltealo"; continue }
  ($l -replace "^$v=", '').Trim('"') | Set-Clipboard
  Read-Host "Copiado $v. En Vercel: buscá $v → ⋯ → Edit → pegá en Value → Save. Después Enter"
}
Set-Clipboard -Value " "; "Listo, portapapeles vacío"
```
4. 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/deployments → el primero de **Production** → ⋯ → **Redeploy** → Redeploy.
5. Cuando diga **Ready**, abrí 🔗 https://maestria-edu.vercel.app/teacher: si ves tus materias, quedó bien. Avisame y lo verifico.

### 0.3 · Opcional: repo privado
🔗 https://github.com/Malejo01/maestria/settings → abajo de todo, **Danger Zone** → **Change repository visibility** → **Make private**. Vercel sigue desplegando igual.

---

## Paso 1 · Tu mamá prueba la app (30–45 min)
Ella, desde su celular, en 🔗 https://maestria-edu.vercel.app — sin ayuda; vos mirás y anotás.

**Consigna:** «Imaginate que das clases particulares de matemática y tenés 2 alumnos que rinden en diciembre. Probá esta página para ver si te sirve. Contame en voz alta lo que pensás.»

| # | Tarea para ella |
|---|---|
| 1 | Crear su cuenta como profe. |
| 2 | Cargar una materia (puede usar la **materia de ejemplo**). |
| 3 | Agregar a «Juan Pérez», que prepara la mesa de Matemática de 3.º. |
| 4 | Armar una tarea, revisarla y mandársela a Juan. |
| 5 | Abrir el link de la tarea **en tu celular** y resolverla como Juan. |
| 6 | Volver como profe y encontrar cómo le fue a Juan. |
| 7 | Encontrar cuánto sale si tuviera más alumnos. |

Por cada tarea anotá: ✅ / dudó / se trabó · qué dijo · qué esperaba que pasara · cuánto tardó. **Pasámelo como venga** y lo convierto en el archivo que la tanda AG trabaja primero.

---

## Paso 2 · Lanzar la cadena con el equipo de agentes
1. En la terminal de Antigravity, una **sesión nueva**:
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
claude
```
2. Pegá el bloque de código de 🔗 `claude/prompt-cadena-ae-ah-maestria-29-11.md` (en el proyecto).
3. **Verificación del equipo (5 min después):** el lead tiene que decir que activó el modo de equipos y creó 3 teammates: **programador, qa y ux-ui**. Si dice que trabaja solo, cortalo con Esc y avisame.
4. Al pegarlo aprobás hasta **USD 0,70** en modelos en staging y mails solo a direcciones de prueba. El paso 0 (secretos fuera del repo) lo mergea el propio lead.

---

## Paso 3 · Ingreso con email (Resend)
1. 🔗 https://resend.com/signup → cuenta gratis.
2. 🔗 https://resend.com/domains → **Add Domain** → `malejo.com.ar` → región `us-east-1` → Add.
3. Resend muestra 3 o 4 registros DNS. **Pasámelos** (no son secretos) y los cargo yo en Vercel. Si preferís hacerlo vos: 🔗 https://vercel.com/lizarraga-mauros-projects/~/domains/malejo.com.ar → **Add Record**, copiando Tipo, Nombre y Valor de cada uno. Después, en Resend → **Verify DNS Records**.
4. 🔗 https://resend.com/api-keys → **Create API Key** → nombre `maestria`, permiso **Sending access**, dominio `malejo.com.ar` → copiala.
5. A tu `.env.local`:
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
$s = Read-Host "Pegá la API key de Resend" -AsSecureString
$k = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
Add-Content .env.local "`nAUTH_RESEND_KEY=$k`nAUTH_EMAIL_FROM=`"MaestrIA <hola@malejo.com.ar>`""
$k | Set-Clipboard; $k = $null
"Listo en .env.local. La clave quedó en el portapapeles para Vercel"
```
6. 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/settings/environment-variables → **Add New**:

| Key | Value | Environments | Sensitive |
|---|---|---|---|
| `AUTH_RESEND_KEY` | pegar (Ctrl+V) | Production, Preview | sí |
| `AUTH_EMAIL_FROM` | `MaestrIA <hola@malejo.com.ar>` | Production, Preview | no |

   Después: `Set-Clipboard -Value " "` para vaciar el portapapeles.

---

## Paso 4 · Claude
Recordá los números del 23/11: Claude Haiku costó lo mismo que Gemini pero tardó 4 veces más y funcionó 35 de 40. La tanda AH no cambia el modelo por defecto: pone a Claude como **respaldo** y vuelve a medir por uso.
1. 🔗 https://console.anthropic.com/settings/billing → **Add credits** (por ejemplo USD 10).
2. 🔗 https://console.anthropic.com/settings/limits → límite mensual de gasto (por ejemplo USD 10).
3. 🔗 https://console.anthropic.com/settings/keys → **Create Key** → nombre `maestria` → copiala.
4. A tu `.env.local`:
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
$s = Read-Host "Pegá la API key de Anthropic" -AsSecureString
$k = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
if (Select-String -Path .env.local -Pattern '^ANTHROPIC_API_KEY=' -Quiet) { "Ya había una: la reemplazo"; $t = [IO.File]::ReadAllText("$PWD\.env.local"); $t = [regex]::Replace($t, '(?m)^ANTHROPIC_API_KEY=.*$', "ANTHROPIC_API_KEY=$k"); [IO.File]::WriteAllText("$PWD\.env.local", $t, (New-Object Text.UTF8Encoding $false)) } else { Add-Content .env.local "`nANTHROPIC_API_KEY=$k" }
$k | Set-Clipboard; $k = $null
"Listo en .env.local. La clave quedó en el portapapeles para Vercel"
```
5. En Vercel ya existe `ANTHROPIC_API_KEY` (Production, Preview y Development): buscala → ⋯ → **Edit** → pegá → Save, en las tres. Después `Set-Clipboard -Value " "`.

---

## Paso 5 · Opcionales de hoy
- **Issue #22** (qué reemplaza a la práctica de invitado): 🔗 https://github.com/Malejo01/maestria/issues/22 → leer y contestar.
- **Meta:** 🔗 https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=67438673 → si el anuncio de clases está **Activo** (aprobado), avisame y sumo Instagram con los mismos $3.000/día.
- **Mercado Pago de prueba** (la prueba AC7 que quedó bloqueada): 🔗 https://www.mercadopago.com.ar/developers/panel/app → tu aplicación → **Credenciales de prueba**. Los pasos completos están en `docs/informes/tanda-ac-2026-11-28.md`, AC7 (necesita un Preview de Vercel como URL pública: lo armamos juntos si querés).
- **Los 10 pares a ciegas** de Gemini contra Claude: `docs/calidad/gemini-vs-claude-2026-11-23.md` (ya empezaste). Sirven para la decisión del paso 4.
