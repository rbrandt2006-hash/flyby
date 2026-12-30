// Flyby animated homepage. Three parts: the product story, the sky, and the loop that ties both to scroll.
{
const $ = id => document.getElementById(id), root = document.documentElement;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), seg = (p, a, b) => clamp((p - a) / (b - a));
const mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), out = t => 1 - (1 - t) ** 3;
const usd = n => '$' + Math.round(n).toLocaleString('en-US');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scenes = [...document.querySelectorAll('.scene')];
let boost = 0;
// Phones fire resize whenever the address bar slides; only react to real size changes
function onResize(fn) { let w = innerWidth, h = innerHeight; addEventListener('resize', () => { if (innerWidth === w && innerWidth < 861 && Math.abs(innerHeight - h) < 130) return; w = innerWidth; h = innerHeight; fn(); }); }

/* ---------- 1. Product story ---------- */

// Calendar: March 2027 starts on a Monday
$('cal').innerHTML = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => `<i>${d}</i>`).join('') +
  Array.from({ length: 21 }, (_, i) => `<div data-d="${i + 1}">${i + 1}${[2, 4, 12, 15, 17, 19].includes(i + 1) ? '<s></s>' : ''}</div>`).join('');
const calDays = [...$('cal').querySelectorAll('div')];
function sceneCalendar(p) {
  const scan = seg(p, .05, .42) * 10.2;
  calDays.forEach((el, i) => {
    const d = i + 1;
    el.classList.toggle('meet', d === 10 && scan >= 10);
    el.classList.toggle('trip', d >= 9 && d <= 12 && d !== 10 && seg(p, .46, .66) * 4 > d - 9);
    el.style.boxShadow = d === Math.ceil(scan) && scan < 10 ? 'inset 0 0 0 2px #3570E3' : '';
  });
  const f = out(seg(p, .6, .78)); $('found').style.cssText = `opacity:${f};transform:translateY(${(1 - f) * 18}px)`;
}

// 214 fares as dots on a price scale
const field = $('field'), fx = field.getContext('2d');
let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const fares = Array.from({ length: 214 }, (_, i) => i ? { v: 700 + 540 * clamp((rnd() + rnd() + rnd()) / 3 * 1.25 - .13), y: rnd(), o: rnd() } : { v: 680, y: .5, o: 2 });
let fp = 0, fhover = null;
function drawField(p) {
  fp = p; const w = field.clientWidth, h = field.clientHeight, r = Math.min(devicePixelRatio, 2);
  if (field.width !== Math.round(w * r)) { field.width = w * r; field.height = h * r; }
  fx.setTransform(r, 0, 0, r, 0, 0); fx.clearRect(0, 0, w, h);
  const drop = seg(p, .34, .72); let near = null;
  for (const f of fares) {
    const x = 18 + (f.v - 680) / 560 * (w - 36), inn = out(clamp(seg(p, 0, .32) * 1.8 - f.y * .8));
    const gone = f.o > 1 ? 0 : ease(clamp(drop * 2 - (1 - (f.v - 680) / 560) - f.o * .1));
    const y = mix(-10, 14 + f.y * (h - 28), inn) + gone * h * .7;
    f.x = x; f.py = y;
    fx.globalAlpha = inn * (1 - gone); fx.fillStyle = f.o > 1 ? '#3570E3' : '#9DB9F0';
    fx.beginPath(); fx.arc(x, y, f.o > 1 ? mix(4, 8, drop) : 4, 0, 7); fx.fill();
    if (fhover && gone < .3 && Math.hypot(x - fhover[0], y - fhover[1]) < 16) near = f;
  }
  const k = seg(p, .6, .75), b = fares[0];
  fx.fillStyle = '#0A1222'; fx.font = '600 16px Geist, sans-serif';
  if (k) { fx.globalAlpha = k * .25; fx.strokeStyle = '#3570E3'; fx.lineWidth = 6; fx.beginPath(); fx.arc(b.x, b.py, 8 + k * 6, 0, 7); fx.stroke(); fx.globalAlpha = k; fx.fillText('$680, best price within policy', b.x + 24, b.py + 5); }
  else if (near) { fx.globalAlpha = 1; fx.textAlign = near.x > w - 60 ? 'right' : 'left'; fx.fillText(usd(near.v), near.x + (near.x > w - 60 ? -10 : 10), near.py - 8); fx.textAlign = 'left'; }
  fx.globalAlpha = 1;
}
field.addEventListener('pointermove', e => { const b = field.getBoundingClientRect(); fhover = [e.clientX - b.left, e.clientY - b.top]; drawField(fp); });
field.addEventListener('pointerleave', () => { fhover = null; drawField(fp); });
function scenePrice(p) {
  drawField(p); $('cnt').textContent = Math.round(214 * seg(p, 0, .34));
  const k = out(seg(p, .62, .8)); $('picks').style.cssText = `opacity:${mix(.25, 1, k)};transform:translateY(${(1 - k) * 8}px)`;
  $('save').style.opacity = k; $('sum').textContent = usd(mix(1505, 1214, ease(seg(p, .4, .8))));
}

