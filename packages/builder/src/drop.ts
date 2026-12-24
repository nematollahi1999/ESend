// Where a dragged block would land.
import { canPlace, nodeAt, spotOf, type Node, type Spot } from '@mail/blocks/design/model';

export type Where = 'before' | 'after' | 'inside';

/** Which part of a box the pointer is over. A container takes blocks in its middle. */
export function where(root: Node, hovered: string, node: Node, pointer: number, top: number, height: number): Where {
  const part = height ? (pointer - top) / height : 0;
  if (canPlace(root, hovered, node) && part > 0.25 && part < 0.75) return 'inside';
  return part < 0.5 ? 'before' : 'after';
}

export function dropSpot(root: Node, hovered: string, position: Where, node: Node): Spot | undefined {
  const inside = (): Spot | undefined =>
    canPlace(root, hovered, node)
      ? { parent: hovered, branch: 'children', index: nodeAt(root, hovered)!.children?.length ?? 0 }
      : undefined;
  if (position === 'inside') return inside();

  // Beside the block, or beside the closest thing around it that allows it.
  for (let path = hovered; path !== ''; ) {
    const spot = spotOf(path);
    if (canPlace(root, spot.parent, node)) return { ...spot, index: spot.index + (position === 'after' ? 1 : 0) };
    path = spot.parent;
  }
  return inside();
}
