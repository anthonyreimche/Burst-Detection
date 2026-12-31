function e(e) {
	let t = Math.max(0, ...e.map((e) => Number.isFinite(e.sharpness) ? e.sharpness : 0)), n = /* @__PURE__ */ new Map();
	for (let r of e) {
		if (!Number.isFinite(r.sharpness)) {
			n.set(r.id, 0);
			continue;
		}
		let e = t > 0 ? r.sharpness / t : 1, i = Math.min(.9, 4 * r.clipHigh + 2 * r.clipLow);
		n.set(r.id, e * (1 - i));
	}
	return n;
}
function t(e) {
	let t = e.filter((e) => e.flag !== "reject"), n = t.length > 0 ? t : e, r = n.filter((e) => e.flag === "pick"), i = Math.max(0, ...n.map((e) => e.rating)), a = r.length > 0 ? "pick" : i > 0 ? "rating" : "score", o = a === "pick" ? r : a === "rating" ? n.filter((e) => e.rating === i) : n, s = o[0];
	for (let e of o) e.score > s.score && (s = e);
	return {
		id: s.id,
		reason: a
	};
}
function n(e) {
	return t(e).id;
}
function r(t) {
	let r = e(t);
	return n(t.map((e) => ({
		id: e.id,
		score: r.get(e.id) ?? 0,
		rating: e.rating,
		flag: e.flag
	})));
}
//#endregion
//#region src/model.ts
function i(e, t) {
	let n = t[e.id];
	return n !== void 0 && e.frames.some((e) => e.id === n) ? n : e.keeperId;
}
function a(e, t) {
	let n = e.map(t).filter((e) => e !== void 0);
	if (n.length === 0) return;
	let r = n.some((e) => e.flag === "pick") ? "pick" : n.some((e) => e.flag === "reject") ? "reject" : "none";
	return {
		rating: Math.max(...n.map((e) => e.rating)),
		flag: r
	};
}
function o(e, n) {
	return t(e.frames.map((e) => {
		let t = a(e.ids, n);
		return {
			id: e.id,
			score: e.score,
			rating: t?.rating ?? 0,
			flag: t?.flag ?? "none"
		};
	}));
}
function s(e, t) {
	return o(e, t).id;
}
function c(e, t) {
	let n = !1, r = e.map((e) => {
		let r = s(e, t);
		return r === e.keeperId ? e : (n = !0, {
			...e,
			keeperId: r
		});
	});
	return n ? r : e;
}
function l(e, t, n) {
	let r = new Set(e.flatMap((e) => {
		let n = t[e.id];
		return n !== void 0 && i(e, t) === n ? [n] : [];
	})), a = {};
	for (let e of n) {
		let t = e.frames.filter((e) => r.has(e.id));
		t.length === 1 && (a[e.id] = t[0].id);
	}
	return a;
}
function u(e) {
	return e.frames.flatMap((e) => e.ids);
}
function d(e, t) {
	let n = /* @__PURE__ */ new Map();
	for (let r of e) {
		let e = i(r, t);
		r.frames.forEach((t, i) => {
			for (let a of t.ids) n.set(a, {
				burstId: r.id,
				position: i + 1,
				count: r.frames.length,
				keeper: t.id === e
			});
		});
	}
	return n;
}
function f(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e) n.frames.forEach((e, r) => {
		for (let i of e.ids) t.set(i, {
			startMs: n.startMs,
			position: r + 1
		});
	});
	return t;
}
function p(e, t) {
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
var m, h;
function g(e) {
	h = e, m = e.react;
}
function _(e) {
	return new Date(e).toISOString().slice(0, 19).replace("T", " ");
}
function v(e) {
	return `${((e.endMs - e.startMs) / 1e3).toFixed(1)}\u00a0s`;
}
var y = {
	pick: "Suggested keeper: the frame you flagged pick",
	rating: "Suggested keeper: your highest rated frame",
	score: "Suggested keeper: the sharpest, best exposed frame"
};
function b({ session: e, burst: t, frameId: n, photo: r, isKeeper: i, reason: a }) {
	let { Thumbnail: o } = h.components, s = h.i18n.useT(), c = i ? `${r.filename}\n${s(a ? y[a] : "Your choice of keeper")}` : `${r.filename}\n${s("Click to keep this frame instead")}`, l = m.useRef(void 0);
	return /* @__PURE__ */ m.createElement("div", { title: c }, /* @__PURE__ */ m.createElement(o, {
		photo: r,
		size: 64,
		selected: i,
		active: i,
		onClick: (r, i) => {
			i.detail >= 2 ? e.choose(t, l.current) : (l.current = e.choiceOf(t), e.choose(t, n));
		},
		onDoubleClick: (t) => e.openInDevelop(t)
	}));
}
function x({ session: e, burst: t, photos: n }) {
	let { Card: r, Badge: a, Button: s, Row: c, Stack: l, Text: u } = h.ui, d = h.i18n.useT(), f = e.store((e) => i(t, e.choices)), p = e.store((e) => e.choices[t.id] === f) ? null : o(t, (e) => n.get(e)).reason;
	return /* @__PURE__ */ m.createElement(r, null, /* @__PURE__ */ m.createElement(l, { gap: 6 }, /* @__PURE__ */ m.createElement(c, {
		gap: 6,
		align: "center"
	}, /* @__PURE__ */ m.createElement(a, null, d("{count} frames", { count: t.frames.length })), /* @__PURE__ */ m.createElement(u, {
		tone: "secondary",
		truncate: !0,
		title: d("{time}, over {span}", {
			time: _(t.startMs),
			span: v(t)
		})
	}, _(t.startMs).slice(5), " · ", v(t))), /* @__PURE__ */ m.createElement(c, {
		wrap: !0,
		gap: 5
	}, /* @__PURE__ */ m.createElement(s, {
		size: "sm",
		variant: "ghost",
		title: d("Select every frame of this burst in the grid"),
		onClick: () => e.select(t)
	}, d("Select")), /* @__PURE__ */ m.createElement(s, {
		size: "sm",
		variant: "ghost",
		title: d("Flag the kept frame as a pick and the others as rejects. Nothing is deleted."),
		onClick: () => void e.keep(t)
	}, d("Keep best")), /* @__PURE__ */ m.createElement(s, {
		size: "sm",
		variant: "ghost",
		title: d("Show the burst as one stack in the grid, covered by the kept frame"),
		onClick: () => void e.stack(t)
	}, d("Stack"))), /* @__PURE__ */ m.createElement("div", {
		role: "listbox",
		"aria-label": d("Frames of this burst")
	}, /* @__PURE__ */ m.createElement(c, {
		wrap: !0,
		gap: 5
	}, t.frames.map((r) => {
		let i = n.get(r.id);
		return i ? /* @__PURE__ */ m.createElement(b, {
			key: r.id,
			session: e,
			burst: t,
			frameId: r.id,
			photo: i,
			isKeeper: r.id === f,
			reason: p
		}) : null;
	})))));
}
function S({ session: e }) {
	let { Button: t, ProgressBar: n, Text: r } = h.ui, i = h.i18n.useT(), a = e.store((e) => e.busy), o = e.store((e) => e.progress), s = e.store((e) => e.status), c = e.store((e) => e.scannedAt), l = e.store((e) => e.stale);
	return /* @__PURE__ */ m.createElement(m.Fragment, null, /* @__PURE__ */ m.createElement(t, {
		variant: "primary",
		full: !0,
		disabled: a,
		title: i("Group frames shot in quick succession, from the capture times already in your Library"),
		onClick: () => void e.scan()
	}, a ? o && o.total > 0 ? i("Measuring {done}/{total}…", {
		done: o.done,
		total: o.total
	}) : i("Reading capture times…") : i(c ? "Find bursts again" : "Find bursts")), a ? /* @__PURE__ */ m.createElement(t, {
		size: "sm",
		title: i("Stop the scan and keep nothing from it"),
		onClick: () => e.stop()
	}, i("Stop")) : null, a ? /* @__PURE__ */ m.createElement(n, {
		value: o && o.total > 0 ? o.done / o.total : 0,
		indeterminate: !o || o.total === 0,
		label: i("Finding bursts")
	}) : null, s ? /* @__PURE__ */ m.createElement(r, {
		tone: "secondary",
		role: "status",
		selectable: !0
	}, i(s.key, s.values)) : null, l && !a ? /* @__PURE__ */ m.createElement(r, {
		tone: "secondary",
		selectable: !0
	}, i("The Library has changed since this scan.")) : null);
}
function C({ session: e }) {
	let { Button: t, Row: n, Stack: r } = h.ui, i = h.i18n.useT(), a = e.store((e) => e.bursts), o = e.store((e) => e.onlyBursts), s = e.store((e) => e.canUndo), c = h.stores.useCatalogStore((e) => e.photos), l = m.useMemo(() => new Map(c.map((e) => [e.id, e])), [c]), [u, d] = m.useState(40), f = m.useMemo(() => a.filter((e) => e.frames.every((e) => l.has(e.id))), [a, l]), p = m.useMemo(() => f.slice(0, u).map((t) => /* @__PURE__ */ m.createElement(x, {
		key: t.id,
		session: e,
		burst: t,
		photos: l
	})), [
		f,
		u,
		l,
		e
	]);
	return /* @__PURE__ */ m.createElement(r, {
		gap: 8,
		style: { padding: 12 }
	}, /* @__PURE__ */ m.createElement(S, { session: e }), f.length > 0 || o ? /* @__PURE__ */ m.createElement(n, {
		wrap: !0,
		gap: 5
	}, /* @__PURE__ */ m.createElement(t, {
		size: "sm",
		active: o,
		"aria-pressed": o,
		title: i("Hide every photo that is not in a burst"),
		onClick: () => e.setOnlyBursts(!o)
	}, i("Only bursts")), /* @__PURE__ */ m.createElement(t, {
		size: "sm",
		title: i("Sort the grid by time with each burst's frames together"),
		onClick: () => e.sortByBurst()
	}, i("Sort by burst")), /* @__PURE__ */ m.createElement(t, {
		size: "sm",
		title: i("Flag the kept frame of every burst as a pick and the rest as rejects. Nothing is deleted."),
		onClick: () => void e.keepAll()
	}, i("Keep best of all")), /* @__PURE__ */ m.createElement(t, {
		size: "sm",
		disabled: !s,
		title: i("Put back the flags these buttons changed"),
		onClick: () => void e.undo()
	}, i("Undo flags"))) : null, p, f.length > u ? /* @__PURE__ */ m.createElement(t, {
		size: "sm",
		onClick: () => d(u + 40)
	}, i("Show more ({count} left)", { count: f.length - u })) : null);
}
//#endregion
//#region src/actions.ts
function ee(e) {
	let t = null, n = {
		async keepAll(n) {
			let r = [], i = [];
			for (let { burst: e, keeperId: t } of n) if (e.frames.some((e) => e.id === t)) for (let n of e.frames) (n.id === t ? r : i).push(...n.ids);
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
			t = a, r.length > 0 && await e.applyFlag(r, "pick"), i.length > 0 && await e.applyFlag(i, "reject");
		},
		keep: (e, t) => n.keepAll([{
			burst: e,
			keeperId: t
		}]),
		async undo() {
			if (!t) return;
			let n = /* @__PURE__ */ new Map();
			for (let [r, { before: i, applied: a }] of t) e.flagOf(r) === a && n.set(i, [...n.get(i) ?? [], r]);
			for (let [t, r] of n) await e.applyFlag(r, t);
			t = null;
		},
		canUndo: () => t !== null,
		stack: (t, n) => e.setStack(u(t), n),
		select: (t) => e.select(u(t))
	};
	return n;
}
//#endregion
//#region src/sharpness.ts
var w = 250, T = 5, E = 9, D = 8;
function O(e, t, n) {
	return Math.round(.2126 * e + .7152 * t + .0722 * n);
}
function k(e, t, n) {
	let r = Math.min(1, n / Math.max(e, t));
	return {
		width: Math.max(1, Math.round(e * r)),
		height: Math.max(1, Math.round(t * r))
	};
}
function A(e, t) {
	let n = (e ^ t) >>> 0, r = 0;
	for (; n;) n &= n - 1, r++;
	return r;
}
function j(e, t) {
	return A(e[0], t[0]) + A(e[1], t[1]);
}
function M(e, t, n) {
	if (t < 3 || n < 3) return 0;
	let r = 0, i = 0, a = 0;
	for (let o = 1; o < n - 1; o++) for (let n = 1; n < t - 1; n++) {
		let s = o * t + n, c = 4 * e[s] - e[s - 1] - e[s + 1] - e[s - t] - e[s + t];
		r += c, i += c * c, a++;
	}
	let o = r / a;
	return Math.max(0, i / a - o * o);
}
function N(e, t, n) {
	let r = /* @__PURE__ */ new Float64Array(72), i = new Float64Array(r.length);
	for (let a = 0; a < n; a++) {
		let o = Math.min(7, Math.floor(a * D / n));
		for (let n = 0; n < t; n++) {
			let s = Math.min(8, Math.floor(n * E / t)), c = o * E + s;
			r[c] += e[a * t + n], i[c]++;
		}
	}
	let a = [0, 0];
	for (let e = 0; e < D; e++) for (let t = 0; t < 8; t++) {
		let n = e * E + t, o = r[n] / (i[n] || 1) < r[n + 1] / (i[n + 1] || 1), s = e * 8 + t;
		o && (a[+(s >= 32)] |= 1 << s % 32);
	}
	return [a[0] >>> 0, a[1] >>> 0];
}
function te(e, t, n) {
	let r = 0, i = 0;
	for (let t = 0; t < e.length; t++) e[t] >= w ? r++ : e[t] <= T && i++;
	return {
		sharpness: M(e, t, n),
		clipHigh: r / e.length,
		clipLow: i / e.length,
		signature: N(e, t, n)
	};
}
//#endregion
//#region src/analyze.ts
async function ne(e) {
	let t = await createImageBitmap(e);
	try {
		let { width: e, height: n } = k(t.width, t.height, 256), r = new OffscreenCanvas(e, n).getContext("2d", { willReadFrequently: !0 });
		if (!r) throw Error("No 2D canvas to measure on.");
		r.drawImage(t, 0, 0, e, n);
		let { data: i } = r.getImageData(0, 0, e, n), a = new Uint8Array(e * n);
		for (let e = 0; e < a.length; e++) a[e] = O(i[e * 4], i[e * 4 + 1], i[e * 4 + 2]);
		return {
			gray: a,
			width: e,
			height: n
		};
	} finally {
		t.close();
	}
}
function re({ readPreview: e, decode: t, contentsOf: n }) {
	let r = /* @__PURE__ */ new Map();
	return Object.assign(async (i) => {
		let a = n(i), o = r.get(i.id);
		if (o && o.contents === a) return o.analysis;
		let s = await e(i.id);
		if (!s) return null;
		try {
			let { gray: e, width: n, height: o } = await t(s), c = te(e, n, o);
			return r.set(i.id, {
				contents: a,
				analysis: c
			}), c;
		} catch {
			return null;
		}
	}, { clear: () => r.clear() });
}
//#endregion
//#region src/contents.ts
function ie(e) {
	let t = h.catalog.contentsRevision?.(e);
	return t !== void 0 && e.fileModified === void 0 ? `${t} unread` : t;
}
//#endregion
//#region src/burst.ts
var ae = 2e3, oe = new Intl.Collator("en", { numeric: !0 });
function P(e, t) {
	return e.timeMs - t.timeMs || oe.compare(e.name, t.name) || (e.id < t.id ? -1 : +(e.id > t.id));
}
function se(e, t) {
	return e.camera < t.camera ? -1 : e.camera > t.camera ? 1 : P(e, t);
}
function ce(e) {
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
		for (let n of e) t.length > 0 && n.timeMs - t[0].timeMs > ae && r(), t.push(n);
		r();
	}
	return n.sort(se);
}
function F(e, { maxGapMs: t, minFrames: n }) {
	let r = [], i = [];
	for (let n of e) {
		let e = i[i.length - 1];
		e && (e.camera !== n.camera || n.timeMs - e.timeMs > t) && (r.push(i), i = []), i.push(n);
	}
	return i.length > 0 && r.push(i), r.filter((e) => e.length >= n).sort((e, t) => P(e[0], t[0]));
}
function I(e, t, n) {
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
function L(e, { minFrames: t, maxFrames: n }) {
	return e.filter((e) => e.length >= t && e.length <= n);
}
//#endregion
//#region src/time.ts
function R(e) {
	let t = [
		e.cameraMake,
		e.cameraModel,
		e.bodySerial
	].map((e) => (e ?? "").trim().toLowerCase());
	return t.every((e) => e === "") ? "" : t.join("|");
}
function z(e) {
	return e - new Date(e).getTimezoneOffset() * 6e4;
}
//#endregion
//#region src/engine.ts
var B = 4e3, V = 16, H = 4;
function U(e) {
	let t = e.lastIndexOf(".");
	return t < 0 ? e : e.slice(0, t);
}
function W(e, t) {
	if (e.copyOf) return null;
	let n = t.captureTime(e.exif);
	return n === null ? null : {
		id: e.id,
		camera: R(e.exif),
		timeMs: n,
		stem: `${e.folder}/${U(e.filename)}`.toLowerCase(),
		raw: t.isRaw(e.filename)
	};
}
async function le(e, t, n, r, i) {
	let a = 0, o = 0;
	return await Promise.all(Array.from({ length: Math.min(t, e.length) }, async () => {
		for (; a < e.length;) {
			if (r.cancelled()) return;
			let t = e[a++];
			await i(t), ++o >= n && (o = 0, await r.yieldToUi());
		}
	})), !r.cancelled();
}
async function ue(e, t) {
	let n = /* @__PURE__ */ new Map(), r = [];
	for (let t = 0; t < e.photos.length; t++) {
		if (t > 0 && t % B === 0) {
			if (e.cancelled()) return null;
			await e.yieldToUi();
		}
		let i = e.photos[t];
		n.set(i.id, i);
		let a = W(i, e);
		a && r.push(a);
	}
	if (e.cancelled()) return null;
	let i = F(ce(r), {
		maxGapMs: t.maxGapMs,
		minFrames: t.minFrames
	}), a = i.flat(), o = /* @__PURE__ */ new Map(), s = 0;
	if (e.onProgress(0, a.length), !await le(a, H, V, e, async (t) => {
		let r = n.get(t.id);
		o.set(t.id, r ? await e.analyze(r) : null), e.onProgress(++s, a.length);
	})) return null;
	let c = (e, t) => {
		let n = o.get(e.id), r = o.get(t.id);
		return n && r ? j(n.signature, r.signature) : null;
	};
	return L(i.flatMap((e) => I(e, c, t.maxSceneDistance)), {
		minFrames: t.minFrames,
		maxFrames: t.maxFrames
	}).map((e) => de(e, n, o));
}
function de(t, n, i) {
	let o = t.map((e) => {
		let t = a(e.ids, (e) => n.get(e)), r = i.get(e.id);
		return {
			id: e.id,
			sharpness: r ? r.sharpness : NaN,
			clipHigh: r?.clipHigh ?? 0,
			clipLow: r?.clipLow ?? 0,
			rating: t?.rating ?? 0,
			flag: t?.flag ?? "none"
		};
	}), s = e(o);
	return {
		id: t[0].id,
		frames: t.map((e) => ({
			id: e.id,
			ids: e.ids,
			timeMs: e.timeMs,
			score: s.get(e.id) ?? 0
		})),
		keeperId: r(o),
		startMs: t[0].timeMs,
		endMs: t[t.length - 1].timeMs
	};
}
//#endregion
//#region src/settings.ts
var G = {
	off: 64,
	relaxed: 28,
	normal: 20,
	strict: 14
}, fe = [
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
function K(e, t) {
	return Number.isFinite(e) ? e : t;
}
function pe(e) {
	let t = K(e("maxGapSeconds", 1), 1), n = Math.max(2, Math.round(K(e("minFrames", 3), 3))), r = Math.max(n, Math.round(K(e("maxFrames", 120), 120)));
	return {
		maxGapMs: Math.max(1, Math.round(t * 1e3)),
		minFrames: n,
		maxFrames: r,
		maxSceneDistance: G[e("sceneGuard", "normal")] ?? G.normal
	};
}
//#endregion
//#region src/session.ts
var q = "burst-detection", me = `${q}.only-bursts`, J = `${q}.sort`;
function he(e) {
	let t = e.stores.useCatalogStore, n = e.stores.create()(() => ({
		busy: !1,
		progress: null,
		status: null,
		scannedAt: null,
		bursts: [],
		choices: {},
		index: /* @__PURE__ */ new Map(),
		onlyBursts: !1,
		canUndo: !1,
		stale: !1
	})), r = !1, a = !1, o = 0, s = 0, m = (e) => e.reduce((e, t) => t.copyOf ? e : e + 1, 0), h = null, g = () => {
		let e = t.getState().photos;
		return h?.source !== e && (h = {
			source: e,
			map: new Map(e.map((e) => [e.id, e]))
		}), h.map;
	}, _ = (e) => g().get(e), v = re({
		readPreview: (t) => e.catalog.readPreview(t),
		decode: ne,
		contentsOf: ({ id: e }) => {
			let t = g().get(e);
			return t && ie(t);
		}
	}), y = ee({
		flagOf: (e) => g().get(e)?.flag ?? "none",
		applyFlag: (e, n) => t.getState().applyFlag(e, n),
		select: (e) => t.getState().selectAll(e),
		setStack: (t, n) => e.catalog.setStack(t, { cover: n })
	}), b = () => n.setState({ canUndo: y.canUndo() });
	function x() {
		let { bursts: t, index: r, onlyBursts: i } = n.getState();
		e.registerGridFilter({
			id: me,
			test: i ? (e) => r.has(e.id) : () => !0,
			reads: i ? ["id"] : []
		});
		let a = p(f(t), (t) => e.library.captureTimeMs(t.exif) ?? z(t.dateCreated));
		e.registerLibrarySort({
			id: J,
			label: "Burst",
			compare: a,
			reads: ["exif", "dateCreated"]
		});
	}
	let S = (e) => {
		let t = n.getState().index.get(e)?.burstId;
		return t === void 0 ? void 0 : n.getState().bursts.find((e) => e.id === t);
	}, C = (e) => {
		let { bursts: t, choices: r } = n.getState();
		return i(t.find((t) => t.id === e.id) ?? e, r);
	};
	async function w() {
		if (!r) {
			r = !0, a = !1, o++, n.setState({
				busy: !0,
				progress: {
					done: 0,
					total: 0
				},
				status: { key: "Reading capture times…" }
			});
			try {
				let r = t.getState().photos;
				s = m(r);
				let i = await ue({
					photos: r,
					isRaw: (t) => e.library.isRawName(t),
					captureTime: (t) => e.library.captureTimeMs(t),
					analyze: (e) => v(e),
					yieldToUi: () => new Promise((e) => setTimeout(e, 0)),
					onProgress: (e, t) => n.setState({
						progress: {
							done: e,
							total: t
						},
						status: { key: "Measuring frames…" }
					}),
					cancelled: () => a
				}, pe((t, n) => e.settings.get(t, n)));
				if (i === null) {
					n.setState({ status: { key: "Stopped." } });
					return;
				}
				let o = c(i, _), u = n.getState(), f = l(u.bursts, u.choices, o), p = o.reduce((e, t) => e + t.frames.length, 0);
				n.setState({
					bursts: o,
					choices: f,
					index: d(o, f),
					scannedAt: Date.now(),
					stale: !1,
					status: o.length === 0 ? { key: "No bursts found." } : {
						key: "{count} bursts, {frames} frames.",
						values: {
							count: o.length,
							frames: p
						}
					}
				}), x();
			} catch (e) {
				n.setState({ status: {
					key: "The scan failed: {error}",
					values: { error: e instanceof Error ? e.message : String(e) }
				} });
			} finally {
				r = !1, n.setState({
					busy: !1,
					progress: null
				});
			}
		}
	}
	async function T() {
		let t = o, a = n.getState().bursts.reduce((e, t) => e + t.frames.length - 1, 0), { t: s } = e.i18n;
		if (!await e.ui.confirmDialog({
			title: s("Keep the best frame of every burst?"),
			message: s("The kept frames are flagged pick and the other {count} frames reject. Nothing is deleted, and Undo flags puts every flag back.", { count: a }),
			confirmLabel: s("Flag them")
		}) || r || o !== t) return;
		let { bursts: c, choices: l } = n.getState(), u = g(), d = c.filter((e) => e.frames.every((e) => e.ids.every((e) => u.has(e))));
		await y.keepAll(d.map((e) => ({
			burst: e,
			keeperId: i(e, l)
		}))), b();
	}
	let E = t.subscribe((e, t) => {
		if (e.photos === t.photos) return;
		let { scannedAt: r, stale: i, bursts: a, choices: o } = n.getState();
		r !== null && !i && m(e.photos) !== s && n.setState({ stale: !0 });
		let l = c(a, _);
		l !== a && n.setState({
			bursts: l,
			index: d(l, o)
		});
	}), D = Promise.resolve();
	async function O(r) {
		let i = n.getState().bursts.find((e) => e.id === r);
		if (!i) return;
		let a = C(i);
		if (g().get(a)?.stackId === void 0) return;
		let o = e.catalog.stackOf(a), s = new Set(u(i));
		if (!o || o.cover === a || !o.ids.every((e) => s.has(e))) return;
		let c = e.stores.useUIStore, l = c.getState().expandedStacks.has(o.stackId), d = t.getState().selectedIds, f = d.has(o.cover) && !d.has(a);
		await e.catalog.setStack(o.ids, { cover: a });
		let p = e.catalog.stackOf(a);
		(l || f) && p && p.stackId !== o.stackId && (c.getState().expandedStacks.has(o.stackId) && c.getState().toggleStack(o.stackId), c.getState().expandedStacks.has(p.stackId) || c.getState().toggleStack(p.stackId));
	}
	let k = /* @__PURE__ */ new Map(), A = (e, t = 0) => {
		clearTimeout(k.get(e)), k.delete(e), t > 0 ? k.set(e, setTimeout(() => A(e), t)) : D = D.then(() => O(e)).catch((e) => n.setState({ status: {
			key: "The stack's cover couldn't move: {error}",
			values: { error: e instanceof Error ? e.message : String(e) }
		} }));
	}, j = !1, M = n.subscribe((e, t) => {
		if (j || e.bursts === t.bursts && e.choices === t.choices) return;
		let n = new Map(t.bursts.flatMap((e) => e.frames.map((n) => [n.id, i(e, t.choices)])));
		for (let t of e.bursts) {
			let r = new Set(t.frames.flatMap((e) => n.get(e.id) ?? []));
			r.size > 0 && !r.has(i(t, e.choices)) && A(t.id);
		}
	});
	return x(), {
		store: n,
		scan: w,
		stop() {
			a = !0;
		},
		setOnlyBursts(e) {
			n.setState({ onlyBursts: e }), x();
		},
		sortByBurst: () => e.stores.useUIStore.getState().setSort(J, "asc"),
		choose(e, t) {
			let { bursts: r, choices: i } = n.getState(), a = (r.find((t) => t.id === e.id) ?? e).keeperId, { [e.id]: o, ...s } = i, c = t === void 0 || t === a ? s : {
				...s,
				[e.id]: t
			};
			j = !0;
			try {
				n.setState({
					choices: c,
					index: d(r, c)
				});
			} finally {
				j = !1;
			}
			A(e.id, 500);
		},
		choiceOf: (e) => n.getState().choices[e.id],
		async keep(e) {
			await y.keep(e, C(e)), b();
		},
		keepAll: T,
		async undo() {
			await y.undo(), b();
		},
		stack: (e) => y.stack(e, C(e)),
		select: (e) => y.select(e),
		burstOf: S,
		keeperOf: C,
		openInDevelop(n) {
			t.getState().select(n), e.navigation.goTo("develop");
		},
		dispose() {
			a = !0;
			for (let e of k.values()) clearTimeout(e);
			k.clear(), E(), M(), v.clear();
		}
	};
}
//#endregion
//#region src/index.tsx
var Y = `${q}.panel`, X = `${q}.badge`, Z = `${q}.scan`, Q = {
	select: `${q}.menu-select`,
	keep: `${q}.menu-keep`,
	stack: `${q}.menu-stack`
}, $ = null;
function ge(e) {
	g(e);
	let t = he(e);
	$ = t;
	function n({ photo: n }) {
		let r = t.store((e) => e.index.get(n.id)), i = e.i18n.useT();
		if (!r) return null;
		let { ThumbnailBadge: a } = e.components, o = {
			position: r.position,
			count: r.count
		}, s = r.keeper ? i("Frame {position} of a {count}-frame burst: the frame to keep", o) : i("Frame {position} of a {count}-frame burst", o);
		return /* @__PURE__ */ m.createElement(a, { title: s }, r.keeper ? `★ ${r.position}/${r.count}` : `${r.position}/${r.count}`);
	}
	let r = (e) => [...new Set(e.map((e) => t.burstOf(e)).filter((e) => e !== void 0))], i = (e) => r(e).length > 0, a = (e, t) => {
		let [n] = r(e);
		n && t(n);
	}, o = (e) => {
		let n = /* @__PURE__ */ new Set(), r;
		for (let i of e) {
			let e = t.burstOf(i), a = e?.frames.find((e) => e.ids.includes(i));
			if (!e || !a) return null;
			n.add(a.id), r = e;
		}
		let [i] = n;
		return r && n.size === 1 ? {
			burst: r,
			frameId: i
		} : null;
	};
	e.registerPanel({
		id: Y,
		title: "Burst Detection",
		component: () => /* @__PURE__ */ m.createElement(C, { session: t }),
		defaultDock: {
			module: "library",
			direction: "right",
			order: 4,
			width: 300,
			height: 420
		}
	}), e.registerThumbnailBadge({
		id: X,
		component: n,
		order: 120
	}), e.registerGridMenuItem({
		id: Q.select,
		label: "Select burst",
		order: 210,
		enabled: i,
		onClick: (e) => a(e, (e) => t.select(e))
	}), e.registerGridMenuItem({
		id: Q.keep,
		label: "Keep this frame, reject the rest of its burst",
		order: 211,
		enabled: (e) => o(e) !== null,
		onClick: (e) => {
			let n = o(e);
			n && (t.choose(n.burst, n.frameId), t.keep(n.burst));
		}
	}), e.registerGridMenuItem({
		id: Q.stack,
		label: "Stack burst behind its best frame",
		order: 212,
		enabled: i,
		onClick: (e) => a(e, (e) => void t.stack(e))
	}), e.registerKeybinding({
		id: Z,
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
		fields: fe
	});
}
function _e() {
	$?.dispose(), $ = null;
}
//#endregion
export { X as BADGE_ID, Z as KEYBINDING_ID, Q as MENU_IDS, Y as PANEL_ID, ge as activate, _e as deactivate };

//# sourceMappingURL=index.js.map