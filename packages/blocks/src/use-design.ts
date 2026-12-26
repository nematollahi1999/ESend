// How a block gets the design system of the workspace it is drawn for.
import { getContext } from 'svelte';
import { defaultDesignSystem, DESIGN_KEY, type DesignSystem } from '@mail/core/design-system';

export const useDesign = (): DesignSystem => getContext<DesignSystem | undefined>(DESIGN_KEY) ?? defaultDesignSystem;
