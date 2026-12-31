// A stand-in Safelight API for unit tests, over real React and zustand. It has
// only what this extension uses: reading any other member throws, naming it,
// so a test shows what to add here when the extension starts using more.
//
// The catalogue is a zustand store whose applyFlag, selectAll and select record
// what they were asked, and every registration is kept for a test to read.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { create, type StoreApi } from "zustand";
import { captureTimeMs } from "./capture-time";
import type {
  ButtonProps,
  CardProps,
  BadgeProps,
  CatalogPhoto,
  ConfirmDialogOptions,
  FlagStatus,
  GridFilterContribution,
  GridMenuItemContribution,
  LibrarySortContribution,
  PanelContribution,
  ProgressBarProps,
  RowProps,
  SafelightAPI,
  SettingsContribution,
  StackProps,
  TextProps,
  ThumbnailBadgeContribution,
  ThumbnailProps,
  UITokens,
  KeyActionContribution,
} from "../../src/safelight";
import { EXTENSION_ID } from "../../src/session";

const TOKEN_NAMES = ["surface0", "surface1", "surface2", "surface3", "surface4", "border", "borderSubtle", "textPrimary", "textSecondary", "textMuted", "accent", "accentHover", "sliderFill", "rating", "labelRed", "labelYellow", "labelGreen", "labelBlue", "labelPurple", "white", "fontMono", "fontCode"];

export const TOKENS = Object.fromEntries(TOKEN_NAMES.map((name) => [name, `var(--${name})`])) as unknown as UITokens;

/** The fields Safelight 3.3.1 adds to a photo whose file it read again. */
type Reread = { fileRevision?: string; fileModified?: number };

export function photo(id: string, seconds: number, over: Partial<CatalogPhoto> & Reread = {}): CatalogPhoto {
  const t = new Date(Date.UTC(2026, 10, 21, 14, 0, 0) + seconds * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    id,
    filename: `${id}.jpg`,
    folder: "shoot",
    rating: 0,
    flag: "none",
    keywords: [],
    dateCreated: t.getTime(),
    thumbnailUrl: `blob:${id}`,
    exif: {
      cameraMake: "Sony",
      cameraModel: "A7",
      dateTimeOriginal: `${t.getUTCFullYear()}:${p(t.getUTCMonth() + 1)}:${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}`,
      subSecTimeOriginal: String(t.getUTCMilliseconds()).padStart(3, "0"),
    },
    ...over,
  } as CatalogPhoto;
}

export interface Rig {
  api: SafelightAPI;
  photos: CatalogPhoto[];
  panels: PanelContribution[];
  badges: ThumbnailBadgeContribution[];
  menuItems: GridMenuItemContribution[];
  keybindings: KeyActionContribution[];
  settings: SettingsContribution[];
  filters: GridFilterContribution[];
  sorts: LibrarySortContribution[];
  /** Everything the extension asked the catalogue to do, in order. */
  calls: string[];
  /** Every file name the extension asked api.library.isRawName about. */
  rawAsked: string[];
  /** Every photo whose preview the extension read, in order. */
  previewReads: string[];
  catalog: Pick<StoreApi<{ photos: CatalogPhoto[] }>, "getState" | "setState">;
  /** Answer to the next confirmation dialogue. */
  confirm: { answer: boolean; asked: ConfirmDialogOptions[]; onAsk?: () => void };
  /** Hold every preview read until the returned function is called. */
  hold(): () => void;
  setSettings(values: Record<string, unknown>): void;
  /** How many times each fake component has rendered. */
  renders: { thumbnail: number };
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** A locale file's message: text, or one text per plural category. */
export type Message = string | ({ other: string } & Partial<Record<Intl.LDMLPluralRule, string>>);

type Values = Readonly<Record<string, string | number>>;

/** Picks the plural form by `count` and fills `{name}` placeholders, the way core does. */
function format(message: Message, values: Values | undefined, language: string): string {
  const count = values?.count;
  const text = typeof message === "string" ? message : typeof count === "number" ? (message[new Intl.PluralRules(language).select(count)] ?? message.other) : message.other;
  return text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));
}

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "locales");

/** A locale file of the extension's, by its language code. */
export const locale = (code: string): Record<string, Message> => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));

