/* Front page: content, animations and booking */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { waNum, ymd, clinicNow, weekday, freeTimes, toMin } = SSU;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const t12 = t => { if (t === '23:59') return 'midnight'; const h = +t.slice(0, 2); return `${h % 12 || 12}:${t.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`; };
const dLong = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let D = null, ME = null;
const safeUrl = u => /^(https:|data:image\/(webp|jpeg|png);|assets\/)/.test(u || '') ? u : 'assets/hero.webp';
const doctor = id => D.doctors.find(d => d.id === id);

/* Every replaceable picture on the site */
const PICS = { hero: ['Main picture', 'hero', 'A white tooth above a blue smile, like the Smile Saver logo'], before: ['Before smile', 'before', 'A smile before treatment'], after: ['After smile', 'after', 'The same smile after treatment'], about1: ['Why us, large', 'tray', 'Dental instruments on a tray'], about2: ['Why us, small', 'checkup', 'A tooth and a dental mirror'], banner: ['Bottom banner', 'banner', ''], login: ['Log in page', 'hero', ''] };
const picUrl = k => safeUrl(D.site['pic_' + k] || `assets/${PICS[k][1]}.webp`);
const editBtn = (kind, id, label) => `<button class="editpic" type="button" data-edit="${kind}" data-id="${esc(id)}" aria-label="Change picture: ${esc(label)}">Change picture</button>`;