// Yes or no
const plane = '<svg viewBox="0 0 120 22" preserveAspectRatio="xMidYMid meet" fill="none" stroke="#fff" stroke-width="1.600"><path d="M2 11h44M74 11h44" stroke-dasharray="3 5"/><path d="M72 11 48 1l5 10-5 10z" fill="#fff" stroke="none"/></svg>';
const opts = [
  { air: 'British Airways 178', t: 'Mar 9, 9:00 am, nonstop', f: 680, note: '$291 under the average' },
  { air: 'American 100', t: 'Mar 9, 6:20 pm, nonstop', f: 740, note: '$231 under the average' },
  { air: 'Virgin Atlantic 26', t: 'Mar 9, 8:15 am, nonstop', f: 765, note: '$206 under the average' }];
let pick = 0, booked = false;
function drawAsk() {
  const o = opts[pick];
  $('ask').innerHTML = `<div class="hd">${booked ? 'You’re going to London' : pick ? 'Here’s the next best one' : 'Ready to book your London trip'} <span>Mar 9 to 12</span></div>` +
    (booked ? `<div class="pass on"><div class="big"><span>JFK</span>${plane}<span>LHR</span></div><p style="margin-top:6px"><span>${o.air}</span><span>${o.t.split(',')[1]}</span></p><hr><p><span>Marriott London City, 3 nights</span><span class="num">${usd(o.f + 534)}</span></p></div>
      <div class="stat"><span class="ok">Booked</span>Flight, hotel and calendar are all set.</div><button class="btn ghost" id="again" style="width:100%">Try it again</button>`
    : `<div class="row" style="margin-top:12px"><div><b>${o.air}</b><small>${o.t}</small></div><div class="num">${usd(o.f)}</div></div>
      <div class="row"><div><b>Marriott London City</b><small>3 nights, 12 min from the meeting</small></div><div class="num">$534</div></div>
      <div class="tot"><b class="num">${usd(o.f + 534)}</b><span class="ok">${o.note}</span></div>
      <div class="yn"><button class="btn blue" id="yes">Yes, book it</button><button class="btn ghost" id="no">No, show another</button></div>`);
  const on = (id, fn) => $(id) && ($(id).onclick = () => { fn(); drawAsk(); drawExpenses(); ($('again') || $('yes')).focus({ preventScroll: true }); });
  on('yes', () => { booked = true; boost = 1; }); on('no', () => { pick = (pick + 1) % opts.length; }); on('again', () => { booked = false; pick = 0; });
}

// Drag the meeting: Mon Mar 8 to Sun Mar 14, meeting allowed Tue to Fri
const names = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const plans = { 1: [702, 178], 2: [680, 178], 3: [664, 182], 4: [718, 169] };
let day = 2, touched = false, alt = false, done = false, busyT = 0;
$('days').innerHTML = names.map((n, i) => `<button ${i < 1 || i > 4 ? 'disabled' : ''} data-i="${i}" aria-label="Move the meeting to ${n} March ${8 + i}">${n}<b>${8 + i}</b></button>`).join('');
const tripNow = () => done || day !== 2 ? { air: alt ? 'American 100' : 'British Airways 178', f: plans[day][0] + (alt ? 58 : 0), h: plans[day][1] } : { air: opts[pick].air, f: opts[pick].f, h: 178 };
function drawMove(busy) {
  const t = { air: alt ? 'American 100' : 'British Airways 178', f: plans[day][0] + (alt ? 58 : 0), h: plans[day][1] };
  $('chip').style.left = day / 7 * 100 + '%'; $('bar').style.left = (day - 1) / 7 * 100 + '%';
  $('move').classList.toggle('busy', !!busy);
  $('stat').innerHTML = busy ? `<span class="ok warn">Meeting moved</span>Comparing flights and hotels…` : done ? `<span class="ok">Rebooked</span>Everyone’s calendar is up to date.` :
    day === 2 ? 'Everything is on schedule.' : `<span class="ok warn">Moved to ${names[day]}</span>New plan is ready.`;
  $('mf').textContent = t.air; $('mfd').textContent = `Out ${names[day - 1]} Mar ${7 + day}, home ${names[day + 2]} Mar ${10 + day}`; $('mfp').textContent = usd(t.f);
  $('mhd').textContent = `3 nights from Mar ${7 + day} at $${t.h}`; $('mhp').textContent = usd(t.h * 3);
  $('myn').style.cssText = `transition:opacity .3s;opacity:${busy || done || day === 2 ? .35 : 1};pointer-events:${busy || done || day === 2 ? 'none' : 'auto'}`;
  $('mYes').disabled = $('mNo').disabled = !!(busy || done || day === 2);
}
function moveTo(i, byHand) {
  if (byHand) touched = true;
  if (i === day) return drawMove(); day = i; done = alt = false; clearTimeout(busyT); drawMove(true);
  busyT = setTimeout(() => { drawMove(); drawExpenses(); }, 1000);
}
$('days').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) moveTo(+b.dataset.i, true); };
$('mYes').onclick = () => { done = true; boost = 1; drawMove(); drawExpenses(); };
$('mNo').onclick = () => { alt = !alt; drawMove(); drawExpenses(); };
const chip = $('chip'); let dragging = false;
chip.addEventListener('pointerdown', e => { dragging = touched = true; chip.setPointerCapture(e.pointerId); chip.classList.add('drag'); e.preventDefault(); });
chip.addEventListener('pointermove', e => { if (!dragging) return; const b = $('week').getBoundingClientRect(); chip.style.left = clamp((e.clientX - b.left) / b.width - 1 / 14, 1 / 7, 4 / 7) * 100 + '%'; });
const drop = () => { if (!dragging) return; dragging = false; chip.classList.remove('drag'); moveTo(clamp(Math.round(parseFloat(chip.style.left) / 100 * 7), 1, 4), true); };
chip.addEventListener('pointerup', drop); chip.addEventListener('pointercancel', drop);
function sceneMove(p) { if (p > .3 && !touched) { touched = true; moveTo(3); } }

