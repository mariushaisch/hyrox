// Speicher und Login für die Web-Version. Bietet der App dieselben Aufrufe wie der Claude-Speicher:
// db.doc('a/b').set/delete/onSnapshot und db.collection('a').onSnapshot.
window.hyroxDb = async function () {
  const cfg = window.HYROX_CONFIG || {};
  const box = document.createElement('div');
  box.id = 'login';
  box.style.cssText = 'position:fixed;inset:0;z-index:20;background:var(--bg);display:grid;place-content:center;padding:16px';
  box.innerHTML = `<form class="card" style="width:min(90vw,340px)">
    <h2 style="margin-top:0">Anmelden</h2>
    <label>E-Mail<input id="l_mail" type="email" autocomplete="username" required></label>
    <label style="margin-top:10px">Passwort<input id="l_pass" type="password" autocomplete="current-password" required></label>
    <p><button type="submit" class="btn main">Anmelden</button></p>
    <p class="mute" id="l_msg" role="status"></p></form>`;
  document.body.append(box);
  const say = t => { box.querySelector('#l_msg').textContent = t; };
  if (!window.supabase || !cfg.url || !cfg.key) {
    say('Die App ist noch nicht eingerichtet (config.js).');
    return new Promise(() => {});
  }
  const sb = window.supabase.createClient(cfg.url, cfg.key);
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    await new Promise(done => box.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      say('Melde an …');
      const { error } = await sb.auth.signInWithPassword({
        email: box.querySelector('#l_mail').value, password: box.querySelector('#l_pass').value });
      if (error) say('E-Mail oder Passwort stimmt nicht.'); else done();
    }));
  }
  box.remove();

  const out = document.createElement('button');
  out.type = 'button'; out.className = 'btn'; out.textContent = 'Abmelden';
  out.style.cssText = 'display:block;margin:0 auto 24px';
  out.onclick = async () => { await sb.auth.signOut(); location.reload(); };
  document.body.append(out);

  const listeners = [];
  const snap = data => ({ exists: data !== undefined, data: () => structuredClone(data), metadata: { fromCache: false } });
  async function emit(l) {
    let q = sb.from('docs').select('id,data').eq('collection', l.col);
    if (l.id) q = q.eq('id', l.id);
    const { data, error } = await q;
    if (error) return l.err?.(error);
    l.cb(l.id ? snap(data[0]?.data)
      : { docs: data.map(r => ({ id: r.id, data: () => structuredClone(r.data) })), metadata: { fromCache: false } });
  }
  const listen = (col, id, cb, err) => { const l = { col, id, cb, err }; listeners.push(l); emit(l); };
  const changed = col => listeners.filter(l => l.col === col).forEach(emit);
  const check = ({ error }) => { if (error) throw error; };
  // Am Handy und am Rechner denselben Stand zeigen.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) listeners.forEach(emit); });

  return {
    doc(path) {
      const [col, id] = path.split('/');
      return {
        async set(value) { check(await sb.from('docs').upsert({ collection: col, id, data: value, updated_at: new Date().toISOString() })); changed(col); },
        async delete() { check(await sb.from('docs').delete().eq('collection', col).eq('id', id)); changed(col); },
        onSnapshot(cb, err) { listen(col, id, cb, err); },
      };
    },
    collection(col) { return { onSnapshot(cb, err) { listen(col, null, cb, err); } }; },
  };
};
