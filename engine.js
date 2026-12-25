// Feed engine. Pure logic, no DOM: state in, next item out.
// Signals follow the public TikTok 47.1.4 UX teardown (dwell, finish, replay, skip);
// the weights are our own, because the real ones are not public.
const Engine = (() => {
  const CFG = {
    window: 12, rest: 15,          // endless feed: variety is judged over the last 12 ideas; a repeat waits at least 15
    topicCap: 0.3,                 // no topic above 30% of that window (against niche lock-in)
    explore: 0.2,                  // share of picks that ignore taste
    sparkGap: [2, 4],              // ideas between two "spark" cards: the variable reward
    recallGap: [6, 8], recallGapBusy: [2, 3],
    boxes: [1, 3, 7, 16, 35],      // days until the next review
    reward: { skip: -1, partial: 0, finish: .5, linger: .8, replay: .6, save: 1, less: -2, deeper: .5 }
  };
  const rnd = (r, [a, b]) => a + Math.floor(r() * (b - a + 1));
  const day = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5);
  const readMs = c => 1200 + (c.hook + ' ' + c.body + ' ' + c.ex).split(/\s+/).length / 240 * 6e4;
  const fresh = () => ({ cards: {}, taste: {}, days: {} });
  const newSession = (r = Math.random) => ({ shown: [], spark: rnd(r, CFG.sparkGap), recall: rnd(r, CFG.recallGap), quizzed: {}, redo: [], step: 0 });

  function touchDay(st, d) { return st.days[d] ||= { ideas: 0, sOk: 0, sN: 0, lOk: 0, lN: 0 }; }
  function like(st, card, r) {
    for (const k of ['t:' + card.topic, 'k:' + card.type])
      st.taste[k] = Math.max(-2, Math.min(2, (st.taste[k] || 0) * .85 + r * .5));
  }
  // Called when a card leaves the screen.
  function watched(st, card, ms, replay, d = day()) {
    const ratio = ms / readMs(card);
    const kind = replay && ratio > .25 ? 'replay' : ratio < .25 ? 'skip' : ratio < .7 ? 'partial' : ratio < 1.6 ? 'finish' : 'linger';
    like(st, card, CFG.reward[kind]);
    const c = st.cards[card.id] ||= {};
    c.t = Date.now(); c.seen = d;
    if (kind === 'skip') { if (!c.read) c.skipped = 1; }
    else {
      if (!c.read) touchDay(st, d).ideas++;
      c.read = 1; delete c.skipped;
      if (c.due == null) { c.box = 0; c.due = d + CFG.boxes[0]; }
    }
    return kind;
  }
  function answered(st, ses, card, ok, d = day()) {
    const c = st.cards[card.id] ||= { box: 0 }, D = touchDay(st, d), later = c.seen < d;
    D[later ? 'lN' : 'sN']++; if (ok) D[later ? 'lOk' : 'sOk']++;
    if (!ok) { c.box = 0; c.due = d + 1; ses.redo.push({ id: card.id, at: ses.step + 4 }); }
    else if (later) { c.box = Math.min((c.box || 0) + 1, CFG.boxes.length - 1); c.due = d + CFG.boxes[c.box]; }
    c.t = Date.now(); c.seen = d;
  }
  const dueList = (st, deck, d) => deck.filter(c => st.cards[c.id]?.read && st.cards[c.id].due <= d).sort((a, b) => st.cards[a.id].due - st.cards[b.id].due);

  function pickRecall(st, ses, deck, d) {
    const due = dueList(st, deck, d).find(c => !ses.quizzed[c.id]);
    if (due) return due;
    return ses.shown.slice(0, -4).map(id => deck.find(c => c.id === id)).find(c => st.cards[c.id]?.read && !ses.quizzed[c.id]);
  }
  function next(st, ses, deck, r = Math.random, d = day()) {
    ses.step++;
    if (ses.recall <= 0) {
      const c = pickRecall(st, ses, deck, d);
      ses.recall = rnd(r, dueList(st, deck, d).length > 3 ? CFG.recallGapBusy : CFG.recallGap);
      if (c) { ses.quizzed[c.id] = 1; ses.asked++; return { kind: 'recall', card: c }; }
    }
    const i = ses.redo.findIndex(x => x.at <= ses.step);
    if (i >= 0) { const [x] = ses.redo.splice(i, 1); return { kind: 'idea', card: deck.find(c => c.id === x.id), again: 1 }; }

    const fresh1 = deck.filter(c => { const s = st.cards[c.id]; return !ses.shown.includes(c.id) && (!s || (s.skipped && d - s.seen >= 3)); });
    const pool = fresh1.some(c => c.deep) ? fresh1.filter(c => c.deep) : fresh1; // layered book ideas before the short starters
    if (!pool.length) {            // nothing new left, so the feed goes round again: due questions first, then the ideas seen longest ago
      const c = r() < .5 && dueList(st, deck, d).find(c => !ses.quizzed[c.id]);
      if (c) { ses.quizzed[c.id] = 1; return { kind: 'recall', card: c }; }
      const near = new Set(ses.shown.slice(-Math.min(CFG.rest, deck.length - 1))), old = deck.filter(c => !near.has(c.id)).sort((a, b) => (st.cards[a.id]?.t || 0) - (st.cards[b.id]?.t || 0)).slice(0, 8), card = old[Math.floor(r() * old.length)];
      ses.shown.push(card.id); ses.recall--;
      return { kind: 'idea', card, again: 1 };
    }
    const last = deck.find(c => c.id === ses.shown.at(-1)), spark = ses.spark <= 0, seen = {};
    for (const id of ses.shown.slice(-CFG.window)) { const t = deck.find(c => c.id === id).topic; seen[t] = (seen[t] || 0) + 1; }
    let p = pool;
    for (const rule of [
      c => c.topic !== last?.topic,
      c => (seen[c.topic] || 0) < Math.ceil(CFG.window * CFG.topicCap),
      c => !!c.spark === spark
    ]) { const q = p.filter(rule); if (q.length) p = q; }

    let card;
    if (r() < CFG.explore) card = p[Math.floor(r() * p.length)];
    else {
      const w = p.map(c => Math.exp(1.2 * (st.taste['t:' + c.topic] || 0) + .5 * (st.taste['k:' + c.type] || 0)));
      let x = r() * w.reduce((a, b) => a + b); card = p.at(-1);
      for (let j = 0; j < p.length; j++) if ((x -= w[j]) <= 0) { card = p[j]; break; }
    }
    ses.shown.push(card.id);
    ses.spark = card.spark ? rnd(r, CFG.sparkGap) : ses.spark - 1; ses.recall--;
    return { kind: 'idea', card };
  }
  // Two devices: newest wins per card, highest count wins per day.
  function merge(a, b) {
    const o = { cards: { ...a.cards }, taste: { ...b.taste, ...a.taste }, days: { ...a.days } };
    for (const k in b.cards) if (!o.cards[k] || (b.cards[k].t || 0) > (o.cards[k].t || 0)) o.cards[k] = b.cards[k];
    for (const k in b.days) { const x = o.days[k] ||= {}, y = b.days[k]; o.days[k] = { ...x }; for (const f in y) o.days[k][f] = Math.max(x[f] || 0, y[f]); }
    return JSON.parse(JSON.stringify(o));
  }
  function report(st, d = day()) {
    const last = [...Array(7)].map((_, i) => ({ d: d - 6 + i, ...(st.days[d - 6 + i] || {}) }));
    const sum = f => last.reduce((n, x) => n + (x[f] || 0), 0);
    return { last, active: last.filter(x => x.ideas || x.lN || x.sN).length, sOk: sum('sOk'), sN: sum('sN'), lOk: sum('lOk'), lN: sum('lN') };
  }
  return { CFG, day, readMs, fresh, newSession, watched, answered, like, next, merge, report, dueList };
})();
if (typeof module !== 'undefined') module.exports = Engine;
