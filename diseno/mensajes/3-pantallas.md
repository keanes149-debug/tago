# Mensaje 3: pantallas con Erika

Leé primero `diseno/LEEME.md`. Abrí `diseno/demo/index.html` y recorré los dos caminos, el del cliente y el del compañero. Tiene que verse y sentirse como la demo, pero conectado a lo que ya existe.

Antes de programar, mostrale a Keane la lista de pantallas y rutas, y esperá su OK.

## Cómo hacerlo
- Copiá las poses de Erika a `public/erika` y usá las letras de `demo/f` como fuentes locales.
- Creá componentes que se repitan: Erika con su globo, el botón T2, las opciones en forma de botón y la pantalla guindo con franja durazno.
- El texto del globo es texto real, para que se pueda leer en voz alta.
- Si la persona pidió menos movimiento en su celular, no hay animaciones.
- Tiene que andar bien en un celular de 360 de ancho y con internet lento.

## Pantallas

1. **Portada.** La pregunta "¿Cómo querés usar Tagora?" y dos opciones:
   - "Tengo un evento" / "Quiero ir con alguien"
   - "Quiero ser compañero" / "Elegí a qué eventos ir"
   
   Cada una lleva a su formulario de interesados. No uses las palabras "acompañante" ni "trabajo".
2. **Inicio.** La entrada T2 que se separa, y después "Continuar con Google". La animación sale una vez por visita y se puede saltar tocando.
3. **Erika se presenta.** Tres frases. Solo la primera vez.
4. **Tipo de cuenta.** La entrada partida en dos, con las mismas dos opciones. Se toca una y se confirma con T2. Dice: "Lo elegís una sola vez, al crear tu cuenta." La base ya tiene esa regla: usala.
5. **Datos y permisos.** Nombre y los permisos del mensaje 2, cada uno por separado y sin marcar de antemano.
6. **Perfil.** Todos los campos que ya existen siguen: foto, idiomas, celular, contacto de emergencia y los del compañero. Repartilos en pasos cortos, con Erika explicando para qué es cada cosa. El compañero ve cuánto gana: "Hasta 3 horas, Bs 130. Cada hora extra, Bs 35."
7. **Verificación.** Erika explica que primero se conocen en persona. Se ven los pasos y en cuál va la cuenta.
8. **Nuevo plan, paso 1: lugar.** Lista de lugares aprobados con buscador, o escribir otro. Si no está permitido, Erika sale triste y explica por qué. Sin mapa por ahora.
9. **Nuevo plan, paso 2: evento.** Evento, día, horas, vestimenta y detalle. El precio se actualiza mientras cambian las horas.
10. **Espera.** El sobre y los pasos reales del plan: enviado, lugar revisado, compañeros avisados. Dice que puede cerrar la app. Nada de tiempos inventados.
11. **Elegir compañero.** Arriba el precio, igual para todos. Abajo, quienes aceptaron, con lo que hoy se puede mostrar de ellos.
12. **Eventos para vos** (compañero). Cada evento con lugar, día, horas, vestimenta y cuánto gana. Botones "Quiero ir" y "No puedo". Dice que rechazar no tiene multa.
13. **Te aceptaron.** El mensaje de Erika sobre respeto, y la explicación de que el equipo coordina por WhatsApp sin compartir los números.

Un usuario que ya tiene su cuenta completa entra directo a su pantalla principal. No repite los pasos 3 a 6.

## Lo que NO va en este mensaje
- Chat dentro de la app.
- Mapa.
- Pedir la ubicación del celular.
- Entrar con Facebook.
- La pantalla "empezar la salida" y el panel de seguimiento. Eso es el mensaje 4.

## Al terminar
Mandale a Keane capturas de cada pantalla en tamaño celular, de los dos caminos.
