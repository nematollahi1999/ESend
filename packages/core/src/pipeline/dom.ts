// HTML is read with htmlparser2 (through cheerio), which never moves elements or
// comments around, and writes attribute values back exactly as it found them.
import { load } from 'cheerio';

export const parseHtml = (html: string) => load(html, { xml: { xmlMode: false, decodeEntities: false } }, false);

export const decodeAttribute = (value: string) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

export const encodeAttribute = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
