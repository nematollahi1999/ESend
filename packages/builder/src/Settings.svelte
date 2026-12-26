<!-- Built from the block registry, so a block gains its panel by being described there. -->
<script lang="ts">
  import { BLOCKS, builtInStyles, destinations, piecesOf, wordsOf, type NamedLink, type Props, type RowLayout, type Setting, type Words } from '@mail/blocks/design/model';
  import type { Editor } from './editor.svelte.ts';
  import { useHost } from './host.ts';
  import Icon from './Icon.svelte';
  import LinkInput from './LinkInput.svelte';
  import RichInput from './RichInput.svelte';
  import { getAt, setAt } from './sample.ts';
  import SaveSection from './SaveSection.svelte';
  import { canSave } from './sections.ts';
  import TableSettings from './TableSettings.svelte';

  let { editor }: { editor: Editor } = $props();
  const host = useHost();

  const fields = $derived(editor.design.fields);
  const flags = $derived(fields.filter((f) => f.type === 'boolean').map((f) => f.name));
  const lists = $derived(fields.filter((f) => f.type === 'list'));

  const path = $derived(editor.selected);
  const node = $derived(editor.node);
  const info = $derived(node && BLOCKS[node.block]);
  const settings = $derived(node?.props ?? {});
  const places = $derived(node && node.block !== 'Column' ? destinations(editor.design.root, path) : []);
  let place = $state(0);

  const itemFields = $derived(lists.find((f) => f.name === settings.items)?.fields ?? []);
  // A table shows only the settings for where its rows come from.
  const shown = $derived(info?.settings.filter((s) => !s.source || s.source === (settings.source ?? 'typed')) ?? []);
  const problems = $derived(editor.rendered?.problems.filter((p) => p.path === path) ?? []);

  const value = (setting: Setting) =>
    (settings as Record<string, unknown>)[setting.key] ?? ('initial' in setting ? setting.initial : undefined);
  /** The further logos a header can show, and a stored one that is gone. */
  const logos = $derived.by(() => {
    const known = editor.brand?.logos ?? [];
    return settings.logo && !known.includes(settings.logo) ? [...known, settings.logo] : known;
  });

  // The key comes from the registry, which only names keys of Props.
  const set = (key: string, next: unknown, group = '') => editor.setProps(path, { [key]: next }, group);

  // The block's own styles, then those the workspace has saved for it.
  const savedStyles = $derived(editor.variants.filter((v) => v.block === node?.block).map((v) => ({ value: v.name, label: v.label })));
  const styles = $derived.by(() => {
    const own = node ? builtInStyles(node.block) : [];
    return [...(own.length ? own : [{ value: '', label: 'Standard' }]), ...savedStyles];
  });

  function choose(setting: Setting & { kind: 'choice' }, raw: string) {
    if (setting.key === 'variant') return set('variant', raw || undefined);
    const option = setting.options.find((o) => String(o.value) === raw)!;
    if (node!.block === 'Row') editor.setLayout(path, option.value as RowLayout);
    else if (setting.key === 'source') chooseSource(option.value as NonNullable<Props['source']>);
    else set(setting.key, option.value);
  }

  // Columns of one list mean nothing for another.
  const chooseList = (name: string) => editor.setProps(path, { items: name || undefined, columns: editor.columnsOf(name) });

  /** Why the app's field could not be taken. Forgotten when another block is selected. */
  let refused = $derived<string>(editor.selected && '');

  /** Takes a list or a true/false field the template has, or declares the app's. */
  function pick(name: string, use: () => void) {
    const merge = fields.some((f) => f.name === name) ? undefined : editor.mergeField(name);
    refused = merge ? (editor.refusal(merge) ?? '') : '';
    if (!merge) return use();
    if (refused) return;
    editor.together(() => {
      editor.declare(merge);
      use();
    });
  }

  const offeredFlags = $derived(editor.offered('boolean'));
  const offeredLists = $derived(editor.offered('list'));

  function chooseSource(source: NonNullable<Props['source']>) {
    if (source === 'list') {
      const name = settings.items ?? lists[0]?.name;
      // The typed rows are kept, so that changing back brings them back.
      editor.setProps(path, { source, items: name, columns: name ? editor.columnsOf(name) : [] });
      return;
    }
    const columns = settings.columns?.length ? settings.columns : [{ tone: 'label' as const }, {}];
    const rows = settings.rows?.length ? settings.rows : [{ cells: columns.map(() => ({ value: [{ text: 'Value' }] })) }];
    editor.setProps(path, { source, columns: columns.map(({ field: _, ...column }) => column), rows });
  }

  // A new template has no list and no true/false field, and these blocks need one.
  const createList = () =>
    editor.addFieldFor(path, 'items', (name) => ({
      field: { name, type: 'list', fields: [{ name: 'description', type: 'text' }, { name: 'amount', type: 'text' }] },
      example: [
        { description: 'Hosting', amount: '$12.00' },
        { description: 'Additional IP address', amount: '$3.00' },
      ],
      props: { source: 'list', items: name, columns: [{ field: 'description', label: 'Description' }, { field: 'amount', label: 'Amount', align: 'right' }] },
    }));
  const createFlag = () =>
    editor.addFieldFor(path, 'show_this', (name) => ({ field: { name, type: 'boolean' }, example: true, props: { field: name } }));

  const links = $derived(settings.links ?? []);
  // A link in a list always has an address, so a removed field leaves a stand-in.
  const asLink = (url: NamedLink['url']) => (typeof url === 'string' ? { url } : url);
  const urlOf = (link?: { url: string } | { field: string }) => (!link ? 'https://example.com/' : 'url' in link ? link.url : link);
  const setNamed = (i: number, change: object, group = '') =>
    set('links', links.map((l, j) => (j === i ? { ...l, ...change } : l)), group);

  // A condition hides one of its parts, depending on the sample data.
  const truth = $derived(node?.block === 'If' && settings.field ? getAt(editor.sample, settings.field) === true : undefined);
