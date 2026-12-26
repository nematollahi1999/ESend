// Uploading a picture to the workspace.
import { scoped, upload } from '../api.ts';
import { IMAGE_BYTES, IMAGE_TYPES, type Image } from '../design-api.ts';

export const IMAGE_ACCEPT = IMAGE_TYPES.join(',');

/** Refuses what the server would, before it is sent. The server still checks the content. */
export async function uploadImage(workspace: string, file: File): Promise<Image> {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error('Choose a PNG, JPEG or GIF picture. SVG is not accepted.');
  if (file.size > IMAGE_BYTES) throw new Error(`That picture is larger than ${IMAGE_BYTES / 1_000_000} MB. Choose a smaller one.`);
  return upload<Image>(scoped(`/api/images?name=${encodeURIComponent(file.name)}`, workspace), file);
}