/* Every text on the site. Defaults come from index.html; doctors' changes are saved as txt_<key>. */
const T0 = {}, TAGS = {}; $$('[data-t]').forEach(e => { const k = e.dataset.t; T0[k] = e.textContent; TAGS[k] = e.closest('.btn') ? 'Button' : e.closest('.chip') ? 'Small label' : /^H[12]$/.test(e.tagName) || e.closest('h1') ? 'Heading' : /^(H3|B|DT)$/.test(e.tagName) ? 'Title' : e.tagName === 'LI' ? 'Point' : 'Text'; });
['Doctors to choose from', 'Treatments', 'Days open each week', 'Hours a day to book online'].forEach((t, i) => { T0['stats.' + (i + 1)] = t; TAGS['stats.' + (i + 1)] = 'Label ' + (i + 1); });
const tx = k => D.site['txt_' + k] ?? T0[k];
const SECTIONS = [['top', 'Top bar', []], ['hero', 'Front page opening', ['hero']], ['stats', 'Numbers', []], ['services', 'Treatments', []], ['smiles', 'Before and after', ['before', 'after']], ['about', 'Why Smile Saver', ['about1', 'about2']], ['doctors', 'Doctors', []], ['reviews', 'Patient reviews', []], ['gallery', 'Clinic gallery', []], ['book', 'Appointment form', []], ['contact', 'Visit us', []], ['faq', 'Questions', []], ['cta', 'Bottom banner', ['banner']], ['footer', 'Footer', []], ['login', 'Log in page', ['login']], ['privacy', 'Privacy page', []], ['terms', 'Terms page', []]];
let toastT; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3600); }
function modal(html) { const d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); return d; }
function ask(title, text, yes, danger) { return new Promise(r => { const d = modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="btn ghost" value="n">Go back</button><button class="btn ${danger ? 'red' : ''}" value="y">${esc(yes)}</button></div>`); let a = false; $$('button', d).forEach(b => b.onclick = () => { a = b.value === 'y'; d.close(); }); d.addEventListener('close', () => r(a), { once: true }); }); }
async function busy(btn, fn) { btn.disabled = true; btn.classList.add('load'); try { return await fn(); } finally { btn.disabled = false; btn.classList.remove('load'); } }

/* Pick a picture, shrink it, upload it */
function pickPicture(max = 1600) { return new Promise((res, rej) => { const p = $('#picker'); p.value = ''; p.onchange = async () => { const f = p.files[0]; if (!f) return; try { const bmp = await createImageBitmap(f); const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = bmp.width * k; c.height = bmp.height * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); let b = await new Promise(r => c.toBlob(r, 'image/webp', .84)); if (!b || b.type !== 'image/webp') b = await new Promise(r => c.toBlob(r, 'image/jpeg', .86)); toast('Uploading picture…'); res(await Store.upload(b)); } catch (e) { rej(/decode|source|image/i.test(e.message) ? new Error('That file could not be opened as a picture. Use a JPG or PNG.') : e); } }; p.click(); }); }
async function changePic(kind, id) {
  try { const url = await pickPicture();
    if (kind === 'site') await Store.saveSite({ ['pic_' + id]: url }); else if (kind === 'treat') await Store.saveTreatment({ id, image: url }); else if (kind === 'doc') await Store.saveDoctor({ photo: url });
    await refresh(); toast('Picture changed.'); window.redrawAccount?.();
  } catch (e) { toast(e.message); } }

/* ---------- drawing the page from data ---------- */
function drawSite() {
  const s = D.site;
  $$('[data-t]').forEach(e => { const v = tx(e.dataset.t); e.textContent = v; e.hidden = !v; });
  $('.hero h1').setAttribute('aria-label', $$('.hero h1 [data-t]').map(e => e.textContent).join(' '));
  $$('[data-site]').forEach(e => e.textContent = s[e.dataset.site] || '');
  $$('[data-tel]').forEach(e => { e.href = 'tel:' + (s.phone || '').replace(/[^\d+]/g, ''); if (e.classList.contains('tel') || e.classList.contains('line')) e.textContent = s.phone || ''; });
  $('#mailLink').textContent = s.email || ''; $('#mailLink').href = 'mailto:' + (s.email || '');
  $('#mapLink').href = /^https:\/\//.test(s.maps_url || '') ? s.maps_url : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Smile Saver ' + (s.address || ''));
  const wa = (s.whatsapp || '').replace(/\D/g, ''); $('#wa').hidden = !wa; $('#wa').href = 'https://wa.me/' + wa;
  $$('[data-pic]').forEach(f => { const k = f.dataset.pic; f.innerHTML = `<img src="${esc(picUrl(k))}" alt="${esc(D.site['pic_' + k] ? PICS[k][0] : PICS[k][2])}">` + editBtn('site', k, PICS[k][0]); });
  document.body.classList.toggle('is-doctor', ME?.role === 'doctor');
  $('#acctLabel').textContent = ME ? 'Account' : 'Log in'; $('#yr').textContent = clinicNow().getFullYear();
}
function drawTreatments() {
  const list = D.treatments.filter(t => t.published);
  $('#cards').innerHTML = list.map((t, i) => `<article class="card rv" style="--d:${i % 3 * .09}s"><figure class="pic"><img src="${esc(safeUrl(t.image))}" alt="" loading="lazy">${editBtn('treat', t.id, t.title)}</figure><div><h3>${esc(t.title)}</h3><p>${esc(t.summary)}</p><button class="go" data-treat="${esc(t.id)}">Book this treatment <svg class="ar" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div></article>`).join('') || '<p class="empty">Treatments will be listed here soon.</p>';
  const open = new Set(D.doctors.flatMap(d => d.days)).size;
  $('#stats').innerHTML = [D.doctors.length, list.length, open, 24].map((n, i) => [n, esc(tx('stats.' + (i + 1)))]).map(([n, l]) => `<div><b data-n="${n}">${n}</b><span>${l}</span></div>`).join('');
}
const initials = n => n.replace(/^Dr\.?\s*/, '').split(/\s+/).map(w => w[0]).join('').slice(0, 3);
function drawDoctors() {
  $('#docs').innerHTML = D.doctors.map(d => `<article class="doc"><figure class="pic portrait rv">${d.photo ? `<img src="${esc(safeUrl(d.photo))}" alt="${esc(d.name)}">` : `<div class="mono" aria-hidden="true"><img src="assets/icon-white.svg" alt=""><b>${esc(initials(d.name))}</b></div>`}${ME?.doctor_id === d.id ? editBtn('doc', d.id, d.name) : ''}<figcaption class="plate">${esc(d.title)}</figcaption></figure>
  <div class="rv" style="--d:.12s"><span class="chip blue">Meet the doctor</span><h2 style="margin-top:16px">${esc(d.name)}</h2><p class="bio">${esc(d.bio)}</p>${d.quals?.length ? `<ul class="quals">${d.quals.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}<div class="wk">${[1, 2, 3, 4, 5, 6, 0].map(i => `<span class="${d.days.includes(i) ? 'y' : ''}">${DAYS[i].slice(0, 3)}</span>`).join('')}<em>${t12(d.start_time)} to ${t12(d.end_time)}</em></div>${d.busy ? '<p class="st no" style="display:inline-block;margin:0 10px 0 0">Busy now</p>' : ''}<button class="btn" ${d.busy ? 'disabled' : ''} data-doc="${esc(d.id)}">Book with ${esc(d.name)}</button></div></article>`).join('');
  const today = clinicNow().getDay();
  $('#hours').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => { const w = D.doctors.filter(d => d.days.includes(i)); return `<tr class="${i === today ? 'now' : ''}"><td>${DAYS[i]}${i === today ? ' (today)' : ''}</td><td>${w.length ? t12(w.map(d => d.start_time).sort()[0]) + ' to ' + t12(w.map(d => d.end_time).sort().pop()) : 'Closed'}</td></tr>`; }).join('');
}
function drawGallery() { $('#gallery').hidden = !D.gallery.length; $('#galGrid').innerHTML = D.gallery.map((g, i) => `<figure class="pic rv" style="--d:${i % 3 * .08}s"><img src="${esc(safeUrl(g.url))}" alt="${esc(g.caption || 'Inside the clinic')}" loading="lazy">${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ''}</figure>`).join(''); }

/* Reviews carousel */
let playing = !calm, revTimer;
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>';
function drawReviews() {
  const r = D.reviews.filter(x => x.published), sample = r.some(x => x.sample);
  $('#revNote').textContent = sample ? 'Sample reviews to show the layout. Real ones appear after patients visit.' : r.length ? 'Written by patients after their visit.' : 'Reviews appear here after patients visit.';
  $('#track').innerHTML = r.map(x => `<article class="rev"><span class="stars" role="img" aria-label="${+x.rating} out of 5">${'★'.repeat(x.rating)}${'☆'.repeat(5 - x.rating)}</span><p>${esc(x.text)}</p><footer><span class="av">${esc((x.name || 'P')[0])}</span><span><b>${esc(x.name)}</b>${esc(x.treatment)}</span></footer></article>`).join('') || '<div class="empty" style="flex:1"><p>No reviews yet. If you have visited us, log in to leave the first one.</p><a class="btn" href="#account">Log in</a></div>';
  $('.ctl').hidden = r.length < 2; $('#dots').innerHTML = r.length > 1 ? r.map((_, i) => `<button data-i="${i}" aria-label="Review ${i + 1}"></button>`).join('') : ''; dots();
}
const revStep = () => { const t = $('#track'), c = t.children; return c.length > 1 ? c[1].offsetLeft - c[0].offsetLeft : t.clientWidth; };
const revAt = () => { const t = $('#track'); return t.scrollLeft + t.clientWidth >= t.scrollWidth - 6 ? Math.max(0, t.children.length - Math.round(t.clientWidth / revStep())) : Math.round(t.scrollLeft / revStep()); };
function revGo(i) { const t = $('#track'), last = Math.max(0, t.children.length - Math.round(t.clientWidth / revStep())); if (i > last) i = 0; if (i < 0) i = last; t.scrollTo({ left: i * revStep(), behavior: calm ? 'auto' : 'smooth' }); }
function dots() { const last = $('#track').children.length - Math.round($('#track').clientWidth / revStep()), at = revAt(); $$('#dots button').forEach((b, i) => { b.hidden = i > last; b.classList.toggle('on', i === at); }); }
function revPlay(on) { playing = on; clearInterval(revTimer); if (on) revTimer = setInterval(() => { if (!document.hidden && !$('#v-home').hidden && !$('#track').matches(':hover,:focus-within')) revGo(revAt() + 1); }, 4200); $('#rPause').innerHTML = on ? PAUSE : PLAY; $('#rPause').setAttribute('aria-label', on ? 'Pause reviews' : 'Play reviews'); }
$('#rPause').onclick = () => revPlay(!playing); $('#rNext').onclick = () => revGo(revAt() + 1); $('#rPrev').onclick = () => revGo(revAt() - 1);
$('#dots').onclick = e => e.target.dataset.i && revGo(+e.target.dataset.i); $('#track').addEventListener('scroll', dots, { passive: true });
$('#track').onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); revGo(revAt() + (e.key === 'ArrowRight' ? 1 : -1)); } };

