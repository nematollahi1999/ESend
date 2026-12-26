<!-- Social links, how they are drawn, and the words at the foot of an email. -->
<script lang="ts">
  import { ICONS, resolveImage } from '@mail/core/images';
  import Icon from '../Icon.svelte';
  import type { Draft } from './draft.svelte.ts';
  import { focusFirst } from './focus.ts';
  import PictureField from './PictureField.svelte';
  import TextField from './TextField.svelte';
  import { moved } from './values.ts';

  let { draft }: { draft: Draft } = $props();

  const NAMES: Record<(typeof ICONS)[number], string> = {
    website: 'Website',
    email: 'Email',
    x: 'X',
    linkedin: 'LinkedIn',
    youtube: 'YouTube',
    instagram: 'Instagram',
    facebook: 'Facebook',
    github: 'GitHub',
  };
  const STYLES = [
    ['icons', 'Pictures'],
    ['filled', 'Filled buttons'],
    ['outline', 'Outlined buttons'],
  ] as const;

  const footer = $derived(draft.system.brand.footer);
  const links = $derived(footer?.social ?? []);
  const style = $derived(draft.system.components.social.style);
  let section: HTMLElement;
  let announced = $state('');
  /** Which rows have "My own picture" chosen but nothing uploaded yet. */
  let own = $state<Record<number, boolean>>({});

  const write = (social = links, lines = footer?.lines ?? []) => draft.set('brand.footer', { lines, social });
  const change = (i: number, key: 'label' | 'url' | 'icon', value: string | undefined) => {
    if (value === undefined) draft.set(`brand.footer.social.${i}.${key}`, undefined);
    else draft.set(`brand.footer.social.${i}.${key}`, value);
  };
  const called = (i: number) => links[i]?.label || `link ${i + 1}`;

  async function add(icon?: (typeof ICONS)[number]) {
    if (links.length >= 8) return;
    write([...links, { label: icon ? NAMES[icon] : '', ...(icon ? { icon: `icon:${icon}` } : {}), url: '' }]);
    await focusFirst(section, `[data-link="${links.length - 1}"] input[type="url"]`);
  }

  async function move(i: number, by: -1 | 1, action: 'up' | 'down') {
    own = {};
    write(moved(links, i, by));
    announced = `${called(i + by)} is now number ${i + by + 1} of ${links.length}.`;
    await focusFirst(section, `[data-link="${i + by}"] [data-action="${action}"]`, `[data-link="${i + by}"] [data-action]:not(:disabled)`);
  }

  async function remove(i: number) {
    announced = `${called(i)} removed.`;
    own = {};
    write(links.filter((_, j) => j !== i));
    await focusFirst(section, `[data-link="${Math.min(i, links.length - 1)}"] [data-action="remove"]`, '[data-add]');
  }

  const chosen = (i: number, icon?: string) => (own[i] || icon?.startsWith('asset:') || icon?.startsWith('https:') ? 'own' : (icon ?? ''));
  function pickKind(i: number, value: string) {
    own = { ...own, [i]: value === 'own' };
    change(i, 'icon', value === 'own' || !value ? undefined : value);
  }
</script>

