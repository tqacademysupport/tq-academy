const rawBase =
  process.env.BACKEND_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000';

export function getServerApiBaseUrl(): string {
  return rawBase.replace(/\/+$/, '');
}

export function getPublicApiBaseUrl(): string {
  const pub = process.env.NEXT_PUBLIC_API_URL || '';
  return pub.replace(/\/+$/, '');
}

export async function serverApiFetch(
  path: string,
  init?: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } }
): Promise<Response | null> {
  const base = getServerApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  try {
    return await fetch(`${base}${normalizedPath}`, init);
  } catch {
    return null;
  }
}