// Airline claims: pick what went wrong, then the three steps tick off
const wrongs = [
  { n: 'Late flight', s: [['Reported', 'Your flight home landed 4 h 20 min late'], ['Checked', 'Over 4 hours late, so the UK rules apply'], ['Written', 'Your claim letter is ready to send']], sum: '£520' },
  { n: 'Bumped', s: [['Reported', 'The flight was oversold and you lost your seat'], ['Checked', 'You arrived over 4 hours later than booked'], ['Written', 'Your claim letter is ready to send']], sum: '£520' },
  { n: 'Late bag', s: [['Reported', 'Your bag arrived 2 days after you did'], ['Checked', 'The airline owes you for essentials you bought'], ['Written', 'Your claim letter is ready, add your receipts']], sum: '$184' }];
const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>';
let wrong = 0, steps = -1, claimT = 0, replay = false;
function drawClaim() {
  const w = wrongs[wrong];
  $('tabs').innerHTML = wrongs.map((x, i) => `<button type="button" aria-pressed="${i === wrong}" data-i="${i}">${x.n}</button>`).join('');
  $('claim').innerHTML = w.s.map(x => `<div class="row step"><div class="ic">${tick}</div><div><b>${x[0]}</b><small>${x[1]}</small></div></div>`).join('') + `<div class="tot owed"><div><small style="color:var(--ink3);font-size:14px;display:block">What you can claim</small><b class="num">${w.sum}</b></div><span class="ok">Ready to send</span></div>`;
  steps = -1;
}
function showSteps(n) { if (n === steps) return; steps = n; [...$('claim').children].forEach((el, i) => el.classList.toggle('on', i < n)); }
const sceneClaim = p => { if (!replay) showSteps(Math.floor(seg(p, .02, .6) * 4.001)); };
$('tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  wrong = +b.dataset.i; drawClaim(); $('tabs').children[wrong].focus({ preventScroll: true }); clearInterval(claimT);
  if (calm) { replay = true; return showSteps(4); }
  let n = 0; replay = true; showSteps(0); claimT = setInterval(() => { showSteps(++n); if (n > 3) clearInterval(claimT); }, 420);
};

// Expenses: numbers follow whatever the visitor chose above
let charges = [], shown = -1;
const cats = ['Flights', 'Hotel', 'Meals', 'Ground'];
function drawExpenses() {
  const t = tripNow(), dd = done || day !== 2 ? day : 2;
  charges = [[t.air, 'Flight', t.f, 0], ['Marriott London City', '3 nights', t.h * 3, 1], ['Heathrow Express', 'Train to the city', 32, 3], ['Client dinner', 'Within meal policy', 284, 2], ['Black cab', 'To the meeting', 41, 3], ['Breakfast', 'Within meal policy', 18, 2]];
  $('feed').innerHTML = charges.map(c => `<div class="row"><div><b>${c[0]}</b><small>${c[1]}</small></div><div class="num">${usd(c[2])}</div></div>`).join('');
  $('fin').innerHTML = cats.map(c => `<div class="l"><span>${c}</span><u></u><span class="num"></span></div>`).join('');
  $('rl').innerHTML = charges.map(c => `<div class="ln"><span>${c[0]}</span><span class="num">${usd(c[2])}</span></div>`).join('');
  $('rt').textContent = usd(charges.reduce((s, c) => s + c[2], 0)); $('rd').textContent = `Mar ${7 + dd} to ${10 + dd}, 2027`;
  const n = shown; shown = -1; showCharges(Math.max(n, 0));
}
function showCharges(n) {
  if (n === shown) return; shown = n;
  [...$('feed').children].forEach((el, i) => { const pos = n - 1 - i; el.style.opacity = i < n ? 1 : 0; el.style.transform = `translateY(${i < n ? pos * 59 : -60}px)`; });
  const by = cats.map((_, k) => charges.slice(0, n).reduce((s, c) => s + (c[3] === k ? c[2] : 0), 0)), top = Math.max(...cats.map((_, k) => charges.reduce((s, c) => s + (c[3] === k ? c[2] : 0), 0)));
  [...$('fin').children].forEach((el, k) => { el.children[1].style.width = by[k] / top * 100 + '%'; el.children[2].textContent = usd(by[k]); });
  $('spent').textContent = usd(by.reduce((a, b) => a + b, 0));
}
const sceneSpend = p => showCharges(Math.round(seg(p, .04, .8) * 6));

