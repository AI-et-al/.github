// Just Sitting: a log of sits. Begin and End, the minutes sat today, the days in a row, the past days.
const STICK = 40;          // minutes of one sit: the ring is closed at this
const MAX = 3 * 3600000;   // a sit that runs longer than this was forgotten, and is dropped

// from start.js, as they are
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const streak = (markOf, today) => { if (markOf(today) === false) return 0; let n = 0; for (let day = markOf(today) ? today : today - 1; markOf(day) && n < 3660; day--) n++; return n; };
const share = (part, whole) => (!(whole > 0) || !(part > 0) ? 0 : part >= whole ? 100 : Math.min(Math.max(Math.round(part / whole * 100), 1), 99));
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const P = (light, dark) => ({ light, dark });
const GROUND = P("#A5DDFE", "#012A3E"), INK = P("#012333", "#E5F4FE"), GRAY = P("#012333BF", "#E5F4FEB8"), TINT = P("#024E6E", "#85D2FE");
const INK15 = P("#01233326", "#E5F4FE26"), INK25 = P("#01233340", "#E5F4FE40");
const { t, second, root } = system({ ground: GROUND, well: P("#7DCFFE", "#003A54"), ink: INK, gray: GRAY, accent: TINT, muted: P("#012333B8", "#E5F4FE9E") });

const sitting = ctx => ctx.state.start > 0 && ctx.now >= ctx.state.start && ctx.now - ctx.state.start < MAX;
const elapsed = ctx => (sitting(ctx) ? Math.floor((ctx.now - ctx.state.start) / 60000) : 0);
const today = ctx => dayOf(ctx.now, ctx.timeZone);
const minutesOn = (ctx, day) => (ctx.state.log[day] || 0) + (day === today(ctx) ? elapsed(ctx) : 0);
const row = ctx => streak(day => minutesOn(ctx, day) > 0 || undefined, today(ctx));
const strength = min => (min > 0 ? Math.max(0.35, Math.min(1, min / STICK)) : 0);

