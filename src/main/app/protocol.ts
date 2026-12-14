import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';
import { APP_SCHEME, isAppUrl } from './app-url.ts';

const RENDERER_ROOT = join(import.meta.dirname, '../../../dist/renderer');

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function registerAppScheme(): void {
  const privileges = { standard: true, secure: true, supportFetchAPI: true };

  protocol.registerSchemesAsPrivileged([{ scheme: APP_SCHEME, privileges }]);
}

function rendererFile(url: string): string | undefined {
  if (!isAppUrl(url)) {
    return undefined;
  }

  const pathname = decodeURIComponent(new URL(url).pathname);
  const file = join(RENDERER_ROOT, pathname);
  const [first] = relative(RENDERER_ROOT, file).split(sep);

  if (first === '..') {
    return undefined;
  }

  return file;
}

async function respond(request: Request): Promise<Response> {
  const file = rendererFile(request.url);

  if (file === undefined) {
    return new Response(null, { status: 404 });
  }

  const fileUrl = pathToFileURL(file);
  const found = await net.fetch(fileUrl.href);
  const headers = new Headers(found.headers);

  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);

  return new Response(found.body, { status: found.status, headers });
}

export function serveRenderer(): void {
  protocol.handle(APP_SCHEME, respond);
}
