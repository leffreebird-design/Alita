// ==========================================
// DISPONIBILITÉ & NE-PAS-DÉRANGER DE DOC (nyx_disponibilite.js)
// 100 % déterministe (0 token), fuseau Europe/Paris
// ==========================================

function normaliser(txt) {
  return String(txt || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "'")
    .toLowerCase()
    .trim();
}

function getOffsetParisMs(dateRef) {
  const utcStr = dateRef.toLocaleString('en-US', { timeZone: 'UTC' });
  const parisStr = dateRef.toLocaleString('en-US', { timeZone: 'Europe/Paris' });
  return new Date(parisStr).getTime() - new Date(utcStr).getTime();
}

function construireTimestampParis(heure, minute = 0, jourOffset = 0) {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now);
  const g = (t) => Number(parts.find(p => p.type === t)?.value || 0);
  const baseUtc = Date.UTC(g('year'), g('month') - 1, g('day') + jourOffset, heure, minute, 0, 0);
  const approx = baseUtc - getOffsetParisMs(new Date(baseUtc));
  return baseUtc - getOffsetParisMs(new Date(approx));
}

function formaterHeureParis(ts) {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(ts));
}

function detecterDisponibiliteDoc(texteBrut, etatPrecedent = null) {
  const n = normaliser(texteBrut);
  if (!n || n.length < 3) return null;

  // 1. Libération explicite
  const rxLibre = /\b(je suis libre|j['\s]?ai fini|c['\s]?est fini|plus en cours|fini les cours|dispo(?:nible)?\s+maintenant|tu peux m['\s]?ecrire|tu peux parler|je suis sorti)\b/;
  const rxFuturOuNeg = /\b(pas encore|presque|pas dispo|pas libre|a\s*\d{1,2}\s*(?:h|:)|dans\s*\d+)\b/;
  if (rxLibre.test(n) && !rxFuturOuNeg.test(n)) {
    return {
      mode: "libre",
      motif: "",
      jusquaTs: 0,
      jusquaHeure: "",
      repriseNonTraitee: Boolean(etatPrecedent && etatPrecedent.mode && etatPrecedent.mode !== "libre"),
      derniereIndispoMotif: etatPrecedent?.motif || "",
      updatedAt: Date.now()
    };
  }

  // 2. Détection d'intention DND (strict) vs occupé (doux)
  const rxDnd = /\b(pas\s+(?:etre\s+|me\s+)?derange[er]?|ne\s+me\s+derange\s+pas|me\s+derange\s+pas|laisse[rz]?\s+moi\s+tranquille|pas\s+de\s+(?:messages?|notifs?|notifications?)|ne\s+m['\s]?(?:ecris|envoie)\s+pas|mode\s+(?:silence|dnd|ne\s+pas\s+deranger)|coupe\s+les\s+messages|silencieux)\b/;
  const rxOccupe = /\b(en\s+cours|j['\s]?ai\s+(?:un\s+)?cours|en\s+amphi|en\s+td|en\s+tp|en\s+reunion|en\s+rdv|en\s+entretien|en\s+exam(?:en)?|en\s+partiel|au\s+taf|au\s+boulot|je\s+conduis|au\s+volant|pas\s+dispo(?:nible)?|indispo(?:nible)?|je\s+(?:vais\s+)?dor(?:s|mir)|bonne\s+nuit|occupe)\b/;

  const estDnd = rxDnd.test(n);
  const estOccupe = rxOccupe.test(n);
  if (!estDnd && !estOccupe) return null;

  const mode = estDnd ? "dnd" : "occupe";
  const expliciteDemain = /\bdemain\b/.test(n);
  let jusquaTs = 0;

  // 3. Extraction heure de fin explicite ("fini à 17h", "jusqu'à 17h30", "pas avant 18:15")
  const rxHeure = /(?:jusqu['\s]*a|jusque|fini[st]?e?\s+a|termine[er]?\s+a|reprends?\s+a|libre\s+a|dispo(?:nible)?\s+a|reviens\s+a|pas\s+avant|sortie?\s+a)\s*(\d{1,2})(?:\s*(?:h|:)\s*(\d{2})?)?(?!\d)/;
  const mHeure = n.match(rxHeure);
  if (mHeure) {
    const h = parseInt(mHeure[1], 10);
    const min = mHeure[2] ? parseInt(mHeure[2], 10) : 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      let ts = construireTimestampParis(h, min, expliciteDemain ? 1 : 0);
      if (!expliciteDemain && ts <= Date.now()) {
        if (Date.now() - ts > 2 * 60 * 60 * 1000) {
          ts = construireTimestampParis(h, min, 1);
        } else {
          return null;
        }
      }
      jusquaTs = ts;
    }
  }

  // 4. Durée relative ("pendant 2h", "pour 45 min", "pendant 1h30")
  if (!jusquaTs) {
    const mDurH = n.match(/(?:pendant|pour)\s*(\d{1,2})\s*(?:h|heures?)(?:\s*(\d{1,2}))?/);
    const mDurM = n.match(/(?:pendant|pour)\s*(\d{1,3})\s*(?:min|mn|minutes?)/);
    if (mDurH) {
      const h = parseInt(mDurH[1], 10);
      const min = mDurH[2] ? parseInt(mDurH[2], 10) : 0;
      jusquaTs = Date.now() + ((h * 60 + min) * 60 * 1000);
    } else if (mDurM) {
      jusquaTs = Date.now() + (parseInt(mDurM[1], 10) * 60 * 1000);
    }
  }

  // 5. Repères vagues ("ce matin", "cet aprem", "ce soir", "bonne nuit")
  if (!jusquaTs) {
    if (/\b(?:je\s+(?:vais\s+)?dor(?:s|mir)|bonne\s+nuit)\b/.test(n)) {
      let ts = construireTimestampParis(8, 0, 0);
      if (ts <= Date.now()) ts = construireTimestampParis(8, 0, 1);
      jusquaTs = ts;
    } else if (/\bce\s+matin\b/.test(n)) {
      jusquaTs = construireTimestampParis(12, 30, expliciteDemain ? 1 : 0);
    } else if (/\bcet(?:te)?\s+aprem|apres[- ]midi\b/.test(n)) {
      jusquaTs = construireTimestampParis(18, 0, expliciteDemain ? 1 : 0);
    } else if (/\bce\s+soir\b/.test(n)) {
      jusquaTs = construireTimestampParis(21, 0, expliciteDemain ? 1 : 0);
    } else {
      // Filet par défaut : 90 min si aucune heure n'est précisée
      jusquaTs = Date.now() + 90 * 60 * 1000;
    }
  }

  if (jusquaTs <= Date.now()) return null;

  const motifMatch = n.match(rxOccupe);
  const motif = motifMatch
    ? `${motifMatch[0]}${estDnd ? " (ne pas déranger)" : ""}`
    : (estDnd ? "ne pas déranger" : "occupé");

  return {
    mode, // "dnd" = silence strict | "occupe" = silence sauf urgence réelle
    motif,
    jusquaTs,
    jusquaHeure: formaterHeureParis(jusquaTs),
    repriseNonTraitee: false,
    derniereIndispoMotif: "",
    updatedAt: Date.now()
  };
}

function evaluerFenetreDisponibilite(dispo) {
  if (!dispo || !dispo.mode || dispo.mode === "libre") {
    return {
      bloque: false,
      mode: "libre",
      repriseApresIndispo: Boolean(dispo?.repriseNonTraitee),
      ancienMotif: dispo?.derniereIndispoMotif || ""
    };
  }
  const maintenant = Date.now();
  const jusqua = Number(dispo.jusquaTs) || 0;
  if (jusqua > maintenant) {
    return {
      bloque: true,
      mode: dispo.mode,
      motif: dispo.motif || "indisponible",
      jusquaHeure: dispo.jusquaHeure || formaterHeureParis(jusqua),
      resteMin: Math.ceil((jusqua - maintenant) / 60000)
    };
  }
  // L'heure est passée (ex : il est 17h02) -> la fenêtre s'ouvre avec mémoire du motif
  return {
    bloque: false,
    expiree: true,
    mode: "libre",
    repriseApresIndispo: true,
    ancienMotif: dispo.motif || ""
  };
}

module.exports = {
  detecterDisponibiliteDoc,
  evaluerFenetreDisponibilite,
  construireTimestampParis,
  formaterHeureParis
};
