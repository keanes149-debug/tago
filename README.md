# Tagora · piloto

"Compañía para tu evento." Las reglas del proyecto están en [CLAUDE.md](CLAUDE.md).

El repositorio, Vercel (`tago-seven.vercel.app`), Supabase (`tago-piloto`) y Google siguen llamándose `tago`: solo cambió el nombre que ve la gente.

- Colores: guindo `#4a1528` (marca) y durazno `#f2c4ae` (acento). Los estados buenos van en verde (`emerald` de Tailwind).
- Logos: `public/logo-oscuro.svg` (sobre fondo guindo) y `public/logo-claro.svg` (sobre fondo blanco).
- La carpeta `diseno/` tiene el prototipo y los mensajes de trabajo. Es solo de consulta: no entra en el build.

## Qué hay en la Fase 1

- `/` — landing: qué es, cómo funciona, actividades, reglas de seguridad y el formulario con dos pestañas ("Quiero ir acompañado" / "Quiero acompañar").
- `/admin/ingresar` — ingreso del administrador (correo y contraseña de Supabase).
- `/admin` — lista de interesados, con filtro y botones de WhatsApp y llamada. Solo la ve un administrador.

## Qué hay en la Fase 2 (rama `fase-2`)

- `/ingresar` — entrar con Google. Si la página está abierta dentro de Instagram, TikTok o Facebook, muestra "Abrir en el navegador".
- `/cuenta` — estado de la cuenta, planes y resumen del perfil. `/cuenta/perfil` — completar o editar el perfil.
- `/planes/nuevo` y `/planes/[id]` — publicar un plan, aceptar o rechazar, elegir y cancelar.
- `/admin/cuentas`, `/admin/planes`, `/admin/avisos` — verificar en persona, suspender, aprobar lugares y coordinar.

## Pasos que tenés que hacer a mano (una sola vez)

### 1. Crear el proyecto en Supabase