const [p1, p2, p3] = ['p1', 'p2', 'p3'].map(c => document.querySelector('.fold .' + c));
function sceneReport(p) {
  const a = out(seg(p, .06, .24)), b = ease(seg(p, .2, .44)), c = ease(seg(p, .4, .66));
  $('fold').style.opacity = a; p1.style.transform = `translateY(${mix(150, 0, (b + c) / 2)}px) scale(${mix(.3, 1, a)}) rotateX(${(1 - a) * 50}deg)`;
  p2.style.transform = `rotateX(${(1 - b) * -179}deg)`; p3.style.transform = `rotateX(${(1 - c) * 179}deg)`;
  p2.style.visibility = b > .02 ? '' : 'hidden'; p3.style.visibility = c > .02 ? '' : 'hidden';
}
const play = [sceneCalendar, scenePrice, () => {}, sceneMove, sceneClaim, sceneSpend, sceneReport];
drawAsk(); drawMove(); drawClaim(); drawExpenses();

// White half: text that lights up, and the departures board
$('sleep').innerHTML = $('sleep').textContent.split(' ').map(w => `<span class="${/changes|policy|owes/.test(w) ? 'k' : ''}">${w} </span>`).join('');
const words = [...$('sleep').children];
const teams = [['Sales', 'Close deals on the road.', 'Never miss a meeting because of travel.'], ['Law firms', 'Compliant travel at scale.', 'Client billing codes, per diems and policy, handled.'], ['Consulting', 'Multi-city projects, simplified.', 'One plan for the whole project team.'], ['Startups', 'Move fast, spend smart.', 'See every dollar as it goes out.'], ['Finance', 'Audit-ready by default.', 'Every booking and approval, logged and exportable.'], ['Remote teams', 'Bring everyone together.', 'Off-sites and retreats across any timezone.']];
$('gates').innerHTML = teams.map(t => `<div class="gate"><div class="cells" role="img" aria-label="${t[0]}">${t[0].toUpperCase().padEnd(12).split('').map(c => `<i data-c="${c}">${c}</i>`).join('')}</div><p><b>${t[1]}</b> ${t[2]}</p></div>`).join('');
function flap(row) {
  if (calm || row.busy) return; row.busy = 1; const cs = [...row.querySelectorAll('i')]; let n = 0;
  const t = setInterval(() => { n++; cs.forEach((c, i) => c.textContent = n > 5 + i * 1.500 ? c.dataset.c : 'ABCDEFGHIKLMNOPRSTUVY '[Math.random() * 22 | 0]); if (n > 24) { clearInterval(t); row.busy = 0; } }, 45);
}
const flapSeen = new IntersectionObserver(es => es.forEach((e, i) => e.isIntersecting && (setTimeout(() => flap(e.target), i * 140), flapSeen.unobserve(e.target))), { threshold: .6 });
document.querySelectorAll('.gate').forEach(g => { flapSeen.observe(g); g.addEventListener('pointerenter', () => flap(g)); });

// Route along the bottom doubles as navigation
$('trk').insertAdjacentHTML('beforeend', scenes.map((s, i) => `<button style="left:${(i + .5) / scenes.length * 100}%" data-i="${i}" aria-label="Go to ${s.dataset.s}">${s.dataset.s}</button>`).join(''));
const lenis = !calm && window.Lenis ? new Lenis({ lerp: .09 }) : null;
const go = y => lenis ? lenis.scrollTo(y, { duration: 1.6 }) : scrollTo(0, y);
$('trk').onclick = e => { const b = e.target.closest('button'); if (b) { const s = scenes[b.dataset.i]; go(s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * .5); } };
document.querySelectorAll('nav.top a[href^="#"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); const t = $(a.hash.slice(1)); go(t.getBoundingClientRect().top + scrollY); }));
// Demo popup: every [data-demo] link opens Calendly's booking page over this one. They are real
// links, so they still work in a new tab, without this script, or in a browser without <dialog>.
const demo = $('demo');
if (demo && demo.showModal) {
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-demo]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); root.classList.add('demo-open'); lenis && lenis.stop(); demo.showModal();
    // Loaded on the first click and then kept, so closing by accident loses nothing
    if (!demo.querySelector('iframe')) {
      const f = document.createElement('iframe'); f.title = 'Pick a time for a Flyby demo';
      f.onload = () => { const p = $('demoBody').querySelector('p'); p && p.remove(); };
      f.src = `${a.href}?embed_domain=${encodeURIComponent(location.hostname)}&embed_type=PopupText&primary_color=3570e3`; $('demoBody').append(f);
    }
  });
  demo.addEventListener('close', () => { root.classList.remove('demo-open'); lenis && lenis.start(); });
  demo.addEventListener('click', e => { if (e.target === demo) demo.close(); });
  $('demoClose').onclick = () => demo.close();
}
$('shadeBtn').onclick = () => $('win').classList.toggle('up');
setTimeout(() => $('win').classList.add('up'), calm ? 0 : 500);

