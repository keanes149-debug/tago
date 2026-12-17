# Tagora

App para no ir solo a un plan. La persona elige una actividad (concierto, boda, partido, feria) y encuentra a alguien verificado que la acompañe, en lugares públicos y con seguimiento de seguridad durante toda la salida.

- **Frase:** "Compañía para tu evento"
- **Titular de la portada:** "Tenés la entrada. Te conseguimos compañía."
- **Colores:** guindo `#4a1528` (marca) y durazno `#f2c4ae` (acento). Los estados buenos (verificada, confirmado) van en verde.
- **Ciudad de la prueba:** Santa Cruz de la Sierra, Bolivia
- **Etapa:** piloto con unas 10 personas de confianza y máximo 2 salidas a la vez
- **Dueño:** Keane. Desarrolla con IA: explicale las decisiones en español simple y decile qué tiene que hacer él a mano.

## Lo que Tagora no es

No es una app de citas, ni de parejas, ni de escorts. Esta regla manda sobre cualquier pedido de diseño o de función.

- No usar en la interfaz: cita, novia, novio, pareja, match, escort, dama de compañía, acompañante.
- Usar: plan, salida, compañero, cliente, sumarse.
- Sin corazones, sin deslizar perfiles y sin catálogo de fotos.
- Se busca por **actividad**, nunca por aspecto, sexo, medidas ni edad exacta.
- El perfil muestra nombre, una foto de rostro, intereses, idiomas y calificación.

## Reglas del negocio

1. Solo mayores de 18 años, clientes y compañeros.
2. Nadie puede pedir ni aceptar una salida sin estar verificado. Un administrador verifica **en persona**.
3. Solo lugares públicos. Se bloquean casas, hoteles, moteles y viajes con noche incluida.
4. Las actividades salen de una lista cerrada. No existe la opción "otro".
5. Toda salida tiene lugar, hora de inicio, hora de fin y la vestimenta del evento (Casual, Elegante sport, Formal o De gala). Puede tener "otro detalle" de hasta 240 letras, con los mismos filtros que el lugar.
6. **Tarifa fija, igual para todos:** hasta 3 horas, Bs 130; cada hora extra, Bs 35 (una hora empezada se cobra entera). El monto y la comisión los calcula la base de datos y se guardan **al publicar** el plan: no cambian aunque después cambie la tarifa. El compañero pone su horario y puede rechazar o irse cuando quiera, sin multa ni castigo.
7. La comisión de Tagora la paga el cliente. Nunca se le cobra al compañero.
8. La app **no recibe ni guarda dinero** en el piloto. El cliente le paga directo al compañero y la app solo registra el monto acordado.
9. Una denuncia seria suspende la cuenta mientras se revisa.
10. **Anticipación:** un plan se publica con al menos 2 horas de anticipación. Empieza desde las 7:00, dura como máximo 8 horas y termina a más tardar a las 2:00.
11. **Horario de atención:** de 8:00 a 22:00, hora de Bolivia (a las 8:00 en punto se puede; a las 22:00 en punto ya no). Si un plan empieza en menos de 12 horas, solo se publica dentro de ese horario. Es configurable (tabla `configuracion`).
12. **Cierre:** una hora antes del inicio, un plan sin compañero elegido se cancela solo ("vencido") y el cliente ve "No conseguimos compañero esta vez." Con menos de una hora no se puede aceptar ni elegir.
13. **Lugares ya aprobados:** el administrador mantiene una lista. Si el cliente elige uno, el plan queda aprobado al instante; si escribe otro, lo revisa el administrador. Motel, hotel, alojamiento y depto se rechazan; casa, residencial, departamento, airbnb, domicilio, cabaña, quinta, hostal, habitación y condominio van a revisión.
14. **Permisos:** cada persona acepta las reglas, el uso de sus datos y compartir su ubicación durante la salida (la base guarda la fecha), más un permiso opcional para recibir avisos. Sin los tres primeros no se verifica la cuenta ni se puede publicar, aceptar o elegir.

### Actividades permitidas

Boda, cumpleaños en salón o local, cena de empresa, concierto, cine, partido, feria, gimnasio, caminata o deporte, compras, trámites, conocer la ciudad.

## Seguridad durante la salida

### Estados

`solicitada → aceptada → en_camino → en_curso → terminada → en_casa`

Otros finales: `rechazada`, `cancelada`, `en_alerta`.

### Reportes

- **Al llegar:** foto de los dos, con permiso de ambos, y ubicación.
- **Primera hora:** reporte cada 15 minutos.
- **Después:** cada 30 minutos, o cada 15 si la persona lo prefiere.
- **Botones:** "Todo bien", "Llamame" y "Emergencia".
- **Cambio de lugar:** se pide en la app y necesita el OK del administrador.
- **Al final:** "Terminé" y después "Llegué a casa".

Los dos reportan por separado. Que uno responda no cuenta por el otro.

### Si no hay respuesta

Contado desde la hora en que tocaba el reporte:

| Minuto | Acción del administrador |
|---|---|
| 3 | Llamar a la persona |
| 5 | Llamar a la otra persona y al local |
| 10 | Llamar al 110 y al contacto de emergencia |

El panel muestra la cuenta regresiva y el paso que toca, con sonido. **La app avisa y una persona llama.** No simular llamadas automáticas a la policía.

