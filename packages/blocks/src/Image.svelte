<script lang="ts">
  let {
    src,
    alt,
    width,
    height,
    class: className = '',
  }: { src: string; alt: string; width: number; height?: number; class?: string } = $props();

  const checked = () => {
    if (typeof alt !== 'string') throw new Error('<Image> needs alt text. Use alt="" only for decoration.');
    if (!Number.isInteger(width) || width <= 0) throw new Error('<Image> needs a width in pixels.');
    return width;
  };
</script>

<img {src} {alt} width={checked()} {height} class={['block border-0', className]} style="width: 100%; max-width: {width}px; height: auto;" />
