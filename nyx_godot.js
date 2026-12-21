// ==========================================
// PONT TEMPS RÉEL GODOT 4 + GÉNÉRATEUR DE PROJET (nyx_godot.js)
// ==========================================
const { ecrireFichierWorkspace } = require('./nyx_terminal');

function genererProjetGodotBase(dossier = 'nyx_world') {
  const prefix = String(dossier || 'nyx_world').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');

  const projectGodot = `; Engine configuration file.
config_version=5

[application]
config/name="Nyx World 3D"
run/main_scene="res://world.tscn"
config/features=PackedStringArray("4.2", "Forward Plus")

[rendering]
anti_aliasing/quality/msaa_3d=2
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
	env.ambient_light_energy = 0.6
	env.glow_enabled = true
	env.glow_intensity = 1.2
	env.glow_bloom = 0.35
	env.fog_enabled = true
	env.fog_light_color = Color(0.08, 0.04, 0.16)
	env.fog_density = 0.018
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-38, 30, 0)
	sun.light_color = Color(0.75, 0.65, 1.0)
	sun.light_energy = 0.7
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
	mat.albedo_color = Color(0.04, 0.04, 0.07)
	mat.roughness = 0.35
	mat.metallic = 0.4
	box.material = mat
	mesh.mesh = box
	mesh.position = Vector3(0, -0.5, 0)
	body.add_child(mesh)
	add_child(body)

	# Lignes néon au sol pour un effet grille cyberpunk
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
	mat_pilier.albedo_color = Color(0.07, 0.07, 0.11)
	mat_pilier.roughness = 0.5
	mat_pilier.metallic = 0.6

	var mat_cyan := StandardMaterial3D.new()
	mat_cyan.albedo_color = Color(0.0, 0.9, 1.0)
	mat_cyan.emission_enabled = true
	mat_cyan.emission = Color(0.0, 0.9, 1.0)
	mat_cyan.emission_energy_multiplier = 3.0

	var mat_magenta := StandardMaterial3D.new()
	mat_magenta.albedo_color = Color(1.0, 0.1, 0.7)
	mat_magenta.emission_enabled = true
	mat_magenta.emission = Color(1.0, 0.1, 0.7)
	mat_magenta.emission_energy_multiplier = 3.0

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
	l1.light_energy = 4.0
	l1.omni_range = 18.0
	add_child(l1)

	var l2 := OmniLight3D.new()
	l2.position = Vector3(6, 4.5, -5)
	l2.light_color = Color(1.0, 0.15, 0.75)
	l2.light_energy = 4.0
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
var _base_y := 1.0

func _ready() -> void:
	_base_y = global_position.y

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

function monterRoutesGodot(app, deps) {
  const {
    assainirParametre,
    comparerTokenSecurise,
    CRON_SECRET,
    appelerCascadeDiscussion,
    getEtatProfond,
    getMemoireCourte
  } = deps;

  app.post('/api/godot/scaffold', async (req, res) => {
    const tokenFourni = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
    if (CRON_SECRET.length < 32 || !comparerTokenSecurise(tokenFourni, CRON_SECRET)) {
      return res.status(401).json({ erreur: "Accès refusé. Token invalide." });
    }
    try {
      const dossier = req.body?.dossier || 'nyx_world';
      const ecrits = genererProjetGodotBase(dossier);
      return res.json({ succes: true, dossier, fichiers: ecrits });
    } catch (e) {
      return res.status(500).json({ erreur: e.message });
    }
  });

  app.post('/api/godot/tick', async (req, res) => {
    const tokenFourni = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
    if (CRON_SECRET.length < 32 || !comparerTokenSecurise(tokenFourni, CRON_SECRET)) {
      return res.status(401).json({ erreur: "Accès refusé. Token invalide." });
    }

    const { message, nyx_pos, doc_pos, zone_nyx, mode_nyx } = req.body || {};
    const msgDoc = String(message || "").trim().slice(0, 400);

    // Coupe les appels vides tant qu'il n'y a pas de message (évite la conso en boucle)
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
  genererProjetGodotBase
};