/* ---------- 2. Sky and paper plane ---------- */

// One mood per stop: hero, seven scenes, closing. Colours are [zenith, horizon, cloud light, cloud shade, sun]
const moods = [
  { c: ['#1b52c9', '#bcd8ff', '#ffffff', '#9dbcf0', '#fff3d0'], sun: [.45, .34], cover: .47, star: 0, city: 0 },
  { c: ['#2a5cc8', '#ffd3b8', '#fff6ee', '#a4b1e6', '#ffd9a0'], sun: [.3, .1], cover: .46, star: 0, city: 0 },
  { c: ['#1450cf', '#b5d5ff', '#ffffff', '#94b7f2', '#fff6dd'], sun: [.5, .45], cover: .5, star: 0, city: 0 },
  { c: ['#1a55cf', '#c4ddff', '#ffffff', '#9ab8ef', '#fff0cf'], sun: [.1, .5], cover: .46, star: 0, city: 0 },
  { c: ['#33496f', '#8fa3bf', '#c9d4e3', '#56698a', '#aebdd2'], sun: [.2, .5], cover: .36, star: 0, city: 0 },
  { c: ['#4561ab', '#f3c7ac', '#f7e4da', '#8590c2', '#ffd2a0'], sun: [.4, .16], cover: .42, star: 0, city: 0 },
  { c: ['#37348f', '#ff9a6b', '#ffc9a3', '#7a5aa8', '#ffb765'], sun: [-.1, .05], cover: .45, star: .15, city: .15 },
  { c: ['#050d2c', '#2b3f86', '#4a62ad', '#101d4d', '#c9d8ff'], sun: [.12, .5], cover: .54, star: 1, city: 1 },
  { c: ['#1f57cc', '#ffd9bd', '#fffaf4', '#a3b8ec', '#ffe3b0'], sun: [-.52, .06], cover: .45, star: 0, city: 0 }];
// Plane: x and y in screen units (-1 to 1), size, then yaw, pitch, roll. m = phone overrides
const poses = [
  { x: 0, y: 0, s: .5, r: [-.55, .2, .32], win: 1 },
  { x: -.42, y: -.52, s: .95, r: [-.5, .32, .3], m: [.55, .72, .36] },
  { x: .42, y: -.5, s: 1, r: [.45, .36, -.34], m: [.55, .72, .36] },
  { x: -.45, y: -.55, s: 1, r: [-.35, .4, .2], m: [.55, .72, .36] },
  { x: .42, y: -.52, s: 1, r: [.95, .3, -.75], m: [.55, .72, .36] },
  { x: -.44, y: -.58, s: .95, r: [-.6, .34, .5], m: [.55, .72, .36] },
  { x: .42, y: -.55, s: .95, r: [.75, .28, -.3], m: [.55, .72, .36] },
  { x: -.42, y: -.5, s: .7, r: [-.5, .1, .2], m: [.55, .72, .36] },
  { x: 0, y: -.7, s: .95, r: [-.3, .42, .22], m: [0, -.5, .65] }];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
moods.forEach(m => m.v = m.c.map(rgb));

