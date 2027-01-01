// ============================================================================
// NYX LOCAL NODE — ORGANE LOCAL (PC ~3 Go VRAM + GODOT 4) -> MESH CLOUD RENDER
// ============================================================================
// Lancement sur ton PC :
//   set CRON_SECRET=...
//   set NYX_CLOUD_URL=https://alita-gsoe.onrender.com
//   (Optionnel) set GODOT_BIN=C:\Chemin\Vers\Godot_v4.x_win64_console.exe
//   node nyx_local_node.js
// ============================================================================
const axios = require('axios');
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { spawn, spawnSync } = require('child_process');

function chargerEnvLocal() {
  for (const nomEnv of ['nyx_local.env', '.env']) {
    const pEnv = path.join(__dirname, nomEnv);
    if (!fs.existsSync(pEnv)) continue;
    try {
      const lignes = fs.readFileSync(pEnv, 'utf8').split(/\r?\n/);
      for (const raw of lignes) {
        const l = raw.trim();
        if (!l || l.startsWith('#')) continue;
        const eq = l.indexOf('=');
        if (eq <= 0) continue;
        const cle = l.slice(0, eq).trim();
        let val = l.slice(eq + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (cle && process.env[cle] === undefined) {
          process.env[cle] = val;
        }
      }
      break;
    } catch (eEnv) {}
  }
}
chargerEnvLocal();

const CLOUD_URL = (process.env.NYX_CLOUD_URL || 'https://alita-gsoe.onrender.com').replace(/\/$/, '');
const TOKEN = (process.env.CRON_SECRET || '').trim();
const NODE_ID = process.env.NYX_LOCAL_NODE_ID || `pc-${os.hostname().toLowerCase().replace(/[^a-z0-9-]/g, '')}`;
const VRAM_GO = Number(process.env.NYX_VRAM_GO) || 3;
const AUDIO_PREFS_PATH = path.join(__dirname, 'nyx_audio_prefs.json');

function normaliserVolumePct(v, fallback = 85) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function chargerPrefsAudioLocal() {
  const envVoice = process.env.NYX_JARVIS_VOICE !== '0';
  const envVol = process.env.NYX_JARVIS_VOLUME !== undefined
    ? normaliserVolumePct(process.env.NYX_JARVIS_VOLUME, 85)
    : 85;
  try {
    if (fs.existsSync(AUDIO_PREFS_PATH)) {
      const raw = JSON.parse(fs.readFileSync(AUDIO_PREFS_PATH, 'utf8'));
      if (raw && typeof raw === 'object') {
        return {
          voice: typeof raw.jarvisVoice === 'boolean' ? raw.jarvisVoice : envVoice,
          volume: raw.jarvisVolume !== undefined ? normaliserVolumePct(raw.jarvisVolume, envVol) : envVol
        };
      }
    }
  } catch (ePrefRead) {}
  return { voice: envVoice, volume: envVol };
}

function sauvegarderPrefsAudioLocal() {
  try {
    fs.writeFileSync(
      AUDIO_PREFS_PATH,
      JSON.stringify({ jarvisVoice: jarvisVoiceActif, jarvisVolume, updatedAt: Date.now() }, null, 2),
      'utf8'
    );
  } catch (ePrefWrite) {}
}

const _prefsAudioInit = chargerPrefsAudioLocal();
let jarvisVoiceActif = _prefsAudioInit.voice;
let jarvisVolume = _prefsAudioInit.volume;
const PC_PORT = Math.max(1024, Math.min(65535, Number(process.env.NYX_PC_PORT) || 4321));
const JARVIS_OPEN_APP = process.env.NYX_OPEN_APP_ON_BOOT === '1';
const JARVIS_OPEN_PC = process.env.NYX_OPEN_PC_ON_BOOT === '1' || process.argv.includes('--open-pc');
const TEST_VOICE_ONLY = process.argv.includes('--test-voice');
let lastCloudOk = false;
let lastCloudError = '';
let lastCloudTs = 0;
const CAPABILITIES = ['map_elites_batch', 'sandbox_test', 'godot_bridge', 'godot_qa', 'godot_qa_local', 'lora_micro', 'jarvis_speak'];

if (!TEST_VOICE_ONLY && (!TOKEN || TOKEN.length < 32)) {
  console.error('❌ CRON_SECRET manquant (min 32 car.) — mets-le dans nyx_local.env ou en variable d\'environnement.');
  process.exit(1);
}

const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };
let localClock = 0;
let isBusy = false;
let godotInfo = { available: false, bin: '', version: '' };

