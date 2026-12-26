// What the builder and the web app's server say to each other about a workspace's design
// system, images and saved sections. The command line has none of this.
//
// Every address below also takes `?workspace=<slug>` (see `scoped`). All need a signed-in
// member of that workspace. An answer that is not 2xx is `{ error: string }`, written to
// be shown.
import type { Node, DesignField } from '@mail/blocks/design/model';
import type { DesignSystem, ImageBases, SavedStyle } from '@mail/core';

/** GET /api/design-system */
export interface DesignSystemAnswer {
  /** The workspace's name. */
  name: string;
  /** Complete and checked. Pictures are references (`asset:…`, `icon:…`) or https addresses. */
  designSystem: DesignSystem;
  variants: SavedStyle[];
  /** Changes with every save. */
  revision: string;
  /** To show a referenced picture in the builder itself. */
  imageBases: ImageBases;
}

/** PUT /api/design-system, answered with the new `revision`. 409 if `revision` is stale, 400 names a wrong value. */
export interface DesignSystemSave {
  designSystem: DesignSystem;
  variants: SavedStyle[];
  revision: string;
}

/**
 * POST /api/render also takes `designSystem` and `variants`, to draw with a design system
 * that is not saved. 400 names a wrong value.
 */
export interface PreviewRequest {
  name: string;
  design: object;
  sample: object;
  designSystem?: DesignSystem;
  variants?: SavedStyle[];
}

export interface Image {
  id: string;
  /** What a design or a design system stores: `asset:<id>`. */
  ref: string;
  /** Where it is served. */
  url: string;
  name: string;
  width: number;
  height: number;
  bytes: number;
}
/** GET /api/images is `{ images: Image[] }`. */
export interface ImagesAnswer {
  images: Image[];
}
/**
 * POST /api/images?name=<file name>, the body being the file and `content-type` one of
 * these. 201 with the `Image`. 400 not such an image, 413 too large, 409 no room left.
 * DELETE /api/images/<id> answers `{}`.
 */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif'] as const;
export const IMAGE_BYTES = 2_000_000;

/** A group of blocks saved to be inserted again. Inserting copies it. */
export interface Section {
  id: string;
  name: string;
  node: Node;
  /** The data fields the blocks use, and their sample values by field name. */
  fields: DesignField[];
  sample: Record<string, unknown>;
}
/**
 * GET /api/sections is `{ sections: Section[] }`. POST /api/sections takes a `Section`
 * without `id` and answers 201 `{ id }` (400, or 409 for a name already used or too many).
 * DELETE /api/sections/<id> answers `{}`.
 */
export interface SectionsAnswer {
  sections: Section[];
}
