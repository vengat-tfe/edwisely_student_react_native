import type { AppResources } from './en';

// Leaves widen to `string` so a translation need not equal the English literal
// (AppResources is `as const`). Missing keys fall back to English automatically.
type Translations<T> = { [K in keyof T]?: T[K] extends object ? Translations<T[K]> : string };

export const es: Translations<AppResources> = {
  common: {
    ok: 'Aceptar',
    cancel: 'Cancelar',
    save: 'Guardar',
    retry: 'Reintentar',
    loading: 'Cargando…',
    back: 'Atrás',
  },
  errors: {
    network: 'Sin conexión. Revisa tu red e inténtalo de nuevo.',
    serverUnreachable:
      'Estamos teniendo problemas para conectar con el servidor. Inténtalo de nuevo.',
    unauthorized: 'Tu sesión ha expirado. Inicia sesión de nuevo.',
    server: 'Algo salió mal. Inténtalo más tarde.',
  },
  auth: {
    title: 'Iniciar sesión',
    email: 'Correo electrónico',
    password: 'Contraseña',
    signIn: 'Iniciar sesión',
  },
};
