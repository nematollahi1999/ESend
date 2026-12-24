import { v } from '@mail/core/tokens';
import type { Design, Segment } from './types.ts';

const written = (pieces: Segment[]) => pieces.map((p) => ('text' in p ? p.text : v(p.field))).join('');

export const designMeta = (design: Design) => ({
  version: design.version,
  title: design.title,
  subject: written(design.subject),
  preview: written(design.preview),
});
