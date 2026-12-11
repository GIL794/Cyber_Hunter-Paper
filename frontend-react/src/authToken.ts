let accessToken: string | null = null;

export const getAccessToken = (): string | null => accessToken;
export function setAccessToken(value: string | null): void {
  accessToken = value;
}

export const apiBaseUrl = import.meta.env.VITE_API_URL
  || (import.meta.env.PROD && typeof window !== "undefined" ? window.location.origin : `http://${typeof window !== 'undefined' && window.location.hostname === 'localhost' ? 'localhost' : '127.0.0.1'}:8000`);
