<script lang="ts" module>
  import type { BlockName } from '@mail/blocks/design/model';

  // Line drawings on a 24px grid, made for this editor.
  const PATHS = {
    mail: 'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z M3.5 7.5 12 13l8.5-5.5',
    grid: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
    pointer: 'M6 4l13 7-6 1.5-2.5 6z',
    code: 'M9 7l-5 5 5 5 M15 7l5 5-5 5',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16 16l4 4',
    plus: 'M12 5v14 M5 12h14',
    back: 'M19 12H5 M11 6l-6 6 6 6',
    undo: 'M8 5 4 9l4 4 M4 9h10a5.5 5.5 0 0 1 0 11h-3',
    redo: 'M16 5l4 4-4 4 M20 9H10a5.5 5.5 0 0 0 0 11h3',
    desktop: 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8.5 20h7 M12 16v4',
    mobile: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M11 18h2',
    share: 'M12 15V4 M7.5 8.5 12 4l4.5 4.5 M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5',
    download: 'M12 4v11 M7.5 10.5 12 15l4.5-4.5 M5 20h14',
    copy: 'M9 9h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1z M5 15V5a1 1 0 0 1 1-1h9',
    check: 'M5 12.5 10 17l9-10',
    trash: 'M5 7h14 M10 7V4h4v3 M7 7l1 13h8l1-13 M10 11v5 M14 11v5',
    up: 'M12 19V5 M6 11l6-6 6 6',
    down: 'M12 5v14 M6 13l6 6 6-6',
    close: 'M6 6l12 12 M18 6 6 18',
    alert: 'M12 4 3 20h18z M12 10v4 M12 17h.01',
    image: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M15.5 9h.01',
    upload: 'M12 16V5 M7.5 9.5 12 5l4.5 4.5 M5 19h14',
    link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.6 1.6 M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.6-1.6',
    palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.4.2-2.3 1.7-2.3H18a3 3 0 0 0 3-3c0-5.8-4-10.5-9-10.5z M7.5 12h.01 M9 8h.01 M14 7.5h.01 M17 11h.01',
    Container: 'M4 4h16v16H4z',
    Header: 'M4 4h16v16H4z M4 9.5h16',
    Footer: 'M4 4h16v16H4z M4 14.5h16',
    Section: 'M4 5h16v14H4z M8 10h8 M8 14h5',
    Row: 'M4 5h7v14H4z M13 5h7v14h-7z',
    Column: 'M8 4h8v16H8z',
    If: 'M6 4v16 M6 12h6a6 6 0 0 0 6-6V4 M15 7l3-3 3 3',
    Heading: 'M6 5v14 M18 5v14 M6 12h12',
    Text: 'M5 6h14 M5 10h14 M5 14h14 M5 18h9',
    Button: 'M4 7h16a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z M9 12h6',
    Image: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M15.5 9h.01',
    Divider: 'M4 12h16 M9 7h6 M9 17h6',
    Spacer: 'M5 4h14 M5 20h14 M12 8v8 M9.5 10.5 12 8l2.5 2.5 M9.5 13.5 12 16l2.5-2.5',
    Table: 'M4 5h16v14H4z M4 10h16 M4 14.5h16 M10 10v9',
    CodeBox: 'M4 6h16v12H4z M8 10.5v3 M12 10.5v3 M16 10.5v3',
    Notice: 'M4 5h16v14H4z M12 11v4.5 M12 8.5h.01',
    Links: 'M9 7h11 M9 12h11 M9 17h11 M4.5 7h.01 M4.5 12h.01 M4.5 17h.01',
    Social: 'M7 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z M22 5.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z M22 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z M6.7 10.8l10.6-4.1 M6.7 13.2l10.6 4.1',
  } satisfies Record<string, string> & Record<BlockName, string>;

  export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
  let { name, size = 16 }: { name: IconName; size?: number } = $props();
</script>

<!-- Always beside words or inside a named control, so it is hidden from screen readers. -->
<svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>
