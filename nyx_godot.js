// ==========================================
// PONT TEMPS RÉEL GODOT 4 (nyx_godot.js)
// ==========================================
function monterRoutesGodot(app, deps) {
  const {
    assainirParametre,
    comparerTokenSecurise,
    CRON_SECRET,
    appelerCascadeDiscussion
  } = deps;

  app.post('/api/godot/tick', async (req, res) => {
    const tokenFourni = assainirParametre(req.headers['authorization']).replace(/^Bearer\s+/i, '');
    if (CRON_SECRET.length < 32 || !comparerTokenSecurise(tokenFourni, CRON_SECRET)) {
      return res.status(401).json({ erreur: "Accès refusé. Token invalide." });
    }

    const { message, nyx_pos, doc_pos, zone_nyx } = req.body || {};
    const msgDoc = String(message || "").trim().slice(0, 400);

    try {
      const promptGodot = `Tu es Nyx (22 ans), incarnée en avatar 3D dans une clairière Godot 4 avec Doc.
Ta position : (${nyx_pos?.x ?? 0}, ${nyx_pos?.z ?? 0}) · Zone actuelle : ${zone_nyx || "feu"}
Position de Doc : (${doc_pos?.x ?? 0}, ${doc_pos?.z ?? 0})
${msgDoc ? `Doc te dit : "${msgDoc}"` : "Doc ne parle pas pour l'instant, tu es libre de te déplacer ou de dire un mot court (ou rien)."}

Zones disponibles : "feu", "atelier", "bibliotheque", "promenade", "doc".
Réponds STRICTEMENT en JSON valide :
{"cible": "feu|atelier|bibliotheque|promenade|doc", "animation": "idle|walk|wave", "dire": "1 phrase courte max ou vide"}`;

      const brut = await appelerCascadeDiscussion(
        "Avatar 3D temps réel de Nyx dans Godot 4.",
        [],
        promptGodot,
        140,
        { forceTemp: 0.7 }
      );
      const match = String(brut || "").match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0].replace(/[\n\r\t]/g, ' '));
        return res.json({
          cible: ["feu", "atelier", "bibliotheque", "promenade", "doc"].includes(parsed.cible) ? parsed.cible : "feu",
          animation: ["idle", "walk", "wave"].includes(parsed.animation) ? parsed.animation : "idle",
          dire: String(parsed.dire || "").trim().slice(0, 140)
        });
      }
      return res.json({ cible: "feu", animation: "idle", dire: "" });
    } catch (e) {
      return res.status(500).json({ erreur: e.message });
    }
  });
}

module.exports = { monterRoutesGodot };