const REGLES_SECURITE_GD = [
  { rx: /\bOS\s*\.\s*(?:execute|shell_open|create_process|create_instance|kill)\b/, label: 'OS.* processus interdit' },
  { rx: /\b(?:HTTPRequest|HTTPClient|TCPServer|StreamPeerTCP|UDPServer|PacketPeerUDP|WebSocketPeer|WebSocketMultiplayerPeer|ENetMultiplayerPeer)\b/, label: 'Accès réseau interdit' },
  { rx: /\bDirAccess\s*\.\s*(?:remove_absolute|rename_absolute|make_dir_absolute|make_dir_recursive_absolute|copy_absolute)\b/, label: 'DirAccess.*_absolute interdit' },
  { rx: /\bFileAccess\s*\.\s*open(?:_encrypted(?:_with_pass)?)?\s*\(\s*["'](?!res:\/\/|user:\/\/)[^"']+["']/, label: 'FileAccess hors res:// ou user://' },
  { rx: /\bProjectSettings\s*\.\s*load_resource_pack\b/, label: 'load_resource_pack interdit' },
  { rx: /\bExpression\s*\.\s*new\b/, label: 'Expression.new() interdit' },
  { rx: /\bJavaClassWrapper\b/, label: 'JavaClassWrapper interdit' },
  { rx: /\bClassDB\s*\.\s*instantiate\b/, label: 'ClassDB.instantiate interdit' }
];

const QA_RUNNER_TSCN = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://__nyx_qa_runner.gd" id="1_qa"]

[node name="NyxQaRunner" type="Node"]
script = ExtResource("1_qa")
`;

const QA_RUNNER_GD = `extends Node

func _ready() -> void:
\tvar main_path: String = str(ProjectSettings.get_setting("application/run/main_scene", ""))
\tvar stats: Dictionary = {
\t\t"main_scene": main_path,
\t\t"loaded": false,
\t\t"node_count": 0,
\t\t"mesh_count": 0,
\t\t"light_count": 0,
\t\t"camera3d_count": 0,
\t\t"camera2d_count": 0,
\t\t"has_active_camera3d": false,
\t\t"shots": [],
\t\t"runner_errors": []
\t}
\tif main_path.is_empty() or not ResourceLoader.exists(main_path):
\t\tstats["runner_errors"].append("main_scene introuvable: " + main_path)
\t\t_save_report(stats)
\t\tget_tree().quit(2)
\t\treturn

\tvar packed: Resource = ResourceLoader.load(main_path)
\tif packed == null or not (packed is PackedScene):
\t\tstats["runner_errors"].append("Impossible de charger PackedScene: " + main_path)
\t\t_save_report(stats)
\t\tget_tree().quit(2)
\t\treturn

\tvar inst: Node = (packed as PackedScene).instantiate()
\tif inst == null:
\t\tstats["runner_errors"].append("Echec instantiate(): " + main_path)
\t\t_save_report(stats)
\t\tget_tree().quit(2)
\t\treturn

\tadd_child(inst)
\tstats["loaded"] = true

\tfor _i in range(10):
\t\tawait get_tree().process_frame

\tvar mesh_positions: Array[Vector3] = []
\t_collect_stats(inst, stats, mesh_positions)

\tvar active_cam: Camera3D = get_viewport().get_camera_3d()
\tstats["has_active_camera3d"] = active_cam != null

\tawait RenderingServer.frame_post_draw
\tvar main_shot_path: String = ProjectSettings.globalize_path("res://__nyx_qa_shot_main.png")
\tvar img_main: Image = get_viewport().get_texture().get_image()
\tif img_main != null and not img_main.is_empty():
\t\tvar err_save: int = img_main.save_png(main_shot_path)
\t\tif err_save == OK:
\t\t\tstats["shots"].append("__nyx_qa_shot_main.png")
\t\telse:
\t\t\tstats["runner_errors"].append("save_png main error: " + str(err_save))
\telse:
\t\tstats["runner_errors"].append("image viewport vide (main)")

\tif int(stats["mesh_count"]) > 0 or active_cam != null:
\t\tvar center := Vector3(0.0, 1.0, 0.0)
\t\tif mesh_positions.size() > 0:
\t\t\tvar acc := Vector3.ZERO
\t\t\tfor p in mesh_positions:
\t\t\t\tacc += p
\t\t\tcenter = acc / float(mesh_positions.size())
\t\t\tcenter.y = clampf(center.y, -5.0, 10.0)
\t\tvar ov_cam := Camera3D.new()
\t\tov_cam.name = "__NyxQaOverviewCam"
\t\tadd_child(ov_cam)
\t\tov_cam.global_position = center + Vector3(0.0, 8.5, 14.0)
\t\tif ov_cam.global_position.distance_to(center) > 0.5:
\t\t\tov_cam.look_at(center, Vector3.UP)
\t\tov_cam.current = true
\t\tfor _j in range(5):
\t\t\tawait get_tree().process_frame
\t\tawait RenderingServer.frame_post_draw
\t\tvar ov_shot_path: String = ProjectSettings.globalize_path("res://__nyx_qa_shot_overview.png")
\t\tvar img_ov: Image = get_viewport().get_texture().get_image()
\t\tif img_ov != null and not img_ov.is_empty():
\t\t\tvar err_ov: int = img_ov.save_png(ov_shot_path)
\t\t\tif err_ov == OK:
\t\t\t\tstats["shots"].append("__nyx_qa_shot_overview.png")
\t\tov_cam.queue_free()

\t_save_report(stats)
\tget_tree().quit(0)

func _collect_stats(node: Node, stats: Dictionary, mesh_positions: Array[Vector3]) -> void:
\tstats["node_count"] = int(stats["node_count"]) + 1
\tif node is MeshInstance3D:
\t\tstats["mesh_count"] = int(stats["mesh_count"]) + 1
\t\tmesh_positions.append((node as MeshInstance3D).global_position)
\tif node is Light3D:
\t\tstats["light_count"] = int(stats["light_count"]) + 1
\tif node is Camera3D:
\t\tstats["camera3d_count"] = int(stats["camera3d_count"]) + 1
\tif node is Camera2D:
\t\tstats["camera2d_count"] = int(stats["camera2d_count"]) + 1
\tfor child in node.get_children():
\t\t_collect_stats(child, stats, mesh_positions)

func _save_report(stats: Dictionary) -> void:
\tvar f: FileAccess = FileAccess.open("res://__nyx_qa_report.json", FileAccess.WRITE)
\tif f != null:
\t\tf.store_string(JSON.stringify(stats))
\t\tf.close()
`;

function testerBinaireGodot(bin) {
  if (!bin) return null;
  try {
    const r = spawnSync(bin, ['--version'], { timeout: 6000, windowsHide: true, encoding: 'utf8' });
    if (r.status === 0 && r.stdout) {
      const ver = r.stdout.trim().split(/\r?\n/)[0].trim();
      return { available: true, bin, version: ver };
    }
  } catch (e) {}
  return null;
}

function scannerDossierPourGodot(dirPath, depth = 0, trouves = []) {
  if (depth > 2 || !dirPath || !fs.existsSync(dirPath)) return trouves;
  let entries = [];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch (e) {
    return trouves;
  }
  for (const ent of entries) {
    const full = path.join(dirPath, ent.name);
    if (ent.isFile() && /^godot.*\.exe$/i.test(ent.name)) {
      trouves.push(full);
    } else if (ent.isDirectory() && depth < 2 && /godot/i.test(ent.name)) {
      scannerDossierPourGodot(full, depth + 1, trouves);
    }
  }
  return trouves;
}

function detecterGodotBin() {
  const envBin = String(process.env.GODOT_BIN || '').trim().replace(/^"|"$/g, '');
  if (envBin) {
    const test = testerBinaireGodot(envBin);
    if (test) return test;
    console.warn(`⚠️ GODOT_BIN invalide ou inaccessible : ${envBin}`);
  }

  const candidatsPath = process.platform === 'win32'
    ? ['godot4', 'godot', 'godot4_console']
    : ['godot4', 'godot'];
  for (const cmd of candidatsPath) {
    const lookup = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], {
      timeout: 4000,
      windowsHide: true,
      encoding: 'utf8'
    });
    if (lookup.status === 0 && lookup.stdout) {
      const firstLine = lookup.stdout.trim().split(/\r?\n/)[0].trim();
      const test = testerBinaireGodot(firstLine);
      if (test) return test;
    }
  }

  if (process.platform === 'win32') {
    const userProf = process.env.USERPROFILE || '';
    const localApp = process.env.LOCALAPPDATA || '';
    const roots = [
      'C:\\Program Files',
      'C:\\Program Files (x86)',
      'C:\\Godot',
      'D:\\Godot',
      path.join(localApp, 'Programs'),
      path.join(userProf, 'Desktop'),
      path.join(userProf, 'Downloads'),
      path.join(userProf, 'Documents'),
      __dirname
    ];
    let trouves = [];
    for (const r of roots) {
      scannerDossierPourGodot(r, 0, trouves);
    }
    trouves = [...new Set(trouves)].sort((a, b) => {
      const aCons = /console/i.test(a) ? 1 : 0;
      const bCons = /console/i.test(b) ? 1 : 0;
      if (aCons !== bCons) return bCons - aCons;
      return b.localeCompare(a);
    });
    for (const cand of trouves.slice(0, 6)) {
      const test = testerBinaireGodot(cand);
      if (test) return test;
    }
  }

  return { available: false, bin: '', version: '' };
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 });
    } else {
      child.kill('SIGKILL');
    }
  } catch (e) {}
}

function executerCommandeGodot(bin, args, cwd, { timeoutMs = 40000, windowsHide = true } = {}) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const child = spawn(bin, args, {
      cwd,
      windowsHide,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      if (stdout.length < 32000) stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      if (stderr.length < 32000) stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ exitCode: -1, stdout, stderr: `${stderr}\n${err.message}`, timedOut });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ exitCode: code === null ? -1 : code, stdout, stderr, timedOut });
    });
  });
}

function extraireErreursLog(texte) {
  const lignes = String(texte || '').split(/\r?\n/);
  const errs = [];
  const warns = [];
  const rxIgnorer = /WASAPI|AudioDriver|ObjectDB instances leaked|resources still in use at exit|BUG: Unreferenced static string|Leaked instance|RID allocations/i;
  const rxErr = /SCRIPT ERROR|Parse Error|ERROR:|Failed to load|Can't open|Cannot load|Invalid get index|Invalid call|Identifier not found|Nonexistent function|Preload file|Assertion failed|Condition "err != OK"/i;
  const rxWarn = /^\s*WARNING:/i;

  for (const raw of lignes) {
    const l = raw.trim();
    if (!l || rxIgnorer.test(l)) continue;
    if (rxErr.test(l)) errs.push(l.slice(0, 240));
    else if (rxWarn.test(l)) warns.push(l.slice(0, 200));
  }
  return {
    errors: [...new Set(errs)].slice(0, 20),
    warnings: [...new Set(warns)].slice(0, 12)
  };
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function analyserPngBuffer(pngBuf) {
  try {
    if (!Buffer.isBuffer(pngBuf) || pngBuf.length < 33) {
      return { analysed: false, reason: 'buffer_invalide' };
    }
    const sig = pngBuf.slice(0, 8);
    if (!sig.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      return { analysed: false, reason: 'signature_png_invalide' };
    }

    let offset = 8;
    let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
    const idatChunks = [];
    while (offset + 8 <= pngBuf.length) {
      const len = pngBuf.readUInt32BE(offset);
      const type = pngBuf.slice(offset + 4, offset + 8).toString('ascii');
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;
      if (dataEnd + 4 > pngBuf.length) break;
      if (type === 'IHDR' && len >= 13) {
        width = pngBuf.readUInt32BE(dataStart);
        height = pngBuf.readUInt32BE(dataStart + 4);
        bitDepth = pngBuf[dataStart + 8];
        colorType = pngBuf[dataStart + 9];
        interlace = pngBuf[dataStart + 12];
      } else if (type === 'IDAT') {
        idatChunks.push(pngBuf.slice(dataStart, dataEnd));
      } else if (type === 'IEND') {
        break;
      }
      offset = dataEnd + 4;
    }

    if (!width || !height || bitDepth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
      return { analysed: false, width, height, reason: 'format_non_supporte' };
    }

    const bpp = colorType === 6 ? 4 : 3;
    const stride = width * bpp;
    const raw = zlib.inflateSync(Buffer.concat(idatChunks));
    if (raw.length < height * (stride + 1)) {
      return { analysed: false, width, height, reason: 'donnees_incompletes' };
    }

    const prev = Buffer.alloc(stride);
    const cur = Buffer.alloc(stride);
    let samples = 0, sumLum = 0, sumLum2 = 0, countNoir = 0, countGrisDefaut = 0;
    const buckets = new Set();

    for (let y = 0; y < height; y++) {
      const rowStart = y * (stride + 1);
      const fType = raw[rowStart];
      for (let x = 0; x < stride; x++) {
        const s = raw[rowStart + 1 + x];
        const left = x >= bpp ? cur[x - bpp] : 0;
        const up = y > 0 ? prev[x] : 0;
        const upLeft = (y > 0 && x >= bpp) ? prev[x - bpp] : 0;
        let val = s;
        if (fType === 1) val = (s + left) & 0xff;
        else if (fType === 2) val = (s + up) & 0xff;
        else if (fType === 3) val = (s + ((left + up) >> 1)) & 0xff;
        else if (fType === 4) val = (s + paethPredictor(left, up, upLeft)) & 0xff;
        cur[x] = val;
      }

      if (y % 2 === 0) {
        for (let px = 0; px < width; px += 2) {
          const i = px * bpp;
          const r = cur[i];
          const g = cur[i + 1];
          const b = cur[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          samples++;
          sumLum += lum;
          sumLum2 += lum * lum;
          if (lum < 10) countNoir++;
          if (Math.abs(r - 77) < 12 && Math.abs(g - 77) < 12 && Math.abs(b - 77) < 12) countGrisDefaut++;
          buckets.add(((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5));
        }
      }
      cur.copy(prev);
    }

    const meanLum = samples ? sumLum / samples : 0;
    const variance = samples ? Math.max(0, sumLum2 / samples - meanLum * meanLum) : 0;
    const stdLum = Math.sqrt(variance);
    const pctNoir = samples ? (countNoir / samples) * 100 : 100;
    const pctGrisDefaut = samples ? (countGrisDefaut / samples) * 100 : 0;

    return {
      analysed: true,
      width,
      height,
      meanLum: Math.round(meanLum * 10) / 10,
      stdLum: Math.round(stdLum * 10) / 10,
      pctNoir: Math.round(pctNoir * 10) / 10,
      pctGrisDefaut: Math.round(pctGrisDefaut * 10) / 10,
      couleursDistinctes: buckets.size,
      ecranNoir: pctNoir >= 92,
      grisVide: pctGrisDefaut >= 88,
      imageUniforme: stdLum < 4.5 && buckets.size <= 3,
      tresSombre: meanLum < 16
    };
  } catch (e) {
    return { analysed: false, reason: e.message };
  }
}

function verifierSecuriteScriptsLocal(filesObj) {
  const alertes = [];
  for (const [rel, content] of Object.entries(filesObj || {})) {
    if (!/\.(gd|gdshader)$/i.test(rel)) continue;
    const txt = String(content || '');
    for (const r of REGLES_SECURITE_GD) {
      if (r.rx.test(txt)) alertes.push(`${rel} : ${r.label}`);
    }
  }
  return alertes;
}

function normaliserCheminSafe(relBrut) {
  const clean = String(relBrut || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.includes('\0') || /^[a-zA-Z]:/.test(clean) || clean.startsWith('__nyx_qa_')) {
    return null;
  }
  return clean;
}

async function executerGodotQA(job) {
  const payload = job.payload || {};
  const files = payload.files || {};
  const dossier = String(payload.dossier || 'godot_project').replace(/[^a-zA-Z0-9_-]/g, '_');

  if (!godotInfo.available) {
    godotInfo = detecterGodotBin();
  }
  if (!godotInfo.available) {
    return {
      ok: true,
      result: {
        godotFound: false,
        dossier,
        stage1Ok: false,
        stage2Ok: false,
        errors: ['Exécutable Godot 4 introuvable sur le PC local. Défini GODOT_BIN dans lancer_nyx_local.bat.'],
        warnings: [],
        stats: null,
        pixelMetrics: {},
        screenshots: []
      }
    };
  }

  const alertesSec = verifierSecuriteScriptsLocal(files);
  if (alertesSec.length > 0) {
    return {
      ok: true,
      result: {
        godotFound: true,
        godotVersion: godotInfo.version,
        blockedSecurity: true,
        dossier,
        stage1Ok: false,
        stage2Ok: false,
        errors: alertesSec.map(a => `[SÉCURITÉ BLOQUÉE] ${a}`),
        warnings: [],
        stats: null,
        pixelMetrics: {},
        screenshots: []
      }
    };
  }

  const safeJobId = String(job.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_');
  const projDir = path.join(os.tmpdir(), 'nyx_godot_qa', `${dossier}_${safeJobId}`);
  const logFile1 = path.join(projDir, '__nyx_godot_stage1.log');
  const logFile2 = path.join(projDir, '__nyx_godot_stage2.log');

  try {
    fs.mkdirSync(projDir, { recursive: true });
    let countWritten = 0;
    const gdFiles = [];
    for (const [relRaw, content] of Object.entries(files)) {
      if (countWritten >= 60) break;
      const rel = normaliserCheminSafe(relRaw);
      if (!rel) continue;
      const dest = path.join(projDir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, String(content ?? ''), 'utf8');
      if (rel.toLowerCase().endsWith('.gd')) gdFiles.push(rel);
      countWritten++;
    }

    if (!fs.existsSync(path.join(projDir, 'project.godot'))) {
      return {
        ok: true,
        result: {
          godotFound: true,
          godotVersion: godotInfo.version,
          dossier,
          stage1Ok: false,
          stage2Ok: false,
          errors: ['project.godot absent dans le bundle reçu.'],
          warnings: [],
          stats: null,
          pixelMetrics: {},
          screenshots: []
        }
      };
    }

    console.log(`🎮 [GODOT QA] ${dossier} (${countWritten} fichiers) via ${godotInfo.bin} (${godotInfo.version})`);

    const rStage1 = await executerCommandeGodot(
      godotInfo.bin,
      ['--headless', '--path', projDir, '--editor', '--quit', '--log-file', logFile1],
      projDir,
      { timeoutMs: 35000, windowsHide: true }
    );
    const logTxt1 = fs.existsSync(logFile1) ? fs.readFileSync(logFile1, 'utf8') : '';
    let merged1 = `${rStage1.stdout}\n${rStage1.stderr}\n${logTxt1}`;

    for (const gdRel of gdFiles.slice(0, 12)) {
      const rGd = await executerCommandeGodot(
        godotInfo.bin,
        ['--headless', '--path', projDir, '--check-only', '--script', `res://${gdRel}`],
        projDir,
        { timeoutMs: 12000, windowsHide: true }
      );
      if (rGd.exitCode !== 0 || /Parse Error|SCRIPT ERROR|ERROR:/i.test(`${rGd.stdout}\n${rGd.stderr}`)) {
        merged1 += `\n[${gdRel}] ${rGd.stdout}\n${rGd.stderr}`;
      }
    }

    const parsed1 = extraireErreursLog(merged1);
    const stage1Ok = !rStage1.timedOut && parsed1.errors.length === 0;
    let allErrors = [...parsed1.errors];
    let allWarnings = [...parsed1.warnings];
    if (rStage1.timedOut) allErrors.push('Timeout étape 1 (import headless Godot > 35s).');

    let stage2Ok = false;
    let stats = null;
    const pixelMetrics = {};
    const screenshots = [];

    if (stage1Ok && !payload.headlessOnly) {
      fs.writeFileSync(path.join(projDir, '__nyx_qa_runner.tscn'), QA_RUNNER_TSCN, 'utf8');
      fs.writeFileSync(path.join(projDir, '__nyx_qa_runner.gd'), QA_RUNNER_GD, 'utf8');

      const resStr = /^\d{3,4}x\d{3,4}$/.test(String(payload.resolution || '')) ? String(payload.resolution) : '640x360';
      const rStage2 = await executerCommandeGodot(
        godotInfo.bin,
        [
          '--path', projDir,
          '--rendering-method', 'gl_compatibility',
          '--resolution', resStr,
          '--position', '40,40',
          '--quit-after', '180',
          '--log-file', logFile2,
          'res://__nyx_qa_runner.tscn'
        ],
        projDir,
        { timeoutMs: 50000, windowsHide: false }
      );

      const logTxt2 = fs.existsSync(logFile2) ? fs.readFileSync(logFile2, 'utf8') : '';
      const parsed2 = extraireErreursLog(`${rStage2.stdout}\n${rStage2.stderr}\n${logTxt2}`);
      allErrors = [...new Set([...allErrors, ...parsed2.errors])].slice(0, 25);
      allWarnings = [...new Set([...allWarnings, ...parsed2.warnings])].slice(0, 15);
      if (rStage2.timedOut) allErrors.push('Timeout étape 2 (rendu / runtime Godot > 50s).');

      const reportPath = path.join(projDir, '__nyx_qa_report.json');
      if (fs.existsSync(reportPath)) {
        try {
          stats = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
          if (Array.isArray(stats.runner_errors) && stats.runner_errors.length > 0) {
            allErrors = [...new Set([...allErrors, ...stats.runner_errors])].slice(0, 25);
          }
        } catch (eRep) {
          allErrors.push(`Rapport QA illisible : ${eRep.message}`);
        }
      } else {
        allErrors.push('Aucun rapport __nyx_qa_report.json généré pendant le runtime.');
      }

      for (const shotName of ['__nyx_qa_shot_main.png', '__nyx_qa_shot_overview.png']) {
        const shotPath = path.join(projDir, shotName);
        if (!fs.existsSync(shotPath)) continue;
        const buf = fs.readFileSync(shotPath);
        if (buf.length > 0 && buf.length <= 2.5 * 1024 * 1024) {
          const label = shotName.includes('overview') ? 'overview' : 'main';
          pixelMetrics[label] = analyserPngBuffer(buf);
          screenshots.push({
            name: label,
            filename: `${dossier}_${label}.png`,
            mimeType: 'image/png',
            data: buf.toString('base64')
          });
        }
      }

      stage2Ok = !rStage2.timedOut && Boolean(stats?.loaded) && screenshots.length > 0 && parsed2.errors.length === 0;
    }

    console.log(`🎮 [GODOT QA FINI] ${dossier} | stage1=${stage1Ok} stage2=${stage2Ok} | shots=${screenshots.length} | errs=${allErrors.length}`);
    return {
      ok: true,
      result: {
        godotFound: true,
        godotVersion: godotInfo.version,
        dossier,
        stage1Ok,
        stage2Ok,
        errors: allErrors,
        warnings: allWarnings,
        stats,
        pixelMetrics,
        screenshots,
        ts: Date.now()
      }
    };
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  } finally {
    try {
      fs.rmSync(projDir, { recursive: true, force: true });
    } catch (eClean) {}
  }
}

