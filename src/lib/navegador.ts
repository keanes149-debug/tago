// Google no deja iniciar sesión desde el navegador que traen adentro
// Instagram, TikTok o Facebook. Detectamos esos casos para pedir que
// abran la página en el navegador del celular.

const APPS: { nombre: string; patron: RegExp }[] = [
  { nombre: "Instagram", patron: /Instagram/i },
  { nombre: "TikTok", patron: /TikTok|musical_ly|BytedanceWebview|Bytedance/i },
  { nombre: "Facebook", patron: /FBAN|FBAV|FB_IAB|FBIOS|FB4A/i },
  { nombre: "Messenger", patron: /Messenger/i },
  { nombre: "Snapchat", patron: /Snapchat/i },
  { nombre: "LINE", patron: /\bLine\//i },
];

/** Si la página está abierta dentro de una app, devuelve su nombre. */
export function appQueEnvuelve(userAgent: string): string | null {
  for (const app of APPS) if (app.patron.test(userAgent)) return app.nombre;
  return null;
}

export function esAndroid(userAgent: string): boolean {
  return /Android/i.test(userAgent);
}

/** Enlace que en Android abre la misma página en el navegador del celular. */
export function enlaceAbrirEnNavegador(url: string): string {
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;end`;
}
