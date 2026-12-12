// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The entry point: Safelight imports dist/index.js and calls activate() once
// with the API, scoped to this extension.

import { BurstPanel } from "./Panel";
import { initRuntime, React } from "./rt";

import type { SafelightAPI, ThumbnailBadgeProps } from "./safelight";
import type { Burst } from "./engine";
import { EXTENSION_ID, createSession, type Session } from "./session";
import { SETTINGS_FIELDS } from "./settings";

export const PANEL_ID = `${EXTENSION_ID}.panel`;
export const BADGE_ID = `${EXTENSION_ID}.badge`;
export const KEYBINDING_ID = `${EXTENSION_ID}.scan`;
export const MENU_IDS = {
  select: `${EXTENSION_ID}.menu-select`,
  keep: `${EXTENSION_ID}.menu-keep`,
  stack: `${EXTENSION_ID}.menu-stack`,
} as const;

let session: Session | null = null;

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  const current = createSession(host);
  session = current;

  function BurstBadge({ photo }: ThumbnailBadgeProps) {
    const info = current.store((state) => state.index.get(photo.id));
    if (!info) return null;
    const { ThumbnailBadge } = host.components;
    const t = host.i18n.useT();
    const values = { position: info.position, count: info.count };
    const tip = info.keeper ? t("Frame {position} of a {count}-frame burst: the frame to keep", values) : t("Frame {position} of a {count}-frame burst", values);
    return <ThumbnailBadge title={tip}>{info.keeper ? `★ ${info.position}/${info.count}` : `${info.position}/${info.count}`}</ThumbnailBadge>;
  }

  const burstsOf = (ids: readonly string[]): Burst[] => [...new Set(ids.map((id) => current.burstOf(id)).filter((burst) => burst !== undefined))];
  const inBurst = (ids: string[]) => burstsOf(ids).length > 0;
  const withBurst = (ids: string[], act: (burst: Burst) => void) => {
    const [burst] = burstsOf(ids);
    if (burst) act(burst);
  };
  // The menu hands over the selection, not the photo that was right-clicked, so
  // "this frame" is only certain when every targeted file belongs to one burst
  // frame: a photo outside every burst may be the one that was right-clicked.
  const singleFrame = (ids: readonly string[]): { burst: Burst; frameId: string } | null => {
    const frames = new Set<string>();
    let found: Burst | undefined;
    for (const id of ids) {
      const burst = current.burstOf(id);
      const frame = burst?.frames.find((f) => f.ids.includes(id));
      if (!burst || !frame) return null;
      frames.add(frame.id);
      found = burst;
    }
    const [frameId] = frames;
    return found && frames.size === 1 ? { burst: found, frameId } : null;
  };

  host.registerPanel({
    id: PANEL_ID,
    title: "Burst Detection",
    component: () => <BurstPanel session={current} />,
    defaultDock: { module: "library", direction: "right", order: 4, width: 300, height: 420 },
  });
  host.registerThumbnailBadge({ id: BADGE_ID, component: BurstBadge, order: 120 });
  host.registerGridMenuItem({ id: MENU_IDS.select, label: "Select burst", order: 210, enabled: inBurst, onClick: (ids) => withBurst(ids, (burst) => current.select(burst)) });
  host.registerGridMenuItem({
    id: MENU_IDS.keep,
    label: "Keep this frame, reject the rest of its burst",
    order: 211,
    enabled: (ids) => singleFrame(ids) !== null,
    onClick: (ids) => {
      const target = singleFrame(ids);
      if (!target) return;
      current.choose(target.burst, target.frameId);
      void current.keep(target.burst);
    },
  });
  host.registerGridMenuItem({
    id: MENU_IDS.stack,
    label: "Stack burst behind its best frame",
    order: 212,
    enabled: inBurst,
    onClick: (ids) => withBurst(ids, (burst) => void current.stack(burst)),
  });
  host.registerKeybinding({ id: KEYBINDING_ID, label: "Find bursts", category: "Library", defaultCombo: "Ctrl+Alt+B", handler: () => void current.scan() });
  host.registerSettings({ title: "Burst Detection", keywords: ["burst", "continuous", "sequence", "culling"], fields: SETTINGS_FIELDS });
}

export function deactivate(): void {
  session?.dispose();
  session = null;
}