function scannerProjetsGodotLocaux() {
  const rawEnv = String(process.env.NYX_GODOT_PROJECTS || 'E:\\nyx_clean').trim();
  const candidats = rawEnv.split(';').map(s => s.trim().replace(/^"+|"+$/g, '')).filter(Boolean);
  const projets = [];
  const vus = new Set();

  for (const dirRaw of candidats) {
    try {
      const abs = path.resolve(dirRaw);
      const key = abs.toLowerCase();
      if (vus.has(key) || !fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) continue;
      const pgFile = path.join(abs, 'project.godot');
      if (!fs.existsSync(pgFile)) continue;
      vus.add(key);

      let mainScene = '';
      try {
        const pgTxt = fs.readFileSync(pgFile, 'utf8');
        const m = pgTxt.match(/run\/main_scene\s*=\s*"([^"]+)"/);
        if (m) mainScene = m[1];
      } catch (e) {}

      let nbFichiers = 0;
      const compter = (d, depth = 0) => {
        if (depth > 4 || nbFichiers >= 500) return;
        let ents = [];
        try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
        for (const ent of ents) {
          if (ent.name === '.godot' || ent.name === '.git' || ent.name === 'node_modules' || ent.name === '.import') continue;
          const f = path.join(d, ent.name);
          if (ent.isDirectory()) compter(f, depth + 1);
          else if (ent.isFile()) nbFichiers++;
        }
      };
      compter(abs, 0);

      projets.push({
        name: path.basename(abs),
        path: abs,
        nbFichiers,
        mainScene
      });
    } catch (e) {}
  }
  return projets;
}