/* Questions */
const FAQ0 = [['Do I need an account to book?', 'No. Fill in the booking form with your name and WhatsApp number and you will get a booking number. An account is useful if you want to see all your visits in one place.'], ['How do I know my booking is confirmed?', 'You get a booking number straight away, and the doctor then confirms your time on WhatsApp. Use “Find my booking” with your booking number and WhatsApp number to see its status.'], ['Can I choose which doctor I see?', 'Yes. You can book with Dr. Syed Ali Raza or Dr. Samiullah, and ask for the day and time you want. The doctor confirms it or asks you for another time.'], ['Will I pay online?', 'No. Nothing is charged on this website. You pay at the clinic after the doctor has explained your plan.'], ['How do I cancel or change my visit?', 'Cancel from “Find my booking” or from your account, then book a new time. You can also call the clinic and we will move it for you.'], ['How often should I have a check-up?', 'It depends on your teeth and gums. Many people come every six months; your doctor will tell you what suits you.']];
const faqList = () => { try { return D.site.faq ? JSON.parse(D.site.faq) : FAQ0; } catch { return FAQ0; } };
const drawFaq = () => $('#faqs').innerHTML = faqList().map(([q, a], i) => `<div class="q ${i ? '' : 'open'}"><button aria-expanded="${!i}" aria-controls="fa${i}">${esc(q)}<i></i></button><div class="a" id="fa${i}"><div><p>${esc(a)}</p></div></div></div>`).join('');
$('#faqs').onclick = e => { const b = e.target.closest('button'); if (!b) return; const q = b.parentNode, on = !q.classList.contains('open'); $$('.q.open').forEach(x => { x.classList.remove('open'); $('button', x).ariaExpanded = 'false'; }); q.classList.toggle('open', on); b.ariaExpanded = String(on); };

