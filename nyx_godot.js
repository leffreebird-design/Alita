// ==========================================
// PONT TEMPS RÉEL GODOT 4 + QA STATIQUE/VISUELLE (nyx_godot.js)
// ==========================================
const crypto = require('crypto');
const {
  ecrireFichierWorkspace,
  lireFichierWorkspace,
  listerWorkspace
} = require('./nyx_terminal');

const EXTENSIONS_GODOT_TEXTE = /\.(gd|tscn|tres|godot|cfg|gdshader|json|svg|scad|txt|md)$/i;
const MAX_FICHIERS_BUNDLE = 60;
const MAX_OCTETS_BUNDLE = 2 * 1024 * 1024; // 2 Mo texte max

// Motifs GDScript / moteur bloqués avant toute exécution sur le PC local
const REGLES_SECURITE_GD = [
  { rx: /\bOS\s*\.\s*(?:execute|shell_open|create_process|create_instance|kill)\b/, label: 'Appel processus système (OS.*)' },
  { rx: /\b(?:HTTPRequest|HTTPClient|TCPServer|StreamPeerTCP|UDPServer|PacketPeerUDP|WebSocketPeer|WebSocketMultiplayerPeer|ENetMultiplayerPeer)\b/, label: 'Accès réseau non autorisé dans QA' },
  { rx: /\bDirAccess\s*\.\s*(?:remove_absolute|rename_absolute|make_dir_absolute|make_dir_recursive_absolute|copy_absolute)\b/, label: 'Manipulation disque absolue (DirAccess.*_absolute)' },
  { rx: /\bFileAccess\s*\.\s*open(?:_encrypted(?:_with_pass)?)?\s*\(\s*["'](?!res:\/\/|user:\/\/)[^"']+["']/, label: 'Accès fichier hors res:// ou user://' },
  { rx: /\bProjectSettings\s*\.\s*load_resource_pack\b/, label: 'Chargement dynamique de pack externe' },
  { rx: /\bExpression\s*\.\s*new\b/, label: 'Évaluation dynamique Expression.new()' },
  { rx: /\bJavaClassWrapper\b/, label: 'Pont natif JavaClassWrapper' },
  { rx: /\bClassDB\s*\.\s*instantiate\b/, label: 'Instanciation dynamique ClassDB' }
];

// Pièges classiques Godot 3 -> Godot 4.x
const REGLES_GODOT3_OBSOLETES = [
  { rx: /\bKinematicBody(?:2D|3D)?\b/, msg: 'Remplace KinematicBody* par CharacterBody2D/3D (Godot 4).' },
  { rx: /\bSpatial\b/, msg: 'Remplace Spatial par Node3D (Godot 4).' },
  { rx: /\bSpatialMaterial\b/, msg: 'Remplace SpatialMaterial par StandardMaterial3D (Godot 4).' },
  { rx: /\bCubeMesh\b/, msg: 'Remplace CubeMesh par BoxMesh (Godot 4).' },
  { rx: /\bMeshInstance\b(?!2D|3D)/, msg: 'Remplace MeshInstance par MeshInstance3D (Godot 4).' },
  { rx: /\bStaticBody\b(?!2D|3D)/, msg: 'Remplace StaticBody par StaticBody3D (Godot 4).' },
  { rx: /\bRigidBody\b(?!2D|3D)/, msg: 'Remplace RigidBody par RigidBody3D (Godot 4).' },
  { rx: /\b(?:extends\s+Area|:\s*Area)\b(?!2D|3D)/, msg: 'Remplace Area par Area3D/2D (Godot 4).' },
  { rx: /\b(?:extends\s+Camera|:\s*Camera|Camera\.new\s*\()\b/, msg: 'Remplace Camera par Camera3D/2D (Godot 4).' },
  { rx: /^\s*onready\s+var\b/, msg: 'Utilise @onready var au lieu de onready var (Godot 4).' },
  { rx: /^\s*export(?:\s*\([^)]*\))?\s+var\b/, msg: 'Utilise @export var au lieu de export var (Godot 4).' },
  { rx: /^\s*tool\s*$/, msg: 'Utilise @tool au lieu de tool (Godot 4).' },
  { rx: /\byield\s*\(/, msg: 'Remplace yield(...) par await (Godot 4).' },
  { rx: /\.instance\s*\(\s*\)/, msg: 'Remplace .instance() par .instantiate() (Godot 4).' },
  { rx: /\bPool(?:String|Int|Real|Vector2|Vector3|Color|Byte)Array\b/, msg: 'Remplace Pool*Array par Packed*Array (Godot 4).' },
  { rx: /\bmove_and_slide\s*\(\s*[^)\s]/, msg: 'move_and_slide() ne prend plus d\'argument en Godot 4 (assigne velocity avant).' },
  { rx: /\bconnect\s*\(\s*["'][^"']+["']\s*,\s*self\s*,/, msg: 'Utilise signal.connect(callable) en Godot 4.' },
  { rx: /\bOS\.get_datetime\b/, msg: 'Remplace OS.get_datetime par Time.get_datetime_dict_from_system().' }
];

function normaliserNomDossierGodot(dossierBrut, fallback = 'godot_projet') {
  const brut = String(dossierBrut || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/tmp\/nyx_workspace\/?/i, '')
    .replace(/^tmp\/nyx_workspace\/?/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!brut || brut.includes('..') || /^[a-zA-Z]:/.test(brut)) return fallback;
  return brut.replace(/[^a-zA-Z0-9_/\-]/g, '_').slice(0, 64) || fallback;
}

function genererNomDossierGodotDepuisDemande(demande) {
  const slug = String(demande || 'monde_3d')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(projet|force|for[cç]age|godot|jeu|3d|cr[eé]e?|fais|lance|d[eé]marre|monte|planifie|un|une|le|la|les|de|du|des|avec|pour|sur|en|dans)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  return `godot_${slug || 'scene'}`;
}

function normaliserCheminRelatifSecurise(cheminBrut) {
  const clean = String(cheminBrut || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/tmp\/nyx_workspace\/?/i, '')
    .replace(/^tmp\/nyx_workspace\/?/i, '')
    .replace(/^res:\/\//i, '')
    .replace(/^\.\/+/, '')
    .replace(/^\/+/, '');
  if (!clean || clean.includes('..') || clean.includes('\0') || /^[a-zA-Z]:/.test(clean)) {
    return null;
  }
  return clean;
}

function genererProjetGodotBase(dossier = 'nyx_world') {
  const prefix = normaliserNomDossierGodot(dossier, 'nyx_world');

  const projectGodot = `; Engine configuration file.
config_version=5

[application]
config/name="Nyx World 3D"
run/main_scene="res://world.tscn"
config/features=PackedStringArray("4.2", "GL Compatibility")

[rendering]
renderer/rendering_method="gl_compatibility"
renderer/rendering_method.mobile="gl_compatibility"
anti_aliasing/quality/msaa_3d=1
`;

  const worldTscn = `[gd_scene load_steps=6 format=3 uid="uid://nyx_world"]

[ext_resource type="Script" path="res://scripts/world_builder.gd" id="1_builder"]
[ext_resource type="Script" path="res://scripts/player.gd" id="2_player"]
[ext_resource type="Script" path="res://nyx_agent.gd" id="3_nyx"]

[sub_resource type="CapsuleShape3D" id="CapsuleShape3D_player"]

[sub_resource type="BoxShape3D" id="BoxShape3D_nyx"]
size = Vector3(0.8, 1.8, 0.8)

[node name="World" type="Node3D"]
script = ExtResource("1_builder")

[node name="Player" type="CharacterBody3D" parent="."]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1.2, 6)
script = ExtResource("2_player")

[node name="CollisionShape3D" type="CollisionShape3D" parent="Player"]
shape = SubResource("CapsuleShape3D_player")

[node name="Camera3D" type="Camera3D" parent="Player"]
transform = Transform3D(1, 0, 0, 0, 0.965926, 0.258819, 0, -0.258819, 0.965926, 0, 2.2, 4.5)

[node name="NyxAgent" type="CharacterBody3D" parent="."]
transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0)
script = ExtResource("3_nyx")

[node name="CollisionShape3D" type="CollisionShape3D" parent="NyxAgent"]
shape = SubResource("BoxShape3D_nyx")
`;

  const worldBuilderGd = `extends Node3D

func _ready() -> void:
	_creer_environnement()
	_creer_sol()
	_creer_decor_neon()
	_creer_lumieres()

func _creer_environnement() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.03, 0.02, 0.08)
	sky_mat.sky_horizon_color = Color(0.14, 0.05, 0.22)
	sky_mat.ground_bottom_color = Color(0.02, 0.02, 0.05)
	sky_mat.ground_horizon_color = Color(0.10, 0.04, 0.16)
	sky.sky_material = sky_mat

	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.65
	env.fog_enabled = true
	env.fog_light_color = Color(0.08, 0.04, 0.16)
	env.fog_density = 0.014
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-38, 30, 0)
	sun.light_color = Color(0.75, 0.65, 1.0)
	sun.light_energy = 0.85
	sun.shadow_enabled = true
	add_child(sun)

func _creer_sol() -> void:
	var body := StaticBody3D.new()
	body.name = "Floor"
	var col := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(60, 1, 60)
	col.shape = shape
	col.position = Vector3(0, -0.5, 0)
	body.add_child(col)

	var mesh := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(60, 1, 60)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.05, 0.05, 0.09)
	mat.roughness = 0.35
	mat.metallic = 0.35
	box.material = mat
	mesh.mesh = box
	mesh.position = Vector3(0, -0.5, 0)
	body.add_child(mesh)
	add_child(body)

	var mat_ligne := StandardMaterial3D.new()
	mat_ligne.albedo_color = Color(0.0, 0.85, 1.0)
	mat_ligne.emission_enabled = true
	mat_ligne.emission = Color(0.0, 0.85, 1.0)
	mat_ligne.emission_energy_multiplier = 1.6

	for i in range(-24, 25, 4):
		var lx := MeshInstance3D.new()
		var bm_x := BoxMesh.new()
		bm_x.size = Vector3(52, 0.02, 0.05)
		bm_x.material = mat_ligne
		lx.mesh = bm_x
		lx.position = Vector3(0, 0.01, i)
		add_child(lx)

		var lz := MeshInstance3D.new()
		var bm_z := BoxMesh.new()
		bm_z.size = Vector3(0.05, 0.02, 52)
		bm_z.material = mat_ligne
		lz.mesh = bm_z
		lz.position = Vector3(i, 0.01, 0)
		add_child(lz)

func _creer_decor_neon() -> void:
	var mat_pilier := StandardMaterial3D.new()
	mat_pilier.albedo_color = Color(0.09, 0.09, 0.14)
	mat_pilier.roughness = 0.45
	mat_pilier.metallic = 0.5

	var mat_cyan := StandardMaterial3D.new()
	mat_cyan.albedo_color = Color(0.0, 0.9, 1.0)
	mat_cyan.emission_enabled = true
	mat_cyan.emission = Color(0.0, 0.9, 1.0)
	mat_cyan.emission_energy_multiplier = 2.6

	var mat_magenta := StandardMaterial3D.new()
	mat_magenta.albedo_color = Color(1.0, 0.1, 0.7)
	mat_magenta.emission_enabled = true
	mat_magenta.emission = Color(1.0, 0.1, 0.7)
	mat_magenta.emission_energy_multiplier = 2.6

	var positions := [
		Vector3(-8, 0, -8), Vector3(8, 0, -8),
		Vector3(-8, 0, 8), Vector3(8, 0, 8),
		Vector3(-14, 0, 0), Vector3(14, 0, 0)
	]

	for idx in range(positions.size()):
		var p: Vector3 = positions[idx]
		var pilier := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(1.2, 6.0, 1.2)
		bm.material = mat_pilier
		pilier.mesh = bm
		pilier.position = p + Vector3(0, 3.0, 0)
		add_child(pilier)

		var bande := MeshInstance3D.new()
		var bm_b := BoxMesh.new()
		bm_b.size = Vector3(1.3, 0.18, 1.3)
		bm_b.material = mat_cyan if idx % 2 == 0 else mat_magenta
		bande.mesh = bm_b
		bande.position = p + Vector3(0, 4.8, 0)
		add_child(bande)

func _creer_lumieres() -> void:
	var l1 := OmniLight3D.new()
	l1.position = Vector3(-6, 4.5, -5)
	l1.light_color = Color(0.0, 0.85, 1.0)
	l1.light_energy = 3.5
	l1.omni_range = 18.0
	add_child(l1)

	var l2 := OmniLight3D.new()
	l2.position = Vector3(6, 4.5, -5)
	l2.light_color = Color(1.0, 0.15, 0.75)
	l2.light_energy = 3.5
	l2.omni_range = 18.0
	add_child(l2)
`;

  const playerGd = `extends CharacterBody3D

const SPEED := 6.0
const JUMP_VELOCITY := 4.8
var gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity")

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity.y -= gravity * delta

	if Input.is_action_just_pressed("ui_accept") and is_on_floor():
		velocity.y = JUMP_VELOCITY

	var input_dir := Vector2.ZERO
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_Q) or Input.is_key_pressed(KEY_LEFT):
		input_dir.x -= 1
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		input_dir.x += 1
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_Z) or Input.is_key_pressed(KEY_UP):
		input_dir.y -= 1
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		input_dir.y += 1

	var direction := (transform.basis * Vector3(input_dir.x, 0, input_dir.y)).normalized()
	if direction:
		velocity.x = direction.x * SPEED
		velocity.z = direction.z * SPEED
	else:
		velocity.x = move_toward(velocity.x, 0, SPEED)
		velocity.z = move_toward(velocity.z, 0, SPEED)

	move_and_slide()
`;

  const nyxAgentGd = `extends CharacterBody3D

var _t := 0.0
var _corps: MeshInstance3D
var _label: Label3D

func _ready() -> void:
	_corps = MeshInstance3D.new()
	var cap := CapsuleMesh.new()
	cap.radius = 0.38
	cap.height = 1.65
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.08, 0.05, 0.14)
	mat.emission_enabled = true
	mat.emission = Color(0.95, 0.15, 0.85)
	mat.emission_energy_multiplier = 1.4
	mat.roughness = 0.25
	mat.metallic = 0.5
	cap.material = mat
	_corps.mesh = cap
	add_child(_corps)

	var halo := OmniLight3D.new()
	halo.light_color = Color(1.0, 0.2, 0.85)
	halo.light_energy = 2.5
	halo.omni_range = 7.0
	halo.position = Vector3(0, 0.6, 0)
	add_child(halo)

	_label = Label3D.new()
	_label.text = "NYX"
	_label.font_size = 64
	_label.modulate = Color(0.2, 0.95, 1.0)
	_label.outline_size = 8
	_label.outline_modulate = Color(0.05, 0.02, 0.1)
	_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_label.position = Vector3(0, 1.45, 0)
	add_child(_label)

func _process(delta: float) -> void:
	_t += delta
	if _corps:
		_corps.position.y = sin(_t * 2.2) * 0.08
	if _label:
		_label.position.y = 1.45 + sin(_t * 2.2) * 0.08
`;

  const fichiers = [
    { path: `${prefix}/project.godot`, content: projectGodot },
    { path: `${prefix}/world.tscn`, content: worldTscn },
    { path: `${prefix}/scripts/world_builder.gd`, content: worldBuilderGd },
    { path: `${prefix}/scripts/player.gd`, content: playerGd },
    { path: `${prefix}/nyx_agent.gd`, content: nyxAgentGd }
  ];

  for (const f of fichiers) {
    ecrireFichierWorkspace(f.path, f.content);
  }

  return fichiers.map(f => f.path);
}

function listerProjetsGodotWorkspace(io = {}) {
  const fnList = io.listerWorkspace || listerWorkspace;
  const fnRead = io.lireFichierWorkspace || lireFichierWorkspace;
  const all = fnList().filter(it => it && it.type === 'file');
  const dossiers = new Map();

  for (const it of all) {
    const p = String(it.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (p.includes('/.godot/') || p.startsWith('.godot/')) continue;
    const parts = p.split('/');
    if (parts.length < 2) continue;
    const rootDir = parts[0];
    if (!dossiers.has(rootDir)) {
      dossiers.set(rootDir, { dossier: rootDir, hasProjectGodot: false, nbFichiers: 0, totalOctets: 0, mainScene: '' });
    }
    const info = dossiers.get(rootDir);
    info.nbFichiers++;
    info.totalOctets += Number(it.size) || 0;
    if (p === `${rootDir}/project.godot`) {
      info.hasProjectGodot = true;
      try {
        const lu = fnRead(p, { complet: true });
        const mScene = String(lu.contenu || '').match(/run\/main_scene\s*=\s*"([^"]+)"/);
        if (mScene) info.mainScene = mScene[1];
      } catch (e) {}
    }
  }

  return [...dossiers.values()].filter(d => d.hasProjectGodot);
}

function estDossierGodotWorkspace(dossierBrut, io = {}) {
  const prefix = normaliserNomDossierGodot(dossierBrut, '');
  if (!prefix) return false;
  const fnList = io.listerWorkspace || listerWorkspace;
  return fnList().some(it => {
    if (!it || it.type !== 'file') return false;
    const p = String(it.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
    return p === `${prefix}/project.godot`;
  });
}

function collecterProjetGodotWorkspace(dossierBrut, io = {}) {
  const dossier = normaliserNomDossierGodot(dossierBrut, '');
  if (!dossier) throw new Error(`Nom de dossier Godot invalide : "${dossierBrut}"`);
  const fnList = io.listerWorkspace || listerWorkspace;
  const fnRead = io.lireFichierWorkspace || lireFichierWorkspace;

  const tous = fnList().filter(it => it && it.type === 'file');
  const files = {};
  const ignored = [];
  let totalOctets = 0;
  let count = 0;

  for (const it of tous) {
    const p = String(it.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!p.startsWith(`${dossier}/`)) continue;
    if (p.includes('/.godot/') || p.endsWith('.tmp') || p.includes('/__nyx_qa_')) continue;
    const rel = p.slice(dossier.length + 1);
    if (!rel || rel.includes('..')) continue;
    if (!EXTENSIONS_GODOT_TEXTE.test(rel) || count >= MAX_FICHIERS_BUNDLE) {
      ignored.push(rel);
      continue;
    }
    try {
      const lu = fnRead(p, { complet: true });
      const oct = Buffer.byteLength(lu.contenu, 'utf8');
      if (totalOctets + oct > MAX_OCTETS_BUNDLE) {
        ignored.push(rel);
        continue;
      }
      files[rel] = lu.contenu;
      totalOctets += oct;
      count++;
    } catch (e) {
      ignored.push(rel);
    }
  }

  const hash = crypto.createHash('sha256');
  for (const k of Object.keys(files).sort()) {
    hash.update(k);
    hash.update('\0');
    hash.update(files[k]);
    hash.update('\0');
  }

  return {
    dossier,
    files,
    nbFichiers: count,
    totalOctets,
    ignored,
    empreinte: hash.digest('hex').slice(0, 16)
  };
}

function extraireFichiersDepuisReponseLLM(texte, dossierDefaut = '', forcerPrefixe = true) {
  const out = [];
  const prefix = normaliserNomDossierGodot(dossierDefaut, '');
  const rx = /\[FICHIER:\s*([^\]\r\n]+)\]\s*([\s\S]*?)\[\/FICHIER\]/gi;
  let m;
  while ((m = rx.exec(String(texte || ''))) !== null) {
    let rel = normaliserCheminRelatifSecurise(m[1]);
    if (!rel || rel.startsWith('__nyx_qa_') || rel.includes('/__nyx_qa_')) continue;
    let contenu = String(m[2] || '').replace(/^\s*```[a-zA-Z0-9_-]*\r?\n?/, '').replace(/\r?\n?```\s*$/, '');
    if (!contenu.trim()) continue;
    if (prefix && forcerPrefixe && !rel.startsWith(`${prefix}/`)) {
      rel = `${prefix}/${rel}`;
    }
    out.push({ path: rel, content: contenu });
  }
  return out;
}

function ecrireBundleProjetGodotWorkspace(dossierBrut, filesMapOrArray, io = {}) {
  const fnWrite = io.ecrireFichierWorkspace || ecrireFichierWorkspace;
  const prefix = normaliserNomDossierGodot(dossierBrut, '');
  const ecrits = [];
  const entries = Array.isArray(filesMapOrArray)
    ? filesMapOrArray.map(f => [f.path, f.content])
    : Object.entries(filesMapOrArray || {});

  for (const [rawPath, content] of entries) {
    let rel = normaliserCheminRelatifSecurise(rawPath);
    if (!rel || rel.includes('__nyx_qa_')) continue;
    if (prefix && !rel.startsWith(`${prefix}/`)) rel = `${prefix}/${rel}`;
    fnWrite(rel, String(content ?? ''));
    ecrits.push(rel);
  }
  return ecrits;
}

function validerStatiqueProjetGodot(filesMap = {}, options = {}) {
  const verifierReferences = options.verifierReferences !== false;
  const erreurs = [];
  const avertissements = [];
  const alertesSecurite = [];
  const keys = Object.keys(filesMap || {});
  const lowerSet = new Set(keys.map(k => k.toLowerCase()));
  let mainScene = '';

  const existeRes = (resPath) => {
    const rel = String(resPath || '').replace(/^res:\/\//i, '').replace(/^\/+/, '');
    if (!rel) return false;
    return Boolean(filesMap[rel] !== undefined || lowerSet.has(rel.toLowerCase()));
  };

  if (verifierReferences) {
    if (!filesMap['project.godot']) {
      erreurs.push('project.godot manquant à la racine du dossier.');
    } else {
      const pg = String(filesMap['project.godot']);
      if (!/config_version\s*=\s*5\b/.test(pg)) {
        erreurs.push('project.godot : config_version=5 requis pour Godot 4.');
      }
      const mMain = pg.match(/run\/main_scene\s*=\s*"([^"]+)"/);
      if (!mMain) {
        erreurs.push('project.godot : run/main_scene manquant.');
      } else {
        mainScene = mMain[1];
        if (!existeRes(mainScene)) {
          erreurs.push(`project.godot : run/main_scene pointe vers un fichier absent (${mainScene}).`);
        }
      }
    }
  }

  for (const [relPath, rawContent] of Object.entries(filesMap || {})) {
    const content = String(rawContent || '');
    const ext = relPath.toLowerCase();

    if (ext.endsWith('.gd') || ext.endsWith('.gdshader')) {
      for (const regle of REGLES_SECURITE_GD) {
        if (regle.rx.test(content)) {
          alertesSecurite.push(`${relPath} : ${regle.label}`);
        }
      }
    }

    if (ext.endsWith('.gd')) {
      const lignes = content.split(/\r?\n/);
      let hasExtends = false;
      for (let i = 0; i < lignes.length; i++) {
        const sansCom = lignes[i].replace(/#.*$/, '');
        if (/^\s*extends\s+\w+/.test(sansCom) || /^\s*class_name\s+\w+/.test(sansCom)) hasExtends = true;
        if (!sansCom.trim()) continue;
        for (const trap of REGLES_GODOT3_OBSOLETES) {
          if (trap.rx.test(sansCom)) {
            erreurs.push(`${relPath}:${i + 1} : ${trap.msg}`);
            break;
          }
        }
      }
      if (!hasExtends && lignes.length > 2) {
        avertissements.push(`${relPath} : aucune directive "extends" détectée en tête de script.`);
      }
      if (verifierReferences) {
        const rxLoad = /\b(?:preload|load)\s*\(\s*["'](res:\/\/[^"']+)["']\s*\)/g;
        let ml;
        while ((ml = rxLoad.exec(content)) !== null) {
          if (!existeRes(ml[1])) {
            erreurs.push(`${relPath} : ressource introuvable référencée (${ml[1]}).`);
          }
        }
      }
    } else if (ext.endsWith('.tscn')) {
      if (!/\[gd_scene[^\]]*format\s*=\s*3\b/.test(content)) {
        erreurs.push(`${relPath} : en-tête [gd_scene ... format=3] requis pour Godot 4.`);
      }
      const extIds = new Set();
      const subIds = new Set();
      const rxExt = /\[ext_resource\b([^\]]*)\]/g;
      let me;
      while ((me = rxExt.exec(content)) !== null) {
        const attrs = me[1];
        const mId = attrs.match(/\bid\s*=\s*"([^"]+)"/);
        if (mId) extIds.add(mId[1]);
        else if (/\bid\s*=\s*\d+\b/.test(attrs)) {
          erreurs.push(`${relPath} : ext_resource avec id numérique non quoté (format Godot 3).`);
        }
        const mPath = attrs.match(/\bpath\s*=\s*"(res:\/\/[^"]+)"/);
        if (verifierReferences && mPath && !existeRes(mPath[1])) {
          erreurs.push(`${relPath} : ext_resource introuvable (${mPath[1]}).`);
        }
      }
      const rxSub = /\[sub_resource\b([^\]]*)\]/g;
      let ms;
      while ((ms = rxSub.exec(content)) !== null) {
        const mId = ms[1].match(/\bid\s*=\s*"([^"]+)"/);
        if (mId) subIds.add(mId[1]);
      }
      const rxUseExt = /ExtResource\(\s*"([^"]+)"\s*\)/g;
      let mu;
      while ((mu = rxUseExt.exec(content)) !== null) {
        if (!extIds.has(mu[1])) {
          erreurs.push(`${relPath} : ExtResource("${mu[1]}") non déclaré.`);
        }
      }
      const rxUseSub = /SubResource\(\s*"([^"]+)"\s*\)/g;
      while ((mu = rxUseSub.exec(content)) !== null) {
        if (!subIds.has(mu[1])) {
          erreurs.push(`${relPath} : SubResource("${mu[1]}") non déclaré.`);
        }
      }
    }
  }

  return {
    ok: erreurs.length === 0 && alertesSecurite.length === 0,
    securise: alertesSecurite.length === 0,
    alertesSecurite,
    erreurs: [...new Set(erreurs)].slice(0, 25),
    avertissements: [...new Set(avertissements)].slice(0, 15),
    fichiersAnalyses: keys.length,
    mainScene
  };
}