function copierProjetLocalVersTemp(srcDir, dstDir) {
  const sourceFiles = {};
  let totalTextBytes = 0;
  const rxTexte = /\.(gd|tscn|tres|godot|cfg|gdshader)$/i;

  function copierRec(curSrc, curDst, relPrefix = '', depth = 0) {
    if (depth > 6) return;
    fs.mkdirSync(curDst, { recursive: true });
    const entries = fs.readdirSync(curSrc, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name === '.godot' || ent.name === '.git' || ent.name === 'node_modules' || ent.name === '.import' || ent.name.startsWith('__nyx_qa_')) continue;
      if (ent.isSymbolicLink()) continue;
      const fullSrc = path.join(curSrc, ent.name);
      const fullDst = path.join(curDst, ent.name);
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        copierRec(fullSrc, fullDst, rel, depth + 1);
      } else if (ent.isFile()) {
        const st = fs.statSync(fullSrc);
        if (st.size > 25 * 1024 * 1024) continue;
        fs.copyFileSync(fullSrc, fullDst);
        if (rxTexte.test(ent.name) && Object.keys(sourceFiles).length < 60 && totalTextBytes + st.size <= 1500 * 1024) {
          try {
            const txt = fs.readFileSync(fullSrc, 'utf8');
            sourceFiles[rel] = txt;
            totalTextBytes += Buffer.byteLength(txt, 'utf8');
          } catch (e) {}
        }
      }
    }
  }

  copierRec(srcDir, dstDir, '', 0);
  return sourceFiles;
}