let draw3d = null;
const cv = $('sky');
function initSky() {
  const T = THREE, R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  R.autoClear = false; R.outputEncoding = T.sRGBEncoding;
  const nd = new Uint8Array(65536 * 4); for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 256;
  const N = new T.DataTexture(nd, 256, 256, T.RGBAFormat); N.wrapS = N.wrapT = T.RepeatWrapping; N.magFilter = N.minFilter = T.LinearFilter; N.needsUpdate = true;
  const v3 = () => ({ value: new T.Vector3() }), f1 = v => ({ value: v });
  const U = { N: { value: N }, res: { value: new T.Vector2() }, look: { value: new T.Vector2() }, sun: { value: new T.Vector2() }, time: f1(0), travel: f1(0), cover: f1(.5), star: f1(0), city: f1(0), roll: f1(0), zen: v3(), hor: v3(), lit: v3(), shd: v3(), sunC: v3() };
  const quad = (frag, u) => { const s = new T.Scene(); s.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag }))); return s; };
  const skyScene = quad(`precision highp float;
uniform sampler2D N;uniform vec2 res,look,sun;uniform float time,travel,cover,star,city,roll;uniform vec3 zen,hor,lit,shd,sunC;
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(N,(i+f+.5)/256.).r;}
float hash(vec2 p){return texture2D(N,(floor(mod(p,256.))+.5)/256.).g;}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*res)/res.y;float cr=cos(roll),sr=sin(roll);uv=mat2(cr,sr,-sr,cr)*uv;
 vec3 rd=normalize(vec3(uv.x+look.x*.1,uv.y+.13+look.y*.05,1.05));
 vec3 sd=normalize(vec3(sun,1.05));float d=max(dot(rd,sd),0.);
 vec3 sky=mix(hor,zen,pow(smoothstep(-.02,.52,rd.y),.62));
 sky+=sunC*(pow(d,900.)*1.2+pow(d,60.)*.18+pow(d,7.)*.16);
 if(star>0.){vec2 g=rd.xy/rd.z*70.;vec2 c=fract(g)-.5;float h=hash(g);sky+=star*step(.93,h)*smoothstep(.16,.0,length(c))*(.5+.5*sin(time*2.+h*90.))*smoothstep(.02,.3,rd.y);}
 if(rd.y>.015){vec2 p=rd.xz/(rd.y+.06)*.5+vec2(0.,travel*.04);float c=smoothstep(.46,.85,fbm(p*vec2(1.,.45)));sky=mix(sky,mix(lit,hor,.3),c*.45*smoothstep(.015,.22,rd.y));}
 float hz=.075*fbm(vec2(rd.x/rd.z*4.+travel*.01,2.))+.03*fbm(vec2(rd.x/rd.z*15.,9.))-.028;
 sky=mix(sky,mix(hor,lit,.45),smoothstep(.0,.014,hz-rd.y)*.8);
 vec3 col=sky;
 if(rd.y<-.004){
  float tg=-3.4/rd.y;vec2 gp=rd.xz*tg;gp.y+=travel;vec3 gr=mix(zen*.62,shd,.35);
  if(city>0.){float town=smoothstep(.42,.7,fbm(gp*.22));vec2 g=gp*5.;float h=hash(g);gr=mix(gr,vec3(.03,.05,.13),city*.8);gr+=city*town*step(.45,h)*smoothstep(.34,.0,length(fract(g)-.5))*vec3(1.,.72,.36)*1.5+city*town*vec3(.22,.13,.05);}
  gr=mix(gr,hor,1.-exp(-tg*.035));
  float a=0.;vec3 acc=vec3(0.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<16;i++){
   float fi=(float(i)+j)/16.;float t=-(.95+fi*.85)/rd.y;vec2 p=rd.xz*t;p.y+=travel;p.x+=time*.02;
   float q=fbm(p*.62);float th=cover+mix(.2,-.03,pow(fi,.7));float de=smoothstep(th,th+.09+min(t*.012,.22),q)*.34;
   float lightq=clamp((q-fbm(p*.62+sd.xz*.16))*3.2+.5,0.,1.);
   vec3 c=mix(shd,lit,clamp(1.-fi*.85+(lightq-.5)*.9,0.,1.));c=mix(c,hor,1.-exp(-t*.055));
   acc+=(1.-a)*de*c;a+=(1.-a)*de;if(a>.97)break;}
  vec3 deck=acc+(1.-a)*gr;col=mix(sky,deck,smoothstep(-.004,-.03,rd.y));
 }
 gl_FragColor=vec4(col,1.);}`, U);
  const rt = new T.WebGLRenderTarget(4, 4, { minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  const blit = quad(`precision highp float;uniform sampler2D t;varying vec2 vUv;void main(){float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5;gl_FragColor=vec4(texture2D(t,vUv).rgb+g/160.,1.);}`, { t: { value: rt.texture } });
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // The plane is the logo: two wings and a keel, each a folded sheet with a little thickness
  const world = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, .1, 100); cam.position.z = 10;
  const P = new T.Group(); world.add(P);
  const tri = (pts, cols) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('color', new T.Float32BufferAttribute(cols.flatMap(c => { const k = new T.Color(c).convertSRGBToLinear(); return [k.r, k.g, k.b]; }), 3)); g.computeVertexNormals(); return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .75, flatShading: true })); };
  const nose = [0, .04, -1.75], W = 1.25;
  for (const s of [-1, 1]) {
    const tip = [s * W, .3, 1.25], inn = [s * .1, .06, 1.02], keel = [0, -.52, .98];
    P.add(tri([nose, tip, inn], ['#ffffff', '#ffffff', '#dfeaff']));
    P.add(tri([[0, .055, -1.7], [s * W * .52, .185, .02 + .35], [s * .105, .075, 1.02]], ['#ffffff', '#f3f8ff', '#cfe0ff']));
    P.add(tri([nose, inn, keel], ['#8fb8ff', '#5b93f5', '#2f69df']));
  }
  P.rotation.order = 'YXZ';
  // Two thin trails from the wing tips
  const tg = new T.BufferGeometry(); const L = 26, tp = [], tc = [];
  for (const s of [-1, 1]) for (let i = 0; i < L; i++) { const z = k => 1.2 + k * .55, w = k => .006 + k * .0016, a = k => (1 - k / L) ** 2 * .55, x = s * W, y = .3; [[i, -1], [i + 1, -1], [i + 1, 1], [i, -1], [i + 1, 1], [i, 1]].forEach(([k, e]) => { tp.push(x + e * w(k), y, z(k)); tc.push(1, 1, 1, a(k)); }); }
  tg.setAttribute('position', new T.Float32BufferAttribute(tp, 3)); tg.setAttribute('color', new T.Float32BufferAttribute(tc, 4));
  const trail = new T.Mesh(tg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false })); P.add(trail);
  const hemi = new T.HemisphereLight(0xffffff, 0x88aaff, .62), key = new T.DirectionalLight(0xffffff, .62); world.add(hemi, key);

  let w = 0, h = 0, scale = innerWidth < 861 ? .55 : .75, slow = 0, travel = 0, last = 0;
  const cur = { x: 0, y: 0, s: .5, r: [0, .2, 0] }; let first = true;
  function size() { w = innerWidth; h = innerHeight; const pr = Math.min(devicePixelRatio, w < 861 ? 1.5 : 2); R.setPixelRatio(pr); R.setSize(w, h, false); rt.setSize(Math.max(2, w * scale | 0), Math.max(2, h * scale | 0)); U.res.value.set(rt.width, rt.height); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  size(); onResize(size);
  let lost = false; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; }); cv.addEventListener('webglcontextrestored', () => { lost = false; size(); });
  draw3d = (now, at, win, ptr, hidden) => {
    const dt = Math.min(.05, (now - last) / 1000 || .016); 
    if (last && !calm && now - last < 200) { slow = slow * .95 + (now - last) * .05; if (slow > 30 && scale > .32) { scale *= .8; slow = 16; size(); } }
    last = now; if (hidden || lost) return;
    const i = Math.min(7, Math.floor(at)), t = ease(at - i), A = moods[i], B = moods[i + 1];
    ['zen', 'hor', 'lit', 'shd', 'sunC'].forEach((k, n) => U[k].value.set(...A.v[n].map((v, j) => mix(v, B.v[n][j], t))));
    U.sun.value.set(mix(A.sun[0], B.sun[0], t), mix(A.sun[1], B.sun[1], t)); for (const k of ['cover', 'star', 'city']) U[k].value = mix(A[k], B[k], t);
    boost *= Math.exp(-dt * 1.3); if (!calm) travel += dt * (.42 + boost * 7);
    U.travel.value = travel + at * 5; U.time.value = calm ? 0 : now / 1000; U.look.value.set(ptr[0], ptr[1]);
    const phone = w < 861, get = q => { const p = poses[q]; let x = p.x, y = p.y, s = p.s; if (p.win) { x = win[0]; y = win[1]; s = win[2]; } else if (phone && p.m) [x, y, s] = p.m; return { x, y, s, r: p.r }; };
    const a = get(i), b = get(i + 1), k = first || calm ? 1 : 1 - Math.exp(-dt * 5); first = false;
    const arc = Math.sin(t * Math.PI); // swing through the middle between two stops
    cur.x = mix(cur.x, mix(a.x, b.x, t), k); cur.y = mix(cur.y, mix(a.y, b.y, t) + arc * .1, k); cur.s = mix(cur.s, mix(a.s, b.s, t) * (1 - arc * .12), k);
    const dir = Math.sign(b.x - a.x) * arc;
    cur.r = cur.r.map((v, j) => mix(v, mix(a.r[j], b.r[j], t) + (j === 2 ? -dir * .75 : j === 0 ? -dir * .35 : 0), k));
    const hh = Math.tan(17.5 * Math.PI / 180) * 10, bob = calm ? 0 : Math.sin(now / 900) * .05;
    P.position.set(cur.x * hh * cam.aspect, cur.y * hh + bob, -boost * 3); P.scale.setScalar(cur.s * (phone ? 1 : clamp(w / 1300, .7, 1.15)));
    P.rotation.set(cur.r[1] + ptr[1] * .12 + bob * .5, cur.r[0] - ptr[0] * .22, cur.r[2] - ptr[0] * .3 + Math.sin(now / 1300) * .04 * !calm); U.roll.value = cur.r[2] * .06;
    P.visible = at < 6.95 ? true : at > 7.25; const landing = at > 6.6 && at < 7.6 ? Math.abs(at - 7.1) : 1; P.scale.multiplyScalar(clamp(landing * 2.5, .02, 1));
    trail.material.opacity = 1;
    const sc = U.sunC.value, li = U.lit.value; key.color.setRGB(sc.x, sc.y, sc.z); key.position.set(U.sun.value.x * 6, 3, 2.5); hemi.color.setRGB(li.x, li.y, li.z); hemi.groundColor.setRGB(mix(U.shd.value.x, li.x, .45), mix(U.shd.value.y, li.y, .45), mix(U.shd.value.z, li.z, .5));
    R.setRenderTarget(rt); R.render(skyScene, flat); R.setRenderTarget(null); R.render(blit, flat); R.render(world, cam);
  };
}
try { if (window.THREE) initSky(); } catch (e) { console.warn('3D sky unavailable, using the gradient', e); }