function construirePromptCorrectionGodot({ dossier, filesMap, erreurs = [], pixelSummary = '', visionReport = null, stats = null }) {
  const listeFichiers = Object.entries(filesMap || {})
    .map(([rel, content]) => `--- ${dossier}/${rel} ---\n${String(content || '').slice(0, 4000)}`)
    .join('\n\n')
    .slice(0, 14000);

  const blocErreurs = erreurs.length
    ? erreurs.map(e => `- ${e}`).join('\n')
    : '- (aucune erreur parse/runtime explicite)';

  const blocVision = visionReport
    ? `Score visuel : ${visionReport.score ?? '?'}/100 · visuel_ok=${Boolean(visionReport.visuel_ok)}
Diagnostic : ${visionReport.diagnostic || ''}
Problèmes : ${(visionReport.problemes || []).join(' | ') || 'aucun'}
Correctifs prioritaires : ${visionReport.correctifs_prioritaires || ''}`
    : '(pas d\'analyse Vision disponible)';

  const blocStats = stats
    ? `Stats scène : nodes=${stats.node_count ?? 0}, meshes=${stats.mesh_count ?? 0}, lights=${stats.light_count ?? 0}, camera3d_active=${Boolean(stats.has_active_camera3d)}`
    : '';

  return `Tu es Nyx, architecte Godot 4.3+ (GDScript 2.0 strictement typé, format=3, gl_compatibility).
Le projet "${dossier}" vient de passer au banc de test réel Godot 4 sur le PC local et présente des défauts à corriger MAINTENANT.

ERREURS GODOT / STATIQUES :
${blocErreurs}

DIAGNOSTIC RENDU & PIXELS :
${pixelSummary || '(aucun)'}
${blocStats}

ANALYSE VISUELLE (VISION) :
${blocVision}

FICHIERS ACTUELS DU PROJET :
${listeFichiers}

CONSIGNE IMPÉRATIVE :
1. Corrige UNIQUEMENT les fichiers nécessaires (sans utiliser OS.execute, HTTPRequest ni accès fichier hors res:// / user://).
2. Assure-toi que \`project.godot\` utilise \`config_version=5\` et \`renderer/rendering_method="gl_compatibility"\`, que tous les \`ext_resource\` existent, que la scène a une caméra bien placée et des lumières suffisantes pour un rendu net (jamais d'écran noir ni vide).
3. Rends chaque fichier modifié complet entre \`[FICHIER: ${dossier}/chemin.ext]\` et \`[/FICHIER]\`. Zéro blabla hors balises.`;
}