async function executerGodotQALocal(job) {
  const payload = job.payload || {};
  const localPathRaw = String(payload.localPath || '').trim();
  const dossier = String(payload.dossier || payload.name || 'nyx_clean').replace(/[^a-zA-Z0-9_-]/g, '_');
  const overlayFiles = (payload.overlayFiles && typeof payload.overlayFiles === 'object') ? payload.overlayFiles : null;

  const autorises = scannerProjetsGodotLocaux();
  const cible = autorises.find(p => p.path.toLowerCase() === path.resolve(localPathRaw || '__none__').toLowerCase())
    || autorises.find(p => p.name.toLowerCase() === String(payload.name || dossier).toLowerCase());

  if (!cible || !fs.existsSync(cible.path)) {
    return {
      ok: true,
      result: {
        godotFound: godotInfo.available,
        dossier,
        stage1Ok: false,
        stage2Ok: false,
        errors: [`Projet local non autorisé ou introuvable : "${localPathRaw || dossier}". Vérifie NYX_GODOT_PROJECTS.`],
        warnings: [],
        stats: null,
        pixelMetrics: {},
        screenshots: []
      }
    };
  }

  if (!godotInfo.available) godotInfo = detecterGodotBin();
  if (!godotInfo.available) {
    return {
      ok: true,
      result: {
        godotFound: false,
        dossier,
        stage1Ok: false,
        stage2Ok: false,
        errors: ['Exécutable Godot 4 introuvable sur le PC local. Définis GODOT_BIN.'],
        warnings: [],
        stats: null,
        pixelMetrics: {},
        screenshots: []
      }
    };
  }

  if (overlayFiles) {
    const alertesOverlay = verifierSecuriteScriptsLocal(overlayFiles);
    if (alertesOverlay.length > 0) {
      return {
        ok: true,
        result: {
          godotFound: true,
          godotVersion: godotInfo.version,
          blockedSecurity: true,
          dossier,
          stage1Ok: false,
          stage2Ok: false,
          errors: alertesOverlay.map(a => `[SÉCURITÉ OVERLAY BLOQUÉE] ${a}`),
          warnings: [],
          stats: null,
          pixelMetrics: {},
          screenshots: []
        }
      };
    }
  }

  const safeJobId = String(job.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_');
  const tempDir = path.join(os.tmpdir(), 'nyx_godot_qa_local', `${dossier}_${safeJobId}`);
  const logFile1 = path.join(tempDir, '__nyx_godot_stage1.log');
  const logFile2 = path.join(tempDir, '__nyx_godot_stage2.log');

  try {
    const sourceFiles = copierProjetLocalVersTemp(cible.path, tempDir);
    if (overlayFiles) {
      for (const [relRaw, content] of Object.entries(overlayFiles)) {
        const rel = normaliserCheminSafe(relRaw);
        if (!rel) continue;
        const dest = path.join(tempDir, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, String(content ?? ''), 'utf8');
        sourceFiles[rel] = String(content ?? '');
      }
    }

    const alertesLocales = verifierSecuriteScriptsLocal(sourceFiles);
    if (alertesLocales.length > 0) {
      return {
        ok: true,
        result: {
          godotFound: true,
          godotVersion: godotInfo.version,
          blockedSecurity: true,
          dossier,
          stage1Ok: false,
          stage2Ok: false,
          errors: alertesLocales.map(a => `[SÉCURITÉ BLOQUÉE] ${a}`),
          warnings: [],
          stats: null,
          pixelMetrics: {},
          screenshots: []
        }
      };
    }

    const gdFiles = Object.keys(sourceFiles).filter(k => k.toLowerCase().endsWith('.gd'));
    console.log(`🎮 [GODOT QA LOCAL READ-ONLY] ${cible.path} -> copie temp (${Object.keys(sourceFiles).length} sources)`);

    const rStage1 = await executerCommandeGodot(
      godotInfo.bin,
      ['--headless', '--path', tempDir, '--editor', '--quit', '--log-file', logFile1],
      tempDir,
      { timeoutMs: 40000, windowsHide: true }
    );
    const logTxt1 = fs.existsSync(logFile1) ? fs.readFileSync(logFile1, 'utf8') : '';
    let merged1 = `${rStage1.stdout}\n${rStage1.stderr}\n${logTxt1}`;

    for (const gdRel of gdFiles.slice(0, 14)) {
      const rGd = await executerCommandeGodot(
        godotInfo.bin,
        ['--headless', '--path', tempDir, '--check-only', '--script', `res://${gdRel}`],
        tempDir,
        { timeoutMs: 12000, windowsHide: true }
      );
      if (rGd.exitCode !== 0 || /Parse Error|SCRIPT ERROR|ERROR:/i.test(`${rGd.stdout}\n${rGd.stderr}`)) {
        merged1 += `\n[${gdRel}] ${rGd.stdout}\n${rGd.stderr}`;
      }
    }

    const parsed1 = extraireErreursLog(merged1);
    const stage1Ok = !rStage1.timedOut && parsed1.errors.length === 0;
    let allErrors = [...parsed1.errors];
    let allWarnings = [...parsed1.warnings];
    if (rStage1.timedOut) allErrors.push('Timeout étape 1 (import headless Godot > 40s).');

    let stage2Ok = false;
    let stats = null;
    const pixelMetrics = {};
    const screenshots = [];

    if (stage1Ok && !payload.headlessOnly) {
      fs.writeFileSync(path.join(tempDir, '__nyx_qa_runner.tscn'), QA_RUNNER_TSCN, 'utf8');
      fs.writeFileSync(path.join(tempDir, '__nyx_qa_runner.gd'), QA_RUNNER_GD, 'utf8');

      const resStr = /^\d{3,4}x\d{3,4}$/.test(String(payload.resolution || '')) ? String(payload.resolution) : '640x360';
      const rStage2 = await executerCommandeGodot(
        godotInfo.bin,
        [
          '--path', tempDir,
          '--rendering-method', 'gl_compatibility',
          '--resolution', resStr,
          '--position', '40,40',
          '--quit-after', '180',
          '--log-file', logFile2,
          'res://__nyx_qa_runner.tscn'
        ],
        tempDir,
        { timeoutMs: 55000, windowsHide: false }
      );

      const logTxt2 = fs.existsSync(logFile2) ? fs.readFileSync(logFile2, 'utf8') : '';
      const parsed2 = extraireErreursLog(`${rStage2.stdout}\n${rStage2.stderr}\n${logTxt2}`);
      allErrors = [...new Set([...allErrors, ...parsed2.errors])].slice(0, 25);
      allWarnings = [...new Set([...allWarnings, ...parsed2.warnings])].slice(0, 15);
      if (rStage2.timedOut) allErrors.push('Timeout étape 2 (rendu / runtime Godot > 55s).');

      const reportPath = path.join(tempDir, '__nyx_qa_report.json');
      if (fs.existsSync(reportPath)) {
        try {
          stats = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
          if (Array.isArray(stats.runner_errors) && stats.runner_errors.length > 0) {
            allErrors = [...new Set([...allErrors, ...stats.runner_errors])].slice(0, 25);
          }
        } catch (eRep) {
          allErrors.push(`Rapport QA illisible : ${eRep.message}`);
        }
      } else {
        allErrors.push('Aucun rapport __nyx_qa_report.json généré pendant le runtime.');
      }

      for (const shotName of ['__nyx_qa_shot_main.png', '__nyx_qa_shot_overview.png']) {
        const shotPath = path.join(tempDir, shotName);
        if (!fs.existsSync(shotPath)) continue;
        const buf = fs.readFileSync(shotPath);
        if (buf.length > 0 && buf.length <= 2.5 * 1024 * 1024) {
          const label = shotName.includes('overview') ? 'overview' : 'main';
          pixelMetrics[label] = analyserPngBuffer(buf);
          screenshots.push({
            name: label,
            filename: `${dossier}_${label}.png`,
            mimeType: 'image/png',
            data: buf.toString('base64')
          });
        }
      }
      stage2Ok = !rStage2.timedOut && Boolean(stats?.loaded) && screenshots.length > 0 && parsed2.errors.length === 0;
    }

    const inclureSrc = Boolean(payload.includeSources || !stage1Ok || !stage2Ok || allErrors.length > 0);
    return {
      ok: true,
      result: {
        godotFound: true,
        godotVersion: godotInfo.version,
        dossier,
        localPath: cible.path,
        stage1Ok,
        stage2Ok,
        errors: allErrors,
        warnings: allWarnings,
        stats,
        pixelMetrics,
        screenshots,
        ...(inclureSrc ? { sourceFiles } : {}),
        ts: Date.now()
      }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (eClean) {}
  }
}

async function enregistrer() {
  godotInfo = detecterGodotBin();
  const localProjects = scannerProjetsGodotLocaux();
  const res = await axios.post(`${CLOUD_URL}/api/mesh/register`, {
    nodeId: NODE_ID,
    role: 'local_cortex_gpu',
    capabilities: CAPABILITIES,
    vramGo: VRAM_GO,
    meta: {
      godotAvailable: godotInfo.available,
      godotVersion: godotInfo.version || '',
      platform: process.platform,
      localProjects
    }
  }, { headers, timeout: 8000 });
  localClock = Math.max(localClock, Number(res.data?.clock) || 0);
  lastCloudOk = true; lastCloudError = ''; lastCloudTs = Date.now();
  console.log(`🟢 [NYX LOCAL NODE] Connecté au Mesh (${NODE_ID}, ${VRAM_GO} Go VRAM, clock=${localClock})`);
  if (godotInfo.available) {
    console.log(`🎮 [GODOT 4 DÉTECTÉ] ${godotInfo.version} -> ${godotInfo.bin}`);
  } else {
    console.warn(`⚠️ [GODOT 4 NON DÉTECTÉ] Ajoute GODOT_BIN="C:\\...\\Godot_v4.x_win64_console.exe" dans lancer_nyx_local.bat pour activer les tests QA et captures de rendu.`);
  }
}

async function envoyerHeartbeat() {
  try {
    const syncRes = await axios.post(`${CLOUD_URL}/api/mesh/sync`, {
      nodeId: NODE_ID,
      clock: ++localClock,
      meta: {
        godotAvailable: godotInfo.available,
        godotVersion: godotInfo.version || '',
        busy: isBusy,
        jarvisVoice: jarvisVoiceActif,
        capabilities: CAPABILITIES,
        vramGo: VRAM_GO,
        localProjects: scannerProjetsGodotLocaux()
      },
      deltas: [{
        key: `heartbeat:${NODE_ID}`,
        value: { ts: Date.now(), load: os.loadavg()[0], godot: godotInfo.available },
        clock: localClock,
        ts: Date.now(),
        nodeId: NODE_ID
      }]
    }, { headers, timeout: 8000 });
    localClock = Math.max(localClock, Number(syncRes.data?.clock) || 0);
    lastCloudOk = true; lastCloudError = ''; lastCloudTs = Date.now();
  } catch (e) {
    lastCloudOk = false; lastCloudError = e.message; lastCloudTs = Date.now();
    console.warn(`⚠️ [MESH SYNC] ${e.message}`);
  }
}

async function verifierJobs() {
  if (isBusy) return;
  isBusy = true;
  try {
    const claimRes = await axios.post(`${CLOUD_URL}/api/mesh/jobs/claim`, {
      nodeId: NODE_ID,
      capabilities: CAPABILITIES
    }, { headers, timeout: 8000 });

    const job = claimRes.data?.job;
    if (!job) return;

    console.log(`⚙️ [JOB REÇU] ${job.id} (${job.type})`);
    let completion;
    if (job.type === 'godot_qa') {
      completion = await executerGodotQA(job);
    } else if (job.type === 'godot_qa_local') {
      completion = await executerGodotQALocal(job);
    } else if (job.type === 'map_elites_batch') {
      try {
        const { createGenomeEngine } = require('./nyx_genome');
        const genEngine = createGenomeEngine({ modeShadow: true });
        if (job.payload?.genomeState) genEngine.importerEtat(job.payload.genomeState);
        const nbGen = Math.max(1, Math.min(80, Number(job.payload?.generations) || 20));
        const episodes = Array.isArray(job.payload?.episodes) ? job.payload.episodes : [];
        let lastStats = null;
        for (let g = 0; g < nbGen; g++) {
          lastStats = await genEngine.evoluerGeneration(episodes, { candidats: 16, sigma: 0.09 });
        }
        completion = {
          ok: true,
          result: {
            handledBy: NODE_ID,
            type: 'map_elites_batch',
            generationsRun: nbGen,
            stats: lastStats,
            genomeState: genEngine.exporterEtat(),
            ts: Date.now()
          }
        };
      } catch (eGenLocal) {
        completion = { ok: false, error: `MAP-Elites local KO : ${eGenLocal.message}` };
      }
    } else if (job.type === 'sandbox_test') {
      try {
        const vm = require('vm');
        const codeTest = String(job.payload?.code || '');
        const nomTest = String(job.payload?.filename || 'candidat.js');
        new vm.Script(codeTest, { filename: nomTest });
        completion = {
          ok: true,
          result: { handledBy: NODE_ID, type: 'sandbox_test', filename: nomTest, syntaxOk: true, ts: Date.now() }
        };
      } catch (eSb) {
        completion = {
          ok: true,
          result: { handledBy: NODE_ID, type: 'sandbox_test', syntaxOk: false, error: eSb.message, ts: Date.now() }
        };
      }
    } else if (job.type === 'jarvis_speak') {
      const texteSpk = String(job.payload?.texte || '').trim();
      const audioSpk = job.payload?.audio || null;
      const modeSpk = await enfilerParoleLocal(texteSpk, audioSpk);
      completion = {
        ok: true,
        result: { handledBy: NODE_ID, type: 'jarvis_speak', spoke: modeSpk !== 'muet', mode: modeSpk, ts: Date.now() }
      };
    } else {
      completion = {
        ok: true,
        result: { handledBy: NODE_ID, type: job.type, ts: Date.now(), note: 'Exécuté sur nœud local' }
      };
    }

    await axios.post(`${CLOUD_URL}/api/mesh/jobs/${job.id}/complete`, completion, { headers, timeout: 25000 });
    console.log(`${completion.ok ? '✅' : '❌'} [JOB TERMINÉ] ${job.id} (${job.type})`);
  } catch (e) {
    console.warn(`⚠️ [MESH JOB] ${e.message}`);
  } finally {
    isBusy = false;
  }
}

// ============================================================================
// MODULE AUDIO JARVIS LOCAL (ZÉRO DÉPENDANCE NPM, ZÉRO INJECTION SHELL)
// 1. Joue le MP3 haute qualité (Google Neural2) via PowerShell PresentationCore
// 2. Repli natif Windows SAPI (voix française locale) si aucun MP3 dispo
// ============================================================================
let fileParoleJarvis = Promise.resolve();
let activeAudioProc = null;
let paroleGeneration = 0;
let isSpeakingLocal = false;

function arreterParoleLocale() {
  paroleGeneration++;
  const hadActive = Boolean(activeAudioProc || isSpeakingLocal);
  if (activeAudioProc) {
    try { activeAudioProc.kill(); } catch (eKill) {}
    activeAudioProc = null;
  }
  isSpeakingLocal = false;
  return hadActive;
}

function executerBinaireAudio(cmd, args, extraEnv = {}, timeoutMs = 90000) {
  return new Promise((resolve) => {
    let fini = false;
    let proc = null;
    const clore = (code) => {
      if (!fini) {
        fini = true;
        if (activeAudioProc === proc) activeAudioProc = null;
        resolve(code);
      }
    };
    try {
      proc = spawn(cmd, args, {
        env: { ...process.env, ...extraEnv },
        windowsHide: true,
        stdio: 'ignore'
      });
      activeAudioProc = proc;
    } catch (eSp) {
      return clore(-1);
    }
    const timer = setTimeout(() => {
      try { proc.kill(); } catch (eK) {}
      clore(-2);
    }, timeoutMs);
    proc.on('error', () => { clearTimeout(timer); clore(-1); });
    proc.on('exit', (code) => { clearTimeout(timer); clore(typeof code === 'number' ? code : 0); });
  });
}

async function parlerLocalement(texte, audioB64 = null, genId = paroleGeneration) {
  if (genId !== paroleGeneration) return 'annule';
  const volEff = TEST_VOICE_ONLY ? (jarvisVolume > 0 ? jarvisVolume : 85) : jarvisVolume;
  if ((!jarvisVoiceActif || volEff <= 0) && !TEST_VOICE_ONLY) return 'muet';
  const textePropre = String(texte || '').trim();
  const cleanB64 = String(audioB64 || '').replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '').trim();
  let tmpMp3 = '';
  isSpeakingLocal = true;

  try {
    if (cleanB64.length > 160) {
      const buf = Buffer.from(cleanB64, 'base64');
      if (buf.length > 128) {
        tmpMp3 = path.join(os.tmpdir(), `nyx_jarvis_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`);
        fs.writeFileSync(tmpMp3, buf);

        if (genId !== paroleGeneration) return 'annule';
        if (process.platform === 'win32') {
          const psPlayMp3 = [
            'Add-Type -AssemblyName PresentationCore;',
            '$p = New-Object System.Windows.Media.MediaPlayer;',
            '$p.Open([System.Uri]::new($env:NYX_AUDIO_PATH));',
            '$w = 0; while (-not $p.NaturalDuration.HasTimeSpan -and $w -lt 45) { Start-Sleep -Milliseconds 100; $w++ };',
            'if (-not $p.NaturalDuration.HasTimeSpan) { $p.Close(); exit 2 };',
            '$dur = [Math]::Min(90, [Math]::Ceiling($p.NaturalDuration.TimeSpan.TotalSeconds) + 1);',
            '$vol = [Math]::Max(0.0, [Math]::Min(1.0, ([int]$env:NYX_AUDIO_VOLUME) / 100.0));',
            '$p.Volume = $vol; $p.Play();',
            '$sw = [Diagnostics.Stopwatch]::StartNew();',
            'while ($sw.Elapsed.TotalSeconds -lt $dur -and $p.Position -lt $p.NaturalDuration.TimeSpan) { Start-Sleep -Milliseconds 150 };',
            '$p.Stop(); $p.Close(); exit 0'
          ].join(' ');
          const rc = await executerBinaireAudio(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', psPlayMp3],
            { NYX_AUDIO_PATH: tmpMp3, NYX_AUDIO_VOLUME: String(volEff) },
            95000
          );
          if (genId !== paroleGeneration) return 'annule';
          if (rc === 0) return 'mp3_win';
        } else if (process.platform === 'darwin') {
          if ((await executerBinaireAudio('afplay', ['-v', (volEff / 100).toFixed(2), tmpMp3], {}, 95000)) === 0) return 'mp3_mac';
        } else {
          if ((await executerBinaireAudio('ffplay', ['-nodisp', '-autoexit', '-loglevel', 'quiet', '-volume', String(volEff), tmpMp3], {}, 95000)) === 0) return 'mp3_linux';
          if ((await executerBinaireAudio('mpg123', ['-q', '-f', String(Math.round(32768 * volEff / 100)), tmpMp3], {}, 95000)) === 0) return 'mp3_linux';
        }
      }
    }

    if (genId !== paroleGeneration) return 'annule';
    if (textePropre) {
      if (process.platform === 'win32') {
        const psSapi = [
          'Add-Type -AssemblyName System.Speech;',
          '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
          "$fr = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'fr*' } | Select-Object -First 1;",
          'if ($fr) { $s.SelectVoice($fr.VoiceInfo.Name) };',
          '$s.Rate = 0; $s.Volume = [Math]::Max(0, [Math]::Min(100, [int]$env:NYX_AUDIO_VOLUME));',
          '$s.Speak($env:NYX_SPEAK_TEXT); exit 0'
        ].join(' ');
        const rcSapi = await executerBinaireAudio(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psSapi],
          { NYX_SPEAK_TEXT: textePropre, NYX_AUDIO_VOLUME: String(volEff) },
          60000
        );
        if (genId !== paroleGeneration) return 'annule';
        if (rcSapi === 0) return 'sapi_win';
      } else if (process.platform === 'darwin') {
        if ((await executerBinaireAudio('say', [textePropre], {}, 60000)) === 0) return 'say_mac';
      } else {
        if ((await executerBinaireAudio('espeak-ng', ['-v', 'fr', '-a', String(Math.round(volEff * 2)), textePropre], {}, 60000)) === 0) return 'espeak_linux';
      }
    }
    return 'echec';
  } finally {
    if (genId === paroleGeneration) isSpeakingLocal = false;
    if (tmpMp3) {
      try { fs.unlinkSync(tmpMp3); } catch (eRm) {}
    }
  }
}

