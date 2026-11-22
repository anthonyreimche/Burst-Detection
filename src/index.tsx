// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The entry point: Safelight imports dist/index.js and calls activate() once
// with the API, scoped to this extension.

import { BurstPanel } from "./Panel";
import { initRuntime, React } from "./rt";

import type { SafelightAPI, ThumbnailBadgeProps } from "./safelight";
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
    const tip = info.keeper ? `Frame ${info.position} of a ${info.count}-frame burst: the frame to keep` : `Frame ${info.position} of a ${info.count}-frame burst`;
    return <ThumbnailBadge title={tip}>{info.keeper ? `★ ${info.position}/${info.count}` : `${info.position}/${info.count}`}</ThumbnailBadge>;
  }

  const inBurst = (ids: string[]) => ids.length > 0 && current.burstOf(ids[0]) !== undefined;
  const withBurst = (ids: string[], act: (burst: NonNullable<ReturnType<Session["burstOf"]>>, frameId: string) => void) => {
    const burst = current.burstOf(ids[0]);
    const frame = burst?.frames.find((f) => f.ids.includes(ids[0]));
    if (burst && frame) act(burst, frame.id);
  };

  host.registerPanel({
    id: PANEL_ID,
    title: "Bursts",
    component: () => <BurstPanel session={current} />,
    defaultDock: { module: "library", direction: "right", order: 4, width: 300, height: 420 },
  });
  host.registerThumbnailBadge({ id: BADGE_ID, component: BurstBadge, order: 120 });
  host.registerGridMenuItem({ id: MENU_IDS.select, label: "Select burst", order: 210, enabled: inBurst, onClick: (ids) => withBurst(ids, (burst) => current.select(burst)) });
  host.registerGridMenuItem({
    id: MENU_IDS.keep,
    label: "Keep this frame, reject the rest of its burst",
    order: 211,
    enabled: inBurst,
    onClick: (ids) =>
      withBurst(ids, (burst, frameId) => {
        current.choose(burst, frameId);
        void current.keep(burst);
      }),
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