widget = {
  layout: 2,
  initialState: { start: 0, log: {} },
  refreshMinutes: 720,
  actions: {
    begin(ctx) { if (!sitting(ctx)) ctx.state.start = ctx.now; },
    end(ctx) {
      const s = ctx.state, min = elapsed(ctx), day = today(ctx);
      if (min > 0) { s.log[day] = (s.log[day] || 0) + min; for (const key of Object.keys(s.log)) if (+key < day - 400) delete s.log[key]; }
      s.start = 0;
    },
  },
  timeline(ctx) {
    const s = ctx.state, steps = sitting(ctx) ? [...Array.from({ length: STICK / 5 }, (_, i) => s.start + (i + 1) * 300000), s.start + MAX] : [];
    return [...steps.filter(at => at > ctx.now).map(at => ({ at, state: {} })), ...midnights(ctx.now)].sort((a, b) => a.at - b.at);
  },
  relevantNow(ctx) { return sitting(ctx); },
  render(ctx) {
    const f = ctx.family, s = ctx.state, on = sitting(ctx), day = today(ctx), sat = minutesOn(ctx, day), run = row(ctx), has = Object.keys(s.log).length > 0;
    const last7 = daysFrom(day - 6, 7), total = last7.reduce((sum, d) => sum + minutesOn(ctx, d), 0), top = Math.max(STICK, ...last7.map(d => minutesOn(ctx, d)));
    const card = { ...root, design: "rounded", spacing: 0, align: "leading" }, gap = Spacer({ minLength: 8 });
    const face = font => ({ font, weight: "bold", lineLimit: 1, minScale: 0.7, height: Math.round(font * 1.2), maxWidth: "infinity", frameAlign: "leading", accentable: true });
    const hero = font => VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" }, second(on ? "Sitting" : "Sat today"),
      on ? Text({ date: s.start, style: "timer", monospacedDigit: true, color: INK, ...face(font) }) : t(sat + " min", font, "bold", { ...face(font), contentTransition: "numericText" }));
    const runLine = (font, o = {}) => second(count(run, "day") + " in a row", font, { hidden: run === 0, ...o });
    // the ring closes over one sit of 40 minutes, and its middle is the button
    const ring = (d, o = {}) => {
      const lw = Math.round(d / 11), b = Math.min(132, d - 2 * (lw + Math.max(4, Math.round(d / 15)))), word = on ? "End" : "Begin", icon = on ? "stop" : "play";
      return ZStack({ width: d, height: d, ...o },
        Circle({ stroke: INK15, lineWidth: lw, width: d - lw, height: d - lw }),
        Circle({ stroke: TINT, trim: [0, Math.min(1, sat / STICK)], lineWidth: lw, lineCap: "round", rotation: -90, width: d - lw, height: d - lw, label: share(sat, STICK) + " percent of " + STICK + " minutes" }),
        Button({ action: on ? "end" : "begin" }, ZStack({ width: b, height: b }, Circle({ fill: INK }),
          d >= 100 ? VStack({ spacing: 2 }, Icon(icon, { font: 17, style: "fill", color: GROUND }), t(word, 15, "semibold", { color: GROUND }))
            : Icon(icon, { label: word, font: 17, style: "fill", color: GROUND }))));
    };
    // the last 7 days: a day with no sit is a dot on the base line, a bar grows out of it
    const column = h => d => { const min = minutesOn(ctx, d), now = d === day;
      return VStack({ spacing: 6, maxWidth: "infinity" },
        ZStack({ align: "bottom", width: 16, height: h, label: sayDay(d, ctx.locale, { weekday: "long" }) + ", " + min + " minutes" },
          Capsule({ fill: min > 0 ? TINT : now ? INK : INK25, width: 16, height: Math.max(16, Math.round(min / top * h)) })),
        t(sayDay(d, ctx.locale, { weekday: "narrow" }), 13, now ? "bold" : "regular", { color: now ? INK : GRAY })); };
    const week = h => VStack({ spacing: 12, maxWidth: "infinity" },
      HStack({ spacing: 8 }, t("Last 7 days", 17, "semibold", { maxWidth: "infinity", frameAlign: "leading" }), second(total + " min", 15, { hidden: total === 0 })),
      HStack({ spacing: 0, align: "bottom" }, last7.map(column(h))));
    const weekDots = w => Dots({ data: last7.map(d => strength(minutesOn(ctx, d))), columns: 7, gap: 0.3, color: TINT, today: 6, width: w, height: Math.ceil(w / 8.8), label: "Last 7 days" });
    // the past weeks, a column a week, Monday at the top
    const history = (weeks, w) => { const first = weekOf(day, 1)[0] - 7 * (weeks - 1);
      return VStack({ align: "leading", spacing: 12, maxWidth: "infinity" }, t("Last " + weeks + " weeks", 17, "semibold"),
        Dots({ data: daysFrom(first, weeks * 7).map(d => (d > day ? 0 : strength(minutesOn(ctx, d)))), rows: 7, gap: 0.3, color: TINT, today: day - first, width: w, height: Math.round(w / weeks * 7), label: "Sits of the last " + weeks + " weeks" })); };
    const words = VStack({ align: "leading", spacing: 6, ...FULL, frameAlign: "topLeading" }, hero(34), runLine(15));
    const head = HStack({ height: 150, spacing: 16 }, words, ring(150));
    const W = ctx.width - 40, H = ctx.height - 40;

    if (f === "small") return VStack(card, hero(28), gap,
      HStack({ align: "bottom", spacing: 8 },
        VStack({ align: "leading", spacing: 4, maxWidth: "infinity", frameAlign: "leading", hidden: run === 0 }, second("In a row", 13), t(count(run, "day"), 13, "semibold", { minScale: 0.8 })),
        ring(58)));
    if (f === "medium") return HStack({ ...card, align: "center", spacing: 16 },
      VStack({ align: "leading", spacing: 0, ...FULL }, hero(34), gap, VStack({ align: "leading", spacing: 6 }, runLine(13), weekDots(140))),
      ring(122));
    if (f === "extraWide") { const d = Math.min(300, H - 8), side = (W - 32) / 2;
      return HStack({ ...card, align: "center", spacing: 32 },
        VStack({ align: "leading", spacing: 0, width: side, maxHeight: "infinity" }, hero(34), runLine(15, { padding: { top: 6 } }), gap, week(has ? 28 : 96), has ? gap : null, has ? history(26, side) : null),
        HStack({ width: side }, ring(d))); }
    if (f === "extraLarge") return has
      ? VStack(card, head, gap, week(64), gap, history(16, W))
      : VStack(card, hero(34), gap, HStack({ maxWidth: "infinity" }, ring(226)), gap, week(64));
    return VStack(card, head, gap, week(64));
  },
  lockScreen: {
    circular: ctx => Gauge({ value: Math.min(minutesOn(ctx, today(ctx)), STICK), max: STICK, valueLabel: String(minutesOn(ctx, today(ctx))), label: "Min", style: "circularCapacity" }),
    rectangular: ctx => VStack({ align: "leading", spacing: 3, maxWidth: "infinity", frameAlign: "leading" },
      Text(sitting(ctx) ? "Sitting" : "Sat today", { font: 15, weight: "semibold", lineLimit: 1 }),
      sitting(ctx) ? Text({ date: ctx.state.start, style: "timer", font: 15, lineLimit: 1 }) : Text(minutesOn(ctx, today(ctx)) + " min", { font: 15, lineLimit: 1, minScale: 0.6 }),
      Progress({ value: Math.min(minutesOn(ctx, today(ctx)), STICK), total: STICK })),
    inline: ctx => (sitting(ctx) ? HStack(Text("Sitting"), Text({ date: ctx.state.start, style: "timer" })) : Text(minutesOn(ctx, today(ctx)) + " min sat today")),
  },
  control: ctx => (sitting(ctx) ? { title: "End sit", value: "Sitting", icon: "stop", action: "end" } : { title: "Begin sit", value: minutesOn(ctx, today(ctx)) + " min today", icon: "play", action: "begin" }),
  extraWide: ctx => widget.render(ctx),
};
