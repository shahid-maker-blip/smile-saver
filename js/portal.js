/* Find my booking, patient account and doctor account */
const STAT = { pending: 'Waiting for the clinic', confirmed: 'Confirmed', completed: 'Done', cancelled: 'Cancelled' };
const BADNUM = 'Enter a full WhatsApp number, like 0300 1234567.';
/* Opens WhatsApp with the message written. The doctor presses Send. */
const isSample = p => waNum(p) === '923000000000';
function waText(a, busy) {
  const s = D.site; if (busy) return `Assalam o Alaikum ${a.name},\n\n${doctor(a.doctor_id)?.name} is busy on ${dLong(a.date)} at ${t12(a.time)}, so we cannot see you at that time. Please reply here with another day or time that suits you.\n\nSmile Saver Dental Clinic`;
  return [`Assalam o Alaikum ${a.name},`, '', 'Your appointment at Smile Saver Dental Clinic is confirmed.', '', `Doctor: ${doctor(a.doctor_id)?.name}`, `Treatment: ${a.treatment}`, `Day: ${dLong(a.date)}`, `Time: ${t12(a.time)}`, `Booking number: ${a.ref}`, ...(s.address && !s.address.startsWith('Add the clinic') ? [`Address: ${s.address}`] : []), '', 'If you need to change it, please reply here' + (s.phone && !isSample(s.phone) ? ` or call ${s.phone}.` : '.')].join('\n');
}
const waUrl = (n, text) => `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
/* On Android this opens the WhatsApp Business app, even if personal WhatsApp is installed too */
const ANDROID = /Android/i.test(navigator.userAgent), PHONE = ANDROID || /iPhone|iPad/i.test(navigator.userAgent);
const bizUrl = (n, text) => ANDROID ? `intent://send?phone=${n}&text=${encodeURIComponent(text)}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;end` : waUrl(n, text);
function waLink(a, busy) { const n = waNum(a.phone); return !n || isSample(a.phone) ? '' : bizUrl(n, waText(a, busy)); }
const newTab = ANDROID ? '' : 'target="_blank" rel="noopener"';
/* Always shown after Confirm or I'm busy, so the message can be sent even if WhatsApp did not open by itself */
function waDialog(a, busy, opened) {
  const ok = !!waLink(a), d = modal(`<h2>${busy ? 'Tell the patient you are busy' : 'Send the confirmation'}</h2><p>${opened ? 'WhatsApp should have opened with the message. Press Send there. If it did not open, use the buttons below.' : ok ? 'Open WhatsApp and press Send there.' : isSample(a.phone) ? 'This booking has a made-up sample number. Type a real WhatsApp number to send the message.' : 'This booking’s number does not work with WhatsApp. Type the right number to send the message.'}</p><form><label>Patient’s WhatsApp number <input id="wN" type="tel" value="${ok ? esc(a.phone) : ''}" placeholder="03XX XXXXXXX" maxlength="20"></label><label>Message <textarea id="wT" rows="9">${esc(waText(a, busy))}</textarea></label><p class="formerr" role="alert" id="wE"></p><div class="row" style="justify-content:flex-start"><a class="btn" id="wA" ${newTab}>Open WhatsApp${PHONE ? ' Business' : ''}</a>${PHONE && !ANDROID ? '' : `<a class="btn ghost" id="wW" target="_blank" rel="noopener">${ANDROID ? 'Use another WhatsApp' : 'Open WhatsApp Web'}</a>`}<button type="button" class="btn ghost" id="wC">Copy message</button><button type="button" class="btn ghost" id="wX">Close</button></div></form>`);
  const set = () => { const n = waNum($('#wN').value), t = $('#wT').value, good = n && n !== '923000000000'; for (const [id, u] of [['#wA', bizUrl(n, t)], ['#wW', ANDROID ? waUrl(n, t) : `https://web.whatsapp.com/send?phone=${n}&text=${encodeURIComponent(t)}`]]) if ($(id)) good ? $(id).href = u : $(id).removeAttribute('href'); if (good) $('#wE').textContent = ''; return good; };
  set(); $('#wN').oninput = $('#wT').oninput = set; $('form', d).onsubmit = e => e.preventDefault();
  for (const id of ['#wA', '#wW']) if ($(id)) $(id).onclick = e => { if (!set()) { e.preventDefault(); $('#wE').textContent = BADNUM; $('#wN').focus(); } };
  $('#wC').onclick = () => navigator.clipboard.writeText($('#wT').value).then(() => { $('#wC').textContent = 'Copied'; }, () => { $('#wT').select(); $('#wE').textContent = 'Press Ctrl+C to copy the message.'; });
  $('#wX').onclick = () => d.close();
}
const STAGES = [['first', 'First visit'], ['during', 'During treatment'], ['finished', 'Finished']];
const stageOf = a => a.stage || (a.status === 'completed' ? 'finished' : 'first'), stageName = a => STAGES.find(s => s[0] === stageOf(a))[1];
const st = s => `<span class="st ${s}">${STAT[s]}</span>`;
const todayStr = () => ymd(clinicNow());
const val = (f, n) => f.elements[n].value.trim();
const onForm = (f, fn) => f.onsubmit = async e => { e.preventDefault(); const er = $('.formerr', f); if (er) er.textContent = ''; try { await busy(f.querySelector('.btn:not([type=button])'), () => fn(f)); } catch (x) { er ? er.textContent = x.message : toast(x.message); } };

