import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const PAGE_LIMIT = 50;

async function extract(path: string, limit: number): Promise<string> {
  const data = new Uint8Array(await readFile(path));
  const task = getDocument({ data, verbosity: 0 });
  const document = await task.promise;
  const pages = Math.min(document.numPages, PAGE_LIMIT);
  let text = '';

  for (let number = 1; number <= pages && text.length < limit; number += 1) {
    const page = await document.getPage(number);
    const content = await page.getTextContent();

    for (const item of content.items) {
      if ('str' in item) {
        text += item.hasEOL ? `${item.str}\n` : `${item.str} `;
      }
    }
  }

  await task.destroy();

  return text.slice(0, limit);
}

async function describe(path: string): Promise<string> {
  const data = new Uint8Array(await readFile(path));
  const task = getDocument({ data, verbosity: 0 });
  const document = await task.promise;
  const { info } = await document.getMetadata();
  const fields = info as Record<string, unknown>;
  const result = {
    title: fields.Title,
    author: fields.Author,
    created: fields.CreationDate,
    pages: document.numPages,
  };

  await task.destroy();

  return JSON.stringify(result);
}

const [path, argument] = process.argv.slice(2);
const work = argument === '--info' ? describe(path) : extract(path, Number(argument));

work.then(
  (text) => {
    process.stdout.write(text);
  },
  () => {
    process.exitCode = 1;
  },
);
