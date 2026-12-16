# Tago · piloto

"Sumate al plan." Landing y lista de interesados (Fase 1). Las reglas del proyecto están en [CLAUDE.md](CLAUDE.md).

## Qué hay en la Fase 1

- `/` — landing: qué es, cómo funciona, actividades, reglas de seguridad y el formulario con dos pestañas ("Quiero ir acompañado" / "Quiero acompañar").
- `/admin/ingresar` — ingreso del administrador (correo y contraseña de Supabase).
- `/admin` — lista de interesados, con filtro y botones de WhatsApp y llamada. Solo la ve un administrador.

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

## Pruebas

```bash
npm test
```

Corre las pruebas del formulario. Las pruebas de permisos de la base (que un visitante o un usuario común no pueden leer la lista) necesitan un Postgres de pruebas en `TEST_DATABASE_URL`; en GitHub corren solas en cada push (`.github/workflows/pruebas.yml`). Por seguridad, solo corren si el nombre de la base dice "prueba" o "test", porque la borran y la recrean.

## Dónde cambiar cosas

- Nombre de la app, frase y colores: `src/config/marca.ts` (el nombre vive solo ahí).
- Lista de actividades: `src/config/actividades.ts` **y** la tabla `actividades` de la base (una prueba revisa que coincidan).