window.drawVisit = () => {
  $('#visit').innerHTML = `<h1>Find my booking</h1><p class="sub">Enter the booking number you were given and the WhatsApp number you booked with.</p><form style="margin:28px 0"><div class="f2c"><label>Booking number <input name="ref" id="vRef" placeholder="SS-1A2B3C4D" required autocomplete="off"></label><label>WhatsApp number <input name="phone" id="vPhone" type="tel" required></label></div><button class="btn big">Find booking</button><p class="formerr" role="alert"></p></form><div id="vOut"></div>`;
  onForm($('#visit form'), async f => {
    const ref = val(f, 'ref'), phone = val(f, 'phone'), out = $('#vOut'); out.innerHTML = ''; const a = await Store.find(ref, phone), can = ['pending', 'confirmed'].includes(a.status) && a.date >= todayStr();
    out.innerHTML = `<div class="panel"><h2>${esc(a.ref)}</h2><p>${st(a.status)}</p>${summary(a)}${a.doctor_note ? `<p style="margin-top:18px"><b>From the doctor:</b> ${esc(a.doctor_note)}</p>` : ''}${can ? '<button class="btn red" style="margin-top:20px">Cancel this visit</button>' : ''}</div>`;
    const b = $('.btn', out); if (b) b.onclick = async () => { if (!await ask('Cancel this visit?', `${a.treatment} on ${dLong(a.date)} at ${t12(a.time)}. The clinic will see that you are not coming.`, 'Cancel visit', true)) return; try { await Store.cancel(ref, phone); toast('Visit cancelled.'); f.requestSubmit(); nextFree(); } catch (x) { toast(x.message); } };
  });
};

let tab = '', apFilter = 'upcoming', apWho = 'me', apFind = '', authMode = 'in';
window.redrawAccount = () => { if (!$('#v-account').hidden) drawAccount(); };
window.drawAccount = async () => {
  const box = $('#acct'); if (!D) return;
  if (window.NEW_PASSWORD) { box.innerHTML = `<div class="panel thin" style="margin:auto"><h2>Choose a new password</h2><form><label>New password <input type="password" name="pw" minlength="8" autocomplete="new-password" required></label><button class="btn big">Save password</button><p class="formerr" role="alert"></p></form></div>`; return onForm($('form', box), async f => { await Store.newPassword(f.elements.pw.value); toast('Password saved.'); await refresh(); drawAccount(); }); }
  if (!ME) return drawAuth(box); try { await (ME.role === 'doctor' ? drawDoctor(box) : drawPatient(box)); } catch (e) { box.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; }
};