/* ---------- booking form ---------- */
const B = { date: '', time: '' }; let bookTok = 0;
const nextDays = (n = 21) => Array.from({ length: n }, (_, i) => { const d = clinicNow(); d.setDate(d.getDate() + i); return ymd(d); });
const isOff = (doc, date) => D.daysoff.some(o => o.doctor_id === doc && o.date === date);
function fillBooking() {
  const T = $('#bTreat'), C = $('#bDoc'), tv = T.value, dv = C.value;
  T.innerHTML = '<option value="">Choose a treatment</option>' + D.treatments.filter(t => t.published).map(t => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('');
  C.innerHTML = '<option value="">Choose a doctor</option>' + D.doctors.map(d => `<option value="${esc(d.id)}">${esc(d.name)}${d.busy ? ' (busy now)' : ''}</option>`).join('');
  T.value = tv; C.value = dv; if (T.selectedIndex < 0) T.value = ''; if (C.selectedIndex < 0) C.value = '';
  if (ME?.role === 'patient') { $('#bookAs').hidden = false; $('#bookAs').textContent = `Booking as ${ME.name}. This visit will show in your account.`; for (const [k, v] of [['#bName', ME.name], ['#bPhone', ME.phone], ['#bEmail', ME.email]]) if (!$(k).value) $(k).value = v || ''; } else $('#bookAs').hidden = true;
  drawDays();
}
function drawDays() {
  const doc = doctor($('#bDoc').value), t = D.treatments.find(x => x.id === $('#bTreat').value);
  $('#days').innerHTML = nextDays().map((d, i) => { const x = new Date(d + 'T12:00:00'), no = doc && (doc.busy || (!i && !freeTimes(doc, d, [], doc.slot_minutes, false).length) || !doc.days.includes(x.getDay()) || isOff(doc.id, d)); return `<button type="button" data-d="${d}" ${no ? 'disabled' : ''} aria-pressed="${B.date === d}" aria-label="${dLong(d)}">${i ? DAYS[x.getDay()].slice(0, 3) : 'Today'}<b>${x.getDate()}</b>${x.toLocaleDateString('en-GB', { month: 'short' })}</button>`; }).join('');
  const cur = B.date && $(`#days [data-d="${B.date}"]`); if (B.date && (!cur || cur.disabled)) { B.date = ''; B.time = ''; cur?.setAttribute('aria-pressed', 'false'); }
  drawTimes();
}
async function drawTimes() {
  const box = $('#times'), doc = doctor($('#bDoc').value), t = D.treatments.find(x => x.id === $('#bTreat').value), tok = ++bookTok;
  if (!t || !doc) return box.textContent = 'Choose a treatment and a doctor to see free times.';
  if (doc.busy) return box.textContent = `${doc.name} is not taking bookings right now. Choose the other doctor or call the clinic.`;
  if (!B.date) return box.textContent = 'Choose a day to see free times.';
  let taken; try { taken = await Store.taken(doc.id, B.date); } catch { if (tok === bookTok) box.textContent = 'Times could not be loaded. Check your connection and pick the day again.'; return; }
  if (tok !== bookTok) return; const free = freeTimes(doc, B.date, taken, doc.slot_minutes, isOff(doc.id, B.date)); if (!free.includes(B.time)) B.time = '';
  box.innerHTML = free.map((x, i) => `<button type="button" data-t="${x}" style="animation-delay:${i * 18}ms" aria-pressed="${B.time === x}">${t12(x)}</button>`).join('') || (B.date === ymd(clinicNow()) ? `${esc(doc.name)} has no more times today. Choose another day.` : `${esc(doc.name)} is busy on this day. Try another day.`);
}
function bookFormOn() {
  const f = $('#bf'); f.onchange = e => { if (e.target.matches('#bTreat,#bDoc')) drawDays(); e.target.closest('label')?.classList.remove('bad'); }; f.oninput = e => { e.target.closest('label')?.classList.remove('bad'); hot(); };
  $('#days').onclick = e => { const b = e.target.closest('button'); if (!b) return; B.date = b.dataset.d; B.time = ''; $$('#days button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#timeErr').classList.remove('bad'); drawTimes(); };
  $('#times').onclick = e => { const b = e.target.closest('button'); if (!b) return; B.time = b.dataset.t; $$('#times button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#timeErr').classList.remove('bad'); };
  f.onsubmit = async e => {
    e.preventDefault(); $('#bErr').textContent = ''; const v = id => $(id).value.trim();
    const checks = [['#bTreat', v('#bTreat')], ['#bDoc', v('#bDoc')], ['#bName', v('#bName').length > 1], ['#bPhone', !!waNum(v('#bPhone'))], ['#bEmail', !v('#bEmail') || /^\S+@\S+\.\S+$/.test(v('#bEmail'))]];
    checks.forEach(([id, good]) => $(id).closest('label').classList.toggle('bad', !good)); $('#timeErr').classList.toggle('bad', !B.date || !B.time);
    const bad = checks.find(c => !c[1]); if (bad) return $(bad[0]).focus(); if (!B.time) return $('#days button:not(:disabled)')?.focus();
    const btn = $('#bGo'); btn.lastChild.textContent = 'Booking your time…';
    try { const a = await busy(btn, async () => { const [r] = await Promise.all([Store.book({ treatment_id: v('#bTreat'), doctor_id: v('#bDoc'), date: B.date, time: B.time, name: v('#bName'), phone: v('#bPhone'), email: v('#bEmail'), note: v('#bNote') }), new Promise(r => setTimeout(r, 700))]); return r; }); showDone(a); }
    catch (x) { $('#bErr').textContent = x.message; drawTimes(); } finally { btn.lastChild.textContent = 'Book appointment'; }
  };
}
const summary = a => `<dl class="sum">${[['Doctor', doctor(a.doctor_id)?.name], ['Treatment', a.treatment], ['Day', dLong(a.date)], ['Time', t12(a.time)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
function showDone(a) {
  const f = $('#bf'); f.hidden = true; const d = document.createElement('div'); d.className = 'done'; d.tabIndex = -1;
  d.innerHTML = `<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" pathLength="100"/><path pathLength="100" d="M30 52l14 14 27-30"/></svg><h2>Booking received</h2><p>The doctor will confirm your time. Keep this booking number to check or cancel your visit.</p><div class="ref">${esc(a.ref)}</div>${summary(a)}<div class="row"><button class="btn ghost" data-copy="${esc(a.ref)}">Copy number</button><button class="btn" id="again">Book another</button></div>`;
  $('#bookmain').append(d); d.focus({ preventScroll: true }); $('#book').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); f.reset(); B.date = B.time = ''; hot(); nextFree();
  $('#again', d).onclick = () => { d.remove(); f.hidden = false; fillBooking(); };
}
function startBooking(t, d) { $('.done')?.remove(); $('#bf').hidden = false; if (t) $('#bTreat').value = t; if (d) $('#bDoc').value = d; $$('#bf .bad').forEach(e => e.classList.remove('bad')); drawDays(); go('book'); }
async function nextFree() {
  const el = $('#nextFree');
  for (const date of nextDays(14)) { let best; for (const d of D.doctors) { if (d.busy || isOff(d.id, date) || !d.days.includes(weekday(date))) continue; const f = freeTimes(d, date, await Store.taken(d.id, date).catch(() => []), d.slot_minutes)[0]; if (f && (!best || f < best.f)) best = { f, d }; }
    if (best) { const x = nextDays(2); $('b', el).textContent = (date === x[0] ? 'Today' : date === x[1] ? 'Tomorrow' : new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long' })) + ', ' + t12(best.f); el.lastElementChild.textContent = 'with ' + best.d.name; return; } }
  $('b', el).textContent = 'Call the clinic'; el.lastElementChild.textContent = '';
}
/* keep a half-filled form when the page is updated */
const bIds = ['bTreat', 'bDoc', 'bName', 'bPhone', 'bEmail', 'bNote'];
function hot() { window.claude?.hot?.snapshot(() => ({ f: Object.fromEntries(bIds.map(i => [i, $('#' + i).value])), date: B.date, time: B.time })); }

/* ---------- motion ---------- */
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
const counts = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; counts.unobserve(e.target); const n = +e.target.dataset.n, s = performance.now(); if (calm) return; const tick = t => { const k = Math.min(1, (t - s) / 1500); e.target.textContent = Math.round(n * (1 - (1 - k) ** 4)); if (k < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }), { threshold: .6 });
const watch = () => { $$('.rv:not(.in)').forEach(e => seen.observe(e)); $$('[data-n]').forEach(e => counts.observe(e)); };
let tick = false; function onScroll() { if (tick) return; tick = true; requestAnimationFrame(() => { tick = false; const y = scrollY, h = document.documentElement.scrollHeight - innerHeight; $('#head').classList.toggle('on', y > 50); $('#totop').classList.toggle('on', y > 600); $('#prog').setAttribute('stroke-dasharray', `${h > 0 ? Math.min(100, y / h * 100) : 0} 100`);
  if (!calm && !$('#v-home').hidden) $$('[data-par]').forEach(e => { const r = e.parentNode.getBoundingClientRect(), k = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; if (Math.abs(k) < 1.3) e.style.translate = `0 ${(k * +e.dataset.par * 2).toFixed(1)}px`; });
  let cur = 'home'; for (const a of $$('#nav a')) { const s = $(a.hash); if (s && s.getBoundingClientRect().top < innerHeight * .4) cur = a.hash.slice(1); } $$('#nav a').forEach(a => a.classList.toggle('on', !$('#v-home').hidden && a.hash === '#' + cur)); }); }
addEventListener('scroll', onScroll, { passive: true }); $('#totop').onclick = () => scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
if (!calm && matchMedia('(hover:hover)').matches) $('#heropic').onpointermove = e => { const r = e.currentTarget.getBoundingClientRect(), i = $('.pic img', e.currentTarget); i.style.translate = `${((e.clientX - r.left) / r.width - .5) * -22}px ${((e.clientY - r.top) / r.height - .5) * -22}px`; };

/* before and after slider */
{ const c = $('#cmp'), g = $('#grip'); let x = 50, drag = false, touched = false;
  const set = v => { x = Math.max(0, Math.min(100, v)); c.style.setProperty('--x', x + '%'); g.setAttribute('aria-valuenow', Math.round(x)); };
  const at = e => { const r = c.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); };
  c.onpointerdown = e => { if (e.target.closest('.editpic')) return; drag = touched = true; c.setPointerCapture(e.pointerId); at(e); }; c.onpointermove = e => drag && at(e); c.onpointerup = c.onpointercancel = () => drag = false;
  g.onkeydown = e => { const k = { ArrowLeft: -4, ArrowRight: 4 }[e.key]; if (k) { e.preventDefault(); touched = true; set(x + k); } };
  const hint = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; hint.disconnect(); if (calm) return; const s = performance.now(); const step = t => { if (touched) return; const k = Math.min(1, (t - s - 500) / 2400); if (k > 0) set(50 + Math.sin(k * Math.PI * 2) * 32 * (1 - k * .3)); if (k < 1) requestAnimationFrame(step); else set(50); }; requestAnimationFrame(step); }, { threshold: .5 }); hint.observe(c); }