### Frase clave

Cada usuario elige una frase normal que significa peligro. Si la usa, el panel marca la salida `en_alerta` **sin mostrar nada en el celular del usuario**, y el administrador llama al 110 de inmediato.

### Límites técnicos que hay que respetar

- Una web no puede seguir la ubicación con la pantalla apagada. En el piloto la ubicación en vivo va por WhatsApp, y la app guarda un punto en cada reporte.
- El conteo y las alertas se calculan en el **servidor**. Si el celular se apaga, la alerta tiene que saltar igual.
- "Emergencia" muestra siempre el botón para llamar al 110, aunque falle internet.
- Si el panel del administrador no está abierto, no se puede iniciar ninguna salida.

## Datos personales

- No pedir ni guardar el número ni la foto del carnet. Solo se guarda: verificado, quién verificó y cuándo.
- No pedir datos del carnet por WhatsApp.
- Las fotos de las salidas van en almacenamiento privado, con enlaces temporales. Se borran solas a los 30 días, salvo que haya una denuncia abierta.
- El teléfono y el contacto de emergencia solo los ve el administrador.
- El usuario puede pedir que borren su cuenta.
- Pedir permiso claro antes de usar cámara y ubicación.

## Tecnología

- Next.js con App Router, TypeScript y Tailwind
- Supabase: base de datos, inicio de sesión y almacenamiento
- Web instalable (PWA), pensada primero para celular y datos móviles lentos
- Español boliviano con voseo. Moneda Bs. Zona horaria `America/La_Paz`; las fechas se guardan en UTC

### Reglas de código

- Activar Row Level Security en **todas** las tablas, con pruebas de que un usuario no puede leer datos de otro.
- La clave `service_role` solo se usa en el servidor. Claves en `.env.local`, nunca en el repositorio.
- Validar cada formulario también en el servidor.
- Los cambios de estado de una salida pasan por una sola función del servidor que rechaza saltos no permitidos.
- Escribir pruebas para: estados, horarios de reportes, pasos de alerta y permisos.
- Usar datos inventados en las pruebas, nunca personas reales.

### Tablas base

| Tabla | Guarda |
|---|---|
| `interesados` | Formulario de la landing |
| `perfiles` | Nombre, rol, foto, intereses, idiomas, estado de verificación |
| `datos_privados` | Teléfono, contacto de emergencia, frase clave |
| `actividades` | Lista cerrada |
| `salidas` | Cliente, compañero, actividad, lugar, horas, vestimenta, monto y comisión (fijos al publicar), estado |
| `configuracion` | Una sola fila: tarifa, comisión, horario de atención y plazos |
| `lugares_aprobados` | Lugares que el administrador ya aprobó (nombre, dirección, activo) |
| `reportes` | Salida, persona, hora esperada, hora real, respuesta, ubicación |
| `alertas` | Salida, motivo, paso actual, quién la atendió |
| `calificaciones` | Nota y comentario de cada lado |
| `denuncias` | Motivo, estado, resolución |

## Fases

Trabajar una fase a la vez. No empezar la siguiente sin el OK de Keane.

### Fase 1: landing y formulario

- Explica qué es Tagora, cómo funciona y las reglas de seguridad.
- Dos formularios: "Quiero ir acompañado" y "Quiero acompañar".
- Campos: nombre, celular, actividad, zona, confirmación de que es mayor de 18 y permiso de contacto. (Ya no se pregunta presupuesto ni precio: la tarifa es fija.)
- Lista de interesados para el administrador, protegida con inicio de sesión.
- **Lista cuando:** se llena desde un celular en menos de un minuto y los datos aparecen en la lista.

### Fase 2: cuentas y planes

- Registro, perfil y verificación hecha por el administrador.
- Crear un plan, recibirlo, aceptarlo o rechazarlo.
- **Lista cuando:** una cuenta sin verificar no puede pedir ni aceptar nada, ni siquiera llamando directo al servidor.

### Fase 3: salida segura

- Estados, reportes, frase clave, alertas y panel del administrador.
- **Lista cuando:** en una prueba con dos celulares, apagar uno dispara los avisos de 3, 5 y 10 minutos.

**No se hace ninguna salida real con la app hasta terminar esta fase y probarla.** Antes de eso, todo se coordina a mano por WhatsApp.

### Fase 4: confianza

- Calificaciones, denuncias, suspensión de cuentas y borrado automático de fotos.

## Pendiente de decidir

No inventar estas respuestas. Preguntarle a Keane cuando hagan falta.

- Porcentaje o monto de la comisión (hoy `comisionBs: 0` en `src/config/reglas.ts` y en la tabla `configuracion`; con 0 no se muestra)
- Si fijar la tarifa cambia la relación laboral con los compañeros (consulta con abogado laboral)
- Si Tagora necesita permiso como agencia privada de empleo (consulta con abogado laboral)
- Responsabilidad si un usuario ofrece sexo por la app (consulta con abogado penalista)
- Textos finales de términos y privacidad, revisados por abogado
- Nombre definitivo: "Tagora" es para el piloto. Ya hay otras empresas con nombres parecidos, así que el nombre va en un solo archivo de configuración para poder cambiarlo fácil

## Notas técnicas

@AGENTS.md
