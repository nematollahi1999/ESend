import { assertFieldName } from '../names.ts';

/** A value for use inside an attribute or string: href={v('invoice.url')} */
export function v(name: string): string {
  return `[[v:${assertFieldName(name)}]]`;
}