function enfilerParoleLocal(texte, audioB64 = null) {
  const txt = String(texte || '').trim();
  const genId = paroleGeneration;
  if (txt) console.log(`🗣️ [NYX JARVIS] ${txt}`);
  const tache = fileParoleJarvis
    .then(() => parlerLocalement(txt, audioB64, genId))
    .catch((e) => { console.warn('⚠️ [JARVIS AUDIO KO]', e.message); return 'echec'; });
  fileParoleJarvis = tache.then(() => undefined, () => undefined);
  return tache;
}

function ouvrirAppNavigateurSiConfigure() {
  if (!JARVIS_OPEN_APP) return;
  const urlApp = `${CLOUD_URL}/app`;
  if (!/^https:\/\//i.test(urlApp)) return;
  try {
    if (process.platform === 'win32') {
      spawn('rundll32.exe', ['url.dll,FileProtocolHandler', urlApp], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [urlApp], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [urlApp], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (eOpen) {}
}

async function demanderBonjourJarvis({ force = false } = {}) {
  if (!jarvisVoiceActif) return;
  try {
    const res = await axios.post(`${CLOUD_URL}/api/jarvis/boot`, {
      nodeId: NODE_ID,
      hostname: os.hostname(),
      platform: process.platform,
      uptimeSec: Math.round(os.uptime()),
      godotAvailable: godotInfo.available,
      localProjects: scannerProjetsGodotLocaux(),
      force
    }, { headers, timeout: 30000 });
    const data = res.data || {};
    if (data.ok && !data.skipped && data.texteOral) {
      await enfilerParoleLocal(data.texteOral, data.audio || null);
    } else if (data.skipped) {
      console.log(`ℹ️ [JARVIS BOOT] Déjà salué récemment (cooldown ${data.retryAfterSec || 0}s).`);
    }
  } catch (eBoot) {
    console.warn(`⚠️ [JARVIS BOOT KO] ${eBoot.message}`);
    await enfilerParoleLocal('Salut Doc. Ton PC est démarré, mais je n\'arrive pas encore à joindre le serveur cloud.');
  }
}

async function connecterAvecRetry() {
  const delais = [2000, 4000, 6000, 8000, 10000, 12000, 15000, 15000];
  for (let i = 0; i < delais.length; i++) {
    try {
      await enregistrer();
      return true;
    } catch (e) {
      console.warn(`⏳ [CONNEXION CLOUD] Essai ${i + 1}/${delais.length} KO (${e.message}) — nouvelle tentative dans ${delais[i] / 1000}s...`);
      await new Promise(r => setTimeout(r, delais[i]));
    }
  }
  return false;
}

// ============================================================================
// SERVEUR LOOPBACK LOCAL COCKPIT PC (127.0.0.1 uniquement, zéro fuite CRON_SECRET)
// ============================================================================
const PROXY_ALLOW_RX = /^\/(?:api\/pc\/(?:state|ecg|livre\/pdf|action)|api\/voix|api\/jarvis\/(?:boot|speak)|api\/mesh\/status|api\/godot\/workspace)(?:\?.*)?$/i;
const MAX_LOCAL_BODY_BYTES = 15 * 1024 * 1024;

function estHostLoopbackValide(hostHeader) {
  const h = String(hostHeader || '').trim().toLowerCase();
  return /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/.test(h);
}

function estOriginLoopbackValide(originHeader) {
  const o = String(originHeader || '').trim().toLowerCase();
  if (!o) return true;
  return /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/.test(o);
}

function lireCorpsHttp(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_LOCAL_BODY_BYTES) {
        req.destroy();
        return reject(new Error('Requête trop volumineuse (> 15 Mo).'));
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function envoyerJsonLocal(res, status, obj) {
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': payload.length
  });
  res.end(payload);
}

function obtenirTelemetryLocalPc() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  return {
    nodeId: NODE_ID,
    hostname: os.hostname(),
    platform: process.platform,
    arch: process.arch,
    cpuCount: os.cpus().length,
    loadAvg: os.loadavg()[0] || 0,
    ramUsedMo: Math.round(usedMem / 1048576),
    ramTotalMo: Math.round(totalMem / 1048576),
    ramPct: totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0,
    uptimeSec: Math.round(os.uptime()),
    jarvisVoice: jarvisVoiceActif,
    jarvisVolume,
    isSpeaking: isSpeakingLocal,
    godot: godotInfo,
    localProjects: scannerProjetsGodotLocaux(),
    cloudUrl: CLOUD_URL,
    cloudOk: lastCloudOk,
    lastCloudError,
    lastCloudTs,
    busy: isBusy,
    localPort: PC_PORT
  };
}

function trouverNavigateurAppMode() {
  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || '';
    const cands = [
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      localApp ? path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe') : ''
    ].filter(Boolean);
    return cands.find(p => fs.existsSync(p)) || '';
  }
  if (process.platform === 'darwin') {
    const cands = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    ];
    return cands.find(p => fs.existsSync(p)) || '';
  }
  return '';
}

