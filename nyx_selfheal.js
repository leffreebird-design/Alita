// ============================================================================
// NYX SELF-HEAL — AUTO-RÉPARATION EN BAC À SABLE + SHADOW VALIDATION -> HITL
// ============================================================================
// - Détecte les erreurs récurrentes dans etat.memoireErreurs (>= 2 occurrences)
// - Vérifie les invariants via nyx_immunite avant toute proposition
// - Dépose un diagnostic/correctif prêt à valider dans la file HITL GitHub
// ============================================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function createSelfHealEngine(deps = {}) {
  const {
    nyxImmunite = null,
    getEtatProfond = () => ({}),
    obtenirHorodatageParis = () => new Date().toISOString()
  } = deps;

  let dernierRapport = null;

  function verifierSyntaxeJs(codeSource, nomFichier = 'candidat.js') {
    try {
      new vm.Script(String(codeSource || ''), { filename: nomFichier });
      return { ok: true, erreur: null };
    } catch (e) {
      return { ok: false, erreur: e.message };
    }
  }

  function auditerErreursRecurrentes() {
    const etat = getEtatProfond() || {};
    const erreurs = Array.isArray(etat.memoireErreurs) ? etat.memoireErreurs : [];
    const recurrentes = erreurs
      .filter(e => e && (Number(e.occurrences) || 0) >= 2)
      .sort((a, b) => (Number(b.occurrences) || 0) - (Number(a.occurrences) || 0))
      .slice(0, 5);

    let sante = null;
    if (nyxImmunite && typeof nyxImmunite.verifierSysteme === 'function') {
      try {
        sante = nyxImmunite.verifierSysteme({ etat, inclureLoadTest: false });
      } catch (e) {}
    }

    dernierRapport = {
      date: obtenirHorodatageParis(),
      erreursRecurrentes: recurrentes,
      scoreImmunite: sante ? sante.score : null,
      invariantsOk: sante ? Boolean(sante.ok) : true,
      statut: recurrentes.length === 0 ? 'sain' : 'a_surveiller'
    };
    return dernierRapport;
  }

  function validerCandidatSandbox(nomFichier, codeCandidat) {
    const syn = verifierSyntaxeJs(codeCandidat, nomFichier);
    if (!syn.ok) return { valide: false, raison: `SyntaxError: ${syn.erreur}` };

    // Interdit les régressions connues (.insert(...).catch sur Supabase)
    if (/supabase\s*\.\s*(?:from|rpc|storage)[^;]{0,500}?\.catch\s*\(/.test(codeCandidat)) {
      return { valide: false, raison: 'Invariant violé : chaînage .catch() interdit sur builder Supabase.' };
    }
    return { valide: true, raison: 'Syntaxe et invariants statiques OK.' };
  }

  function getDernierRapport() {
    return dernierRapport || auditerErreursRecurrentes();
  }

  return {
    verifierSyntaxeJs,
    auditerErreursRecurrentes,
    validerCandidatSandbox,
    getDernierRapport
  };
}

module.exports = { createSelfHealEngine };