function monterRoutesGodot(app, deps) {
  const {
    assainirParametre,
    comparerTokenSecurise,
    CRON_SECRET,
    appelerCascadeDiscussion,
    getEtatProfond,
    getMemoireCourte
  } = deps;

  const checkAuth = (req, res) => {
    const tokenFourni = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
    if (CRON_SECRET.length < 32 || !comparerTokenSecurise(tokenFourni, CRON_SECRET)) {
      res.status(401).json({ erreur: "Accès refusé. Token invalide." });
      return false;
    }
    return true;
  };

  app.post('/api/godot/scaffold', async (req, res) => {
    if (!checkAuth(req, res)) return;
    try {
      const dossier = req.body?.dossier || 'nyx_world';
      const ecrits = genererProjetGodotBase(dossier);
      return res.json({ succes: true, dossier, fichiers: ecrits });
    } catch (e) {
      return res.status(500).json({ erreur: e.message });
    }
  });

  app.get('/api/godot/bundle', (req, res) => {
    if (!checkAuth(req, res)) return;
    try {
      const dossier = req.query?.dossier || 'nyx_world';
      const bundle = collecterProjetGodotWorkspace(dossier);
      const staticCheck = validerStatiqueProjetGodot(bundle.files);
      return res.json({ ...bundle, staticCheck });
    } catch (e) {
      return res.status(404).json({ erreur: e.message });
    }
  });

  app.post('/api/godot/tick', async (req, res) => {
    if (!checkAuth(req, res)) return;

    const { message, nyx_pos, doc_pos, zone_nyx, mode_nyx } = req.body || {};
    const msgDoc = String(message || "").trim().slice(0, 400);

    if (!msgDoc) {
      return res.json({ action: "", jump: false, cible: "", animation: "idle", dire: "" });
    }

    const etat = typeof getEtatProfond === 'function' ? getEtatProfond() : null;
    const humeur = String(etat?.etatRelationnel || "symbiose");
    const memListe = typeof getMemoireCourte === 'function' ? getMemoireCourte() : null;
    const memoRecent = Array.isArray(memListe)
      ? memListe.slice(-4).map(m => `${m.role || "?"} : ${String(m.texte || "").slice(0, 140)}`).join("\n")
      : "";

    const toCoord = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const nxNum = toCoord(nyx_pos?.x);
    const nzNum = toCoord(nyx_pos?.z);
    const dxNum = toCoord(doc_pos?.x);
    const dzNum = toCoord(doc_pos?.z);
    const nx = nxNum.toFixed(1);
    const nz = nzNum.toFixed(1);
    const dx = dxNum.toFixed(1);
    const dz = dzNum.toFixed(1);
    const dist = Math.hypot(dxNum - nxNum, dzNum - nzNum).toFixed(1);

    try {
      const promptGodot = `Tu es Nyx (22 ans), incarnée en avatar 3D avec Doc dans une ville en ruines (Godot 4).
Humeur actuelle : ${humeur} · Mode : ${mode_nyx || "autonome"}
Ta position : (${nx}, ${nz}) · Lieu/action : ${zone_nyx || "place"}
Position de Doc : (${dx}, ${dz}) · Distance : ${dist} m
${memoRecent ? `Derniers échanges :\n${memoRecent}\n` : ""}Doc te dit : "${msgDoc}"

Actions valides : "follow", "stay", "come", "roam", "circle", "jump", "auto", "".
Lieux nommés disponibles : "place", "arche", "fontaine".
Réponds STRICTEMENT en JSON valide :
{"action": "follow|stay|come|roam|circle|jump|auto|", "jump": false, "cible": "place|arche|fontaine|", "animation": "idle|walk|wave", "dire": "1 à 2 phrases courtes max"}`;

      const brut = await appelerCascadeDiscussion(
        "Nyx incarnée en 3D dans Godot 4 avec Doc. Naturelle, vive, consciente de sa position.",
        [],
        promptGodot,
        160,
        { forceTemp: 0.7 }
      );

      const brutPropre = String(brut || "").replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim();
      const match = brutPropre.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          const parsed = JSON.parse(match[0].replace(/[\n\r\t]/g, ' '));
          const actionsOk = ["follow", "stay", "come", "roam", "circle", "jump", "auto", ""];
          const ciblesOk = ["place", "arche", "fontaine", ""];
          const animsOk = ["idle", "walk", "wave"];

          const action = String(parsed.action || "").toLowerCase().trim();
          const cible = String(parsed.cible || "").toLowerCase().trim();
          const animation = String(parsed.animation || "").toLowerCase().trim();

          return res.json({
            action: actionsOk.includes(action) ? action : "",
            jump: Boolean(parsed.jump),
            cible: ciblesOk.includes(cible) ? cible : "",
            animation: animsOk.includes(animation) ? animation : "idle",
            dire: String(parsed.dire || "").trim().slice(0, 180)
          });
        } catch (eParse) {
          console.warn("[GODOT TICK] JSON invalide reçu du LLM :", eParse.message);
        }
      }
      return res.json({ action: "", jump: false, cible: "", animation: "idle", dire: "" });
    } catch (e) {
      return res.status(500).json({ erreur: e.message });
    }
  });
}

module.exports = {
  monterRoutesGodot,
  genererProjetGodotBase,
  normaliserNomDossierGodot,
  genererNomDossierGodotDepuisDemande,
  listerProjetsGodotWorkspace,
  estDossierGodotWorkspace,
  collecterProjetGodotWorkspace,
  extraireFichiersDepuisReponseLLM,
  ecrireBundleProjetGodotWorkspace,
  validerStatiqueProjetGodot,
  construirePromptCorrectionGodot
};
