// A line of words is a plain string, or a list of pieces when it holds data fields.
import type { Link, Props, Segment, Words } from './types.ts';

export const piecesOf = (words: Words = []): Segment[] => (typeof words !== 'string' ? words : words ? [{ text: words }] : []);

/** The shortest way to store pieces: a string while they hold no field. */
export const wordsOf = (pieces: Segment[]): Words =>
  pieces.every((piece) => 'text' in piece) ? pieces.map((piece) => piece.text).join('') : pieces;

/** The words as a person reads them in the editor, with each field in braces. */
export const spelled = (words?: Words) => piecesOf(words).map((p) => ('text' in p ? p.text : `{${p.field}}`)).join('');

/**
 * Every line of words in a block's settings. Checking, "in use" and renaming all go
 * through here, so a field cannot be missed by one of them.
 */
export function wordsIn(props: Props): Segment[][] {
  const all: (Words | undefined)[] = [
    props.title, props.badge, props.alt, props.caption, props.text, props.label, props.extraTitle, props.extra,
    props.linkLabel, props.noteTitle, props.note, props.noteLabel,
    ...(props.columns ?? []).map((column) => column.label),
    ...(props.rows ?? []).flatMap((row) => row.cells.map((cell) => cell.value)),
    ...(props.links ?? []).map((link) => link.label),
  ];
  return all.filter((words) => Array.isArray(words));
}

/** Every link a block's settings hold that can take a field. */
export function linksIn(props: Props): Link[] {
  const links: (Link | undefined)[] = [
    props.link,
    props.src,
    props.noteLink,
    ...(props.rows ?? []).flatMap((row) => row.cells.map((cell) => cell.link)),
    ...(props.links ?? []).map((link) => (typeof link.url === 'string' ? undefined : link.url)),
  ];
  return links.filter((link) => link !== undefined);
}
