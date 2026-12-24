// ============================================================================
// NYX TERMINAL — SANDBOX D'EXÉCUTION, WORKSPACE & INTERFACE WEB (/terminal)
// ============================================================================
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const crypto = require('crypto');
const axios = require('axios');
const {
  CRON_SECRET,
  FIREBASE_DB_URL,
  comparerTokenSecurise,
  assainirParametre,
  obtenirHorodatageParis,
  masquerSecretsDansTexte
} = require('./nyx_config');

const WORKSPACE_ROOT = process.env.NYX_WORKSPACE_DIR
  ? path.resolve(process.env.NYX_WORKSPACE_DIR)
  : path.join('/tmp', 'nyx_workspace');

const MAX_OUTPUT_CHARS = 12000;
const DEFAULT_TIMEOUT_MS = 20000;
const MAX_TIMEOUT_MS = 60000;

let cwdCourant = WORKSPACE_ROOT;
let historiqueTerminal = [];
let listenerErreurTerminal = null;

function setErrorListener(fn) {
  listenerErreurTerminal = typeof fn === 'function' ? fn : null;
}

function realpathSafe(cible) {
  const abs = path.resolve(cible);
  if (fs.existsSync(abs)) {
    return fs.realpathSync(abs);
  }
  const restants = [];
  let cur = abs;
  while (!fs.existsSync(cur)) {
    const parent = path.dirname(cur);
    if (parent === cur) break;
    restants.unshift(path.basename(cur));
    cur = parent;
  }
  const baseReal = fs.existsSync(cur) ? fs.realpathSync(cur) : cur;
  return path.join(baseReal, ...restants);
}

function assurerWorkspace() {
  if (!fs.existsSync(WORKSPACE_ROOT)) {
    fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
  }
  if (!fs.existsSync(cwdCourant)) {
    cwdCourant = WORKSPACE_ROOT;
  }
  return WORKSPACE_ROOT;
}