function drawAuth(box) {
  const up = authMode === 'up', L = Store.live;
  box.innerHTML = `<div class="auth"><figure class="pic"><img src="${esc(picUrl('login'))}" alt=""></figure><div><h1>${up ? 'Create your account' : 'Welcome back'}</h1><p class="sub">${up ? 'Keep your visits together, cancel online and book faster next time.' : 'For patients and doctors.'}</p>
  <div class="seg"><button data-m="in" class="${up ? '' : 'on'}">Log in</button><button data-m="up" class="${up ? 'on' : ''}">New patient</button></div>
  <form>${up ? '<label>Full name <input name="name" id="aName" autocomplete="name" required minlength="2" maxlength="80"></label><label>WhatsApp number <input name="phone" id="aPhone" type="tel" autocomplete="tel" placeholder="03XX XXXXXXX" required maxlength="20"><span class="help">Your booking confirmations are sent to this number.</span></label>' : ''}<label>Email <input name="email" id="aEmail" type="email" autocomplete="email" required></label>${L ? `<label>Password <input name="pw" type="password" autocomplete="${up ? 'new' : 'current'}-password" required minlength="8"></label>` : ''}<button class="btn big">${up ? 'Create account' : 'Log in'}</button><p class="formerr" role="alert"></p></form>
  ${L ? (up ? '' : '<button class="linkb" id="forgot">I forgot my password</button>') : `<div class="demo"><p>This is a preview, so no password is used. Look around as:</p>${D.doctors.map(d => `<button class="btn ghost" data-as="${esc(d.id)}">${esc(d.name)}</button>`).join('')}<button class="btn ghost" data-as="patient">Sample patient</button></div>`}</div></div>`;
  $$('[data-m]', box).forEach(b => b.onclick = () => { authMode = b.dataset.m; drawAuth(box); });
  $$('[data-as]', box).forEach(b => b.onclick = async () => { await Store.demoLogin(b.dataset.as); tab = ''; await refresh(); drawAccount(); scrollTo(0, 0); });
  onForm($('form', box), async f => { const email = val(f, 'email'), password = f.elements.pw?.value; if (up) { if (!waNum(val(f, 'phone'))) throw Error(BADNUM); const r = await Store.signUp({ name: val(f, 'name'), phone: val(f, 'phone'), email, password }); if (r.confirm) { box.innerHTML = `<div class="empty"><h2>Check your email</h2><p>Open the link we sent to ${esc(email)} to finish, then log in.</p></div>`; authMode = 'in'; return; } } else await Store.signIn({ email, password }); tab = ''; await refresh(); drawAccount(); });
  if ($('#forgot')) $('#forgot').onclick = async () => { const e = $('#aEmail').value.trim(); if (!e) return $('.formerr', box).textContent = 'Enter your email above first.'; try { await Store.resetPassword(e); toast('If that email has an account, a reset link is on its way.'); } catch (x) { toast(x.message); } };
}
const topBar = (h, p) => `<div class="ptop"><div><h1>${esc(h)}</h1><p>${esc(p)}</p></div><div class="row"><a class="btn ghost" href="#home">View website</a><button class="btn ghost" id="out">Log out</button></div></div>`;
const outOn = () => $('#out').onclick = async () => { await Store.signOut(); tab = ''; await refresh(); drawAccount(); toast('Logged out.'); };
const tabsHtml = (T) => `<div class="tabs" role="tablist">${T.map(([k, l, n]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}${n ? `<i>${n}</i>` : ''}</button>`).join('')}</div><div id="pane"></div>`;
const tabsOn = () => $$('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; drawAccount(); });
const when = a => `<div class="when"><b>${t12(a.time)}</b>${dLong(a.date)}</div>`;

/* ---------- patient ---------- */
async function drawPatient(box) {
  tab ||= 'visits'; const list = await Store.mine(), now = todayStr();
  const soon = list.filter(a => a.date >= now && ['pending', 'confirmed'].includes(a.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), past = list.filter(a => !soon.includes(a)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  box.innerHTML = topBar(ME.name ? `Hello, ${ME.name}` : 'My account', soon[0] ? `Your next visit is ${dLong(soon[0].date)} at ${t12(soon[0].time)}.` : 'You have no visits booked.') + tabsHtml([['visits', 'My visits'], ['details', 'My details']]); outOn(); tabsOn(); const P = $('#pane');
  if (tab === 'details') { P.innerHTML = `<div class="panel"><h2>My details</h2><p>Used to fill in the booking form for you.</p><form><div class="f2c"><label>Full name <input name="name" id="pName" value="${esc(ME.name)}" required></label><label>WhatsApp number <input name="phone" id="pPhone" type="tel" value="${esc(ME.phone)}" required></label></div><button class="btn">Save details</button><p class="formerr"></p></form></div>`; return onForm($('form', P), async f => { if (!waNum(val(f, 'phone'))) throw Error(BADNUM); await Store.saveProfile({ name: val(f, 'name'), phone: val(f, 'phone') }); await refresh(); toast('Details saved.'); drawAccount(); }); }
  const row = (a, up) => `<article class="ap">${when(a)}<div><h3>${esc(a.treatment)} ${st(a.status)}</h3><p>${esc(doctor(a.doctor_id)?.name)}</p><p>${a.status === 'cancelled' ? '' : `Stage: ${stageName(a)}. `}Booking number ${esc(a.ref)}</p>${a.doctor_note ? `<p class="nt"><b>From the doctor:</b> ${esc(a.doctor_note)}</p>` : ''}</div><div class="acts">${up ? `<button class="btn ghost sm" data-cx="${a.id}">Cancel visit</button>` : a.status === 'completed' ? `<button class="btn ghost sm" data-rv="${a.id}">Leave a review</button><button class="btn sm" data-treat="${esc(a.treatment_id)}">Book again</button>` : ''}</div></article>`;
  P.innerHTML = `<h2 style="font-size:26px">Coming up</h2>${soon.map(a => row(a, 1)).join('') || '<div class="empty" style="margin-top:16px"><p>Nothing booked yet.</p><a class="btn" href="#book">Book appointment</a></div>'}${past.length ? `<h2 style="font-size:26px;margin-top:44px">Past visits</h2>${past.map(a => row(a)).join('')}` : ''}<div class="panel" style="margin-top:44px"><h2>Booked without logging in?</h2><p>Add that visit to your account with its booking number.</p><form><div class="f2c"><label>Booking number <input name="ref" id="cRef" required></label><label>WhatsApp number used <input name="phone" id="cPhone" type="tel" value="${esc(ME.phone)}" required></label></div><button class="btn">Add visit</button><p class="formerr" role="alert"></p></form></div>`;
  onForm($('form', P), async f => { await Store.claim(val(f, 'ref'), val(f, 'phone')); toast('Visit added.'); drawAccount(); });
  $$('[data-cx]', P).forEach(b => b.onclick = async () => { const a = list.find(x => x.id === b.dataset.cx); if (await ask('Cancel this visit?', `${a.treatment} on ${dLong(a.date)} at ${t12(a.time)}.`, 'Cancel visit', true)) try { await Store.cancel(a.ref, a.phone); toast('Visit cancelled.'); nextFree(); drawAccount(); } catch (e) { toast(e.message); } });
  $$('[data-rv]', P).forEach(b => b.onclick = () => { let n = 5; const d = modal(`<h2>How was your visit?</h2><p>The clinic checks reviews before they appear. Only your first name is shown.</p><form><div><div class="starpick">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-s="${i}" aria-label="${i} stars" class="on">★</button>`).join('')}</div></div><label>Your review <textarea name="t" id="rvText" rows="4" required minlength="5" maxlength="400"></textarea></label><div class="row"><button type="button" class="btn ghost">Go back</button><button class="btn">Send review</button></div><p class="formerr"></p></form>`); $('.ghost', d).onclick = () => d.close(); $$('[data-s]', d).forEach(s => s.onclick = () => { n = +s.dataset.s; $$('[data-s]', d).forEach(x => x.classList.toggle('on', +x.dataset.s <= n)); }); onForm($('form', d), async f => { await Store.addReview(b.dataset.rv, n, val(f, 't')); d.close(); toast('Review sent. Thank you.'); }); });
}