function ouvrirInterfacePcFenetre(urlCible) {
  const safeUrl = String(urlCible || '').trim();
  if (!/^https?:\/\/(?:127\.0\.0\.1|localhost|alita-gsoe\.onrender\.com)/i.test(safeUrl)) return false;
  try {
    const bin = trouverNavigateurAppMode();
    if (bin) {
      spawn(bin, [`--app=${safeUrl}`, '--window-size=1380,860', '--disable-features=Translate'], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      }).unref();
      return true;
    }
    if (process.platform === 'win32') {
      spawn('rundll32.exe', ['url.dll,FileProtocolHandler', safeUrl], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [safeUrl], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [safeUrl], { detached: true, stdio: 'ignore' }).unref();
    }
    return true;
  } catch (eWin) {
    return false;
  }
}

function ouvrirCibleLocale(target) {
  const t = String(target || '').toLowerCase().trim();
  const mapWeb = {
    terminal: `${CLOUD_URL}/terminal`,
    atelier: `${CLOUD_URL}/atelier`,
    demo: `${CLOUD_URL}/demo`,
    app: `${CLOUD_URL}/app`
  };
  if (mapWeb[t]) {
    if (process.platform === 'win32') {
      spawn('rundll32.exe', ['url.dll,FileProtocolHandler', mapWeb[t]], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [mapWeb[t]], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [mapWeb[t]], { detached: true, stdio: 'ignore' }).unref();
    }
    return { ok: true, opened: mapWeb[t] };
  }
  if (t === 'godot_folder') {
    const rawDir = String(process.env.NYX_GODOT_PROJECTS || 'E:\\nyx_clean').split(';')[0].trim();
    if (rawDir && fs.existsSync(rawDir)) {
      if (process.platform === 'win32') {
        spawn('explorer.exe', [rawDir], { detached: true, stdio: 'ignore' }).unref();
      } else if (process.platform === 'darwin') {
        spawn('open', [rawDir], { detached: true, stdio: 'ignore' }).unref();
      } else {
        spawn('xdg-open', [rawDir], { detached: true, stdio: 'ignore' }).unref();
      }
      return { ok: true, opened: rawDir };
    }
    return { ok: false, erreur: `Dossier introuvable : ${rawDir}` };
  }
  return { ok: false, erreur: 'Cible non autorisée.' };
}

