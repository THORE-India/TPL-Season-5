/* Suspense mode: load this AFTER app.js */
(() => {
  const SUSPENSE_END = Date.parse("2027-01-01T09:00:00+05:30"); // real scores return at this time (IST)
  const SWING = 0.25;    // displayed score moves up to ±25% around the real one
  const EVERY = 60000;   // recalculate every minute

  const on = () => Date.now() < SUSPENSE_END;
  const bucket = () => Math.floor(Date.now() / EVERY);

  // Same name + same minute = same number, so every phone shows the same board
  function rand(str) {
    let h = 2166136261;
    for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function scramble(list, nameKey, scoreKey) {
    const max = Math.max(0, ...list.map(x => num(x[scoreKey])));
    const at = b => list.map(x => {
      const id = x[nameKey] + "|" + b;
      const v = num(x[scoreKey]) * (1 - SWING + rand(id) * 2 * SWING) + rand(id + "x") * max * 0.08;
      return { ...x, [scoreKey]: Math.round(v) };
    }).sort((a, z) => z[scoreKey] - a[scoreKey]).map((x, i) => ({ ...x, Rank: i + 1 }));
    const before = new Map(at(bucket() - 1).map(x => [x[nameKey], x.Rank]));
    return at(bucket()).map(x => ({ ...x, "Prev Rank": before.get(x[nameKey]), "Rank Change": 0 }));
  }

  const realIndividual = renderIndividual, realTeam = renderTeam, realOpenTeam = openTeam;

  renderIndividual = list => on()
    ? realIndividual(scramble(list, "Name", "Score")).replace(/ · SV [^<]*<\/small>/g, "</small>") // hide activity counts
    : realIndividual(list);
  renderTeam = list => on() ? realTeam(scramble(list, "Team", "Total Score")) : realTeam(list);

  openTeam = async function (name) {
    if (!on()) return realOpenTeam(name);
    const box = $("#detail");
    box.dataset.team = name;
    box.classList.add("show");
    box.setAttribute("aria-hidden", "false");
    try {
      const [teams, inds] = await Promise.all([load("team"), load("individual")]);
      const t = scramble(teams, "Team", "Total Score").find(x => key(x.Team) === key(name));
      const squad = scramble(inds, "Name", "Score").filter(x => key(x.Team) === key(name));
      box.innerHTML = `<div class="dh"><button class="back" id="back">← Back</button>${pic(t?.["Team Logo"], name, "lg")}<h3>${esc(name)}</h3><div>Rank #${esc(t?.Rank ?? "-")} · ${num(t?.["Total Score"])} points</div></div>
        <div class="mem">${squad.map((m, i) => `<div class="row" style="--i:${i}"><div class="rk">${m.Rank}</div><div class="info"><b>${esc(m.Name)}</b></div><div class="pts"><span>${m.Score}</span><small>points</small></div></div>`).join("")}</div>`;
    } catch (e) {
      box.innerHTML = `<div class="dh"><button class="back" id="back">← Back</button></div><div class="state"><b>Couldn't load the scores.</b></div>`;
    }
    $("#back").onclick = closeTeam;
  };

  /* ---------- Banner + animation ---------- */
  document.head.insertAdjacentHTML("beforeend", `<style>
    .sx-banner{margin:12px;padding:14px 16px;border-radius:14px;background:#0b1f4d;color:#fff;border:2px solid #d4af37;text-align:center;animation:sxGlow 1.8s ease-in-out infinite}
    .sx-banner b{display:block;font-size:1.05rem;color:#ffd86b;line-height:1.35}
    .sx-banner span{display:block;margin-top:6px;font-size:.9rem}
    .sx-banner small{display:block;margin-top:8px;font-size:.75rem;opacity:.85}
    .sx-load{position:fixed;inset:0;z-index:9999;display:none;place-content:center;justify-items:center;gap:16px;background:rgba(11,31,77,.93);color:#fff;text-align:center}
    .sx-load.show{display:grid}
    .sx-ring{width:72px;height:72px;border-radius:50%;border:6px solid rgba(212,175,55,.25);border-top-color:#ffd86b;animation:sxSpin .8s linear infinite}
    .sx-load b{font-size:1.25rem;color:#ffd86b}
    @keyframes sxSpin{to{transform:rotate(360deg)}}
    @keyframes sxGlow{50%{box-shadow:0 0 18px rgba(212,175,55,.75)}}
    @media (prefers-reduced-motion:reduce){.sx-banner,.sx-ring{animation:none}}
  </style>`);

  const banner = document.createElement("div");
  banner.className = "sx-banner";
  banner.innerHTML = `<b>Bring in major business in the last 2 days to keep your position!</b><span>Scores are changing till the last moment.</span><small>Suspense mode: scores and ranks shown are shuffled every minute. Real standings are revealed at the end.</small>`;
  banner.hidden = !on();
  $("#individual").before(banner);

  const overlay = document.createElement("div");
  overlay.className = "sx-load";
  overlay.setAttribute("role", "status");
  overlay.innerHTML = `<div class="sx-ring"></div><b>Recalculating scores...</b><span>Positions may change</span>`;
  document.body.append(overlay);

  async function redraw() {
    delete rendered.individual;
    delete rendered.team;
    const v = current;
    await show(v);
    const box = $("#detail");
    if (box.classList.contains("show") && box.dataset.team) await openTeam(box.dataset.team);
  }

  let last = bucket(), wasOn = on();
  setInterval(() => {
    const now = bucket(), active = on();
    if (now === last && active === wasOn) return;
    last = now; wasOn = active;
    banner.hidden = !active;
    if (!$("#closed").hidden) return; // league is resting
    overlay.classList.add("show");
    setTimeout(async () => {
      try { await redraw(); } finally { overlay.classList.remove("show"); }
    }, 1800);
  }, 500);
})();