/* ---------- doctor ---------- */
async function drawDoctor(box) {
  tab ||= 'visits'; const me = doctor(ME.doctor_id); const all = await Store.all(), wait = all.filter(a => a.status === 'pending' && a.doctor_id === me.id && a.date >= todayStr()).length, newRev = D.reviews.filter(r => !r.published).length;
  const td = all.filter(a => a.doctor_id === me.id && a.date === todayStr() && a.status !== 'cancelled').length;
  box.innerHTML = topBar(me.name, `${td} ${td === 1 ? 'visit' : 'visits'} today, ${wait} waiting for you to confirm.`) + `<div class="free ${me.busy ? 'is-busy' : ''}"><div class="seg" role="group" aria-label="Free or busy"><button data-busy="0" class="${me.busy ? '' : 'on'}" aria-pressed="${!me.busy}">Free</button><button data-busy="1" class="${me.busy ? 'on' : ''}" aria-pressed="${!!me.busy}">Busy</button></div><p>${me.busy ? 'Patients cannot book with you until you press Free.' : 'Patients can book with you. There is no limit on how many.'}</p></div>` + tabsHtml([['visits', 'Appointments', wait], ['treat', 'Treatments'], ['edit', 'Edit website'], ['time', 'My schedule'], ['prof', 'My profile'], ['revs', 'Reviews', newRev], ['site', 'Clinic details']]); outOn(); tabsOn();
  $$('[data-busy]', box).forEach(b => b.onclick = async () => { const on = b.dataset.busy === '1'; if (on === !!me.busy) return; try { await Store.saveDoctor({ busy: on }); done(on ? 'You are now busy. New bookings are stopped.' : 'You are now free. Patients can book.'); } catch (x) { toast(x.message); } });
  $('.tabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  ({ visits: () => paneVisits(all, me), treat: () => paneTreat(me), edit: paneEdit, time: () => paneTime(me), prof: () => paneProf(me), revs: paneRevs, site: paneSite })[tab]();
}
const done = async m => { await refresh(); toast(m); await drawAccount(); };

function paneVisits(all, me) {
  const P = $('#pane'), now = todayStr();
  P.innerHTML = `<div class="bar"><div class="seg">${[['today', 'Today'], ['upcoming', 'Upcoming'], ['past', 'Past']].map(([k, l]) => `<button data-f="${k}" class="${apFilter === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="seg">${[['me', 'My patients'], ['all', 'Whole clinic']].map(([k, l]) => `<button data-w="${k}" class="${apWho === k ? 'on' : ''}">${l}</button>`).join('')}</div><input id="apFind" type="search" placeholder="Name, WhatsApp or booking no." aria-label="Search appointments" value="${esc(apFind)}"></div><div id="apl"></div>`;
  const same = a => all.filter(x => x.doctor_id === a.doctor_id && x.date === a.date && x.time === a.time && x.status !== 'cancelled').length;
  const list = () => {
    const q = apFind.toLowerCase(), r = all.filter(a => (apWho === 'all' || a.doctor_id === me.id) && (apFilter === 'today' ? a.date === now : apFilter === 'upcoming' ? a.date >= now && a.status !== 'completed' && a.status !== 'cancelled' : a.date < now || a.status === 'completed' || a.status === 'cancelled') && (!q || `${a.name} ${a.phone} ${a.ref}`.toLowerCase().includes(q))).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time) * (apFilter === 'past' ? -1 : 1));
    $('#apl').innerHTML = r.map(a => `<article class="ap"><div class="when"><b>${t12(a.time)}</b>${dLong(a.date)}${a.status !== 'cancelled' && same(a) > 1 ? `<span class="many">${same(a)} patients at this time</span>` : ''}</div><div><h3>${esc(a.name)} ${a.status === 'completed' ? '' : st(a.status)}</h3><p>${esc(a.treatment)}${apWho === 'all' ? `, ${esc(doctor(a.doctor_id)?.name)}` : ''}</p><p>${esc(a.phone)}${a.email ? ', ' + esc(a.email) : ''}, ${esc(a.ref)}</p>${a.note ? `<p class="nt"><b>Patient’s note:</b> ${esc(a.note)}</p>` : ''}${a.doctor_note ? `<p class="nt"><b>Your message:</b> ${esc(a.doctor_note)}</p>` : ''}</div><div class="acts">${a.status === 'cancelled' ? '' : `<div class="seg stage" role="group" aria-label="Treatment stage for ${esc(a.name)}">${STAGES.map(([k, l]) => `<button data-a="stage" data-g="${k}" data-id="${a.id}" class="${stageOf(a) === k ? 'on' : ''}" aria-pressed="${stageOf(a) === k}">${l}</button>`).join('')}</div>${a.status === 'pending' ? (waLink(a) ? `<a class="btn sm" href="${esc(waLink(a))}" ${newTab} data-a="confirmed" data-id="${a.id}">Confirm on WhatsApp</a>` : `<button class="btn sm" data-a="confirmed" data-id="${a.id}">Confirm</button>`) + (waLink(a) ? `<a class="btn ghost sm" href="${esc(waLink(a, true))}" ${newTab} data-a="busy" data-id="${a.id}">I’m busy</a>` : `<button class="btn ghost sm" data-a="busy" data-id="${a.id}">I’m busy</button>`) : ''}<details class="more"><summary>More</summary><div>${a.status === 'completed' ? '' : `<button data-a="move" data-id="${a.id}">Move</button>`}${a.status === 'confirmed' ? `<button data-a="wa" data-id="${a.id}">Send on WhatsApp</button>` : ''}<button data-a="note" data-id="${a.id}">Message on website</button>${a.status === 'completed' ? '' : `<button data-a="cancelled" data-id="${a.id}">Cancel visit</button>`}</div></details>`}</div></article>`).join('') || `<div class="empty"><p>${q ? 'No appointments match your search.' : 'No appointments here.'}</p></div>`;
  }; list();
  $$('[data-f]', P).forEach(b => b.onclick = () => { apFilter = b.dataset.f; paneVisits(all, me); }); $$('[data-w]', P).forEach(b => b.onclick = () => { apWho = b.dataset.w; paneVisits(all, me); }); $('#apFind').oninput = e => { apFind = e.target.value; list(); };
  $('#apl').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = all.find(x => x.id === b.dataset.id), k = b.dataset.a;
    try {
      b.closest('details')?.removeAttribute('open');
      if (k === 'stage') {
        const g = b.dataset.g; if (g === stageOf(a)) return;
        const status = g === 'finished' ? 'completed' : a.status === 'completed' || g === 'during' ? 'confirmed' : a.status;
        await Store.setAppt(a.id, { stage: g, status });
        return done(g === 'finished' ? 'Treatment finished. You can find it under Past.' : `Stage changed to ${b.textContent.toLowerCase()}.`);
      }
      if (k === 'move') return moveVisit(a);
      if (k === 'note') { const d = modal(`<h2>Message to ${esc(a.name)}</h2><p>The patient sees this with their booking.</p><form><label>Message <textarea id="dNote" name="t" rows="4" maxlength="500">${esc(a.doctor_note)}</textarea></label><div class="row"><button type="button" class="btn ghost">Go back</button><button class="btn">Save message</button></div><p class="formerr"></p></form>`); $('.ghost', d).onclick = () => d.close(); return onForm($('form', d), async f => { await Store.setAppt(a.id, { doctor_note: val(f, 't') }); d.close(); done('Message saved.'); }); }
      if (k === 'cancelled' && !await ask('Cancel this appointment?', `${a.name}, ${dLong(a.date)} at ${t12(a.time)}. Call the patient to let them know.`, 'Cancel appointment', true)) return;
      if (k === 'wa') return waDialog(a, false, false);
      if (k === 'busy') {
        await Store.setAppt(a.id, { status: 'cancelled', doctor_note: 'The doctor is busy at this time. Please book another time.' });
        await done('Marked busy.'); return waDialog(a, true, !!waLink(a));
      }
      if (k === 'confirmed') {
        const sent = !!waLink(a);
        try { await Store.setAppt(a.id, { status: k }); } catch (x) { modal(`<h2>Not confirmed yet</h2><p>${esc(x.message)}</p><p>${sent ? 'Do not send the WhatsApp message until this works.' : ''}</p><div class="row"><button class="btn">Close</button></div>`); $('#dlg .btn').onclick = () => $('#dlg').close(); return; }
        await done('Appointment confirmed.'); return waDialog(a, false, sent);
      }
      await Store.setAppt(a.id, { status: k }); done({ cancelled: 'Appointment cancelled.' }[k]);
    } catch (x) { toast(x.message); }
  };
}
function moveVisit(a) {
  const doc = doctor(a.doctor_id), d = modal(`<h2>Move ${esc(a.name)}</h2><p>Now ${dLong(a.date)} at ${t12(a.time)} with ${esc(doc.name)}.</p><form><label>New day <select id="mDay">${nextDays(45).filter(x => doc.days.includes(weekday(x)) && !isOff(doc.id, x)).map(x => `<option value="${x}">${dLong(x)}</option>`).join('')}</select></label><label>New time <select id="mTime" required></select></label><div class="row"><button type="button" class="btn ghost">Go back</button><button class="btn">Move appointment</button></div><p class="formerr"></p></form>`);
  $('.ghost', d).onclick = () => d.close(); const day = $('#mDay'), fill = async () => { const x = day.value, taken = await Store.taken(doc.id, x); if (day.value === x) $('#mTime').innerHTML = freeTimes(doc, x, taken, doc.slot_minutes, false).map(t => `<option value="${t}">${t12(t)}</option>`).join('') || '<option value="">No free times</option>'; }; day.onchange = fill; (async () => { await fill(); while (!$('#mTime')?.value && day.isConnected && day.selectedIndex < day.options.length - 1) { day.selectedIndex++; await fill(); } })();
  onForm($('form', d), async () => { if (!$('#mTime').value) throw Error('Choose a day with free times.'); await Store.move(a.id, day.value, $('#mTime').value); d.close(); done('Appointment moved. Let the patient know.'); });
}

