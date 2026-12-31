// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The running extension: the scan's state in one store, and everything that
// touches Safelight (the grid filter and sort, the catalogue's flags, stacks and
// selection). The panel, badge and menu only read the store and call this.

import { createActions, type Actions } from "./actions";
import { createAnalyzer, decodeToGray, type Analyzer } from "./analyze";
import { previewContents } from "./contents";
import { scanBursts, type Burst, type EnginePhoto } from "./engine";
import { buildIndex, burstSortKeys, carryChoices, compareByBurst, effectiveKeeper, followSay, memberIds, type BurstInfo, type KeeperChoices, type Say } from "./model";
import type { AppStore, CatalogPhoto, FlagStatus, SafelightAPI } from "./safelight";
import { scanOptionsFrom } from "./settings";
import { wallClockMs } from "./time";

export const EXTENSION_ID = "burst-detection";
export const FILTER_ID = `${EXTENSION_ID}.only-bursts`;
export const SORT_ID = `${EXTENSION_ID}.sort`;
/** How long a cover move asked for by a click waits: the second click of a
 *  double-click puts the choice back within it, and nothing is written. */
export const COVER_SETTLE_MS = 500;

/** A status line as its English message and values, translated where it shows. */
export interface StatusText {
  key: string;
  values?: Readonly<Record<string, string | number>>;
}

export interface BurstState {
  busy: boolean;
  progress: { done: number; total: number } | null;
  status: StatusText | null;
  scannedAt: number | null;
  /** Each burst's `keeperId` is its suggestion now: it follows flags and
   *  ratings changed since the scan. */
  bursts: Burst[];
  choices: KeeperChoices;
  index: ReadonlyMap<string, BurstInfo>;
  onlyBursts: boolean;
  canUndo: boolean;
  /** The Library has gained or lost photos since the last scan. */
  stale: boolean;
}

export interface Session {
  store: AppStore<BurstState>;
  scan(): Promise<void>;
  stop(): void;
  setOnlyBursts(on: boolean): void;
  sortByBurst(): void;
  /** Keep this frame of the burst; `undefined` goes back to the suggestion. */
  choose(burst: Burst, frameId: string | undefined): void;
  /** The person's own choice for the burst, if they made one. */
  choiceOf(burst: Burst): string | undefined;
  keep(burst: Burst): Promise<void>;
  keepAll(): Promise<void>;
  undo(): Promise<void>;
  stack(burst: Burst): Promise<void>;
  select(burst: Burst): void;
  /** The burst holding this photo, if any. */
  burstOf(photoId: string): Burst | undefined;
  /** The frame to keep: the person's choice, else the suggestion. */
  keeperOf(burst: Burst): string;
  openInDevelop(photoId: string): void;
  dispose(): void;
}

