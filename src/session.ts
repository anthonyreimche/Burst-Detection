// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The running extension: the scan's state in one store, and everything that
// touches Safelight (the grid filter and sort, the catalogue's flags, stacks and
// selection). The panel, badge and menu only read the store and call this.

import { createActions, type Actions } from "./actions";
import { createAnalyzer, decodeToGray, type Analyzer } from "./analyze";
import { scanBursts, type Burst, type EnginePhoto } from "./engine";
import { buildIndex, burstSortKeys, compareByBurst, effectiveKeeper, type BurstInfo, type KeeperChoices } from "./model";
import type { AppStore, CatalogPhoto, FlagStatus, SafelightAPI } from "./safelight";
import { scanOptionsFrom } from "./settings";
import { wallClockMs } from "./time";

export const EXTENSION_ID = "burst-detection";
export const FILTER_ID = `${EXTENSION_ID}.only-bursts`;
export const SORT_ID = `${EXTENSION_ID}.sort`;

export interface BurstState {
  busy: boolean;
  progress: { done: number; total: number } | null;
  status: string;
  scannedAt: number | null;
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
  choose(burst: Burst, frameId: string): void;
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
    status: "",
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
  let photosById: { source: readonly CatalogPhoto[]; map: Map<string, CatalogPhoto> } | null = null;

  const photoMap = (): Map<string, CatalogPhoto> => {
    const source = catalog.getState().photos;
    if (photosById?.source !== source) photosById = { source, map: new Map(source.map((p) => [p.id, p])) };
    return photosById.map;
  };

  const analyzer: Analyzer = createAnalyzer({ readPreview: (id) => api.catalog.readPreview(id), decode: decodeToGray });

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

  const keeperOf = (burst: Burst): string => effectiveKeeper(burst, store.getState().choices);

  async function scan(): Promise<void> {
    if (scanning) return;
    scanning = true;
    cancelled = false;
    generation++;
    store.setState({ busy: true, progress: { done: 0, total: 0 }, status: "Reading capture times…" });
    try {
      const photos: readonly EnginePhoto[] = catalog.getState().photos;
      scannedCount = photos.length;
      const found = await scanBursts(
        {
          photos,
          isRaw: (filename) => api.library.isRawName(filename),
          captureTime: (exif) => api.library.captureTimeMs(exif),
          analyze: (photo) => analyzer(photo),
          yieldToUi: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
          onProgress: (done, total) => store.setState({ progress: { done, total }, status: "Measuring frames…" }),
          cancelled: () => cancelled,
        },
        scanOptionsFrom((key, fallback) => api.settings.get(key, fallback)),
      );
      if (found === null) {
        store.setState({ status: "Stopped." });
        return;
      }
      const choices: KeeperChoices = {};
      const frames = found.reduce((n, b) => n + b.frames.length, 0);
      store.setState({
        bursts: found,
        choices,
        index: buildIndex(found, choices),
        scannedAt: Date.now(),
        stale: false,
        status: found.length === 0 ? "No bursts found." : `${found.length} ${found.length === 1 ? "burst" : "bursts"}, ${frames} frames.`,
      });
      registerGridHooks();
    } catch (error) {
      store.setState({ status: `The scan failed: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      scanning = false;
      store.setState({ busy: false, progress: null });
    }
  }

  async function keepAll(): Promise<void> {
    const stamp = generation;
    const frames = store.getState().bursts.reduce((n, b) => n + b.frames.length - 1, 0);
    const confirmed = await api.ui.confirmDialog({
      title: "Keep the best frame of every burst?",
      message: `The kept frames are flagged pick and the other ${frames} frames reject. Nothing is deleted, and Undo flags puts every flag back.`,
      confirmLabel: "Flag them",
    });
    if (!confirmed || scanning || generation !== stamp) return;
    const { bursts, choices } = store.getState();
    const present = photoMap();
    const whole = bursts.filter((burst) => burst.frames.every((frame) => frame.ids.every((id) => present.has(id))));
    await actions.keepAll(whole.map((burst) => ({ burst, keeperId: effectiveKeeper(burst, choices) })));
    refreshActions();
  }

  const unsubscribe = catalog.subscribe((state) => {
    const { scannedAt, stale } = store.getState();
    if (scannedAt !== null && !stale && state.photos.length !== scannedCount) store.setState({ stale: true });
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
      const choices = { ...store.getState().choices, [burst.id]: frameId };
      store.setState({ choices, index: buildIndex(store.getState().bursts, choices) });
    },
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
      unsubscribe();
      analyzer.clear();
    },
  };
}