function resoudreCheminWorkspace(cible = "") {
  assurerWorkspace();
  let nettoye = String(cible || "").trim().replace(/\\/g, '/');
  // Si le modèle préfixe par /tmp/nyx_workspace/ ou tmp/nyx_workspace/, on ramène à la racine du workspace
  nettoye = nettoye
    .replace(/^\/tmp\/nyx_workspace\/?/i, '')
    .replace(/^tmp\/nyx_workspace\/?/i, '');
  const absolu = path.isAbsolute(nettoye)
    ? path.resolve(nettoye)
    : path.resolve(cwdCourant, nettoye);

  const realRoot = realpathSafe(WORKSPACE_ROOT);
  const rel = path.relative(WORKSPACE_ROOT, absolu);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Accès hors du workspace interdit (${WORKSPACE_ROOT}).`);
  }
  // Protection anti-évasion par lien symbolique (symlink)
  const realAbs = realpathSafe(absolu);
  const realRel = path.relative(realRoot, realAbs);
  if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
    throw new Error("Accès refusé : lien symbolique sortant du workspace.");
  }
  return realAbs;
}

function ecrireFichierWorkspace(cheminRelatif, contenu) {
  const dest = resoudreCheminWorkspace(cheminRelatif);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, String(contenu ?? ""), 'utf8');
  return {
    chemin: path.relative(WORKSPACE_ROOT, dest) || path.basename(dest),
    octets: Buffer.byteLength(String(contenu ?? ""), 'utf8')
  };
}

function lireFichierWorkspace(cheminRelatif, options = {}) {
  const src = resoudreCheminWorkspace(cheminRelatif);
  if (!fs.existsSync(src) || !fs.statSync(src).isFile()) {
    throw new Error(`Fichier introuvable : ${cheminRelatif}`);
  }
  const brut = fs.readFileSync(src, 'utf8');
  const complet = Boolean(options && (options.complet === true || options.maxChars === 0));
  const plafond = complet ? brut.length : Math.max(1000, Number(options?.maxChars) || 24000);
  return {
    chemin: path.relative(WORKSPACE_ROOT, src),
    contenu: complet ? brut : brut.slice(0, plafond),
    tailleTotale: brut.length,
    tronque: !complet && brut.length > plafond
  };
}

function listerWorkspace(sousDossier = "") {
  const dir = resoudreCheminWorkspace(sousDossier);
  if (!fs.existsSync(dir)) return [];
  const resultats = [];

  function parcourir(curDir, profondeur = 0) {
    if (profondeur > 3 || resultats.length >= 120) return;
    const entries = fs.readdirSync(curDir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name === 'node_modules' || ent.name === '.git') continue;
      const full = path.join(curDir, ent.name);
      const rel = path.relative(WORKSPACE_ROOT, full);
      if (ent.isDirectory()) {
        resultats.push({ type: 'dir', path: rel + '/' });
        parcourir(full, profondeur + 1);
      } else if (ent.isFile()) {
        const st = fs.statSync(full);
        resultats.push({ type: 'file', path: rel, size: st.size });
      }
    }
  }

  parcourir(dir, 0);
  return resultats;
}

function verifierCommandeAutoriseeSandbox(cmdBrute) {
  const cmd = String(cmdBrute || "").trim();
  const dirMoteurEsc = __dirname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rxInterdit = new RegExp(
    `(?:rm\\s+-rf\\s+\\/(?:\\s|$)|:\\(\\)\\{\\s*:\\|:&\\s*\\};:|shutdown|reboot|mkfs|dd\\s+if=|\\/proc\\b|\\bPPID\\b|process\\.ppid|\\/etc\\/shadow|(?:^|[\\s'"=/])\\.env\\b|${dirMoteurEsc})`,
    'i'
  );
  return !rxInterdit.test(cmd);
}

function nettoyerVariablesSensiblesEnv() {
  // Liste blanche stricte : aucune variable secrète présente ou future de process.env ne traverse vers le shell enfant
  return {
    PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    HOME: WORKSPACE_ROOT,
    LANG: process.env.LANG || 'C.UTF-8',
    LC_ALL: process.env.LC_ALL || 'C.UTF-8',
    TZ: process.env.TZ || 'Europe/Paris',
    NODE_ENV: process.env.NODE_ENV || 'production',
    NYX_WORKSPACE: WORKSPACE_ROOT,
    TERM: 'xterm-256color'
  };
}

function executerCommandeTerminal(commandeBrute, options = {}) {
  assurerWorkspace();
  const cmd = String(commandeBrute || "").trim();
  if (!cmd) {
    return Promise.resolve({
      succes: false,
      code: 1,
      stdout: "",
      stderr: "Commande vide.",
      cwd: path.relative(WORKSPACE_ROOT, cwdCourant) || "/"
    });
  }

  // Blocage déterministe des commandes destructrices ou d'accès hors sandbox (/proc, $PPID, /etc/shadow, .env, __dirname)
  if (!verifierCommandeAutoriseeSandbox(cmd)) {
    return Promise.resolve({
      succes: false,
      code: 126,
      stdout: "",
      stderr: "Commande bloquée par isolation sécurité (accès hors sandbox /proc ou système interdit).",
      cwd: path.relative(WORKSPACE_ROOT, cwdCourant) || "/"
    });
  }

  // Gestion persistante du `cd` dans le workspace
  const matchCd = cmd.match(/^cd(?:\s+(.*))?$/);
  if (matchCd) {
    try {
      const cible = (matchCd[1] || "").trim().replace(/^["']|["']$/g, '');
      cwdCourant = cible ? resoudreCheminWorkspace(cible) : WORKSPACE_ROOT;
      if (!fs.statSync(cwdCourant).isDirectory()) {
        throw new Error("La cible n'est pas un répertoire.");
      }
      const relCwd = path.relative(WORKSPACE_ROOT, cwdCourant) || "/";
      return Promise.resolve({ succes: true, code: 0, stdout: "", stderr: "", cwd: relCwd });
    } catch (eCd) {
      return Promise.resolve({
        succes: false,
        code: 1,
        stdout: "",
        stderr: eCd.message,
        cwd: path.relative(WORKSPACE_ROOT, cwdCourant) || "/"
      });
    }
  }

  const timeoutMs = Math.max(2000, Math.min(MAX_TIMEOUT_MS, Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS));
  const debutTs = Date.now();

  return new Promise((resolve) => {
    const child = spawn('/bin/bash', ['-c', cmd], {
      cwd: cwdCourant,
      env: nettoyerVariablesSensiblesEnv(),
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = "";
    let stderr = "";
    let tueParTimeout = false;

    const timer = setTimeout(() => {
      tueParTimeout = true;
      try { child.kill('SIGKILL'); } catch (e) {}
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT_CHARS) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT_CHARS) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        succes: false,
        code: 127,
        stdout: stdout.slice(0, MAX_OUTPUT_CHARS),
        stderr: err.message,
        cwd: path.relative(WORKSPACE_ROOT, cwdCourant) || "/",
        dureeMs: Date.now() - debutTs
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (tueParTimeout) {
        stderr += `\n[TIMEOUT] Commande interrompue après ${Math.round(timeoutMs / 1000)}s.`;
      }
      const resultat = {
        succes: code === 0 && !tueParTimeout,
        code: code ?? (tueParTimeout ? 124 : 1),
        stdout: masquerSecretsDansTexte(stdout.slice(0, MAX_OUTPUT_CHARS).trimEnd()),
        stderr: masquerSecretsDansTexte(stderr.slice(0, MAX_OUTPUT_CHARS).trimEnd()),
        cwd: path.relative(WORKSPACE_ROOT, cwdCourant) || "/",
        dureeMs: Date.now() - debutTs
      };

      historiqueTerminal.push({
        date: obtenirHorodatageParis(),
        cmd,
        code: resultat.code,
        cwd: resultat.cwd,
        stdout: resultat.stdout.slice(0, 1500),
        stderr: resultat.stderr.slice(0, 1500)
      });
      if (historiqueTerminal.length > 40) historiqueTerminal.shift();

      if (!resultat.succes && listenerErreurTerminal) {
        try {
          listenerErreurTerminal({
            source: 'terminal_sandbox',
            cmd: cmd.slice(0, 140),
            code: resultat.code,
            stderr: resultat.stderr.slice(0, 320),
            cwd: resultat.cwd
          });
        } catch (eListen) {}
      }

      resolve(resultat);
    });
  });
}

let fileExecPending = [];

async function listerCommandesExecEnAttente() {
  if (FIREBASE_DB_URL) {
    try {
      const res = await axios.get(`${FIREBASE_DB_URL}/nyx/exec_queue.json`, { timeout: 3000 });
      if (res.data) {
        const arr = Array.isArray(res.data) ? res.data : Object.values(res.data);
        fileExecPending = arr.filter(it => it && it.id && it.statut === 'en_attente').slice(-10);
      } else {
        fileExecPending = [];
      }
    } catch (e) {}
  }
  return fileExecPending.filter(it => it && it.id && it.statut === 'en_attente');
}

async function sauvegarderFileExecPending(liste) {
  fileExecPending = (Array.isArray(liste) ? liste : []).filter(Boolean).slice(-10);
  if (FIREBASE_DB_URL) {
    if (fileExecPending.length > 0) {
      await axios.put(`${FIREBASE_DB_URL}/nyx/exec_queue.json`, fileExecPending, { timeout: 3500 }).catch(() => {});
    } else {
      await axios.delete(`${FIREBASE_DB_URL}/nyx/exec_queue.json`, { timeout: 3500 }).catch(() => {});
    }
  }
}

async function preparerCommandeExecValidation({ cmd, explicationNyx = "" } = {}) {
  assurerWorkspace();
  const cmdPropre = String(cmd || "").trim();
  if (!cmdPropre) throw new Error("Commande shell vide.");
  if (!verifierCommandeAutoriseeSandbox(cmdPropre)) {
    throw new Error("Commande refusée par l'isolation sécurité (accès hors sandbox /proc ou système interdit).");
  }

  const fileActuelle = await listerCommandesExecEnAttente();
  const demande = {
    id: crypto.randomUUID().slice(0, 8),
    statut: 'en_attente',
    date: obtenirHorodatageParis(),
    cmd: cmdPropre.slice(0, 600),
    cwd: path.relative(WORKSPACE_ROOT, cwdCourant) || "/",
    explicationNyx: String(explicationNyx || "").replace(/[`*_]/g, '').trim().slice(0, 360) || "Exécution demandée dans le sandbox /tmp/nyx_workspace."
  };

  const sansDoublon = fileActuelle.filter(it => it.cmd !== demande.cmd);
  sansDoublon.push(demande);
  await sauvegarderFileExecPending(sansDoublon);
  return demande;
}

async function executerCommandeValidee(idAttendu = "") {
  const idPropre = String(idAttendu || "").trim();
  if (!idPropre) {
    throw new Error("Validation refusée : seul un clic explicite sur le bouton '✅ Oui — Exécuter' peut lancer cette commande.");
  }
  const file = await listerCommandesExecEnAttente();
  const demande = file.find(it => String(it?.id || "") === idPropre);
  if (!demande || demande.statut !== 'en_attente') {
    throw new Error(`Commande en attente "${idPropre}" introuvable ou déjà traitée.`);
  }
  const resultat = await executerCommandeTerminal(demande.cmd);
  const restante = file.filter(it => it.id !== demande.id);
  await sauvegarderFileExecPending(restante);
  return {
    id: demande.id,
    cmd: demande.cmd,
    explicationNyx: demande.explicationNyx,
    resultat,
    restants: restante.length
  };
}

async function annulerCommandeExecEnAttente(idCible = "") {
  const file = await listerCommandesExecEnAttente();
  if (file.length === 0) return null;
  const cible = idCible ? file.find(it => it.id === idCible) : file[file.length - 1];
  if (!cible) return null;
  const restante = file.filter(it => it.id !== cible.id);
  await sauvegarderFileExecPending(restante);
  return cible;
}

function verifierAuthTerminal(req, res, next) {
  // En-tête Bearer uniquement (aucun ?token= dans l'URL pour éviter les fuites en logs HTTP)
  const tokenHeader = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
  if (CRON_SECRET.length < 32 || !comparerTokenSecurise(tokenHeader, CRON_SECRET)) {
    return res.status(401).json({ erreur: "Accès refusé. Header Authorization Bearer CRON_SECRET requis." });
  }
  next();
}

function monterRoutesTerminal(app) {
  assurerWorkspace();

  app.get('/terminal', (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Nyx — Terminal &amp; Workspace</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; background: #070b12; color: #e2e8f0; height: 100vh; display: flex; flex-direction: column; }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 16px; background: #0d1320; border-bottom: 1px solid #1e293b; flex-wrap: wrap; }
    .title { color: #00f0ff; font-weight: 700; font-size: 0.95rem; letter-spacing: 0.04em; }
    .controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    input, button { font-family: inherit; font-size: 0.84rem; border-radius: 7px; border: 1px solid #334155; }
    input { background: #070b12; color: #f8fafc; padding: 6px 10px; outline: none; }
    input:focus { border-color: #00f0ff; }
    button { background: #1e293b; color: #e2e8f0; padding: 6px 11px; cursor: pointer; }
    button:hover { border-color: #00f0ff; color: #fff; }
    button.primary { background: #00f0ff; color: #070b12; font-weight: 700; border: none; }
    .main { flex: 1; display: grid; grid-template-columns: 270px 1fr; min-height: 0; }
    @media (max-width: 780px) { .main { grid-template-columns: 1fr; grid-template-rows: 170px 1fr; } }
    .sidebar { background: #0a101b; border-right: 1px solid #1e293b; padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
    .sidebar h2 { margin: 0; font-size: 0.78rem; text-transform: uppercase; color: #64748b; letter-spacing: 0.06em; }
    .tree { font-size: 0.8rem; line-height: 1.55; }
    .tree-item { cursor: pointer; padding: 2px 6px; border-radius: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tree-item:hover { background: #1e293b; color: #00f0ff; }
    .console-wrap { display: flex; flex-direction: column; min-height: 0; }
    .screen { flex: 1; padding: 14px 16px; overflow-y: auto; white-space: pre-wrap; word-break: break-word; font-size: 0.88rem; line-height: 1.5; }
    .entry { margin-bottom: 14px; }
    .prompt-line { color: #00f0ff; font-weight: 700; }
    .out-ok { color: #cbd5e1; }
    .out-err { color: #f87171; }
    .meta { color: #64748b; font-size: 0.74rem; }
    .cmdbar { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #0d1320; border-top: 1px solid #1e293b; }
    .cwd-badge { color: #38bdf8; font-weight: 700; font-size: 0.85rem; }
    #cmdInput { flex: 1; font-size: 0.9rem; padding: 8px 12px; }
  </style>
</head>
<body>
  <div class="topbar">
    <div class="title">⚡ NYX TERMINAL · /tmp/nyx_workspace</div>
    <div class="controls">
      <input id="tokenInput" type="password" placeholder="CRON_SECRET" style="width:210px" />
      <button onclick="rafraichirArbre()">↻ Fichiers</button>
      <button onclick="effacerEcran()">Effacer</button>
    </div>
  </div>
  <div id="gitBanner" style="display:none;background:#1e1b4b;border-bottom:1px solid #4338ca;padding:8px 16px;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:0.84rem;">
    <span id="gitBannerText" style="color:#c7d2fe;"></span>
    <div style="display:flex;gap:8px;">
      <button onclick="validerGitBanner()" style="background:#22c55e;color:#052e16;font-weight:700;border:none;">✅ Valider Push</button>
      <button onclick="rejeterGitBanner()" style="background:#ef4444;color:#fff;font-weight:700;border:none;">❌ Rejeter</button>
    </div>
  </div>
  <div class="main">
    <div class="sidebar">
      <h2>Workspace Nyx</h2>
      <div id="tree" class="tree">Entre ton CRON_SECRET puis clique sur ↻ Fichiers.</div>
    </div>
    <div class="console-wrap">
      <div id="screen" class="screen">
        <div class="entry meta">Shell Linux isolé prêt. Raccourcis : ↑ / ↓ historique · Entrée pour exécuter.</div>
      </div>
      <form id="cmdForm" class="cmdbar">
        <span id="cwdLabel" class="cwd-badge">nyx:/$</span>
        <input id="cmdInput" type="text" placeholder="Ex: ls -la, node -v, python3 --version, cat mon_script.js..." autocomplete="off" autofocus />
        <button type="submit" class="primary">Exec</button>
      </form>
    </div>
  </div>
  <script>
    const tokenInput = document.getElementById('tokenInput');
    const screen = document.getElementById('screen');
    const cmdForm = document.getElementById('cmdForm');
    const cmdInput = document.getElementById('cmdInput');
    const cwdLabel = document.getElementById('cwdLabel');
    const treeEl = document.getElementById('tree');

    const savedToken = localStorage.getItem('nyx_cron_secret') || '';
    if (savedToken) tokenInput.value = savedToken;
    tokenInput.addEventListener('change', () => {
      localStorage.setItem('nyx_cron_secret', tokenInput.value.trim());
      rafraichirArbre();
    });

    let cmdHistory = [];
    let histIdx = -1;

    function addEntry(cmd, cwd, res) {
      const box = document.createElement('div');
      box.className = 'entry';
      const head = document.createElement('div');
      head.className = 'prompt-line';
      head.textContent = 'nyx:' + (cwd || '/') + '$ ' + cmd;
      box.appendChild(head);

      if (res.stdout) {
        const out = document.createElement('div');
        out.className = 'out-ok';
        out.textContent = res.stdout;
        box.appendChild(out);
      }
      if (res.stderr) {
        const err = document.createElement('div');
        err.className = 'out-err';
        err.textContent = res.stderr;
        box.appendChild(err);
      }
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = '[exit ' + res.code + (res.dureeMs !== undefined ? ' · ' + res.dureeMs + 'ms' : '') + ']';
      box.appendChild(meta);

      screen.appendChild(box);
      screen.scrollTop = screen.scrollHeight;
    }

    async function apiCall(url, opts = {}) {
      const token = tokenInput.value.trim();
      const headers = { ...(opts.headers || {}), 'Authorization': 'Bearer ' + token };
      const r = await fetch(url, { ...opts, headers });
      const data = await r.json();
      if (!r.ok) throw new Error(data.erreur || 'HTTP ' + r.status);
      return data;
    }

    async function rafraichirArbre() {
      if (!tokenInput.value.trim()) return;
      try {
        const data = await apiCall('/api/terminal/files');
        cwdLabel.textContent = 'nyx:' + (data.cwd || '/') + '$';
        if (!data.files || data.files.length === 0) {
          treeEl.textContent = '(Workspace vide)';
          return;
        }
        treeEl.innerHTML = '';
        for (const f of data.files) {
          const item = document.createElement('div');
          item.className = 'tree-item';
          item.textContent = (f.type === 'dir' ? '📁 ' : '📄 ') + f.path;
          if (f.type === 'file') {
            item.onclick = () => {
              cmdInput.value = 'cat "' + f.path + '"';
              cmdInput.focus();
            };
          }
          treeEl.appendChild(item);
        }
      } catch (e) {
        treeEl.textContent = '⚠️ ' + e.message;
      }
    }

    window.effacerEcran = () => { screen.innerHTML = ''; };

    cmdInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
        e.preventDefault();
        histIdx = Math.max(0, histIdx === -1 ? cmdHistory.length - 1 : histIdx - 1);
        cmdInput.value = cmdHistory[histIdx];
      } else if (e.key === 'ArrowDown' && histIdx !== -1) {
        e.preventDefault();
        histIdx++;
        if (histIdx >= cmdHistory.length) { histIdx = -1; cmdInput.value = ''; }
        else cmdInput.value = cmdHistory[histIdx];
      }
    });

    cmdForm.onsubmit = async (e) => {
      e.preventDefault();
      const cmd = cmdInput.value.trim();
      if (!cmd) return;
      cmdInput.value = '';
      cmdHistory.push(cmd);
      histIdx = -1;
      try {
        const res = await apiCall('/api/terminal/exec', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cmd })
        });
        cwdLabel.textContent = 'nyx:' + (res.cwd || '/') + '$';
        addEntry(cmd, res.cwd, res);
        rafraichirArbre();
      } catch (err) {
        addEntry(cmd, '/', { code: 1, stderr: err.message });
      }
    };

    let pendingGitId = '';
    async function verifierGitPending() {
      if (!tokenInput.value.trim()) return;
      try {
        const d = await apiCall('/api/github/pending');
        const banner = document.getElementById('gitBanner');
        if (d.pending && d.pending.id) {
          pendingGitId = d.pending.id;
          const explTxt = d.pending.explicationNyx ? (' · Explication : ' + d.pending.explicationNyx) : '';
          document.getElementById('gitBannerText').textContent = '🛑 Push en attente (' + d.pending.id + ') : ' + d.pending.repo + '/' + d.pending.chemin + ' — "' + d.pending.messageCommit + '"' + explTxt;
          banner.style.display = 'flex';
        } else {
          pendingGitId = '';
          banner.style.display = 'none';
        }
      } catch (e) {}
    }
    window.validerGitBanner = async () => {
      try {
        const r = await apiCall('/api/github/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: pendingGitId })
        });
        addEntry('git push (validé par bouton Oui)', '/', { code: 0, stdout: '✅ Poussé : ' + r.repo + '/' + r.chemin + ' (' + r.commitSha + ')' });
        verifierGitPending();
      } catch (e) {
        addEntry('git push', '/', { code: 1, stderr: e.message });
      }
    };
    window.rejeterGitBanner = async () => {
      try {
        await apiCall('/api/github/reject', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: pendingGitId })
        });
        addEntry('git reject', '/', { code: 0, stdout: '🛑 Push annulé.' });
        verifierGitPending();
      } catch (e) {}
    };
    setInterval(verifierGitPending, 8000);

    if (savedToken) { rafraichirArbre(); verifierGitPending(); }
  </script>
</body>
</html>`);
  });

  app.post('/api/terminal/exec', verifierAuthTerminal, async (req, res) => {
    const { cmd, timeoutMs } = req.body || {};
    const resultat = await executerCommandeTerminal(cmd, { timeoutMs });
    return res.json(resultat);
  });

  app.get('/api/terminal/files', verifierAuthTerminal, (req, res) => {
    try {
      const files = listerWorkspace(req.query?.dir || "");
      return res.json({
        workspace: WORKSPACE_ROOT,
        cwd: path.relative(WORKSPACE_ROOT, cwdCourant) || "/",
        files
      });
    } catch (e) {
      return res.status(400).json({ erreur: e.message });
    }
  });

  app.post('/api/terminal/write', verifierAuthTerminal, (req, res) => {
    try {
      const { path: relPath, content } = req.body || {};
      if (!relPath) return res.status(400).json({ erreur: "Champ 'path' requis." });
      const info = ecrireFichierWorkspace(relPath, content);
      return res.json({ succes: true, ...info });
    } catch (e) {
      return res.status(400).json({ erreur: e.message });
    }
  });

  app.get('/api/terminal/read', verifierAuthTerminal, (req, res) => {
    try {
      const relPath = String(req.query?.path || "").trim();
      if (!relPath) return res.status(400).json({ erreur: "Paramètre 'path' requis." });
      const data = lireFichierWorkspace(relPath);
      return res.json({ succes: true, ...data });
    } catch (e) {
      return res.status(400).json({ erreur: e.message });
    }
  });

  app.get('/api/terminal/zip', verifierAuthTerminal, (req, res) => {
    try {
      const sousDossier = String(req.query?.dir || "").trim();
      const targetDir = resoudreCheminWorkspace(sousDossier);
      if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
        return res.status(404).json({ erreur: "Dossier introuvable dans le workspace." });
      }
      const { compresserDossierEnZipBuffer } = require('./nyx_cao_formats');
      const { zipBuffer, fileCount, totalBytes } = compresserDossierEnZipBuffer(targetDir);
      const nomZip = (path.basename(targetDir) || 'nyx_workspace').replace(/[^a-zA-Z0-9._-]/g, '_') + '.zip';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${nomZip}"`);
      res.setHeader('X-Nyx-Zip-Files', String(fileCount));
      res.setHeader('X-Nyx-Zip-Raw-Bytes', String(totalBytes));
      return res.send(zipBuffer);
    } catch (e) {
      return res.status(400).json({ erreur: e.message });
    }
  });

  app.get('/api/terminal/history', verifierAuthTerminal, (req, res) => {
    return res.json({ historique: historiqueTerminal.slice(-20) });
  });

  app.get('/api/terminal/exec_pending', verifierAuthTerminal, async (req, res) => {
    const queue = await listerCommandesExecEnAttente();
    return res.json({ pending: queue[queue.length - 1] || null, queue });
  });

  app.post('/api/terminal/exec_approve', verifierAuthTerminal, async (req, res) => {
    try {
      const r = await executerCommandeValidee(req.body?.id || "");
      return res.json({ succes: true, ...r });
    } catch (e) {
      return res.status(400).json({ erreur: e.message });
    }
  });

  app.post('/api/terminal/exec_reject', verifierAuthTerminal, async (req, res) => {
    const annule = await annulerCommandeExecEnAttente(req.body?.id || "");
    return res.json({ succes: true, annule: annule ? annule.cmd : null });
  });
}

module.exports = {
  WORKSPACE_ROOT,
  assurerWorkspace,
  resoudreCheminWorkspace,
  ecrireFichierWorkspace,
  lireFichierWorkspace,
  listerWorkspace,
  verifierCommandeAutoriseeSandbox,
  nettoyerVariablesSensiblesEnv,
  executerCommandeTerminal,
  preparerCommandeExecValidation,
  executerCommandeValidee,
  annulerCommandeExecEnAttente,
  listerCommandesExecEnAttente,
  setErrorListener,
  monterRoutesTerminal
};
