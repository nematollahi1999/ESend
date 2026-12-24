<!-- Built from the block registry, so a block gains its panel by being described there. -->
<script lang="ts">
  import { BLOCKS, capitalise, destinations, LINK, looksLikeToken, type Props, type RowLayout, type Setting } from '@mail/blocks/design/model';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';
  import LinkInput from './LinkInput.svelte';
  import RichInput from './RichInput.svelte';
  import { getAt, setAt } from './sample.ts';
  import TableSettings from './TableSettings.svelte';

  let { editor }: { editor: Editor } = $props();

  const fields = $derived(editor.design.fields);
  const textFields = $derived(fields.filter((f) => f.type === 'text' || f.type === 'url').map((f) => f.name));
  const linkFields = $derived(fields.filter((f) => f.type === 'url').map((f) => f.name));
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
  // The key comes from the registry, which only names keys of Props.
  const set = (key: string, next: unknown, group = '') => editor.setProps(path, { [key]: next }, group);

  function choose(setting: Setting & { kind: 'choice' }, raw: string) {
    const option = setting.options.find((o) => String(o.value) === raw)!;
    if (node!.block === 'Row') editor.setLayout(path, option.value as RowLayout);
    else if (setting.key === 'source') chooseSource(option.value as NonNullable<Props['source']>);
    else set(setting.key, option.value);
  }

  // Columns of one list mean nothing for another.
  const chooseList = (name: string) => editor.setProps(path, { items: name || undefined, columns: editor.columnsOf(name) });

  /** Takes a list or a true/false field the template has, or declares the app's. */
  function pick(name: string, use: () => void) {
    const merge = fields.some((f) => f.name === name) ? undefined : editor.mergeField(name);
    if (!merge) return use();
    editor.together(() => editor.declare(merge) && use());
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

  {#key `${path} ${node.block}`}
    {#each shown as setting (setting.key)}
      {#if setting.kind === 'rich'}
        <RichInput
          label={setting.label}
          value={settings[setting.key as 'text' | 'label' | 'extra' | 'note']}
          fields={textFields}
          onchange={(next) => set(setting.key, next, setting.key)}
        />
      {:else if setting.kind === 'link' || setting.kind === 'image'}
        <LinkInput
          label={setting.label}
          image={setting.kind === 'image'}
          value={settings[setting.key as 'link' | 'src' | 'noteLink']}
          fields={linkFields}
          onchange={(next) => set(setting.key, next)}
        />
      {:else if setting.kind === 'plain'}
        <label>
          {setting.label}
          <input
            value={(value(setting) as string | undefined) ?? ''}
            oninput={(event) => {
              const next = event.currentTarget.value;
              if (!looksLikeToken(next)) set(setting.key, next, setting.key);
            }}
          />
        </label>
      {:else if setting.kind === 'choice'}
        <label>
          {setting.label}
          <select value={String(value(setting))} onchange={(event) => choose(setting, event.currentTarget.value)}>
            {#each setting.options as option (option.value)}<option value={String(option.value)}>{option.label}</option>{/each}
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
              const next = Number.isNaN(typed) ? setting.initial : Math.min(setting.max, Math.max(setting.min, typed));
              event.currentTarget.value = String(next);
              set(setting.key, next);
            }}
          />
        </label>
      {:else if setting.kind === 'rows' || setting.kind === 'columns'}
        <TableSettings
          part={setting.kind}
          {settings}
          {itemFields}
          {textFields}
          {linkFields}
          onchange={(changes, group) => editor.setProps(path, changes, group)}
        />
      {:else if setting.kind === 'links'}
        <fieldset>
          <legend>{setting.label}</legend>
          {#each links as link, i (i)}
            <div class="repeat">
              <div class="field-head">
                <input aria-label={`Link ${i + 1} words`} value={link.label} oninput={(event) => !looksLikeToken(event.currentTarget.value) && setNamed(i, { label: event.currentTarget.value }, `link ${i}`)} />
                <button type="button" aria-label={`Remove link ${i + 1}`} onclick={() => set('links', links.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
              </div>
              <input
                type="url"
                aria-label={`Link ${i + 1} address`}
                value={link.url}
                onchange={(event) => {
                  const url = event.currentTarget.value.trim();
                  // An address that cannot be saved is put back.
                  if (LINK.test(url) && !looksLikeToken(url)) setNamed(i, { url });
                  else event.currentTarget.value = link.url;
                }}
              />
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
      {#if setting.hint}<p class="hint">{setting.hint}</p>{/if}
    {/each}
  {/key}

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