/** In English the extension shows its keys, but for the plural forms en.json gives. */
export function fakeApi(
  photos: CatalogPhoto[] = [],
  { language = "en", messages = language === "en" ? locale("en") : {}, safelight = "3.3.1" }: { language?: string; messages?: Record<string, Message>; safelight?: "3.2.11" | "3.3.1" } = {},
): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Values): string => {
    asked.add(key);
    return format(messages[key] ?? key, values, language);
  };
  const panels: PanelContribution[] = [];
  const badges: ThumbnailBadgeContribution[] = [];
  const menuItems: GridMenuItemContribution[] = [];
  const keybindings: KeyActionContribution[] = [];
  const settings: SettingsContribution[] = [];
  const filters: GridFilterContribution[] = [];
  const sorts: LibrarySortContribution[] = [];
  const calls: string[] = [];
  const rawAsked: string[] = [];
  const previewReads: string[] = [];
  const confirm: Rig["confirm"] = { answer: true, asked: [] };
  const gate: { promise: Promise<void> | null } = { promise: null };
  let values: Record<string, unknown> = {};
  const renders = { thumbnail: 0 };

  const catalog = create<{
    photos: CatalogPhoto[];
    selectedIds: Set<string>;
    applyFlag(ids: string[], flag: FlagStatus): Promise<void>;
    selectAll(ids?: string[]): void;
    select(id: string): void;
  }>()((set) => ({
    photos,
    selectedIds: new Set<string>(),
    applyFlag: async (ids, flag) => {
      calls.push(`flag ${flag} ${ids.join(",")}`);
      set((s) => ({ photos: s.photos.map((p) => (ids.includes(p.id) ? { ...p, flag } : p)) }));
    },
    selectAll: (ids) => void calls.push(`select ${(ids ?? []).join(",")}`),
    select: (id) => void calls.push(`open ${id}`),
  }));
  const ui = create<{ setSort(field: string, direction: string): void; expandedStacks: ReadonlySet<string>; toggleStack(stackId: string): void }>()((set) => ({
    setSort: (field, direction) => void calls.push(`sort ${field} ${direction}`),
    expandedStacks: new Set<string>(),
    toggleStack: (stackId) =>
      set((s) => {
        const next = new Set(s.expandedStacks);
        if (next.has(stackId)) next.delete(stackId);
        else next.add(stackId);
        return { expandedStacks: next };
      }),
  }));

  const Button = ({ variant: _v, size: _s, active, full: _f, children, ...rest }: ButtonProps) =>
    React.createElement("button", { ...rest, "data-active": active ? "true" : undefined }, children);
  const Card = ({ children }: CardProps) => React.createElement("section", null, children);
  const Badge = ({ children }: BadgeProps) => React.createElement("span", null, children);
  const ProgressBar = ({ value }: ProgressBarProps) => React.createElement("progress", { value }, null);
  const Stack = ({ children }: StackProps) => React.createElement("div", null, children);
  const Row = ({ children }: RowProps) => React.createElement("div", null, children);
  const Text = ({ tone, size, truncate, selectable, role, title, children }: TextProps) =>
    React.createElement("span", { "data-kit-text": size ?? "sm", "data-tone": tone ?? "primary", "data-truncate": truncate ? "true" : undefined, "data-selectable": selectable ? "true" : undefined, role, title }, children);
  // As core's: the active cell is its listbox's one tab stop, and Enter opens it.
  const Thumbnail = ({ photo: p, selected, active, onClick, onDoubleClick }: ThumbnailProps) => {
    renders.thumbnail++;
    return React.createElement(
      "div",
      {
        role: "option",
        "aria-selected": selected,
        tabIndex: active ? 0 : -1,
        "data-photo-id": p.id,
        onClick: (e: React.MouseEvent) => onClick(p.id, e),
        onDoubleClick: () => onDoubleClick?.(p.id),
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === "Enter") onDoubleClick?.(p.id);
        },
      },
      React.createElement("img", { alt: p.filename }),
    );
  };
  const ThumbnailBadge = ({ children, title }: { children: React.ReactNode; title?: string }) => React.createElement("span", { "data-badge": "true", title }, children);

  const members = {
    version: 1,
    extensionId: EXTENSION_ID,
    react: React,
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerThumbnailBadge: (c: ThumbnailBadgeContribution) => void badges.push(c),
    registerGridMenuItem: (c: GridMenuItemContribution) => void menuItems.push(c),
    registerKeybinding: (c: KeyActionContribution) => void keybindings.push(c),
    registerSettings: (c: SettingsContribution) => void settings.push(c),
    registerGridFilter: (c: GridFilterContribution) => void filters.push(c),
    registerLibrarySort: (c: LibrarySortContribution) => void sorts.push(c),
    settings: { get: <T>(key: string, fallback: T): T => (key in values ? (values[key] as T) : fallback) },
    library: {
      captureTimeMs,
      isRawName: (name: string) => {
        rawAsked.push(name);
        return /[.](nef|arw|cr3|raf|dng)$/i.test(name);
      },
    },
    stores: { useCatalogStore: catalog, useUIStore: ui, create },
    catalog: {
      readPreview: async (id: string) => {
        previewReads.push(id);
        if (gate.promise) await gate.promise;
        return new Blob(["preview"]);
      },
      requestThumbnail: (id: string) => void calls.push(`thumbnail ${id}`),
      // As core's, from 3.3.1.
      contentsRevision: safelight === "3.2.11" ? undefined : ({ fileRevision }: Reread) => (fileRevision?.includes(".") ? fileRevision : undefined),
      // As core's: a new stack of the photos, its cover marked.
      setStack: async (ids: string[], opts?: { cover?: string }) => {
        calls.push(`stack ${ids.join(",")} cover ${opts?.cover}`);
        const stackId = `stack-${calls.length}`;
        const cover = opts?.cover !== undefined && ids.includes(opts.cover) ? opts.cover : ids[0];
        catalog.setState((s) => ({
          photos: s.photos.map((p) => {
            if (!ids.includes(p.id)) return p;
            const { stackCover: _cover, ...rest } = p;
            return p.id === cover ? { ...rest, stackId, stackCover: true as const } : { ...rest, stackId };
          }),
        }));
      },
      stackOf: (id: string) => {
        const all = catalog.getState().photos;
        const stackId = all.find((p) => p.id === id)?.stackId;
        const members = stackId ? all.filter((p) => p.stackId === stackId) : [];
        if (!stackId || members.length < 2) return null;
        const marked = members.filter((m) => m.stackCover).map((m) => m.id).sort();
        return { stackId, ids: members.map((m) => m.id), cover: marked[0] ?? members[0].id };
      },
    },
    navigation: { goTo: (module: string) => void calls.push(`goto ${module}`) },
    i18n: {
      t,
      useT: () => React.useCallback(t, []),
      language: () => language,
      useLanguage: () => language,
      onChange: () => () => {},
    },
    components: { Thumbnail, ThumbnailBadge },
    ui: {
      tokens: TOKENS,
      Button,
      Card,
      Badge,
      ProgressBar,
      Stack,
      Row,
      Text,
      confirmDialog: async (options: ConfirmDialogOptions) => {
        confirm.asked.push(options);
        confirm.onAsk?.();
        return confirm.answer;
      },
    },
  };

  return {
    api: strict(members, "api") as unknown as SafelightAPI,
    get photos() {
      return catalog.getState().photos;
    },
    panels,
    badges,
    menuItems,
    keybindings,
    settings,
    filters,
    sorts,
    calls,
    rawAsked,
    previewReads,
    catalog,
    confirm,
    hold: () => {
      let release!: () => void;
      gate.promise = new Promise<void>((resolve) => (release = resolve));
      return () => {
        gate.promise = null;
        release();
      };
    },
    setSettings: (next) => void (values = next),
    renders,
    asked,
  };
}

/** Wraps a plain object so reading a member it lacks throws, naming the member. */
function strict<T extends object>(target: T, path: string): T {
  return new Proxy(target, {
    get(obj, key, receiver) {
      if (typeof key === "symbol" || key === "then" || key === "toJSON") return Reflect.get(obj, key, receiver);
      if (!(key in obj)) throw new Error(`The fake API has no ${path}.${key}. Add it to test/support/fake-api.ts.`);
      const value: unknown = Reflect.get(obj, key, receiver);
      const isPlainObject = typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
      return isPlainObject && key !== "react" ? strict(value, `${path}.${key}`) : value;
    },
  });
}
