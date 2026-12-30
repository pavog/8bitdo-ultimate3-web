<script lang="ts">
  /** The name of a page above the drawing. On a phone, the tabs say it already, so it is only there to be heard. */
  const { title, about, isWarning = false }: { title: string; about: string; isWarning?: boolean } = $props();
</script>

<div class="title">
  <h1>{title}</h1>
  <p class={isWarning ? "unsaved-text" : "muted"}>{about}</p>
</div>

<style>
  p { margin-top: 4px; line-height: 1.4; text-wrap: pretty; }
  @media (width < 720px) {
    .title { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  }
</style>
