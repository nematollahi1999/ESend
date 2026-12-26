// The uploaded images a design names, turned into the addresses they are served at.
import { resolveImage, type ImageBases } from '@mail/core/images';
import type { Design, Node } from './types.ts';

/** A copy of the design with every image block's picture as an address. */
export function resolveDesignImages(design: Design, bases: ImageBases): Design {
  const visit = (node: Node): Node => {
    const src = node.block === 'Image' ? node.props?.src : undefined;
    return {
      ...node,
      ...(src && 'url' in src ? { props: { ...node.props, src: { url: resolveImage(src.url, bases) } } } : {}),
      ...(node.children ? { children: node.children.map(visit) } : {}),
      ...(node.otherwise ? { otherwise: node.otherwise.map(visit) } : {}),
    };
  };
  return { ...design, root: visit(design.root) };
}
