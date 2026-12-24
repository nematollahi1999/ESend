<!-- Built from the block registry, so a block gains its panel by being described there. -->
<script lang="ts">
  import { BLOCKS, capitalise, destinations, LINK, looksLikeToken, type RowLayout, type Setting } from '@mail/blocks/design/model';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';
  import LinkInput from './LinkInput.svelte';
  import RichInput from './RichInput.svelte';
  import { getAt, setAt } from './sample.ts';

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

  const columns = $derived(settings.columns ?? []);
  const itemFields = $derived(lists.find((f) => f.name === settings.items)?.fields ?? []);
  const problems = $derived(editor.rendered?.problems.filter((p) => p.path === path) ?? []);

  const value = (setting: Setting) =>
    (settings as Record<string, unknown>)[setting.key] ?? ('initial' in setting ? setting.initial : undefined);
  // The key comes from the registry, which only names keys of Props.
  const set = (key: string, next: unknown, group = '') => editor.setProps(path, { [key]: next }, group);

  function choose(setting: Setting & { kind: 'choice' }, raw: string) {
    const option = setting.options.find((o) => String(o.value) === raw)!;
    if (node!.block === 'Row') editor.setLayout(path, option.value as RowLayout);
    else set(setting.key, option.value);
  }

  function chooseList(name: string) {
    const list = lists.find((f) => f.name === name);
    // Columns of one list mean nothing for another.
    const fresh = list?.fields.map((f) => ({ field: f.name, label: capitalise(f.name) })) ?? [];
    editor.setProps(path, { items: name || undefined, columns: fresh });
  }

  // A new template has no list and no true/false field, and these blocks need one.
  const createList = () =>
    editor.addFieldFor(path, 'items', (name) => ({
      field: { name, type: 'list', fields: [{ name: 'description', type: 'text' }, { name: 'amount', type: 'text' }] },
      example: [
        { description: 'Hosting', amount: '$12.00' },
        { description: 'Additional IP address', amount: '$3.00' },
      ],
      props: { items: name, columns: [{ field: 'description', label: 'Description' }, { field: 'amount', label: 'Amount', align: 'right' }] },
    }));
  const createFlag = () =>
    editor.addFieldFor(path, 'show_this', (name) => ({ field: { name, type: 'boolean' }, example: true, props: { field: name } }));

  const setColumn = (i: number, change: object, group = '') =>
    set('columns', columns.map((c, j) => (j === i ? { ...c, ...change } : c)), group);

  const TONES = [
    ['normal', 'Normal'],
    ['bold', 'Bold'],
    ['mono', 'Code letters'],
    ['mono-bold', 'Code letters, bold'],
    ['good', 'Green'],
    ['warning', 'Amber'],
  ] as const;
  const rows = $derived(settings.rows ?? []);
  const setRow = (i: number, change: object, group = '') =>
    set('rows', rows.map((r, j) => (j === i ? { ...r, ...change } : r)), group);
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
    {#each info.settings as setting (setting.key)}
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
      {:else if setting.kind === 'rows'}
        <fieldset>
          <legend>{setting.label}</legend>
          {#each rows as row, i (i)}
            <div class="repeat">
              <div class="field-head">
                <input aria-label={`Row ${i + 1} label`} value={row.label} oninput={(event) => !looksLikeToken(event.currentTarget.value) && setRow(i, { label: event.currentTarget.value }, `row ${i}`)} />
                <button type="button" aria-label={`Remove row ${i + 1}`} onclick={() => set('rows', rows.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
              </div>
              <RichInput label={`Row ${i + 1} value`} value={row.value} fields={textFields} onchange={(next) => setRow(i, { value: next }, `value ${i}`)} />
              <label>
                Row {i + 1} style
                <select value={row.tone ?? 'normal'} onchange={(event) => setRow(i, { tone: event.currentTarget.value })}>
                  {#each TONES as [tone, name] (tone)}<option value={tone}>{name}</option>{/each}
                </select>
              </label>
              <LinkInput label={`Row ${i + 1} link (optional)`} value={row.link} fields={linkFields} onchange={(next) => setRow(i, { link: next })} />
            </div>
          {/each}
          <button type="button" disabled={rows.length >= 20} onclick={() => set('rows', [...rows, { label: 'Label', value: [{ text: 'Value' }] }])}>
            <Icon name="plus" size={14} /> Add row
          </button>
        </fieldset>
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
          <button type="button" disabled={links.length >= 20} onclick={() => set('links', [...links, { label: 'A link', url: 'https://operavps.com/' }])}>
            <Icon name="plus" size={14} /> Add link
          </button>
          <p class="hint">An address starts with https://, mailto: or tel:.</p>
        </fieldset>
      {:else if setting.kind === 'condition'}
        {#if flags.length}
          <label>
            {setting.label}
            <select value={settings.field ?? ''} onchange={(event) => set('field', event.currentTarget.value || undefined)}>
              <option value="">Choose…</option>
              {#each flags as flag (flag)}<option value={flag}>{flag}</option>{/each}
            </select>
          </label>
        {:else}
          <div class="need">
            <strong>{setting.label}</strong>
            <p class="hint">A yes or no that your app sends, such as whether an invoice is paid. This template has none yet.</p>
            <button type="button" onclick={createFlag}><Icon name="plus" size={14} /> Create a true/false field</button>
          </div>
        {/if}
      {:else if setting.kind === 'list'}
        {#if lists.length}
          <label>
            {setting.label}
            <select value={settings.items ?? ''} onchange={(event) => chooseList(event.currentTarget.value)}>
              <option value="">Choose…</option>
              {#each lists as list (list.name)}<option value={list.name}>{list.name}</option>{/each}
            </select>
          </label>
          <p class="hint">The table has one row for each entry of the list. Change the list under Data fields.</p>
        {:else}
          <div class="need">
            <strong>{setting.label}</strong>
            <p class="hint">A list is data your app sends with several entries, such as the lines of an invoice. This template has none yet.</p>
            <button type="button" onclick={createList}><Icon name="plus" size={14} /> Create a sample list</button>
          </div>
        {/if}
      {:else if setting.kind === 'columns' && settings.items}
        <fieldset>
          <legend>{setting.label}</legend>
          {#each columns as column, i (i)}
            <div class="column-row">
              <select aria-label={`Column ${i + 1} field`} value={column.field} onchange={(event) => setColumn(i, { field: event.currentTarget.value })}>
                {#each itemFields as field (field.name)}<option value={field.name}>{field.name}</option>{/each}
              </select>
              <input aria-label={`Column ${i + 1} title`} value={column.label} oninput={(event) => !looksLikeToken(event.currentTarget.value) && setColumn(i, { label: event.currentTarget.value }, `column ${i}`)} />
              <select aria-label={`Column ${i + 1} alignment`} value={column.align ?? 'left'} onchange={(event) => setColumn(i, { align: event.currentTarget.value })}>
                <option value="left">Left</option>
                <option value="center">Centre</option>
                <option value="right">Right</option>
              </select>
              <button type="button" aria-label={`Remove column ${i + 1}`} onclick={() => set('columns', columns.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
            </div>
          {/each}
          <button
            type="button"
            disabled={columns.length >= 8 || !itemFields.length}
            onclick={() => set('columns', [...columns, { field: itemFields[0]!.name, label: capitalise(itemFields[0]!.name) }])}
          >
            <Icon name="plus" size={14} /> Add column
          </button>
        </fieldset>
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
