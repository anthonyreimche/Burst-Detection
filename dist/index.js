//#region src/model.ts
function e(e, t) {
	let n = t[e.id];
	return n !== void 0 && e.frames.some((e) => e.id === n) ? n : e.keeperId;
}
function t(e) {
	return e.frames.flatMap((e) => e.ids);
}
function n(t, n) {
	let r = /* @__PURE__ */ new Map();
	for (let i of t) {
		let t = e(i, n);
		i.frames.forEach((e, n) => {
			for (let a of e.ids) r.set(a, {
				burstId: i.id,
				position: n + 1,
				count: i.frames.length,
				keeper: e.id === t
			});
		});
	}
	return r;
}
function r(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) n.frames.forEach((e, r) => {
		for (let i of e.ids) t.set(i, {
			startMs: n.startMs,
			position: r + 1
		});
	});
	return t;
}
function i(e, t) {
	let n = (n) => e.get(n.id) ?? {
		startMs: t(n),
		position: 0
	};
	return (e, t) => {
		let r = n(e), i = n(t);
		return r.startMs === i.startMs ? r.position === i.position ? e.id < t.id ? -1 : +(e.id > t.id) : r.position - i.position : r.startMs - i.startMs;
	};
}
//#endregion
//#region src/rt.ts
var a, o;
function s(e) {
	o = e, a = e.react;
}
function c(e) {
	return new Date(e).toISOString().slice(0, 19).replace("T", " ");
}
function l(e) {
	return `${((e.endMs - e.startMs) / 1e3).toFixed(1)} s`;
}
function u(e) {
	let t = {
		position: "relative",
		width: 64,
		height: 64,
		borderRadius: 3,
		overflow: "hidden",
		background: e.surface3,
		cursor: "pointer",
		border: "2px solid transparent",
		padding: 0,
		display: "block"
	};
	return {
		root: {
			display: "flex",
			flexDirection: "column",
			gap: 8,
			padding: 10,
			fontSize: 11,
			color: e.textPrimary
		},
		row: {
			display: "flex",
			flexWrap: "wrap",
			gap: 5
		},
		status: {
			color: e.textSecondary,
			lineHeight: 1.4
		},
		cardHead: {
			display: "flex",
			alignItems: "center",
			gap: 6,
			flexWrap: "wrap"
		},
		cardMeta: {
			color: e.textSecondary,
			flex: 1
		},
		strip: {
			display: "flex",
			flexWrap: "wrap",
			gap: 5,
			marginTop: 6
		},
		tile: t,
		tileKeeper: {
			...t,
			borderColor: e.accent
		},
		img: {
			width: "100%",
			height: "100%",
			objectFit: "cover",
			display: "block"
		},
		keeperTag: {
			position: "absolute",
			top: 2,
			left: 2,
			background: e.accent,
			color: e.white,
			fontSize: 9,
			fontWeight: 700,
			lineHeight: 1,
			padding: "2px 4px",
			borderRadius: 3
		},
		open: {
			position: "absolute",
			top: 2,
			right: 2,
			background: "rgba(0, 0, 0, 0.55)",
			color: e.white,
			border: "none",
			borderRadius: 3,
			fontSize: 10,
			lineHeight: 1,
			padding: "2px 4px",
			cursor: "pointer"
		},
		rejectDot: {
			position: "absolute",
			bottom: 3,
			right: 3,
			width: 8,
			height: 8,
			borderRadius: "50%",
			background: e.labelRed
		}
	};
}
function d({ session: e, burst: t, frameId: n, photo: r, isKeeper: i, suggested: s, position: c, s: l }) {
	let u = r.thumbnailUrl !== null;
	a.useEffect(() => {
		u || o.catalog.requestThumbnail(r.id);
	}, [r.id, u]);
	let d = i ? `${r.filename}\n${s ? "Suggested keeper: the sharpest, best exposed frame" : "Your choice of keeper"}` : `${r.filename}\nClick to keep this frame instead`;
	return /* @__PURE__ */ a.createElement("button", {
		type: "button",
		style: i ? l.tileKeeper : l.tile,
		title: d,
		"aria-label": `Frame ${c}, ${r.filename}`,
		"aria-pressed": i,
		onClick: () => e.choose(t, n)
	}, r.thumbnailUrl ? /* @__PURE__ */ a.createElement("img", {
		src: r.thumbnailUrl,
		alt: "",
		draggable: !1,
		style: l.img
	}) : null, i ? /* @__PURE__ */ a.createElement("span", { style: l.keeperTag }, "★") : null, r.flag === "reject" ? /* @__PURE__ */ a.createElement("span", { style: l.rejectDot }) : null, /* @__PURE__ */ a.createElement("span", {
		role: "button",
		style: l.open,
		title: "Open in Develop",
		onClick: (t) => {
			t.stopPropagation(), e.openInDevelop(r.id);
		}
	}, "↗"));
}
function f({ session: t, burst: n, photos: r, s: i }) {
	let { Card: s, Badge: u, Button: f } = o.ui, p = t.store((t) => e(n, t.choices));
	return /* @__PURE__ */ a.createElement(s, null, /* @__PURE__ */ a.createElement("div", { style: i.cardHead }, /* @__PURE__ */ a.createElement(u, null, n.frames.length, " frames"), /* @__PURE__ */ a.createElement("span", {
		style: i.cardMeta,
		title: `${c(n.startMs)}, over ${l(n)}`
	}, c(n.startMs).slice(5), " · ", l(n)), /* @__PURE__ */ a.createElement(f, {
		size: "sm",
		variant: "ghost",
		title: "Select every frame of this burst in the grid",
		onClick: () => t.select(n)
	}, "Select"), /* @__PURE__ */ a.createElement(f, {
		size: "sm",
		variant: "ghost",
		title: "Flag the kept frame as a pick and the others as rejects. Nothing is deleted.",
		onClick: () => void t.keep(n)
	}, "Keep best"), /* @__PURE__ */ a.createElement(f, {
		size: "sm",
		variant: "ghost",
		title: "Show the burst as one stack in the grid, covered by the kept frame",
		onClick: () => void t.stack(n)
	}, "Stack")), /* @__PURE__ */ a.createElement("div", { style: i.strip }, n.frames.map((e, o) => {
		let s = r.get(e.id);
		return s ? /* @__PURE__ */ a.createElement(d, {
			key: e.id,
			session: t,
			burst: n,
			frameId: e.id,
			photo: s,
			isKeeper: e.id === p,
			suggested: p === n.keeperId,
			position: o + 1,
			s: i
		}) : null;
	})));
}
function p({ session: e }) {
	let { Button: t, ProgressBar: n } = o.ui, r = a.useMemo(() => u(o.ui.tokens), []), { busy: i, progress: s, status: c, scannedAt: l, bursts: d, onlyBursts: p, canUndo: m, stale: h } = e.store(), g = o.stores.useCatalogStore((e) => e.photos), _ = a.useMemo(() => new Map(g.map((e) => [e.id, e])), [g]), [v, y] = a.useState(40), b = a.useMemo(() => d.filter((e) => e.frames.every((e) => _.has(e.id))), [d, _]);
	return /* @__PURE__ */ a.createElement("div", { style: r.root }, /* @__PURE__ */ a.createElement(t, {
		variant: "primary",
		full: !0,
		disabled: i,
		title: "Group frames shot in quick succession, from the capture times already in your Library",
		onClick: () => void e.scan()
	}, i ? s && s.total > 0 ? `Measuring ${s.done}/${s.total}…` : "Reading capture times…" : l ? "Find bursts again" : "Find bursts"), i ? /* @__PURE__ */ a.createElement(t, {
		size: "sm",
		title: "Stop the scan and keep nothing from it",
		onClick: () => e.stop()
	}, "Stop") : null, i ? /* @__PURE__ */ a.createElement(n, {
		value: s && s.total > 0 ? s.done / s.total : 0,
		indeterminate: !s || s.total === 0,
		label: "Finding bursts"
	}) : null, c ? /* @__PURE__ */ a.createElement("div", { style: r.status }, c) : null, h && !i ? /* @__PURE__ */ a.createElement("div", { style: r.status }, "The Library has changed since this scan.") : null, b.length > 0 || p ? /* @__PURE__ */ a.createElement("div", { style: r.row }, /* @__PURE__ */ a.createElement(t, {
		size: "sm",
		active: p,
		title: "Hide every photo that is not in a burst",
		onClick: () => e.setOnlyBursts(!p)
	}, "Only bursts"), /* @__PURE__ */ a.createElement(t, {
		size: "sm",
		title: "Sort the grid by time with each burst's frames together",
		onClick: () => e.sortByBurst()
	}, "Sort by burst"), /* @__PURE__ */ a.createElement(t, {
		size: "sm",
		title: "Flag the kept frame of every burst as a pick and the rest as rejects. Nothing is deleted.",
		onClick: () => void e.keepAll()
	}, "Keep best of all"), /* @__PURE__ */ a.createElement(t, {
		size: "sm",
		disabled: !m,
		title: "Put back the flags these buttons changed",
		onClick: () => void e.undo()
	}, "Undo flags")) : null, b.slice(0, v).map((t) => /* @__PURE__ */ a.createElement(f, {
		key: t.id,
		session: e,
		burst: t,
		photos: _,
		s: r
	})), b.length > v ? /* @__PURE__ */ a.createElement(t, {
		size: "sm",
		onClick: () => y(v + 40)
	}, "Show more (", b.length - v, " left)") : null);
}
//#endregion
//#region src/actions.ts
function m(e) {
	let n = null, r = {
		async keepAll(t) {
			let r = [], i = [];
			for (let { burst: e, keeperId: n } of t) if (e.frames.some((e) => e.id === n)) for (let t of e.frames) (t.id === n ? r : i).push(...t.ids);
			if (r.length + i.length === 0) return;
			let a = /* @__PURE__ */ new Map();
			for (let t of r) a.set(t, {
				before: e.flagOf(t),
				applied: "pick"
			});
			for (let t of i) a.set(t, {
				before: e.flagOf(t),
				applied: "reject"
			});
			n = a, r.length > 0 && await e.applyFlag(r, "pick"), i.length > 0 && await e.applyFlag(i, "reject");
		},
		keep: (e, t) => r.keepAll([{
			burst: e,
			keeperId: t
		}]),
		async undo() {
			if (!n) return;
			let t = /* @__PURE__ */ new Map();
			for (let [r, { before: i, applied: a }] of n) e.flagOf(r) === a && t.set(i, [...t.get(i) ?? [], r]);
			for (let [n, r] of t) await e.applyFlag(r, n);
			n = null;
		},
		canUndo: () => n !== null,
		stack: (n, r) => e.setStack(t(n), r),
		select: (n) => e.select(t(n))
	};
	return r;
}
function h(e, t, n) {
	return Math.round(.2126 * e + .7152 * t + .0722 * n);
}
function g(e, t, n) {
	let r = Math.min(1, n / Math.max(e, t));
	return {
		width: Math.max(1, Math.round(e * r)),
		height: Math.max(1, Math.round(t * r))
	};
}
function _(e, t) {
	let n = (e ^ t) >>> 0, r = 0;
	for (; n;) n &= n - 1, r++;
	return r;
}
function v(e, t) {
	return _(e[0], t[0]) + _(e[1], t[1]);
}
function y(e, t, n) {
	if (t < 3 || n < 3) return 0;
	let r = 0, i = 0, a = 0;
	for (let o = 1; o < n - 1; o++) for (let n = 1; n < t - 1; n++) {
		let s = o * t + n, c = 4 * e[s] - e[s - 1] - e[s + 1] - e[s - t] - e[s + t];
		r += c, i += c * c, a++;
	}
	let o = r / a;
	return Math.max(0, i / a - o * o);
}
function b(e, t, n) {
	let r = /* @__PURE__ */ new Float64Array(72), i = new Float64Array(r.length);
	for (let a = 0; a < n; a++) {
		let o = Math.min(7, Math.floor(a * 8 / n));
		for (let n = 0; n < t; n++) {
			let s = Math.min(8, Math.floor(n * 9 / t)), c = o * 9 + s;
			r[c] += e[a * t + n], i[c]++;
		}
	}
	let a = [0, 0];
	for (let e = 0; e < 8; e++) for (let t = 0; t < 8; t++) {
		let n = e * 9 + t, o = r[n] / (i[n] || 1) < r[n + 1] / (i[n + 1] || 1), s = e * 8 + t;
		o && (a[+(s >= 32)] |= 1 << s % 32);
	}
	return [a[0] >>> 0, a[1] >>> 0];
}
function x(e, t, n) {
	let r = 0, i = 0;
	for (let t = 0; t < e.length; t++) e[t] >= 250 ? r++ : e[t] <= 5 && i++;
	return {
		sharpness: y(e, t, n),
		clipHigh: r / e.length,
		clipLow: i / e.length,
		signature: b(e, t, n)
	};
}
//#endregion
//#region src/analyze.ts
async function ee(e) {
	let t = await createImageBitmap(e);
	try {
		let { width: e, height: n } = g(t.width, t.height, 256), r = new OffscreenCanvas(e, n).getContext("2d", { willReadFrequently: !0 });
		if (!r) throw Error("No 2D canvas to measure on.");
		r.drawImage(t, 0, 0, e, n);
		let { data: i } = r.getImageData(0, 0, e, n), a = new Uint8Array(e * n);
		for (let e = 0; e < a.length; e++) a[e] = h(i[e * 4], i[e * 4 + 1], i[e * 4 + 2]);
		return {
			gray: a,
			width: e,
			height: n
		};
	} finally {
		t.close();
	}
}
function S({ readPreview: e, decode: t }) {
	let n = /* @__PURE__ */ new Map();
	return Object.assign(async (r) => {
		let i = n.get(r.id);
		if (i) return i;
		let a = await e(r.id);
		if (!a) return null;
		try {
			let { gray: e, width: i, height: o } = await t(a), s = x(e, i, o);
			return n.set(r.id, s), s;
		} catch {
			return null;
		}
	}, { clear: () => n.clear() });
}
//#endregion
//#region src/burst.ts
var C = new Intl.Collator("en", { numeric: !0 });
function w(e, t) {
	return e.timeMs - t.timeMs || C.compare(e.name, t.name) || (e.id < t.id ? -1 : +(e.id > t.id));
}
function T(e, t) {
	return e.camera < t.camera ? -1 : e.camera > t.camera ? 1 : w(e, t);
}
function E(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) {
		let e = `${n.camera}\n${n.stem}`, r = t.get(e);
		r ? r.push(n) : t.set(e, [n]);
	}
	let n = [];
	for (let e of t.values()) {
		e.sort((e, t) => e.timeMs - t.timeMs);
		let t = [], r = () => {
			if (t.length === 0) return;
			let e = t.find((e) => e.raw) ?? t[0];
			n.push({
				id: e.id,
				ids: [e.id, ...t.filter((t) => t !== e).map((e) => e.id)],
				camera: e.camera,
				timeMs: t[0].timeMs,
				name: e.stem
			}), t = [];
		};
		for (let n of e) t.length > 0 && n.timeMs - t[0].timeMs > 2e3 && r(), t.push(n);
		r();
	}
	return n.sort(T);
}
function D(e, { maxGapMs: t, minFrames: n }) {
	let r = [], i = [];
	for (let n of e) {
		let e = i[i.length - 1];
		e && (e.camera !== n.camera || n.timeMs - e.timeMs > t) && (r.push(i), i = []), i.push(n);
	}
	return i.length > 0 && r.push(i), r.filter((e) => e.length >= n).sort((e, t) => w(e[0], t[0]));
}
function te(e, t, n) {
	let r = [], i = [];
	for (let a of e) {
		let e = i[i.length - 1];
		if (e) {
			let o = t(e, a);
			o !== null && o > n && (r.push(i), i = []);
		}
		i.push(a);
	}
	return i.length > 0 && r.push(i), r;
}
function ne(e, { minFrames: t, maxFrames: n }) {
	return e.filter((e) => e.length >= t && e.length <= n);
}
//#endregion
//#region src/keeper.ts
var re = 4, ie = 2, ae = .9;
function O(e) {
	let t = Math.max(0, ...e.map((e) => Number.isFinite(e.sharpness) ? e.sharpness : 0)), n = /* @__PURE__ */ new Map();
	for (let r of e) {
		if (!Number.isFinite(r.sharpness)) {
			n.set(r.id, 0);
			continue;
		}
		let e = t > 0 ? r.sharpness / t : 1, i = Math.min(ae, re * r.clipHigh + ie * r.clipLow);
		n.set(r.id, e * (1 - i));
	}
	return n;
}
function oe(e) {
	let t = e.filter((e) => e.flag !== "reject"), n = t.length > 0 ? t : e, r = n.filter((e) => e.flag === "pick"), i = Math.max(0, ...n.map((e) => e.rating)), a = r.length > 0 ? r : i > 0 ? n.filter((e) => e.rating === i) : n, o = O(e), s = a[0];
	for (let e of a) (o.get(e.id) ?? 0) > (o.get(s.id) ?? 0) && (s = e);
	return s.id;
}
//#endregion
//#region src/time.ts
var k = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;
function A(e) {
	let t = e.dateTimeOriginal ? k.exec(e.dateTimeOriginal.trim()) : null;
	if (!t) return null;
	let [n, r, i, a, o, s] = t.slice(1).map(Number);
	if (n < 1 || r < 1 || r > 12 || i < 1 || i > 31 || a > 23 || o > 59 || s > 59) return null;
	let c = Date.UTC(n, r - 1, i, a, o, s), l = (e.subSecTimeOriginal ?? "").replace(/\D/g, "").slice(0, 3).padEnd(3, "0");
	return c + Number(l);
}
function j(e) {
	let t = [
		e.cameraMake,
		e.cameraModel,
		e.bodySerial
	].map((e) => (e ?? "").trim().toLowerCase());
	return t.every((e) => e === "") ? "" : t.join("|");
}
function M(e) {
	return e - new Date(e).getTimezoneOffset() * 6e4;
}
//#endregion
//#region src/engine.ts
var N = /* @__PURE__ */ new Set([
	"3fr",
	"arw",
	"cr2",
	"cr3",
	"crw",
	"dcr",
	"dng",
	"erf",
	"iiq",
	"kdc",
	"mef",
	"mos",
	"mrw",
	"nef",
	"nrw",
	"orf",
	"pef",
	"raf",
	"raw",
	"rw2",
	"rwl",
	"sr2",
	"srf",
	"srw",
	"x3f"
]), P = 4e3, F = 16, I = 4;
function L(e) {
	let t = e.lastIndexOf(".");
	return t < 0 ? {
		base: e,
		extension: ""
	} : {
		base: e.slice(0, t),
		extension: e.slice(t + 1).toLowerCase()
	};
}
function R(e) {
	if (e.copyOf) return null;
	let t = A(e.exif);
	if (t === null) return null;
	let { base: n, extension: r } = L(e.filename);
	return {
		id: e.id,
		camera: j(e.exif),
		timeMs: t,
		stem: `${e.folder}/${n}`.toLowerCase(),
		raw: N.has(r)
	};
}
async function z(e, t, n, r, i) {
	let a = 0, o = 0;
	return await Promise.all(Array.from({ length: Math.min(t, e.length) }, async () => {
		for (; a < e.length;) {
			if (r.cancelled()) return;
			let t = e[a++];
			await i(t), ++o >= n && (o = 0, await r.yieldToUi());
		}
	})), !r.cancelled();
}
async function B(e, t) {
	let n = /* @__PURE__ */ new Map(), r = [];
	for (let t = 0; t < e.photos.length; t++) {
		if (t > 0 && t % P === 0) {
			if (e.cancelled()) return null;
			await e.yieldToUi();
		}
		let i = e.photos[t];
		n.set(i.id, i);
		let a = R(i);
		a && r.push(a);
	}
	if (e.cancelled()) return null;
	let i = D(E(r), {
		maxGapMs: t.maxGapMs,
		minFrames: t.minFrames
	}), a = i.flat(), o = /* @__PURE__ */ new Map(), s = 0;
	if (e.onProgress(0, a.length), !await z(a, I, F, e, async (t) => {
		let r = n.get(t.id);
		o.set(t.id, r ? await e.analyze(r) : null), e.onProgress(++s, a.length);
	})) return null;
	let c = (e, t) => {
		let n = o.get(e.id), r = o.get(t.id);
		return n && r ? v(n.signature, r.signature) : null;
	};
	return ne(i.flatMap((e) => te(e, c, t.maxSceneDistance)), {
		minFrames: t.minFrames,
		maxFrames: t.maxFrames
	}).map((e) => V(e, n, o));
}
function V(e, t, n) {
	let r = e.map((e) => {
		let r = t.get(e.id), i = n.get(e.id);
		return {
			id: e.id,
			sharpness: i ? i.sharpness : NaN,
			clipHigh: i?.clipHigh ?? 0,
			clipLow: i?.clipLow ?? 0,
			rating: r?.rating ?? 0,
			flag: r?.flag ?? "none"
		};
	}), i = O(r);
	return {
		id: e[0].id,
		frames: e.map((e) => ({
			id: e.id,
			ids: e.ids,
			timeMs: e.timeMs,
			score: i.get(e.id) ?? 0
		})),
		keeperId: oe(r),
		startMs: e[0].timeMs,
		endMs: e[e.length - 1].timeMs
	};
}
//#endregion
//#region src/settings.ts
var H = {
	off: 64,
	relaxed: 28,
	normal: 20,
	strict: 14
}, U = [
	{
		key: "maxGapSeconds",
		label: "Longest gap between frames (seconds)",
		type: "number",
		default: 1,
		min: .1,
		max: 10,
		step: .1,
		hint: "A frame joins the burst when it was taken within this long of the frame before it."
	},
	{
		key: "minFrames",
		label: "Fewest frames in a burst",
		type: "number",
		default: 3,
		min: 2,
		max: 50,
		step: 1
	},
	{
		key: "maxFrames",
		label: "Most frames in a burst",
		type: "number",
		default: 120,
		min: 2,
		max: 1e3,
		step: 1,
		hint: "A longer run is left alone: it is more likely a time-lapse than a burst."
	},
	{
		key: "sceneGuard",
		label: "Split when the scene changes",
		type: "select",
		default: "normal",
		options: [
			{
				value: "off",
				label: "Never"
			},
			{
				value: "relaxed",
				label: "Relaxed: only a very different scene"
			},
			{
				value: "normal",
				label: "Normal"
			},
			{
				value: "strict",
				label: "Strict: any clear change"
			}
		]
	}
];
function W(e, t) {
	return Number.isFinite(e) ? e : t;
}
function G(e) {
	let t = W(e("maxGapSeconds", 1), 1), n = Math.max(2, Math.round(W(e("minFrames", 3), 3))), r = Math.max(n, Math.round(W(e("maxFrames", 120), 120)));
	return {
		maxGapMs: Math.max(1, Math.round(t * 1e3)),
		minFrames: n,
		maxFrames: r,
		maxSceneDistance: H[e("sceneGuard", "normal")] ?? H.normal
	};
}
//#endregion
//#region src/session.ts
var K = "burst-detection", se = `${K}.only-bursts`, q = `${K}.sort`;
function ce(t) {
	let a = t.stores.useCatalogStore, o = t.stores.create()(() => ({
		busy: !1,
		progress: null,
		status: "",
		scannedAt: null,
		bursts: [],
		choices: {},
		index: /* @__PURE__ */ new Map(),
		onlyBursts: !1,
		canUndo: !1,
		stale: !1
	})), s = !1, c = !1, l = 0, u = 0, d = null, f = () => {
		let e = a.getState().photos;
		return d?.source !== e && (d = {
			source: e,
			map: new Map(e.map((e) => [e.id, e]))
		}), d.map;
	}, p = S({
		readPreview: (e) => t.catalog.readPreview(e),
		decode: ee
	}), h = m({
		flagOf: (e) => f().get(e)?.flag ?? "none",
		applyFlag: (e, t) => a.getState().applyFlag(e, t),
		select: (e) => a.getState().selectAll(e),
		setStack: (e, n) => t.catalog.setStack(e, { cover: n })
	}), g = () => o.setState({ canUndo: h.canUndo() });
	function _() {
		let { bursts: e, index: n, onlyBursts: a } = o.getState();
		t.registerGridFilter({
			id: se,
			test: a ? (e) => n.has(e.id) : () => !0,
			reads: a ? ["id"] : []
		});
		let s = i(r(e), (e) => A(e.exif) ?? M(e.dateCreated));
		t.registerLibrarySort({
			id: q,
			label: "Burst",
			compare: s,
			reads: ["exif", "dateCreated"]
		});
	}
	let v = (e) => {
		let t = o.getState().index.get(e)?.burstId;
		return t === void 0 ? void 0 : o.getState().bursts.find((e) => e.id === t);
	}, y = (t) => e(t, o.getState().choices);
	async function b() {
		if (!s) {
			s = !0, c = !1, l++, o.setState({
				busy: !0,
				progress: {
					done: 0,
					total: 0
				},
				status: "Reading capture times…"
			});
			try {
				let e = a.getState().photos;
				u = e.length;
				let r = await B({
					photos: e,
					analyze: (e) => p(e),
					yieldToUi: () => new Promise((e) => setTimeout(e, 0)),
					onProgress: (e, t) => o.setState({
						progress: {
							done: e,
							total: t
						},
						status: "Measuring frames…"
					}),
					cancelled: () => c
				}, G((e, n) => t.settings.get(e, n)));
				if (r === null) {
					o.setState({ status: "Stopped." });
					return;
				}
				let i = {}, s = r.reduce((e, t) => e + t.frames.length, 0);
				o.setState({
					bursts: r,
					choices: i,
					index: n(r, i),
					scannedAt: Date.now(),
					stale: !1,
					status: r.length === 0 ? "No bursts found." : `${r.length} ${r.length === 1 ? "burst" : "bursts"}, ${s} frames.`
				}), _();
			} catch (e) {
				o.setState({ status: `The scan failed: ${e instanceof Error ? e.message : String(e)}` });
			} finally {
				s = !1, o.setState({
					busy: !1,
					progress: null
				});
			}
		}
	}
	async function x() {
		let n = l, r = o.getState().bursts.reduce((e, t) => e + t.frames.length - 1, 0);
		if (!await t.ui.confirmDialog({
			title: "Keep the best frame of every burst?",
			message: `The kept frames are flagged pick and the other ${r} frames reject. Nothing is deleted, and Undo flags puts every flag back.`,
			confirmLabel: "Flag them"
		}) || s || l !== n) return;
		let { bursts: i, choices: a } = o.getState(), c = f(), u = i.filter((e) => e.frames.every((e) => e.ids.every((e) => c.has(e))));
		await h.keepAll(u.map((t) => ({
			burst: t,
			keeperId: e(t, a)
		}))), g();
	}
	let C = a.subscribe((e) => {
		let { scannedAt: t, stale: n } = o.getState();
		t !== null && !n && e.photos.length !== u && o.setState({ stale: !0 });
	});
	return _(), {
		store: o,
		scan: b,
		stop() {
			c = !0;
		},
		setOnlyBursts(e) {
			o.setState({ onlyBursts: e }), _();
		},
		sortByBurst: () => t.stores.useUIStore.getState().setSort(q, "asc"),
		choose(e, t) {
			let r = {
				...o.getState().choices,
				[e.id]: t
			};
			o.setState({
				choices: r,
				index: n(o.getState().bursts, r)
			});
		},
		async keep(e) {
			await h.keep(e, y(e)), g();
		},
		keepAll: x,
		async undo() {
			await h.undo(), g();
		},
		stack: (e) => h.stack(e, y(e)),
		select: (e) => h.select(e),
		burstOf: v,
		keeperOf: y,
		openInDevelop(e) {
			a.getState().select(e), t.navigation.goTo("develop");
		},
		dispose() {
			c = !0, C(), p.clear();
		}
	};
}
//#endregion
//#region src/index.tsx
var J = `${K}.panel`, Y = `${K}.badge`, X = `${K}.scan`, Z = {
	select: `${K}.menu-select`,
	keep: `${K}.menu-keep`,
	stack: `${K}.menu-stack`
}, Q = null;
function le(e) {
	s(e);
	let t = ce(e);
	Q = t;
	function n({ photo: n }) {
		let r = t.store((e) => e.index.get(n.id));
		if (!r) return null;
		let { ThumbnailBadge: i } = e.components, o = r.keeper ? `Frame ${r.position} of a ${r.count}-frame burst: the frame to keep` : `Frame ${r.position} of a ${r.count}-frame burst`;
		return /* @__PURE__ */ a.createElement(i, { title: o }, r.keeper ? `★ ${r.position}/${r.count}` : `${r.position}/${r.count}`);
	}
	let r = (e) => e.length > 0 && t.burstOf(e[0]) !== void 0, i = (e, n) => {
		let r = t.burstOf(e[0]), i = r?.frames.find((t) => t.ids.includes(e[0]));
		r && i && n(r, i.id);
	};
	e.registerPanel({
		id: J,
		title: "Bursts",
		component: () => /* @__PURE__ */ a.createElement(p, { session: t }),
		defaultDock: {
			module: "library",
			direction: "right",
			order: 4,
			width: 300,
			height: 420
		}
	}), e.registerThumbnailBadge({
		id: Y,
		component: n,
		order: 120
	}), e.registerGridMenuItem({
		id: Z.select,
		label: "Select burst",
		order: 210,
		enabled: r,
		onClick: (e) => i(e, (e) => t.select(e))
	}), e.registerGridMenuItem({
		id: Z.keep,
		label: "Keep this frame, reject the rest of its burst",
		order: 211,
		enabled: r,
		onClick: (e) => i(e, (e, n) => {
			t.choose(e, n), t.keep(e);
		})
	}), e.registerGridMenuItem({
		id: Z.stack,
		label: "Stack burst behind its best frame",
		order: 212,
		enabled: r,
		onClick: (e) => i(e, (e) => void t.stack(e))
	}), e.registerKeybinding({
		id: X,
		label: "Find bursts",
		category: "Library",
		defaultCombo: "Ctrl+Alt+B",
		handler: () => void t.scan()
	}), e.registerSettings({
		title: "Burst Detection",
		keywords: [
			"burst",
			"continuous",
			"sequence",
			"culling"
		],
		fields: U
	});
}
function $() {
	Q?.dispose(), Q = null;
}
//#endregion
export { Y as BADGE_ID, X as KEYBINDING_ID, Z as MENU_IDS, J as PANEL_ID, le as activate, $ as deactivate };

//# sourceMappingURL=index.js.map