1. Entrá a [supabase.com](https://supabase.com), creá un proyecto nuevo. Región: la más cercana (São Paulo).
2. Andá a **SQL Editor** y corré, **uno por uno y en orden**, los archivos de `supabase/migrations/` (pegás todo el archivo y tocás **Run**):
   1. `20261216000000_fase1_interesados.sql`: crea `actividades`, `perfiles` e `interesados`, con sus reglas de seguridad (RLS).
   2. `20261216100000_limite_interesados.sql`: límite de envíos del formulario (un mismo celular no se anota dos veces y máximo 30 registros por hora).

   Cada archivo se corre **una sola vez**. Si ya corriste uno, seguí con el siguiente.

### 2. Crear tu usuario de administrador

1. En Supabase: **Authentication → Users → Add user → Create new user**. Poné tu correo y una contraseña larga. Marcá "Auto Confirm User".
2. En **SQL Editor**, corré esto cambiando el correo por el tuyo:

   ```sql
   insert into public.perfiles (id, nombre, rol)
   select id, 'Keane', 'admin' from auth.users where email = 'TU-CORREO@ejemplo.com';
   ```

3. Recomendado: en **Authentication → Sign In / Providers**, apagá "Allow new users to sign up". En la Fase 1 nadie más necesita cuenta.

### 3. Poner las claves

1. Copiá `.env.example` como `.env.local`.
2. En Supabase, **Project Settings → API Keys**: copiá la URL del proyecto y la **Publishable key** (o la "anon key") en `.env.local`.
3. La clave `service_role` **no** se usa todavía. Nunca la pongas con `NEXT_PUBLIC_` ni la subas a GitHub.

### 4. Correr en tu compu

```bash
npm install
```

```bash
npm run dev
```

Abrí http://localhost:3000. Para probar desde tu celular, publicalo (paso 5) o usá la IP de tu compu en la misma red wifi.

### 5. Publicar (Vercel)

1. Entrá a [vercel.com](https://vercel.com) con tu cuenta de GitHub e importá este repositorio.
2. En **Environment Variables**, cargá las mismas dos variables de `.env.local`.
3. Deploy. La web se puede instalar en el celular desde el menú del navegador ("Agregar a pantalla de inicio").

### 6. Prueba de "lista"

Desde tu celular, llená el formulario y cronometrá (tiene que tardar menos de un minuto). Después entrá a `/admin` y confirmá que aparece.

## Activar la Fase 2 (solo cuando la apruebes)

Nada de esto está hecho todavía en la base real. Hacelo en este orden:

1. **Respaldo:** en Supabase, **Database → Backups** (o exportá las tablas desde **Table Editor**). Las migraciones cambian la tabla `perfiles`.
2. **Cron (vence planes solo):** en Supabase, **Integrations → Cron** (o **Database → Extensions**, buscá `pg_cron`) y activalo.
3. **Migraciones:** en **SQL Editor**, corré en orden (una sola vez cada una):
   1. `20261217000000_fase2_cuentas.sql`
   2. `20261217000100_fase2_salidas.sql`
   3. `20261218000000_reglas_negocio.sql` (reglas del mensaje 2: tarifa fija, 2 horas de anticipación, horario de atención, lugares aprobados, vestimenta y permisos). Se pega y se corre **entera, de una sola vez**. Funciona sobre la base con datos: no borra nada.
   4. `20261219000000_avisos_lugar.sql` (el aviso "lugar por revisar" se cierra solo al revisar el lugar o si el plan se cancela o vence).

   Si al correr la segunda dice "pg_cron no está disponible", activá el cron (paso 2) y corré esto aparte:

   ```sql
   select cron.schedule('tago-vencer-salidas', '* * * * *', 'select public.vencer_salidas()');
   ```
4. **Credenciales de Google:**
   1. En [console.cloud.google.com](https://console.cloud.google.com) creá un proyecto (por ejemplo "tago-piloto").
   2. **APIs y servicios → Pantalla de consentimiento de OAuth**: tipo **Externo**, nombre de la app y tu correo. Cuando esté lista, tocá **Publicar app** (solo pedimos nombre y correo, Google no exige revisión para eso).
   3. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**. En **URI de redireccionamiento autorizados** pegá la "Callback URL" que muestra Supabase en **Authentication → Sign In / Providers → Google** (se ve así: `https://TU-PROYECTO.supabase.co/auth/v1/callback`).
   4. Copiá el **ID de cliente** y el **Secreto**, pegalos en Supabase en ese mismo lugar (Google) y activalo.
5. **Direcciones permitidas:** en Supabase, **Authentication → URL Configuration**:
   - **Site URL:** `https://tago-seven.vercel.app`
   - **Redirect URLs:** agregá `https://tago-seven.vercel.app/**` y `http://localhost:3000/**`
6. **Registro abierto:** en **Authentication → Sign In / Providers**, volvé a prender **Allow new users to sign up**. Las cuentas nuevas quedan sin verificar y no pueden ver ni hacer nada hasta que las verifiques.
7. **Clave secreta (para subir fotos):** en Supabase, **Project Settings → API Keys → Secret keys**, copiala. En Vercel, **Settings → Environment Variables**, agregá `SUPABASE_SECRET_KEY` con ese valor (sin `NEXT_PUBLIC_`). En tu compu va en `.env.local`.
8. **Unir la rama** `fase-2` a la principal y que Vercel publique (o tocá **Redeploy**).
9. **Probar tu ingreso con Google** en `/admin/ingresar`, con el mismo Gmail de tu usuario admin: Supabase lo une a tu cuenta y seguís siendo admin. Cuando funcione, apagamos el ingreso con correo y contraseña (**Authentication → Sign In / Providers → Email**) y saco ese formulario.

Mientras tanto: Vercel arma una vista previa de la rama `fase-2` que usa tu base real. Como la base todavía no tiene las tablas nuevas, esas pantallas van a mostrar errores; no rompen nada.

## Pruebas

```bash
npm test
```

Corre las pruebas de formularios, fotos y horarios. Las pruebas de permisos de la base (quién ve y quién puede hacer qué, estados de los planes, cancelaciones) necesitan un Postgres de pruebas en `TEST_DATABASE_URL`; en GitHub corren solas en cada push (`.github/workflows/pruebas.yml`). Por seguridad, solo corren si el nombre de la base dice "prueba" o "test", porque la borran y la recrean.

## Dónde cambiar cosas

- Nombre de la app, frase y titular: `src/config/marca.ts` (el nombre vive solo ahí). Colores: `src/app/globals.css`.
- Lista de actividades: `src/config/actividades.ts` **y** la tabla `actividades` de la base (una prueba revisa que coincidan).