<div bind:this={section}>
  <h3 class="sub">Social links</h3>
  <p class="visually-hidden" aria-live="polite">{announced}</p>
  {#if links.length}
    <ol class="links" aria-label="Social links">
      {#each links as link, i (i)}
        <li class="card-block" data-link={i}>
          <div class="card-block-head">
            <span class="picture-box small">
              {#if link.icon}<img src={resolveImage(link.icon, draft.imageBases)} alt="" />{:else}<Icon name="link" />{/if}
            </span>
            <strong>{called(i)}</strong>
            <span class="row-actions">
              <button type="button" class="icon-only ghost" data-action="up" aria-label={`Move ${called(i)} up`} title="Move up" disabled={i === 0} onclick={() => move(i, -1, 'up')}><Icon name="up" size={14} /></button>
              <button type="button" class="icon-only ghost" data-action="down" aria-label={`Move ${called(i)} down`} title="Move down" disabled={i === links.length - 1} onclick={() => move(i, 1, 'down')}><Icon name="down" size={14} /></button>
              <button type="button" class="icon-only ghost" data-action="remove" aria-label={`Remove ${called(i)}`} title="Remove" onclick={() => remove(i)}><Icon name="trash" size={14} /></button>
            </span>
          </div>
          <TextField label={`Address of link ${i + 1}`} type="url" value={link.url} placeholder="https://" path={`brand.footer.social.${i}.url`} error={draft.problems.get(`brand.footer.social.${i}.url`)} onchange={(value) => change(i, 'url', value.trim())} />
          <div class="pair">
            <TextField label={`Name of link ${i + 1}`} value={link.label} path={`brand.footer.social.${i}.label`} error={draft.problems.get(`brand.footer.social.${i}.label`)} onchange={(value) => change(i, 'label', value)} />
            <div class="control" data-path={`brand.footer.social.${i}.icon`}>
              <label class="control-label" for={`link-picture-${i}`}>Picture of link {i + 1}</label>
              <select id={`link-picture-${i}`} value={chosen(i, link.icon)} onchange={(event) => pickKind(i, event.currentTarget.value)}>
                <option value="">No picture</option>
                <optgroup label="Built-in">
                  {#each ICONS as icon (icon)}<option value={`icon:${icon}`}>{NAMES[icon]}</option>{/each}
                </optgroup>
                <option value="own">My own picture</option>
              </select>
            </div>
          </div>
          {#if chosen(i, link.icon) === 'own'}
            <PictureField
              workspace={draft.workspace}
              bases={draft.imageBases}
              label={`Own picture of link ${i + 1}`}
              value={link.icon}
              path={`brand.footer.social.${i}.icon`}
              error={draft.problems.get(`brand.footer.social.${i}.icon`)}
              onchange={(src) => change(i, 'icon', src)}
            />
          {/if}
        </li>
      {/each}
    </ol>
  {:else}
    <p class="empty-note">No social links yet.</p>
  {/if}
  {#if links.length < 8}
    <fieldset class="adders">
      <legend>Add a link</legend>
      {#each ICONS as icon (icon)}
        <button type="button" data-add onclick={() => add(icon)}><Icon name="plus" size={12} /> {NAMES[icon]}</button>
      {/each}
      <button type="button" data-add onclick={() => add()}><Icon name="plus" size={12} /> Other</button>
    </fieldset>
  {:else}
    <p class="hint">Eight links is the most.</p>
  {/if}

  <fieldset class="segments">
    <legend>How the links look</legend>
    {#each STYLES as [value, label] (value)}
      <label class="choice"><input type="radio" name="social-style" checked={style === value} onchange={() => draft.set('components.social.style', value)} /> {label}</label>
    {/each}
  </fieldset>
  {#if style !== 'icons'}<p class="hint">Buttons show each link’s name.</p>{:else}<p class="hint">A link without a picture shows its name.</p>{/if}

  <h3 class="sub">Footer</h3>
  <div class="control" data-path="brand.footer.lines">
    <label class="control-label" for="footer-lines">Lines under the brand name, one per line</label>
    <textarea
      id="footer-lines"
      rows="3"
      placeholder="1 High Street, Leeds&#10;You get this because you have an account."
      value={(footer?.lines ?? []).join('\n')}
      aria-invalid={[...draft.problems.keys()].some((at) => at.startsWith('brand.footer.lines')) ? true : undefined}
      oninput={(event) => write(links, event.currentTarget.value.split('\n'))}
    ></textarea>
  </div>
  {#each [...draft.problems].filter(([at]) => at.startsWith('brand.footer.lines')) as [at, message] (at)}
    <p class="error" role="alert">Footer lines: {message}</p>
  {/each}
</div>
