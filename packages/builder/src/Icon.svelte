<script lang="ts" module>
  import type { BlockName } from '@mail/blocks/design/model';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Check from '@lucide/svelte/icons/check';
  import CodeXml from '@lucide/svelte/icons/code-xml';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import Copy from '@lucide/svelte/icons/copy';
  import Download from '@lucide/svelte/icons/download';
  import Heading from '@lucide/svelte/icons/heading';
  import Image from '@lucide/svelte/icons/image';
  import Info from '@lucide/svelte/icons/info';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import Link from '@lucide/svelte/icons/link';
  import List from '@lucide/svelte/icons/list';
  import Mail from '@lucide/svelte/icons/mail';
  import Monitor from '@lucide/svelte/icons/monitor';
  import MousePointer from '@lucide/svelte/icons/mouse-pointer';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import Palette from '@lucide/svelte/icons/palette';
  import PanelBottom from '@lucide/svelte/icons/panel-bottom';
  import PanelTop from '@lucide/svelte/icons/panel-top';
  import Plus from '@lucide/svelte/icons/plus';
  import RectangleEllipsis from '@lucide/svelte/icons/rectangle-ellipsis';
  import RectangleVertical from '@lucide/svelte/icons/rectangle-vertical';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Rows2 from '@lucide/svelte/icons/rows-2';
  import Search from '@lucide/svelte/icons/search';
  import SeparatorHorizontal from '@lucide/svelte/icons/separator-horizontal';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Split from '@lucide/svelte/icons/split';
  import Square from '@lucide/svelte/icons/square';
  import Table from '@lucide/svelte/icons/table';
  import TextAlignStart from '@lucide/svelte/icons/text-align-start';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import UnfoldVertical from '@lucide/svelte/icons/unfold-vertical';
  import Upload from '@lucide/svelte/icons/upload';
  import Users from '@lucide/svelte/icons/users';
  import X from '@lucide/svelte/icons/x';

  // The app's names for its Lucide icons, and one for each kind of block.
  const ICONS = {
    mail: Mail,
    grid: LayoutGrid,
    pointer: MousePointer,
    code: CodeXml,
    search: Search,
    plus: Plus,
    back: ArrowLeft,
    undo: Undo2,
    redo: Redo2,
    desktop: Monitor,
    mobile: Smartphone,
    share: Upload,
    download: Download,
    copy: Copy,
    check: Check,
    trash: Trash2,
    up: ArrowUp,
    down: ArrowDown,
    close: X,
    alert: TriangleAlert,
    image: Image,
    upload: Upload,
    link: Link,
    palette: Palette,
    users: Users,
    key: KeyRound,
    Container: Square,
    Header: PanelTop,
    Footer: PanelBottom,
    Section: Rows2,
    Row: Columns2,
    Column: RectangleVertical,
    If: Split,
    Heading: Heading,
    Text: TextAlignStart,
    Button: MousePointerClick,
    Image: Image,
    Divider: SeparatorHorizontal,
    Spacer: UnfoldVertical,
    Table: Table,
    CodeBox: RectangleEllipsis,
    Notice: Info,
    Links: List,
    Social: Share2,
  } satisfies Record<string, unknown> & Record<BlockName, unknown>;

  export type IconName = keyof typeof ICONS;
</script>

<script lang="ts">
  let { name, size = 16 }: { name: IconName; size?: number } = $props();
  const Lucide = $derived(ICONS[name]);
</script>

<!-- Always beside words or inside a named control, so it is hidden from screen readers. -->
<Lucide class="icon shrink-0" {size} aria-hidden="true" focusable="false" />
