export const APP_SCHEME = 'app';

export const APP_HOST = 'tag-in';

export const APP_URL = `${APP_SCHEME}://${APP_HOST}/index.html`;

export function isAppUrl(url: string): boolean {
  const parsed = URL.parse(url);

  return parsed?.protocol === `${APP_SCHEME}:` && parsed.host === APP_HOST;
}
