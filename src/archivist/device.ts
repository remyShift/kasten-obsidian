/**
 * What stays on this computer, for this vault: neither in it nor in the plugin's `data.json`, which a sync or a
 * colleague may write (docs/adr/0019).
 */
export interface Device {
  /** Null when nothing was kept under this key. */
  load: (key: string) => unknown;
  /** Throws when there is no room left. */
  save: (key: string, value: unknown) => void;
}