function demarrerServeurLocalCockpit() {
  return new Promise((resolve) => {
    const srv = http.createServer(async (req, res) => {
      if (!estHostLoopbackValide(req.headers.host)) {
        return envoyerJsonLocal(res, 403, { erreur: 'Host non autorisé.' });
      }
      const method = String(req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD' && !estOriginLoopbackValide(req.headers.origin)) {
        return envoyerJsonLocal(res, 403, { erreur: 'Origin non autorisée.' });
      }

      const rawUrl = String(req.url || '/');
      const pathname = rawUrl.split('?')[0];

      // 1. Page principale Cockpit PC
      if ((method === 'GET' || method === 'HEAD') && (pathname === '/' || pathname === '/pc')) {
        const localHtmlPath = path.join(__dirname, 'public', 'pc.html');
        if (fs.existsSync(localHtmlPath)) {
          const buf = fs.readFileSync(localHtmlPath);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': buf.length });
          return res.end(buf);
        }
        try {
          const rHtml = await axios.get(`${CLOUD_URL}/pc`, { responseType: 'arraybuffer', timeout: 15000 });
          const buf = Buffer.from(rHtml.data);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': buf.length });
          return res.end(buf);
        } catch (eHtml) {
          return envoyerJsonLocal(res, 502, { erreur: `Impossible de charger l'interface PC (${eHtml.message})` });
        }
      }

      // 2. Routes locales PC
      if (method === 'GET' && pathname === '/api/local/status') {
        return envoyerJsonLocal(res, 200, obtenirTelemetryLocalPc());
      }
      if (method === 'POST' && pathname === '/api/local/toggle-voice') {
        jarvisVoiceActif = !jarvisVoiceActif;
        if (!jarvisVoiceActif) arreterParoleLocale();
        sauvegarderPrefsAudioLocal();
        return envoyerJsonLocal(res, 200, { ok: true, jarvisVoice: jarvisVoiceActif, jarvisVolume });
      }
      if (method === 'POST' && pathname === '/api/local/audio') {
        try {
          const raw = await lireCorpsHttp(req);
          const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
          if (typeof body.muted === 'boolean') {
            jarvisVoiceActif = !body.muted;
          } else if (typeof body.voiceEnabled === 'boolean') {
            jarvisVoiceActif = body.voiceEnabled;
          }
          if (body.volume !== undefined) {
            jarvisVolume = normaliserVolumePct(body.volume, jarvisVolume);
          }
          if (!jarvisVoiceActif || jarvisVolume <= 0) {
            arreterParoleLocale();
          }
          sauvegarderPrefsAudioLocal();
          return envoyerJsonLocal(res, 200, { ok: true, jarvisVoice: jarvisVoiceActif, jarvisVolume });
        } catch (eAud) {
          return envoyerJsonLocal(res, 400, { erreur: eAud.message });
        }
      }
      if (method === 'POST' && pathname === '/api/local/stop-audio') {
        const stopped = arreterParoleLocale();
        return envoyerJsonLocal(res, 200, { ok: true, stopped });
      }
      if (method === 'POST' && pathname === '/api/local/speak') {
        try {
          const raw = await lireCorpsHttp(req);
          const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
          const txt = String(body.texte || '').trim();
          if (!txt && !body.audio) return envoyerJsonLocal(res, 400, { erreur: 'texte ou audio requis' });
          const mode = await enfilerParoleLocal(txt, body.audio || null);
          return envoyerJsonLocal(res, 200, { ok: mode !== 'echec', mode });
        } catch (eSpk) {
          return envoyerJsonLocal(res, 400, { erreur: eSpk.message });
        }
      }
      if (method === 'POST' && pathname === '/api/local/greet') {
        demanderBonjourJarvis({ force: true }).catch(() => {});
        return envoyerJsonLocal(res, 200, { ok: true, queued: true });
      }
      if (method === 'POST' && pathname === '/api/local/open') {
        try {
          const raw = await lireCorpsHttp(req);
          const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
          const rOpen = ouvrirCibleLocale(body.target);
          return envoyerJsonLocal(res, rOpen.ok ? 200 : 400, rOpen);
        } catch (eOpen) {
          return envoyerJsonLocal(res, 400, { erreur: eOpen.message });
        }
      }

      // 3. Proxy authentifié vers Render (injecte CRON_SECRET côté Node uniquement)
      if (PROXY_ALLOW_RX.test(rawUrl)) {
        try {
          const bodyBuf = (method === 'GET' || method === 'HEAD') ? undefined : await lireCorpsHttp(req);
          const proxyHeaders = { Authorization: `Bearer ${TOKEN}` };
          if (req.headers['content-type']) proxyHeaders['Content-Type'] = req.headers['content-type'];
          const isHeavy = /^\/(?:api\/voix|api\/pc\/livre\/pdf|api\/jarvis\/boot)/i.test(pathname);
          const rProxy = await axios({
            method,
            url: `${CLOUD_URL}${rawUrl}`,
            headers: proxyHeaders,
            data: bodyBuf,
            responseType: 'arraybuffer',
            timeout: isHeavy ? 65000 : 20000,
            validateStatus: () => true
          });
          lastCloudOk = rProxy.status < 500;
          lastCloudError = lastCloudOk ? '' : `HTTP ${rProxy.status}`;
          lastCloudTs = Date.now();
          const outHeaders = { 'Cache-Control': 'no-store' };
          if (rProxy.headers['content-type']) outHeaders['Content-Type'] = rProxy.headers['content-type'];
          if (rProxy.headers['content-disposition']) outHeaders['Content-Disposition'] = rProxy.headers['content-disposition'];
          const outBuf = Buffer.from(rProxy.data || '');
          outHeaders['Content-Length'] = outBuf.length;
          res.writeHead(rProxy.status, outHeaders);
          return res.end(outBuf);
        } catch (eProxy) {
          lastCloudOk = false;
          lastCloudError = eProxy.message;
          lastCloudTs = Date.now();
          return envoyerJsonLocal(res, 502, { erreur: `Liaison Render indisponible : ${eProxy.message}` });
        }
      }

      return envoyerJsonLocal(res, 404, { erreur: 'Route locale inconnue.' });
    });

    srv.on('error', async (err) => {
      if (err && err.code === 'EADDRINUSE') {
        try {
          const ping = await axios.get(`http://127.0.0.1:${PC_PORT}/api/local/status`, { timeout: 1500 });
          if (ping.status === 200) {
            return resolve({ ok: false, alreadyRunning: true, url: `http://127.0.0.1:${PC_PORT}` });
          }
        } catch (ePing) {}
      }
      console.warn(`⚠️ [COCKPIT LOCAL] Serveur loopback non démarré : ${err.message}`);
      return resolve({ ok: false, alreadyRunning: false, url: '' });
    });

    srv.listen(PC_PORT, '127.0.0.1', () => {
      const localUrl = `http://127.0.0.1:${PC_PORT}`;
      console.log(`🖥️ [COCKPIT PC] Interface bureau prête sur ${localUrl} (loopback sécurisé)`);
      resolve({ ok: true, alreadyRunning: false, url: localUrl });
    });
  });
}

(async () => {
  if (TEST_VOICE_ONLY) {
    const mode = await enfilerParoleLocal('Bonjour Doc. Ma voix locale est prête sur ton PC.');
    console.log(`🔊 [TEST VOIX] Mode utilisé : ${mode}`);
    process.exit(mode === 'echec' ? 1 : 0);
  }
  const forceGreet = process.argv.includes('--force-greet');
  const localSrv = await demarrerServeurLocalCockpit();
  if (localSrv.alreadyRunning) {
    console.log(`ℹ️ [COCKPIT PC] Instance déjà active — ouverture de la fenêtre ${localSrv.url}`);
    ouvrirInterfacePcFenetre(localSrv.url);
    process.exit(0);
  }

  if (JARVIS_OPEN_PC && localSrv.url) {
    ouvrirInterfacePcFenetre(localSrv.url);
  }

  const ok = await connecterAvecRetry();
  if (ok) {
    await demanderBonjourJarvis({ force: forceGreet });
    if (JARVIS_OPEN_APP && !JARVIS_OPEN_PC) ouvrirAppNavigateurSiConfigure();
  } else {
    await enfilerParoleLocal('Salut Doc. Je suis lancée, mais le serveur Render ne répond pas encore.');
  }
  setInterval(envoyerHeartbeat, 20000);
  setInterval(verifierJobs, 8000);
})();