/* ---------- 3. Loop ---------- */
const hero = $('top'), bez = $('bezel'), win = $('win'), join = $('waitlist');
let ptr = [0, 0], tgt = [0, 0], W0 = null, prev = -1;
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') tgt = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; }, { passive: true });
const measure = () => { const b = win.getBoundingClientRect(), t = hero.getBoundingClientRect().top; W0 = { x: b.left, y: b.top - Math.max(t, -(hero.offsetHeight - innerHeight)) * (t > 0 ? 1 : 0), w: win.offsetWidth, h: win.offsetHeight }; prev = -1; };
onResize(measure); measure(); document.fonts && document.fonts.ready.then(measure);
const prog = el => { const b = el.getBoundingClientRect(); return clamp(-b.top / Math.max(1, b.height - innerHeight)); };

function frame(now) {
  if (lenis) lenis.raf(now);
  const vw = innerWidth, vh = innerHeight, hp = prog(hero), e = ease(seg(hp, .02, .55));
  ptr = ptr.map((v, i) => mix(v, calm ? 0 : tgt[i], .06));
  // Window opens out to the full sky
  const l = W0.x * (1 - e), tp = W0.y * (1 - e), r = (vw - W0.x - W0.w) * (1 - e), bt = (vh - W0.y - W0.h) * (1 - e);
  const rw = vw - l - r, rh = vh - tp - bt, rx = rw * .46 * (1 - e), ry = rh * .33 * (1 - e);
  cv.style.clipPath = e >= 1 ? 'none' : `inset(${tp}px ${r}px ${bt}px ${l}px round ${rx}px / ${ry}px)`;
  bez.style.cssText = e >= 1 ? 'display:none' : `left:${l}px;top:${tp}px;width:${rw}px;height:${rh}px;border-radius:${rx}px/${ry}px;opacity:${1 - seg(e, .5, 1)}`;
  $('heroIn').style.cssText = `opacity:${1 - seg(hp, .03, .2)};transform:translateY(${-hp * 90}px);visibility:${hp > .22 ? 'hidden' : 'visible'}`;
  $('hint').style.opacity = 1 - seg(hp, 0, .06); if (hp > .03) win.classList.add('up');
  const c = seg(hp, .5, .66); $('come').style.cssText = `opacity:${c};transform:translateY(${(1 - c) * 40}px)`;
  // Where we are on the trip: 0 hero, 1 to 7 scenes, 8 closing
  let at = 0;
  scenes.forEach((s, i) => { const b = s.getBoundingClientRect(); if (b.top < vh) { at = i + clamp(1 - b.top / vh); const p = clamp(-b.top / (b.height - vh)); if (b.bottom > 0) { play[i](calm ? 1 : p); const vis = seg(b.top, vh * .75, vh * .1), gone = seg(b.bottom, vh * .15, vh * .8); s.firstElementChild.firstElementChild.style.opacity = Math.min(vis, gone); } } });
  const jb = join.getBoundingClientRect(); if (jb.top < vh) at = 8;
  const lb = $('land').getBoundingClientRect(), covered = lb.top <= 0 && lb.bottom >= vh;
  const cx = (l + rw / 2) / vw * 2 - 1, cy = 1 - (tp + rh / 2) / vh * 2;
  if (draw3d) draw3d(now, at, [cx, cy - e * .32, mix(W0.w / 640, vw < 861 ? .62 : 1.05, e)], ptr, covered);
  const tb = $('trip').getBoundingClientRect(), tpg = clamp((vh * .5 - tb.top) / (tb.height - vh * .5));
  $('hud').classList.toggle('on', tb.top < vh * .3 && lb.top > vh * .85);
  $('trk').children[0].style.width = tpg * 100 + '%'; $('trk').children[1].style.left = tpg * 100 + '%';
  document.body.classList.toggle('onsky', (e > .8 && lb.top > 46) || $('teams').getBoundingClientRect().top < 46 && jb.bottom > 46);
  const sb = $('sleep').getBoundingClientRect(), lit = calm ? 999 : seg(-sb.top, -vh * .8, sb.height - vh * .5) * words.length; words.forEach((el, i) => el.classList.toggle('lit', i < lit));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
}