function paneTreat(me) {
  const P = $('#pane');
  P.innerHTML = `<div class="bar" style="justify-content:space-between"><p class="sub" style="margin:0">These show on the front page and in the booking form.</p><button class="btn" id="newT">Add treatment</button></div><div class="tl">${D.treatments.map(t => `<div class="tr"><figure class="pic"><img src="${esc(safeUrl(t.image))}" alt=""></figure><div><h3>${esc(t.title)} ${t.published ? '' : '<span class="st no">Hidden</span>'}</h3><p>${esc(t.summary)}</p></div><div class="cost"><button type="button" class="btn ghost sm" data-et="${esc(t.id)}">Edit</button></div></div>`).join('')}</div>`;
  $('#newT').onclick = () => editTreat(); $$('[data-et]', P).forEach(b => b.onclick = () => editTreat(D.treatments.find(t => t.id === b.dataset.et)));
}
function editTreat(t) {
  let image = t?.image || '';
  const d = modal(`<h2>${t ? 'Edit treatment' : 'Add a treatment'}</h2><form><label>Name <input name="title" id="tTitle" required minlength="2" maxlength="60" value="${esc(t?.title)}"></label><label>Short description <textarea name="summary" id="tSum" rows="3" required maxlength="220">${esc(t?.summary)}</textarea></label><div style="display:flex;gap:16px;align-items:center"><figure class="pic" style="width:130px;aspect-ratio:1.3;border-radius:12px"><img id="tImg" src="${esc(safeUrl(image))}" alt=""></figure><button type="button" class="btn ghost sm" id="tPic">Choose picture</button></div><label class="on1"><input type="checkbox" name="pub" id="tPub" ${!t || t.published ? 'checked' : ''}> Show on the website</label><div class="row">${t ? '<button type="button" class="btn ghost" id="tDel" style="color:var(--red);margin-right:auto">Delete</button>' : ''}<button type="button" class="btn ghost" id="tNo">Go back</button><button class="btn">${t ? 'Save treatment' : 'Post treatment'}</button></div><p class="formerr" role="alert"></p></form>`);
  $('#tNo').onclick = () => d.close(); $('#tPic').onclick = async () => { try { image = await pickPicture(1200); $('#tImg').src = image; toast('Picture ready. Save to use it.'); } catch (x) { $('.formerr', d).textContent = x.message; } };
  if (t) $('#tDel').onclick = async () => { d.close(); if (await ask('Delete this treatment?', `${t.title} will be removed from the website. Past bookings stay. To keep it for later, hide it instead.`, 'Delete treatment', true)) try { await Store.deleteTreatment(t.id); done('Treatment deleted.'); } catch (x) { toast(x.message); } };
  onForm($('form', d), async f => { await Store.saveTreatment({ ...(t ? { id: t.id } : { sort: Math.max(0, ...D.treatments.map(x => x.sort)) + 1 }), title: val(f, 'title'), summary: val(f, 'summary'), image, published: f.elements.pub.checked }); d.close(); done(t ? 'Treatment saved.' : 'Treatment posted.'); });
}