/* ---------- moving between pages ---------- */
const VIEWS = ['account', 'visit', 'privacy', 'terms'];
function show() {
  const h = location.hash.slice(1) || 'home', v = VIEWS.includes(h) ? h : 'home'; closeNav();
  $$('.view').forEach(e => e.hidden = e.id !== 'v-' + v);
  if (v !== 'home') { scrollTo({ top: 0, behavior: 'instant' }); if (v === 'account') window.drawAccount?.(); if (v === 'visit') window.drawVisit?.(); }
  else { const t = document.getElementById(h); if (h === 'home') scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); else if (t && !t.hidden) requestAnimationFrame(() => t.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })); }
  onScroll();
}
function go(h) { if (location.hash === '#' + h) show(); else location.hash = h; }
function closeNav() { $('#nav').classList.remove('open'); $('#burger').ariaExpanded = 'false'; }
$('#burger').onclick = () => { document.documentElement.style.setProperty('--navtop', $('#head').getBoundingClientRect().bottom + 'px'); $('#burger').ariaExpanded = String($('#nav').classList.toggle('open')); };
addEventListener('hashchange', show); addEventListener('keydown', e => e.key === 'Escape' && closeNav());
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (a && a.hash !== '#main') { e.preventDefault(); return go(a.hash.slice(1)); }
  const ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); return changePic(ed.dataset.edit, ed.dataset.id); }
  const sc = e.target.closest('[data-sec]'); if (sc) { tab = 'edit'; openSec = sc.dataset.sec; return go('account'); }
  const t = e.target.closest('[data-treat]'); if (t) return startBooking(t.dataset.treat); const d = e.target.closest('[data-doc]'); if (d) return startBooking('', d.dataset.doc);
  const c = e.target.closest('[data-copy]'); if (c) navigator.clipboard.writeText(c.dataset.copy).then(() => toast('Copied.'), () => toast('Select the number and copy it by hand.'));
});

/* ---------- start ---------- */
async function refresh() { ME = await Store.user(); D = await Store.load(); D.doctors.sort((a, b) => a.sort - b.sort); drawSite(); drawTreatments(); drawDoctors(); drawGallery(); drawReviews(); drawFaq(); fillBooking(); watch(); nextFree(); }
async function start(saved) {
  bookFormOn(); revPlay(playing);
  try { await Store.init(); await refresh(); } catch (e) { console.error(e); toast('The site could not load its information. Check your connection and refresh.'); $$('.rv').forEach(x => x.classList.add('in')); return; }
  if (saved?.f) { for (const i of bIds) if (saved.f[i]) $('#' + i).value = saved.f[i]; B.date = saved.date || ''; B.time = saved.time || ''; drawDays(); }
  if (window.NEW_PASSWORD) go('account'); else if (location.hash.length > 1) show(); onScroll();
}
addEventListener('newpassword', () => go('account'));
addEventListener('DOMContentLoaded', () => { const h = window.claude?.hot; h?.ready ? h.ready(start) : start(); });
