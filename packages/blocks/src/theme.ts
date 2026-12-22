import { getContext } from 'svelte';
import { defaultTheme, THEME_KEY, type Theme } from '@mail/core/theme';

export const useTheme = (): Theme => getContext<Theme | undefined>(THEME_KEY) ?? defaultTheme;
