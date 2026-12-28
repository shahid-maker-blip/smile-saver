/* All reading and saving goes through window.Store.
   Two versions share the same functions: preview (this browser) and live (Supabase). */
(() => {
  const cfg = window.SMILE_CONFIG || {};
  const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const toTime = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const digits = s => String(s || '').replace(/\D/g, '').slice(-10);
  /* 0300 1234567, +92 300 1234567 and 3001234567 all become 923001234567, the form WhatsApp needs */
  const waNum = s => { let d = String(s || '').replace(/\D/g, '').replace(/^00/, ''); if (/^03\d{9}$/.test(d)) d = '92' + d.slice(1); else if (/^3\d{9}$/.test(d)) d = '92' + d; else if (/^9203\d{9}$/.test(d)) d = '92' + d.slice(3); return /^92/.test(d) ? (/^923\d{9}$/.test(d) ? d : '') : /^[1-9]\d{10,14}$/.test(d) ? d : ''; };
  const clinicNow = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
  const weekday = date => new Date(date + 'T12:00:00').getDay();
  const fail = m => { throw new Error(m); };

  /* Free start times for a doctor on a date */
  function freeTimes(doc, date, taken, minutes, dayoff) {
    if (dayoff || !doc.days.includes(weekday(date))) return [];
    const now = clinicNow(), out = [], end = toMin(doc.end_time);
    if (date < ymd(now)) return [];
    const from = date === ymd(now) ? now.getHours() * 60 + now.getMinutes() + 1 : 0;
    for (let t = toMin(doc.start_time); t + minutes <= end; t += doc.slot_minutes)
      if (t >= from && !taken.some(k => t < toMin(k.time) + k.minutes && t + minutes > toMin(k.time))) out.push(toTime(t));
    return out;
  }

  /* ---------- starting content (same text as supabase/schema.sql) ---------- */
  const seedDoctors = () => [
    { id: 'ali', sort: 1, name: 'Dr. Syed Ali Raza', title: 'Dental surgeon', bio: 'Dr. Syed Ali Raza takes time to explain what he sees and what your choices are before any treatment begins. You will know the plan and the number of visits first.', quals: [], photo: '', days: [0, 1, 2, 3, 4, 5, 6], start_time: '08:00', end_time: '23:59', slot_minutes: 30 },
    { id: 'sami', sort: 2, name: 'Dr. Samiullah', title: 'Dental surgeon', bio: 'Dr. Samiullah looks after patients of every age, from a child’s first check-up to larger treatment. He works at your pace, and you can ask him to stop at any point.', quals: [], photo: '', days: [0, 1, 2, 3, 4, 5, 6], start_time: '08:00', end_time: '23:59', slot_minutes: 30 }
  ];
  const seedTreatments = () => [
    ['t1', 'Check-up and cleaning', 'A full look at your teeth and gums, then scaling and polishing to remove plaque and stains.', 30, 'checkup'],
    ['t2', 'Teeth whitening', 'Lifts stains from tea, coffee and smoking to bring back a brighter shade.', 60, 'whitening'],
    ['t3', 'Dental implants', 'A lasting replacement for a missing tooth: a small post in the jaw with a crown on top.', 60, 'implants'],
    ['t4', 'Braces', 'Straightens crowded or crooked teeth over time, with regular visits to adjust them.', 60, 'braces'],
    ['t5', 'Root canal', 'Cleans out the infection inside a painful tooth so the tooth itself can be kept.', 60, 'rootcanal'],
    ['t6', 'Children’s dentistry', 'Gentle check-ups, fillings and advice on brushing for young patients.', 30, 'children']
  ].map(([id, title, summary, minutes, img], i) => ({ id, title, summary, minutes, image: `assets/${img}.webp`, published: true, sort: i + 1 }));
  const seedSite = () => ({ phone: '0300 0000000', whatsapp: '923000000000', email: 'hello@smilesaver.example', address: 'Add the clinic address from the doctor account', maps_url: '' });

  /* ================= preview version ================= */
  function previewStore() {
    let S, db; const mem = {};
    const open = () => new Promise(r => { try { const q = indexedDB.open('smile-saver', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => r(db = q.result); q.onerror = () => r(null); } catch { r(null); } });
    const get = k => new Promise(r => { if (!db) return r(mem[k]); const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); });
    const save = () => new Promise(r => { if (!db) { mem.s = S; return r(); } const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(S, 's'); t.oncomplete = r; t.onerror = () => r(); });
    const uid = () => Math.random().toString(36).slice(2, 10);
    const ref = () => 'SS-' + Array.from({ length: 8 }, () => '0123456789ABCDEF'[Math.random() * 16 | 0]).join('');
    const doctorOnly = () => { if (S.me?.role !== 'doctor') fail('Log in as a doctor to do this.'); };
    function seed() {
      const treatments = seedTreatments(), prices = [];
      const cost = { t1: [2500, 2000], t2: [18000, 16000], t3: [95000, 90000], t4: [130000, 120000], t5: [15000, 14000], t6: [2000, 1500] };
      for (const k in cost) prices.push({ treatment_id: k, doctor_id: 'ali', price: cost[k][0] }, { treatment_id: k, doctor_id: 'sami', price: cost[k][1] });
      const s = { doctors: seedDoctors(), treatments, prices, site: seedSite(), gallery: [], daysoff: [], me: null, appointments: [],
        reviews: ['The doctor explained every step before starting, so there were no surprises.', 'I booked from my phone at night and the clinic confirmed it the next morning.', 'My son was nervous. They went slowly and explained every step to him.', 'I could pick the doctor and the exact time, which made it easy around work.'].map((text, i) => ({ id: 'r' + i, name: 'Sample patient', text, rating: 5, published: true, sample: true, treatment: treatments[[0, 1, 5, 4][i]].title })) };
      const now = clinicNow(), d = seedDoctors();
      const add = (off, time, doc, ti, name, status) => { const x = new Date(now); x.setDate(x.getDate() + off); while (!d[0].days.includes(x.getDay())) x.setDate(x.getDate() + (off < 0 ? -1 : 1)); const t = treatments[ti]; s.appointments.push({ id: uid(), ref: ref(), name, phone: '0300 0000000', email: '', doctor_id: doc, treatment_id: t.id, treatment: t.title, stage: status === 'completed' ? 'finished' : 'first', price: prices.find(p => p.treatment_id === t.id && p.doctor_id === doc).price, date: ymd(x), time, minutes: t.minutes, note: '', doctor_note: '', status, patient_id: name === 'Sample patient' ? 'demo' : null }); };
      add(0, '16:00', 'ali', 0, 'Sample visit A', 'confirmed'); add(1, '11:00', 'ali', 4, 'Sample visit B', 'pending'); add(1, '15:00', 'sami', 1, 'Sample visit C', 'pending'); add(2, '18:00', 'sami', 5, 'Sample visit D', 'confirmed'); add(-6, '12:00', 'ali', 0, 'Sample patient', 'completed'); add(3, '10:30', 'ali', 1, 'Sample patient', 'confirmed');
      return s;
    }
    const clean = o => JSON.parse(JSON.stringify(o));
    const busyAt = (doc, date) => S.busy.filter(b => b.doctor_id === doc && b.date === date).map(b => ({ time: b.time, minutes: S.doctors.find(d => d.id === doc).slot_minutes }));
    const byRef = (r, p) => S.appointments.find(a => a.ref === String(r).trim().toUpperCase() && digits(a.phone) === digits(p)) || fail('No booking matches that number and mobile. Check both and try again.');
    const checkFree = (doc, date, time, minutes, skip) => { const d = S.doctors.find(x => x.id === doc); if (!freeTimes(d, date, busyAt(doc, date), minutes, S.daysoff.some(o => o.doctor_id === doc && o.date === date)).includes(time)) fail('The doctor is not available at that time. Choose another one.'); };
    const api = {
      live: false,
      async init() { await open(); S = await get('s'); if (!S) { S = seed(); await save(); } S.busy ||= []; for (const d of S.doctors) d.bio = d.bio.replace('the plan, the cost and the number', 'the plan and the number'); for (const r of S.reviews) if (r.sample) r.text = r.text.replace('showed me the cost before', 'explained every step before'); if (!S.open) { S.open = 1; for (const d of S.doctors) if (d.days.join() === '1,2,3,4,5,6' && ['10:00-17:00', '14:00-21:00'].includes(d.start_time + '-' + d.end_time)) Object.assign(d, { days: [0, 1, 2, 3, 4, 5, 6], start_time: '08:00', end_time: '23:59' }); await save(); } },
      async load() { const c = clean(S); return { doctors: c.doctors, treatments: c.treatments.filter(t => t.published || S.me?.role === 'doctor'), prices: c.prices, site: c.site, gallery: c.gallery, daysoff: c.daysoff, reviews: c.reviews.filter(r => r.published || S.me?.role === 'doctor') }; },
      async user() { return S.me && clean(S.me); },
      async demoLogin(who) { S.me = who === 'patient' ? { id: 'demo', role: 'patient', name: 'Sample patient', phone: '0300 0000000', email: 'patient@example.com' } : { id: 'doc-' + who, role: 'doctor', doctor_id: who, name: S.doctors.find(d => d.id === who).name, email: '' }; await save(); },
      async signUp({ name, phone, email }) { S.me = { id: 'u' + uid(), role: 'patient', name, phone, email }; (S.accounts ||= []).push(clean(S.me)); await save(); return {}; },
      async signIn({ email }) { const a = (S.accounts || []).find(x => x.email.toLowerCase() === email.trim().toLowerCase()); if (!a) fail('No account with that email in this preview. Create one, or use a button below.'); S.me = clean(a); await save(); },
      async signOut() { S.me = null; await save(); },
      async saveProfile(p) { Object.assign(S.me, p); const a = (S.accounts || []).find(x => x.id === S.me.id); if (a) Object.assign(a, p); await save(); },
      async resetPassword() { fail('Password emails work once the site is live.'); },
      async taken(doc, date) { return busyAt(doc, date); },
      async book(b) { const t = S.treatments.find(x => x.id === b.treatment_id && x.published) || fail('That treatment is no longer offered.'); if (S.doctors.find(d => d.id === b.doctor_id)?.busy) fail('This doctor is not taking bookings right now. Choose the other doctor or call the clinic.'); if (S.appointments.some(a => digits(a.phone) === digits(b.phone) && a.name.toLowerCase() === b.name.toLowerCase() && a.doctor_id === b.doctor_id && a.date === b.date && a.time === b.time && a.status !== 'cancelled')) fail('You have already booked this time.'); const len = S.doctors.find(d => d.id === b.doctor_id).slot_minutes; checkFree(b.doctor_id, b.date, b.time, len); const a = { id: uid(), ref: ref(), name: b.name, phone: b.phone, email: b.email, note: b.note, doctor_note: '', doctor_id: b.doctor_id, treatment_id: t.id, treatment: t.title, minutes: len, price: S.prices.find(p => p.treatment_id === t.id && p.doctor_id === b.doctor_id)?.price ?? null, date: b.date, time: b.time, stage: 'first', status: 'pending', patient_id: S.me?.role === 'patient' ? S.me.id : null }; S.appointments.push(a); await save(); return clean(a); },
      async find(r, p) { return clean(byRef(r, p)); },
      async cancel(r, p) { const a = byRef(r, p); if (!['pending', 'confirmed'].includes(a.status)) fail('This visit can no longer be cancelled.'); a.status = 'cancelled'; await save(); },
      async claim(r, p) { const a = byRef(r, p); if (a.patient_id && a.patient_id !== S.me.id) fail('This booking belongs to another account.'); a.patient_id = S.me.id; await save(); },
      async mine() { return clean(S.appointments.filter(a => a.patient_id === S.me.id)); },
      async all() { doctorOnly(); return clean(S.appointments); },
      async setAppt(id, patch) { doctorOnly(); Object.assign(S.appointments.find(a => a.id === id), patch); await save(); },
      async move(id, date, time) { doctorOnly(); const a = S.appointments.find(x => x.id === id); checkFree(a.doctor_id, date, time, S.doctors.find(d => d.id === a.doctor_id).slot_minutes, id); Object.assign(a, { date, time }); await save(); },
      async saveTreatment(t) { doctorOnly(); if (t.id) Object.assign(S.treatments.find(x => x.id === t.id), t); else { t.id = 't' + uid(); t.sort = S.treatments.length + 1; S.treatments.push(t); } await save(); return t.id; },
      async deleteTreatment(id) { doctorOnly(); S.treatments = S.treatments.filter(t => t.id !== id); S.prices = S.prices.filter(p => p.treatment_id !== id); await save(); },
      async setPrice(id, price) { doctorOnly(); const doc = S.me.doctor_id; S.prices = S.prices.filter(p => !(p.treatment_id === id && p.doctor_id === doc)); if (price != null) S.prices.push({ treatment_id: id, doctor_id: doc, price }); await save(); },
      async saveSite(o) { doctorOnly(); for (const k in o) if (o[k] == null) delete S.site[k]; else S.site[k] = o[k]; await save(); },
      async saveDoctor(p) { doctorOnly(); Object.assign(S.doctors.find(d => d.id === S.me.doctor_id), p); await save(); },
      async busyTime(date, time, on) { doctorOnly(); const doc = S.me.doctor_id; S.busy = S.busy.filter(o => !(o.doctor_id === doc && o.date === date && o.time === time)); if (on) S.busy.push({ doctor_id: doc, date, time }); await save(); },
      async dayOff(date, on) { doctorOnly(); const doc = S.me.doctor_id; S.daysoff = S.daysoff.filter(o => !(o.doctor_id === doc && o.date === date)); if (on) S.daysoff.push({ doctor_id: doc, date }); await save(); },
      async addPhoto(url, caption) { doctorOnly(); S.gallery.push({ id: uid(), url, caption }); await save(); },
      async deletePhoto(id) { doctorOnly(); S.gallery = S.gallery.filter(g => g.id !== id); await save(); },
      async upload(blob) { doctorOnly(); return new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = j; f.readAsDataURL(blob); }); },
      async addReview(id, rating, text) { const a = S.appointments.find(x => x.id === id && x.patient_id === S.me.id && x.status === 'completed') || fail('You can review a visit once it is done.'); if (S.reviews.some(r => r.appointment_id === id)) fail('You have already reviewed this visit.'); S.reviews.push({ id: uid(), appointment_id: id, name: a.name.split(' ')[0], rating, text, treatment: a.treatment, published: false }); await save(); },
      async setReview(id, published) { doctorOnly(); S.reviews.find(r => r.id === id).published = published; await save(); },
      async deleteReview(id) { doctorOnly(); S.reviews = S.reviews.filter(r => r.id !== id); await save(); },
      async reset() { S = seed(); S.busy = []; await save(); }
    };
    return api;
  }

  /* ================= live version (Supabase) ================= */
  function liveStore() {
    let sb, me = null;
    const friendly = e => /Invalid login/.test(e.message) ? 'The email or password is not right.' : /not confirmed/i.test(e.message) ? 'Open the link we emailed you to finish setting up your account, then log in.' : e.message;
    const ok = ({ data, error }) => error ? fail(friendly(error)) : data;
    const loadScript = src => new Promise((r, j) => { const s = document.createElement('script'); s.src = src; s.onload = r; s.onerror = () => j(new Error('Could not load ' + src)); document.head.append(s); });
    const hm = a => a && ({ ...a, time: a.time?.slice(0, 5) });
    async function readMe() {
      const { data: { session } } = await sb.auth.getSession(); if (!session) return me = null;
      const p = ok(await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle()) || {};
      return me = { id: session.user.id, email: session.user.email, role: p.role || 'patient', doctor_id: p.doctor_id, name: p.full_name || '', phone: p.phone || '' };
    }
    return {
      live: true,
      async init() { await loadScript('js/supabase.js'); sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { flowType: 'pkce' } }); sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { window.NEW_PASSWORD = true; setTimeout(() => window.dispatchEvent(new Event('newpassword'))); } }); await readMe(); },
      async load() {
        const [doctors, treatments, prices, site, gallery, daysoff, reviews] = (await Promise.all([sb.from('doctors').select('*').order('sort'), sb.from('treatments').select('*').order('sort').order('created_at'), sb.from('prices').select('*'), sb.from('site').select('*'), sb.from('gallery').select('*').order('created_at'), sb.from('days_off').select('*').gte('date', ymd(clinicNow())), sb.from('reviews').select('*').order('created_at', { ascending: false })])).map(ok);
        return { doctors: doctors.map(d => ({ ...d, start_time: d.start_time.slice(0, 5), end_time: d.end_time.slice(0, 5) })), treatments, prices, site: Object.fromEntries(site.filter(s => s.value != null).map(s => [s.key, s.value])), gallery, daysoff, reviews };
      },
      user: readMe,
      async signUp({ name, phone, email, password }) { const d = ok(await sb.auth.signUp({ email, password, options: { data: { full_name: name, phone }, emailRedirectTo: location.origin + location.pathname } })); return { confirm: !d.session }; },
      async signIn({ email, password }) { ok(await sb.auth.signInWithPassword({ email, password })); },
      async signOut() { await sb.auth.signOut(); me = null; },
      async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
      async newPassword(password) { ok(await sb.auth.updateUser({ password })); window.NEW_PASSWORD = false; },
      async saveProfile(p) { ok(await sb.from('profiles').update({ full_name: p.name, phone: p.phone }).eq('id', me.id)); },
      async taken(d, date) { return ok(await sb.rpc('taken_times', { p_doctor: d, p_date: date })).map(hm); },
      async book(b) { return hm(ok(await sb.rpc('book_visit', { p_treatment: b.treatment_id, p_doctor: b.doctor_id, p_date: b.date, p_time: b.time, p_name: b.name, p_phone: b.phone, p_email: b.email, p_note: b.note }))); },
      async find(r, p) { return hm(ok(await sb.rpc('find_visit', { p_ref: r, p_phone: p }))); },
      async cancel(r, p) { ok(await sb.rpc('cancel_visit', { p_ref: r, p_phone: p })); },
      async claim(r, p) { ok(await sb.rpc('claim_visit', { p_ref: r, p_phone: p })); },
      async mine() { return ok(await sb.from('appointments').select('*').eq('patient_id', me.id)).map(hm); },
      async all() { return ok(await sb.from('appointments').select('*').order('date', { ascending: false }).limit(1000)).map(hm); },
      async setAppt(id, patch) { ok(await sb.from('appointments').update(patch).eq('id', id)); },
      async move(id, date, time) { ok(await sb.rpc('move_visit', { p_id: id, p_date: date, p_time: time })); },
      async saveTreatment(t) { const { id, ...rest } = t; const q = id ? sb.from('treatments').update(rest).eq('id', id) : sb.from('treatments').insert(rest); return ok(await q.select('id').single()).id; },
      async deleteTreatment(id) { ok(await sb.from('treatments').delete().eq('id', id)); },
      async setPrice(id, price) { ok(price == null ? await sb.from('prices').delete().match({ treatment_id: id, doctor_id: me.doctor_id }) : await sb.from('prices').upsert({ treatment_id: id, doctor_id: me.doctor_id, price })); },
      async saveSite(o) { ok(await sb.from('site').upsert(Object.entries(o).map(([key, value]) => ({ key, value })))); },
      async saveDoctor(p) { ok(await sb.from('doctors').update(p).eq('id', me.doctor_id)); },
      async busyTime(date, time, on) { ok(on ? await sb.from('busy_times').upsert({ doctor_id: me.doctor_id, date, time }) : await sb.from('busy_times').delete().match({ doctor_id: me.doctor_id, date, time })); },
      async dayOff(date, on) { ok(on ? await sb.from('days_off').upsert({ doctor_id: me.doctor_id, date }) : await sb.from('days_off').delete().match({ doctor_id: me.doctor_id, date })); },
      async addPhoto(url, caption) { ok(await sb.from('gallery').insert({ url, caption })); },
      async deletePhoto(id) { ok(await sb.from('gallery').delete().eq('id', id)); },
      async upload(blob) { const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`; ok(await sb.storage.from('media').upload(name, blob, { contentType: blob.type, cacheControl: '31536000' })); return sb.storage.from('media').getPublicUrl(name).data.publicUrl; },
      async addReview(id, rating, text) { ok(await sb.rpc('add_review', { p_appointment: id, p_rating: rating, p_text: text })); },
      async setReview(id, published) { ok(await sb.from('reviews').update({ published }).eq('id', id)); },
      async deleteReview(id) { ok(await sb.from('reviews').delete().eq('id', id)); }
    };
  }
  window.Store = live ? liveStore() : previewStore();
  Object.assign(window, { SSU: { ymd, toMin, toTime, clinicNow, weekday, freeTimes, digits, waNum } });
})();