let openSec = '';
function paneEdit() {
  const P = $('#pane'), cell = (src, label, btns) => `<div><figure class="pic"><img src="${esc(src)}" alt=""></figure><p>${esc(label)}</p><div class="row">${btns}</div></div>`;
  const link = (t, l) => `<div><button class="btn ghost sm" data-tab2="${t}">${l}</button></div>`;
  const extra = {
    services: `<p class="small">Names and descriptions are under “Treatments”. Change the pictures here.</p><div class="pg">${D.treatments.map(t => cell(safeUrl(t.image), t.title, `<button class="btn sm" data-edit="treat" data-id="${esc(t.id)}">Change picture</button>`)).join('')}</div>`,
    doctors: `<p class="small">Each doctor writes their own text and adds their own photo. Dr. Syed Ali Raza is always shown first.</p>${link('prof', 'Edit my text and photo')}`,
    contact: `<p class="small">Phone, email, address and the map link are under “Clinic details”. Hours come from each doctor’s schedule.</p>${link('site', 'Edit clinic details')}`,
    gallery: `<p class="small">Add photos of the clinic, equipment or team. This section appears on the front page once it has a photo. Ask patients before you post a photo of them.</p><div class="bar" style="margin:0"><input id="gCap" placeholder="Caption (optional)" aria-label="Caption" maxlength="80"><button class="btn" id="gAdd">Add photo</button></div><div class="pg">${D.gallery.map(g => cell(safeUrl(g.url), g.caption || 'No caption', `<button class="btn ghost sm" data-gx="${esc(g.id)}">Remove</button>`)).join('')}</div>`,
    faq: `<form id="faqF"><div id="faqL" style="display:grid;gap:14px"></div><div class="row"><button type="button" class="btn ghost" id="faqA">Add a question</button><button class="btn">Save questions</button></div><p class="formerr" role="alert"></p></form>`
  };
  const field = k => { const v = tx(k); return `<label>${TAGS[k]}${T0[k].length > 55 ? `<textarea name="${k}" id="e_${k}" rows="3" maxlength="900">${esc(v)}</textarea>` : `<input name="${k}" id="e_${k}" value="${esc(v)}" maxlength="200">`}</label>`; };
  P.innerHTML = `<p class="sub" style="margin:0 0 20px">Open a section to change its words and pictures. Changes show on the website straight away. Empty a text box to hide that text.</p>${SECTIONS.map(([k, l, pics]) => { const f = Object.keys(T0).filter(x => x.startsWith(k + '.')); return `<details class="panel" data-s="${k}" ${openSec === k ? 'open' : ''}><summary>${l}</summary><div>${pics.length ? `<div class="pg">${pics.map(p => cell(picUrl(p), PICS[p][0], `<button class="btn sm" data-edit="site" data-id="${p}">Change picture</button>${D.site['pic_' + p] ? `<button class="btn ghost sm" data-un="${p}">Use original</button>` : ''}`)).join('')}</div>` : ''}${f.length ? `<form data-f1="${k}">${f.map(field).join('')}<div class="row"><button class="btn">Save text</button><button type="button" class="btn ghost" data-orig="${k}">Use original text</button></div><p class="formerr" role="alert"></p></form>` : ''}${extra[k] || ''}</div></details>`; }).join('')}`;
  $$('details', P).forEach(d => d.ontoggle = () => { if (d.open) { openSec = d.dataset.s; $$('details[open]', P).forEach(x => x !== d && (x.open = false)); } else if (openSec === d.dataset.s) openSec = ''; });
  if (openSec) requestAnimationFrame(() => $(`details[data-s="${openSec}"]`, P)?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  $$('[data-f1]', P).forEach(f => onForm(f, async () => { const o = {}; for (const e of f.elements) if (e.name && e.value.trim() !== tx(e.name)) o['txt_' + e.name] = e.value.trim() === T0[e.name] ? null : e.value.trim(); if (!Object.keys(o).length) return toast('Nothing has changed yet.'); await Store.saveSite(o); done('Text saved.'); }));
  $$('[data-orig]', P).forEach(b => b.onclick = async () => { const k = b.dataset.orig, l = SECTIONS.find(s => s[0] === k)[1]; if (await ask('Use the original text?', `Your changes to the text in “${l}” will be removed.`, 'Use original text', true)) try { await Store.saveSite(Object.fromEntries(Object.keys(T0).filter(x => x.startsWith(k + '.') && D.site['txt_' + x] != null).map(x => ['txt_' + x, null]))); done('Original text restored.'); } catch (x) { toast(x.message); } });
  $$('[data-tab2]', P).forEach(b => b.onclick = () => { tab = b.dataset.tab2; drawAccount(); });
  $$('[data-un]', P).forEach(b => b.onclick = async () => { try { await Store.saveSite({ ['pic_' + b.dataset.un]: null }); done('Original picture restored.'); } catch (x) { toast(x.message); } });
  $('#gAdd').onclick = async () => { const c = $('#gCap').value.trim(); try { await Store.addPhoto(await pickPicture(), c); done('Photo added.'); } catch (x) { toast(x.message); } };
  $$('[data-gx]', P).forEach(b => b.onclick = async () => { if (await ask('Remove this photo?', 'It will no longer show on the website.', 'Remove photo', true)) try { await Store.deletePhoto(b.dataset.gx); done('Photo removed.'); } catch (x) { toast(x.message); } });
  let Q = faqList().map(x => [...x]); const keep = () => Q = $$('.fq', P).map(d => [$('input', d).value.trim(), $('textarea', d).value.trim()]);
  const drawQ = () => { $('#faqL').innerHTML = Q.map(([q, a], i) => `<div class="fq"><label>Question <input id="fq${i}" value="${esc(q)}" maxlength="160"></label><label>Answer <textarea id="fa_${i}" rows="3" maxlength="900">${esc(a)}</textarea></label><button type="button" class="linkb" style="color:var(--red);justify-self:start" data-qx="${i}">Remove question</button></div>`).join(''); $$('[data-qx]', P).forEach(b => b.onclick = () => { keep(); Q.splice(+b.dataset.qx, 1); drawQ(); }); }; drawQ();
  $('#faqA').onclick = () => { keep(); Q.push(['', '']); drawQ(); $('.fq:last-child input', P).focus(); };
  onForm($('#faqF'), async () => { keep(); if (Q.some(x => !x[0] || !x[1])) throw Error('Fill in every question and answer, or remove the empty ones.'); await Store.saveSite({ faq: JSON.stringify(Q) }); done('Questions saved.'); });
}

let bzDay = '';
function paneTime(me) {
  const P = $('#pane'), off = D.daysoff.filter(o => o.doctor_id === me.id && o.date >= todayStr()).sort((a, b) => a.date.localeCompare(b.date));
  P.innerHTML = `<div class="panel"><h2>Working hours</h2><p>Patients can book any time inside these hours. You decide on each booking with Confirm or I’m busy. Visits already booked do not move.</p><form><fieldset><legend>Days</legend><div class="chk">${[1, 2, 3, 4, 5, 6, 0].map(i => `<label><input type="checkbox" name="d" value="${i}" ${me.days.includes(i) ? 'checked' : ''}>${DAYS[i]}</label>`).join('')}</div></fieldset><div class="f3c"><label>Start <input type="time" name="s" id="sS" value="${me.start_time}" required></label><label>Finish <input type="time" name="e" id="sE" value="${me.end_time}" required></label><label>Offer a time every <select name="m" id="sM">${[15, 20, 30, 45, 60].map(m => `<option value="${m}" ${m === me.slot_minutes ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label></div><div><button class="btn">Save hours</button></div><p class="formerr" role="alert"></p></form></div>
  <div class="panel"><h2>Busy times</h2><p>Choose a day, then press a time to mark it busy. Press it again to make it free. Any number of patients can book a free time.</p><label style="max-width:300px">Day <input type="date" id="bzD" min="${todayStr()}" value="${bzDay >= todayStr() ? bzDay : todayStr()}"></label><div class="times bz" id="bzT" style="margin-top:16px"></div></div>
  <div class="panel"><h2>Days off</h2><p>Close a day for holidays or leave.</p><form><div class="bar"><input type="date" name="d" id="offD" min="${todayStr()}" required aria-label="Day off"><button class="btn">Add day off</button></div><p class="formerr" role="alert"></p></form><div class="off">${off.map(o => `<span>${dLong(o.date)}<button data-ox="${o.date}" aria-label="Remove ${dLong(o.date)}">Remove</button></span>`).join('')}</div></div>`;
  const slots = async () => {
    const d = $('#bzD').value; if (!d) return; bzDay = d; const box = $('#bzT');
    if (!me.days.includes(weekday(d)) || isOff(me.id, d)) return box.textContent = 'You are not working on this day.';
    const busy = (await Store.taken(me.id, d)).map(x => x.time), all = []; if (bzDay !== d || !box.isConnected) return; for (let t = SSU.toMin(me.start_time); t + me.slot_minutes <= SSU.toMin(me.end_time); t += me.slot_minutes) all.push(SSU.toTime(t));
    box.innerHTML = all.map(t => `<button type="button" data-z="${t}" aria-pressed="${busy.includes(t)}">${t12(t)}<small>${busy.includes(t) ? 'Busy' : 'Free'}</small></button>`).join('');
  };
  $('#bzD').onchange = slots; slots();
  $('#bzT').onclick = async e => { const x = e.target.closest('[data-z]'); if (!x) return; const on = x.getAttribute('aria-pressed') !== 'true'; x.disabled = true; try { await Store.busyTime(bzDay, x.dataset.z, on); await slots(); nextFree(); toast(`${t12(x.dataset.z)} is now ${on ? 'busy' : 'free'}.`); } catch (er) { x.disabled = false; toast(er.message); } };
  const [a, b] = $$('form', P);
  onForm(a, async f => { const days = $$('[name=d]:checked', f).map(x => +x.value), s = val(f, 's'), e = val(f, 'e'); if (!days.length) throw Error('Choose at least one day.'); if (e <= s) throw Error('Finish time must be after the start time.'); await Store.saveDoctor({ days, start_time: s, end_time: e, slot_minutes: +f.elements.m.value }); done('Hours saved.'); });
  onForm(b, async f => { const d = val(f, 'd'), n = (await Store.all()).filter(x => x.doctor_id === me.id && x.date === d && ['pending', 'confirmed'].includes(x.status)).length; await Store.dayOff(d, true); done(n ? `Day off added. ${n} booked ${n === 1 ? 'visit still needs' : 'visits still need'} moving.` : 'Day off added.'); });
  $$('[data-ox]', P).forEach(x => x.onclick = async () => { try { await Store.dayOff(x.dataset.ox, false); done('Day off removed.'); } catch (er) { toast(er.message); } });
}
function paneProf(me) {
  const P = $('#pane');
  P.innerHTML = `<div class="panel"><h2>My profile</h2><p>This is what patients read about you on the front page.</p><div style="display:flex;gap:18px;align-items:center;margin-bottom:22px"><figure class="pic portrait" style="width:130px;border-radius:16px">${me.photo ? `<img src="${esc(safeUrl(me.photo))}" alt="">` : `<div class="mono"><b style="font-size:42px">${esc(initials(me.name))}</b></div>`}</figure><div class="row"><button class="btn sm" data-edit="doc" data-id="${me.id}">${me.photo ? 'Change photo' : 'Add my photo'}</button>${me.photo ? '<button class="btn ghost sm" id="noPh">Remove photo</button>' : ''}</div></div><form><label>Title <input name="title" id="dTitle" value="${esc(me.title)}" maxlength="60" required></label><label>About me <textarea name="bio" id="dBio" rows="5" maxlength="900" required>${esc(me.bio)}</textarea></label><label>Qualifications, one on each line <textarea name="q" id="dQ" rows="4" placeholder="BDS, name of college">${esc((me.quals || []).join('\n'))}</textarea></label><div><button class="btn">Save profile</button></div><p class="formerr"></p></form></div>`;
  onForm($('form', P), async f => { await Store.saveDoctor({ title: val(f, 'title'), bio: val(f, 'bio'), quals: val(f, 'q').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 10) }); done('Profile saved.'); });
  if ($('#noPh')) $('#noPh').onclick = async () => { await Store.saveDoctor({ photo: '' }); done('Photo removed.'); };
}
function paneRevs() {
  const P = $('#pane');
  P.innerHTML = `<p class="sub" style="margin:0 0 10px">Only patients with a finished visit can write one. Published reviews show on the front page.</p>${D.reviews.map(r => `<article class="ap"><div class="when"><span class="stars">${'★'.repeat(r.rating)}</span></div><div><h3>${esc(r.name)} <span class="st ${r.published ? 'confirmed' : 'pending'}">${r.published ? 'Published' : 'New'}</span></h3><p>${esc(r.treatment)}</p><p class="nt">${esc(r.text)}</p></div><div class="acts"><button class="btn ${r.published ? 'ghost' : ''} sm" data-pb="${r.id}">${r.published ? 'Hide' : 'Publish'}</button><button class="btn ghost sm" data-dx="${r.id}">Delete</button></div></article>`).join('') || '<div class="empty"><p>No reviews yet.</p></div>'}`;
  $$('[data-pb]', P).forEach(b => b.onclick = async () => { const r = D.reviews.find(x => x.id === b.dataset.pb); try { await Store.setReview(r.id, !r.published); done(r.published ? 'Review hidden.' : 'Review published.'); } catch (x) { toast(x.message); } });
  $$('[data-dx]', P).forEach(b => b.onclick = async () => { if (await ask('Delete this review?', 'This cannot be undone.', 'Delete review', true)) try { await Store.deleteReview(b.dataset.dx); done('Review deleted.'); } catch (x) { toast(x.message); } });
}
function paneSite() {
  const P = $('#pane'), s = D.site, F = [['phone', 'Clinic phone'], ['whatsapp', 'WhatsApp number with 92 in front (empty hides the button)'], ['email', 'Clinic email'], ['maps_url', 'Google Maps link'], ['address', 'Address']];
  P.innerHTML = `<div class="panel"><h2>Clinic details</h2><p>Used across the whole website. Both doctors can change these.</p><form>${F.map(([k, l]) => `<label>${l} <input name="${k}" id="s_${k}" value="${esc(s[k])}" maxlength="300"></label>`).join('')}<div><button class="btn">Save details</button></div><p class="formerr" role="alert"></p></form></div>${Store.live ? '' : '<div class="panel"><h2>Reset the preview</h2><p>Puts back the sample content and removes everything you added in this browser.</p><button class="btn ghost" id="rst">Reset preview</button></div>'}`;
  onForm($('form', P), async f => { const o = Object.fromEntries(F.map(([k]) => [k, val(f, k)])); if (o.maps_url && !o.maps_url.startsWith('https://')) throw Error('The Google Maps link must start with https://'); await Store.saveSite(o); done('Clinic details saved.'); });
  if ($('#rst')) $('#rst').onclick = async () => { if (await ask('Reset the preview?', 'Everything you added in this browser will be removed.', 'Reset preview', true)) { await Store.reset(); tab = ''; await refresh(); drawAccount(); } };
}
document.addEventListener('click', e => $$('.more[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }));
document.addEventListener('keydown', e => e.key === 'Escape' && $$('.more[open]').forEach(d => { d.open = false; $('summary', d).focus(); }));
