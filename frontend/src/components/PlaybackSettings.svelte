<script lang="ts">
  // Settings → Playback: streaming quality, preloading, when to let go of an
  // idle device, scrobbling, ratings.
  // (The Cast devices' addresses are with the devices, in Settings.)
  import { ApiError, api } from '../lib/api';
  import { t, tCode } from '../lib/i18n';
  import { setShowRatings } from '../lib/display.svelte';
  import { store } from '../lib/store.svelte';
  import type { PlaybackOptions, StreamFormat } from '../lib/types';

  let {
    initial,
    locked,
    onsaved,
  }: {
    initial: PlaybackOptions;
    locked: (keyof PlaybackOptions)[];
    onsaved: () => void;
  } = $props();

  const FORMATS: StreamFormat[] = ['raw', 'mp3', 'aac', 'opus'];
  const BITRATES = [0, 320, 256, 192, 160, 128, 96];
  const IDLE_DELAYS = [15, 30, 60, 240, 0];
  const idleLabel = (m: number) =>
    m === 0 ? t('playback.idleNever') : m < 60 ? t('playback.minutes', { n: m }) : t('playback.hours', { n: m / 60 });

  // svelte-ignore state_referenced_locally
  let format = $state<StreamFormat>(initial.stream_format);
  // svelte-ignore state_referenced_locally
  let bitrate = $state(initial.max_bitrate);
  // svelte-ignore state_referenced_locally
  let preload = $state(initial.preload_next);
  // svelte-ignore state_referenced_locally
  let scrobble = $state(initial.scrobble);
  // svelte-ignore state_referenced_locally
  let showRatings = $state(initial.show_ratings);
  // svelte-ignore state_referenced_locally
  let idle = $state(initial.device_idle_minutes);
  let busy = $state(false);
  let error = $state<string | null>(null);

  const isLocked = (field: keyof PlaybackOptions) => locked.includes(field);
  const dirty = $derived(
    format !== initial.stream_format ||
      bitrate !== initial.max_bitrate ||
      preload !== initial.preload_next ||
      scrobble !== initial.scrobble ||
      showRatings !== initial.show_ratings ||
      idle !== initial.device_idle_minutes,
  );

  async function save(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = null;
    try {
      await api.updatePlayback({
        stream_format: format,
        max_bitrate: bitrate,
        preload_next: preload,
        known_hosts: initial.known_hosts, // saved with the devices
        scrobble,
        show_ratings: showRatings,
        device_idle_minutes: idle,
      });
      setShowRatings(isLocked('show_ratings') ? initial.show_ratings : showRatings);
      store.notify('settings_saved', {}, 'info');
      onsaved();
    } catch (err) {
      error = err instanceof ApiError ? tCode(err.code, err.params) : tCode('unknown');
    } finally {
      busy = false;
    }
  }
</script>

<!-- One card, its rows split by hairlines, like the rest of Settings. -->
<form class="group" onsubmit={save}>
  <div class="item">
    <div class="row">
      <label>
        <span>{t('playback.format')}</span>
        <select bind:value={format} disabled={isLocked('stream_format')}>
          {#each FORMATS as f (f)}<option value={f}>{t(`playback.format.${f}`)}</option>{/each}
        </select>
      </label>
      {#if format !== 'raw'}
        <label>
          <span>{t('playback.bitrate')}</span>
          <select bind:value={bitrate} disabled={isLocked('max_bitrate')}>
            {#each BITRATES as b (b)}
              <option value={b}>{b === 0 ? t('playback.bitrateNone') : t('playback.kbps', { n: b })}</option>
            {/each}
          </select>
        </label>
      {/if}
    </div>
    {#if format !== 'raw' || isLocked('stream_format')}
      <small class="muted">{isLocked('stream_format') ? t('navidrome.locked') : t('playback.formatHint')}</small>
    {/if}
  </div>

  <label class="item check">
    <input type="checkbox" bind:checked={preload} disabled={isLocked('preload_next')} />
    <span class="text">
      <span class="name">{t('playback.preload')}</span>
      <small class="muted">{isLocked('preload_next') ? t('navidrome.locked') : t('playback.preloadHint')}</small>
    </span>
  </label>

  <div class="item">
    <label>
      <span>{t('playback.idle')}</span>
      <select bind:value={idle} disabled={isLocked('device_idle_minutes')}>
        {#each IDLE_DELAYS as m (m)}<option value={m}>{idleLabel(m)}</option>{/each}
      </select>
    </label>
    <small class="muted">{isLocked('device_idle_minutes') ? t('navidrome.locked') : t('playback.idleHint')}</small>
  </div>

  <label class="item check">
    <input type="checkbox" bind:checked={scrobble} disabled={isLocked('scrobble')} />
    <span class="text">
      <span class="name">{t('playback.scrobble')}</span>
      <small class="muted">{isLocked('scrobble') ? t('navidrome.locked') : t('playback.scrobbleHint')}</small>
    </span>
  </label>

  <label class="item check">
    <input type="checkbox" bind:checked={showRatings} disabled={isLocked('show_ratings')} />
    <span class="text">
      <span class="name">{t('playback.showRatings')}</span>
      <small class="muted">{isLocked('show_ratings') ? t('navidrome.locked') : t('playback.showRatingsHint')}</small>
    </span>
  </label>

  {#if error}<p class="item error" role="alert">{error}</p>{/if}
  <!-- Save appears once something changed. -->
  {#if dirty || busy}
    <div class="item buttons">
      <small class="muted">{t('playback.appliesNext')}</small>
      <button class="primary" type="submit" disabled={busy}>
        {busy ? t('settings.saving') : t('settings.save')}
      </button>
    </div>
  {/if}
</form>

<style>
  .group {
    border-radius: 12px;
    background: var(--surface);
    border: 1px solid var(--border);
  }
  .item {
    display: grid;
    gap: 6px;
    padding: 12px 16px;
    margin: 0;
  }
  .item + .item {
    border-top: 1px solid var(--border);
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
  }
  label {
    display: grid;
    gap: 6px;
  }
  label > span,
  .name {
    font-weight: 500;
    font-size: var(--text-sm);
  }
  small {
    font-size: var(--text-xs);
  }
  .check {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    cursor: pointer;
  }
  .check input {
    margin-top: 3px;
    accent-color: var(--accent);
  }
  .check .text {
    display: grid;
    gap: 2px;
  }
  .buttons {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .error {
    color: var(--danger);
  }
</style>