</script>

{#if !node || !info}
  <div class="state">
    <Icon name="pointer" size={28} />
    <p><strong>Nothing selected</strong></p>
    <p class="hint">Click a block in the email or in the structure list to change it.</p>
  </div>
{:else}
  <header class="block-head">
    <span class="block-icon"><Icon name={node.block} size={18} /></span>
    <div>
      <h2>{info.label}</h2>
      <p class="hint">{info.description}</p>
    </div>
  </header>
  {#each problems as problem (problem.message)}<p class="notice error"><Icon name="alert" /> {problem.message}</p>{/each}

  {#if refused}<p role="alert" class="error">{refused}</p>{/if}

  {#key `${path} ${node.block}`}
    {#each shown as setting (setting.key)}
      {#if setting.kind === 'rich'}
        <RichInput
          label={setting.label}
          value={settings[setting.key as 'text' | 'label' | 'extra' | 'note']}
          onchange={(next) => set(setting.key, next, setting.key)}
        />
      {:else if setting.kind === 'link' || setting.kind === 'image'}
        <LinkInput
          label={setting.label}
          image={setting.kind === 'image'}
          value={settings[setting.key as 'link' | 'src' | 'noteLink']}
          onchange={(next) => set(setting.key, next)}
        />
      {:else if setting.kind === 'plain'}
        <RichInput
          label={setting.label}
          hint={setting.hint}
          value={piecesOf(value(setting) as Words | undefined)}
          onchange={(next) => set(setting.key, wordsOf(next), setting.key)}
        />
      {:else if setting.kind === 'logo'}
        <!-- With nothing to choose between, there is no setting. -->
        {#if logos.length}
          <label>
            {setting.label}
            <select value={settings.logo ?? ''} onchange={(event) => set('logo', event.currentTarget.value || undefined)}>
              <option value="">Main logo</option>
              {#each logos as name (name)}
                <option value={name}>{name}{editor.brand && !editor.brand.logos.includes(name) ? ' (not in the design system)' : ''}</option>
              {/each}
            </select>
          </label>
        {/if}
      {:else if setting.kind === 'choice'}
        <label>
          {setting.label}
          <select value={String(value(setting))} onchange={(event) => choose(setting, event.currentTarget.value)}>
            {#each setting.key === 'variant' ? styles : setting.options as option (option.value)}<option value={String(option.value)}>{option.label}</option>{/each}
          </select>
        </label>
      {:else if setting.kind === 'number'}
        <label>
          {setting.label}
          <input
            type="number"
            min={setting.min}
            max={setting.max}
            value={value(setting) as number}
            onchange={(event) => {
              const typed = Math.round(event.currentTarget.valueAsNumber);
              const next = Number.isNaN(typed) ? undefined : Math.min(setting.max, Math.max(setting.min, typed));
              event.currentTarget.value = String(next ?? '');
              set(setting.key, next);
            }}
          />
        </label>
      {:else if setting.kind === 'rows' || setting.kind === 'columns'}
        <TableSettings
          part={setting.kind}
          {settings}
          {itemFields}
          onchange={(changes, group) => editor.setProps(path, changes, group)}
        />
      {:else if setting.kind === 'links'}
        <fieldset>
          <legend>{setting.label}</legend>
          {#each links as link, i (i)}
            <div class="repeat">
              <div class="field-head">
                <RichInput bare label={`Link ${i + 1} words`} value={piecesOf(link.label)} onchange={(next) => setNamed(i, { label: wordsOf(next) }, `link ${i}`)} />
                <button type="button" aria-label={`Remove link ${i + 1}`} onclick={() => set('links', links.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
              </div>
              <LinkInput bare label={`Link ${i + 1}`} value={asLink(link.url)} onchange={(next) => setNamed(i, { url: urlOf(next) })} />
            </div>
          {/each}
          <button type="button" disabled={links.length >= 20} onclick={() => set('links', [...links, { label: 'A link', url: 'https://example.com/' }])}>
            <Icon name="plus" size={14} /> Add link
          </button>
          <p class="hint">An address starts with https://, mailto: or tel:.</p>
        </fieldset>
      {:else if setting.kind === 'condition'}
        {#if !flags.length}
          <div class="need">
            <strong>{setting.label}</strong>
            <p class="hint">A yes or no that your app sends, such as whether an invoice is paid. This template has none yet.</p>
            <button type="button" onclick={createFlag}><Icon name="plus" size={14} /> Create a true/false field</button>
          </div>
        {/if}
        {#if flags.length || offeredFlags.length}
          <label>
            {flags.length ? setting.label : 'Or one your app sends'}
            <select value={settings.field ?? ''} onchange={(event) => {
              const name = event.currentTarget.value;
              pick(name, () => set('field', name || undefined));
            }}>
              <option value="">Choose…</option>
              {#each flags as flag (flag)}<option value={flag}>{flag}</option>{/each}
              {#each offeredFlags as group (group.name)}
                <optgroup label={group.name}>
                  {#each group.fields as field (field.name)}<option value={field.name}>{field.label} ({field.name})</option>{/each}
                </optgroup>
              {/each}
            </select>
          </label>
        {/if}
      {:else if setting.kind === 'list'}
        {#if !lists.length}
          <div class="need">
            <strong>{setting.label}</strong>
            <p class="hint">A list is data your app sends with several entries, such as the lines of an invoice. This template has none yet.</p>
            <button type="button" onclick={createList}><Icon name="plus" size={14} /> Create a sample list</button>
          </div>
        {/if}
        {#if lists.length || offeredLists.length}
          <label>
            {lists.length ? setting.label : 'Or a list your app sends'}
            <select value={settings.items ?? ''} onchange={(event) => {
              const name = event.currentTarget.value;
              pick(name, () => chooseList(name));
            }}>
              <option value="">Choose…</option>
              {#each lists as list (list.name)}<option value={list.name}>{list.name}</option>{/each}
              {#each offeredLists as group (group.name)}
                <optgroup label={group.name}>
                  {#each group.fields as field (field.name)}<option value={field.name}>{field.label} ({field.name})</option>{/each}
                </optgroup>
              {/each}
            </select>
          </label>
          {#if lists.length}<p class="hint">The table has one row for each entry of the list. Change the list under Data fields.</p>{/if}
        {/if}
      {/if}
      {#if setting.hint && setting.kind !== 'plain' && (setting.kind !== 'logo' || logos.length)}<p class="hint">{setting.hint}</p>{/if}
    {/each}
    <!-- A block with styles of its own lists the saved ones among them. -->
    {#if savedStyles.length && !shown.some((s) => s.key === 'variant')}
      <label>
        Style
        <select value={settings.variant ?? ''} onchange={(event) => set('variant', event.currentTarget.value || undefined)}>
          {#each styles as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
        </select>
      </label>
    {/if}
  {/key}

  {#if node.block === 'Social' && editor.brand}
    {#if editor.brand.social.length}
      <p class="hint">Shows these links, in the design system’s style:</p>
      <ul class="brand-links">
        {#each editor.brand.social as link, i (i)}<li>{link.label || `Link ${i + 1}`}</li>{/each}
      </ul>
    {:else}
      <p class="hint">The design system has no social links yet, so this block shows nothing.</p>
    {/if}
    <a class="button" href={`#/${editor.workspace}/~design/footer`}>Edit social links</a>
  {/if}

  {#if host.designer && canSave(node.block)}
    <SaveSection {editor} {path} />
  {/if}

  {#if truth !== undefined}
    <p class="hint">
      The preview shows the "{truth ? 'When true' : 'Otherwise'}" part, because the sample value of {settings.field} is {truth ? 'true' : 'false'}.
    </p>
    <button type="button" onclick={() => editor.change({ sample: setAt(editor.sample, settings.field!, !truth) })}>
      Show the other part
    </button>
  {/if}

  {#if places.length}
    <div class="move">
      <label>
        Move into
        <select bind:value={place} title={places[place]?.label}>
          {#each places as target, i (target.parent + target.branch)}<option value={i}>{target.label}</option>{/each}
        </select>
      </label>
      <button
        type="button"
        onclick={() => {
          const target = places[place] ?? places[0]!;
          editor.moveTo(path, target.parent, target.branch);
          place = 0;
        }}>Move</button>
    </div>
  {/if}
{/if}