export function createSession(api: SafelightAPI): Session {
  const catalog = api.stores.useCatalogStore;
  const store = api.stores.create<BurstState>()(() => ({
    busy: false,
    progress: null,
    status: null,
    scannedAt: null,
    bursts: [],
    choices: {},
    index: new Map(),
    onlyBursts: false,
    canUndo: false,
    stale: false,
  }));

  let scanning = false;
  let cancelled = false;
  let generation = 0;
  let scannedCount = 0;
  // Virtual copies are left out of bursts, so making one changes nothing a scan found.
  const masterCount = (photos: readonly { copyOf?: string }[]): number => photos.reduce((n, photo) => (photo.copyOf ? n : n + 1), 0);
  let photosById: { source: readonly CatalogPhoto[]; map: Map<string, CatalogPhoto> } | null = null;

  const photoMap = (): Map<string, CatalogPhoto> => {
    const source = catalog.getState().photos;
    if (photosById?.source !== source) photosById = { source, map: new Map(source.map((p) => [p.id, p])) };
    return photosById.map;
  };

  const sayOf = (id: string): Say | undefined => photoMap().get(id);

  const analyzer: Analyzer<{ id: string }> = createAnalyzer({
    readPreview: (id) => api.catalog.readPreview(id),
    decode: decodeToGray,
    contentsOf: ({ id }) => {
      const photo = photoMap().get(id);
      return photo && previewContents(photo);
    },
  });

  const actions: Actions = createActions({
    flagOf: (id): FlagStatus => photoMap().get(id)?.flag ?? "none",
    applyFlag: (ids, flag) => catalog.getState().applyFlag(ids, flag),
    select: (ids) => catalog.getState().selectAll(ids),
    setStack: (ids, cover) => api.catalog.setStack(ids, { cover }),
  });

  const refreshActions = () => store.setState({ canUndo: actions.canUndo() });

  function registerGridHooks(): void {
    const { bursts, index, onlyBursts } = store.getState();
    api.registerGridFilter({
      id: FILTER_ID,
      test: onlyBursts ? (photo) => index.has(photo.id) : () => true,
      reads: onlyBursts ? ["id"] : [],
    });
    const compare = compareByBurst(burstSortKeys(bursts), (photo: CatalogPhoto) => api.library.captureTimeMs(photo.exif) ?? wallClockMs(photo.dateCreated));
    api.registerLibrarySort({ id: SORT_ID, label: "Burst", compare, reads: ["exif", "dateCreated"] });
  }

  const burstOf = (photoId: string): Burst | undefined => {
    const id = store.getState().index.get(photoId)?.burstId;
    return id === undefined ? undefined : store.getState().bursts.find((b) => b.id === id);
  };

  // A burst handed in may predate a flag that moved its suggestion.
  const keeperOf = (burst: Burst): string => {
    const { bursts, choices } = store.getState();
    return effectiveKeeper(bursts.find((b) => b.id === burst.id) ?? burst, choices);
  };

  async function scan(): Promise<void> {
    if (scanning) return;
    scanning = true;
    cancelled = false;
    generation++;
    store.setState({ busy: true, progress: { done: 0, total: 0 }, status: { key: "Reading capture times…" } });
    try {
      const photos: readonly EnginePhoto[] = catalog.getState().photos;
      scannedCount = masterCount(photos);
      const measured = await scanBursts(
        {
          photos,
          isRaw: (filename) => api.library.isRawName(filename),
          captureTime: (exif) => api.library.captureTimeMs(exif),
          analyze: (photo) => analyzer(photo),
          yieldToUi: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
          onProgress: (done, total) => store.setState({ progress: { done, total }, status: { key: "Measuring frames…" } }),
          cancelled: () => cancelled,
        },
        scanOptionsFrom((key, fallback) => api.settings.get(key, fallback)),
      );
      if (measured === null) {
        store.setState({ status: { key: "Stopped." } });
        return;
      }
      const found = followSay(measured, sayOf);
      const previous = store.getState();
      const choices = carryChoices(previous.bursts, previous.choices, found);
      const frames = found.reduce((n, b) => n + b.frames.length, 0);
      store.setState({
        bursts: found,
        choices,
        index: buildIndex(found, choices),
        scannedAt: Date.now(),
        stale: false,
        status: found.length === 0 ? { key: "No bursts found." } : { key: "{count} bursts, {frames} frames.", values: { count: found.length, frames } },
      });
      registerGridHooks();
    } catch (error) {
      store.setState({ status: { key: "The scan failed: {error}", values: { error: error instanceof Error ? error.message : String(error) } } });
    } finally {
      scanning = false;
      store.setState({ busy: false, progress: null });
    }
  }

  async function keepAll(): Promise<void> {
    const stamp = generation;
    const frames = store.getState().bursts.reduce((n, b) => n + b.frames.length - 1, 0);
    const { t } = api.i18n;
    const confirmed = await api.ui.confirmDialog({
      title: t("Keep the best frame of every burst?"),
      message: t("The kept frames are flagged pick and the other {count} frames reject. Nothing is deleted, and Undo flags puts every flag back.", { count: frames }),
      confirmLabel: t("Flag them"),
    });
    if (!confirmed || scanning || generation !== stamp) return;
    const { bursts, choices } = store.getState();
    const present = photoMap();
    const whole = bursts.filter((burst) => burst.frames.every((frame) => frame.ids.every((id) => present.has(id))));
    await actions.keepAll(whole.map((burst) => ({ burst, keeperId: effectiveKeeper(burst, choices) })));
    refreshActions();
  }

  const unfollowCatalog = catalog.subscribe((state, prev) => {
    if (state.photos === prev.photos) return;
    const { scannedAt, stale, bursts, choices } = store.getState();
    if (scannedAt !== null && !stale && masterCount(state.photos) !== scannedCount) store.setState({ stale: true });
    const followed = followSay(bursts, sayOf);
    if (followed !== bursts) store.setState({ bursts: followed, index: buildIndex(followed, choices) });
  });

  // A stack made of one burst's files alone is covered by its keeper, so when
  // the keeper moves the cover follows. Moves run one at a time and each reads
  // the keeper when it runs, so the last one wins.
  let covering: Promise<void> = Promise.resolve();
  async function coverStack(burstId: string): Promise<void> {
    const burst = store.getState().bursts.find((b) => b.id === burstId);
    if (!burst) return;
    const keeper = keeperOf(burst);
    if (photoMap().get(keeper)?.stackId === undefined) return;
    const stack = api.catalog.stackOf(keeper);
    const members = new Set(memberIds(burst));
    if (!stack || stack.cover === keeper || !stack.ids.every((id) => members.has(id))) return;
    const ui = api.stores.useUIStore;
    const wasOpen = ui.getState().expandedStacks.has(stack.stackId);
    // A closed stack shows only its cover, so a selected cover would be hidden
    // behind the new one while culling keys still act on it.
    const selected = catalog.getState().selectedIds;
    const hidesSelection = selected.has(stack.cover) && !selected.has(keeper);
    await api.catalog.setStack(stack.ids, { cover: keeper });
    // setStack makes a new stack, which opens collapsed. An open one stays open,
    // so the frame the person was on stays in view.
    const moved = api.catalog.stackOf(keeper);
    if (!(wasOpen || hidesSelection) || !moved || moved.stackId === stack.stackId) return;
    if (ui.getState().expandedStacks.has(stack.stackId)) ui.getState().toggleStack(stack.stackId);
    if (!ui.getState().expandedStacks.has(moved.stackId)) ui.getState().toggleStack(moved.stackId);
  }
  const settling = new Map<string, ReturnType<typeof setTimeout>>();
  const queueCover = (burstId: string, delayMs = 0): void => {
    clearTimeout(settling.get(burstId));
    settling.delete(burstId);
    if (delayMs > 0) {
      settling.set(burstId, setTimeout(() => queueCover(burstId), delayMs));
      return;
    }
    covering = covering
      .then(() => coverStack(burstId))
      .catch((error: unknown) => store.setState({ status: { key: "The stack's cover couldn't move: {error}", values: { error: error instanceof Error ? error.message : String(error) } } }));
  };
  // A keeper moves when a frame's previous burst kept another frame. A burst
  // new to the store, as on the first scan after opening the project, has no
  // keeper to move from, so a cover the person set stays as they left it.
  let choosing = false;
  const unfollowKeepers = store.subscribe((state, prev) => {
    if (choosing || (state.bursts === prev.bursts && state.choices === prev.choices)) return;
    const before = new Map(prev.bursts.flatMap((burst) => burst.frames.map((frame) => [frame.id, effectiveKeeper(burst, prev.choices)] as const)));
    for (const burst of state.bursts) {
      const was = new Set(burst.frames.flatMap((frame) => before.get(frame.id) ?? []));
      if (was.size > 0 && !was.has(effectiveKeeper(burst, state.choices))) queueCover(burst.id);
    }
  });

  registerGridHooks();

  return {
    store,
    scan,
    stop() {
      cancelled = true;
    },
    setOnlyBursts(on) {
      store.setState({ onlyBursts: on });
      registerGridHooks();
    },
    sortByBurst: () => api.stores.useUIStore.getState().setSort(SORT_ID, "asc"),
    choose(burst, frameId) {
      const { bursts, choices: before } = store.getState();
      // The suggested frame is no choice of the person's: the keeper goes on
      // following flags and ratings.
      const suggested = (bursts.find((b) => b.id === burst.id) ?? burst).keeperId;
      const { [burst.id]: _replaced, ...others } = before;
      const choices = frameId === undefined || frameId === suggested ? others : { ...others, [burst.id]: frameId };
      choosing = true;
      try {
        store.setState({ choices, index: buildIndex(bursts, choices) });
      } finally {
        choosing = false;
      }
      // Asked for even when the keeper stays, which puts a stale cover right.
      queueCover(burst.id, COVER_SETTLE_MS);
    },
    choiceOf: (burst) => store.getState().choices[burst.id],
    async keep(burst) {
      await actions.keep(burst, keeperOf(burst));
      refreshActions();
    },
    keepAll,
    async undo() {
      await actions.undo();
      refreshActions();
    },
    stack: (burst) => actions.stack(burst, keeperOf(burst)),
    select: (burst) => actions.select(burst),
    burstOf,
    keeperOf,
    openInDevelop(photoId) {
      catalog.getState().select(photoId);
      api.navigation.goTo("develop");
    },
    dispose() {
      cancelled = true;
      for (const timer of settling.values()) clearTimeout(timer);
      settling.clear();
      unfollowCatalog();
      unfollowKeepers();
      analyzer.clear();
    },
  };
}
