// ============================================================================
// NYX LIVRE PDF — MOTEUR D'ÉDITION PAPIER NUMÉRIQUE (A5, COUVERTURE,
// ILLUSTRATIONS PERSISTANTES, SOMMAIRE PAGINÉ, EN-TÊTES & BAS DE PAGE)
// Pure JS (pdfkit) — zéro Chromium, faible empreinte RAM sur Render 256 Mo.
// ============================================================================
const fs = require('fs');
const path = require('path');
const {
  slugifierNom,
  obtenirHorodatageParis,
  compterMotsTexte,
  compterMotsLivreNyx,
  extraireNumeroChapitreTitre,
  normaliserArcsLivreNyx
} = require('./nyx_config');

const BUCKET_LIVRE_DEFAUT = "nyx-atelier";
const FORMAT_A5_PT = [419.53, 595.28]; // Format poche littéraire A5 (148 × 210 mm)
const MARGES_A5 = { top: 56, bottom: 58, left: 48, right: 48 };
const ENTREES_SOMMAIRE_PAR_PAGE = 21;

function estBufferImagePdfCompatible(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 128) {
    return { ok: false, ext: '', mimeType: '' };
  }
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
  if (isPng) return { ok: true, ext: 'png', mimeType: 'image/png' };
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (isJpeg) return { ok: true, ext: 'jpg', mimeType: 'image/jpeg' };
  return { ok: false, ext: '', mimeType: '' };
}

function obtenirDimensionsImage(buf) {
  const fmt = estBufferImagePdfCompatible(buf);
  if (!fmt.ok) return null;
  if (fmt.ext === 'png' && buf.length >= 24) {
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (w > 0 && h > 0) return { width: w, height: h };
    return null;
  }
  if (fmt.ext === 'jpg') {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      while (i < buf.length && buf[i] === 0xff) i++;
      if (i >= buf.length) break;
      const marker = buf[i];
      i++;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (i + 2 > buf.length) break;
      const segLen = buf.readUInt16BE(i);
      if (segLen < 2 || i + segLen > buf.length) break;
      const isSof = (
        (marker >= 0xc0 && marker <= 0xc3)
        || (marker >= 0xc5 && marker <= 0xc7)
        || (marker >= 0xc9 && marker <= 0xcb)
        || (marker >= 0xcd && marker <= 0xcf)
      );
      if (isSof && segLen >= 7) {
        const h = buf.readUInt16BE(i + 3);
        const w = buf.readUInt16BE(i + 5);
        if (w > 0 && h > 0) return { width: w, height: h };
        return null;
      }
      i += segLen;
    }
  }
  return null;
}

function nettoyerTextePourPdf(str) {
  if (!str) return "";
  let s = String(str)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0|\u202f|\u2009/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[\u2010-\u2012]/g, '-')
    .replace(/\u2015/g, '—')
    .replace(/\u2022/g, '·')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-');

  // Garde strictement les caractères ASCII + Latin-1 + ponctuations CP1252 supportés par les polices AFM WinAnsi de PDFKit
  const cp1252Extras = new Set([
    0x0152, 0x0153, 0x0160, 0x0161, 0x0178, 0x017d, 0x017e, 0x0192,
    0x02c6, 0x02dc, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c,
    0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030, 0x2039,
    0x203a, 0x20ac, 0x2122
  ]);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code === 0x0a || code === 0x09 || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || cp1252Extras.has(code)) {
      out += s[i];
    } else if (code >= 0xd800 && code <= 0xdbff) {
      i++; // saute le surrogate pair (emoji)
    }
  }
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

function nettoyerParagrapheProse(texte) {
  return nettoyerTextePourPdf(
    String(texte || '')
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
  );
}

function decouperParagraphesChapitre(texteBrut) {
  const brut = String(texteBrut || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!brut) return [];
  const blocs = /\n\s*\n/.test(brut) ? brut.split(/\n\s*\n+/) : brut.split(/\n+/);
  const res = [];
  for (const b of blocs) {
    const tr = b.trim();
    if (!tr) continue;
    if (/^(?:\*\s*){3,}$|^(?:-\s*){3,}$|^(?:✦\s*)+$|^(?:~+\s*)+$/.test(tr)) {
      res.push({ type: 'break', text: '' });
      continue;
    }
    const clean = nettoyerParagrapheProse(tr.replace(/\n+/g, ' '));
    if (clean) res.push({ type: 'p', text: clean });
  }
  return res;
}

function nomFichierPdfLivre(livre) {
  const slug = slugifierNom(livre?.titre || "livre_nyx", "livre_nyx").slice(0, 64);
  return `${slug || "livre_nyx"}.pdf`;
}

function compterIllustrationsLivre(livre) {
  const aCouverture = Boolean(livre?.couverture && (livre.couverture.storagePath || livre.couverture.signedUrl || livre.couverture.localFile));
  const chaps = Array.isArray(livre?.chapitres) ? livre.chapitres : [];
  const nbPlanches = chaps.filter(c => c?.illustration && (c.illustration.storagePath || c.illustration.signedUrl || c.illustration.localFile)).length;
  return { aCouverture, nbPlanches, total: (aCouverture ? 1 : 0) + nbPlanches };
}

function enRomainMinuscule(num) {
  const table = [
    [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']
  ];
  let n = Math.max(1, Math.round(Number(num) || 1));
  let s = '';
  for (const [v, sym] of table) {
    while (n >= v) { s += sym; n -= v; }
  }
  return s;
}

function calculerFitRectangle(imgDims, maxW, maxH) {
  if (!imgDims || imgDims.width <= 0 || imgDims.height <= 0) {
    return { width: maxW, height: Math.min(maxH, maxW * 0.65) };
  }
  const ratio = Math.min(maxW / imgDims.width, maxH / imgDims.height);
  return {
    width: Math.max(20, Math.round(imgDims.width * ratio)),
    height: Math.max(20, Math.round(imgDims.height * ratio))
  };
}

function dessinerOrnementCentre(doc, cx, cy, halfWidth = 46, couleur = '#8A6F4E') {
  doc.save();
  doc.strokeColor(couleur).lineWidth(0.6);
  doc.moveTo(cx - halfWidth, cy).lineTo(cx - 7, cy).stroke();
  doc.moveTo(cx + 7, cy).lineTo(cx + halfWidth, cy).stroke();
  doc.fillColor(couleur);
  doc.moveTo(cx, cy - 3.2)
    .lineTo(cx + 3.2, cy)
    .lineTo(cx, cy + 3.2)
    .lineTo(cx - 3.2, cy)
    .closePath()
    .fill();
  doc.restore();
}

async function sauvegarderIllustrationLivre({
  livre,
  kind = "couverture",
  base64Image,
  prompt = "",
  legende = "",
  supabaseClient = null,
  bucketName = BUCKET_LIVRE_DEFAUT,
  workspaceDir = "/tmp/nyx_workspace"
}) {
  const cleanB64 = String(base64Image || "").replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, '').trim();
  const buf = Buffer.from(cleanB64, 'base64');
  const fmt = estBufferImagePdfCompatible(buf);
  if (!fmt.ok) {
    throw new Error("Illustration non compatible PDF (PNG ou JPEG requis).");
  }

  const slugLivre = slugifierNom(livre?.titre || "livre_nyx", "livre_nyx").slice(0, 48);
  const kindClean = slugifierNom(String(kind || "plate"), "plate").slice(0, 28);
  const localFile = `${slugLivre}_${kindClean}.${fmt.ext}`;
  const illDir = path.join(workspaceDir, "livre_illustrations");
  try {
    fs.mkdirSync(illDir, { recursive: true });
    fs.writeFileSync(path.join(illDir, localFile), buf);
  } catch (eFs) {}

  let storagePath = "";
  let signedUrl = "";
  if (supabaseClient) {
    try {
      const storageTarget = `livre_nyx/illustrations/${slugLivre}_${kindClean}_${Date.now()}.${fmt.ext}`;
      const { error: upErr } = await supabaseClient.storage
        .from(bucketName)
        .upload(storageTarget, buf, { contentType: fmt.mimeType, upsert: true });
      if (!upErr) {
        storagePath = storageTarget;
        const { data: uData } = await supabaseClient.storage
          .from(bucketName)
          .createSignedUrl(storageTarget, 60 * 60 * 24 * 30);
        signedUrl = uData?.signedUrl || "";
      }
    } catch (eUp) {}
  }

  const dims = obtenirDimensionsImage(buf);
  return {
    prompt: String(prompt || "").trim().slice(0, 500),
    legende: String(legende || "").trim().slice(0, 220),
    storagePath,
    signedUrl,
    localFile,
    ext: fmt.ext,
    mimeType: fmt.mimeType,
    width: dims?.width || 0,
    height: dims?.height || 0,
    bytes: buf.length,
    generatedAt: Date.now()
  };
}

async function chargerBufferIllustration(meta, {
  supabaseClient = null,
  axiosClient = null,
  bucketName = BUCKET_LIVRE_DEFAUT,
  workspaceDir = "/tmp/nyx_workspace"
} = {}) {
  if (!meta || typeof meta !== "object") return null;

  // 1. Cache disque local (zéro réseau si même instance Render)
  if (meta.localFile) {
    const safeName = path.basename(String(meta.localFile));
    const localPath = path.join(workspaceDir, "livre_illustrations", safeName);
    try {
      if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
        const bLocal = fs.readFileSync(localPath);
        if (estBufferImagePdfCompatible(bLocal).ok) return bLocal;
      }
    } catch (eLoc) {}
  }

  // 2. Téléchargement persistant depuis Supabase Storage (survit aux redéploiements Render)
  if (axiosClient) {
    let urlDl = "";
    if (supabaseClient && meta.storagePath) {
      try {
        const { data: uData, error: uErr } = await supabaseClient.storage
          .from(bucketName)
          .createSignedUrl(String(meta.storagePath), 120);
        if (!uErr && uData?.signedUrl) urlDl = uData.signedUrl;
      } catch (eSign) {}
    }
    if (!urlDl && meta.signedUrl) {
      urlDl = String(meta.signedUrl);
    }
    if (urlDl) {
      try {
        const r = await axiosClient.get(urlDl, { responseType: 'arraybuffer', timeout: 14000 });
        const bRemote = Buffer.from(r.data);
        if (estBufferImagePdfCompatible(bRemote).ok) {
          if (meta.localFile) {
            try {
              const safeName = path.basename(String(meta.localFile));
              const illDir = path.join(workspaceDir, "livre_illustrations");
              fs.mkdirSync(illDir, { recursive: true });
              fs.writeFileSync(path.join(illDir, safeName), bRemote);
            } catch (eCache) {}
          }
          return bRemote;
        }
      } catch (eDl) {}
    }
  }
  return null;
}

async function compilerPdfLivreNyx(livre, opts = {}) {
  if (!livre || typeof livre !== "object") {
    throw new Error("Objet livre invalide pour compilation PDF.");
  }
  const chaps = Array.isArray(livre.chapitres) ? livre.chapitres : [];
  if (chaps.length === 0) {
    throw new Error("Aucun chapitre à compiler en PDF.");
  }

  let PDFDocument;
  try {
    PDFDocument = require('pdfkit');
  } catch (ePdfMod) {
    throw new Error("Dépendance pdfkit absente — exécute npm install pour compiler le livre en PDF.");
  }

  const {
    supabaseClient = null,
    axiosClient = null,
    bucketName = BUCKET_LIVRE_DEFAUT,
    workspaceDir = "/tmp/nyx_workspace"
  } = opts;

  const titreBrut = String(livre.titre || "Livre de Nyx").trim();
  const titrePdf = nettoyerTextePourPdf(titreBrut) || "Livre de Nyx";
  const genrePdf = nettoyerTextePourPdf(String(livre.genre || "roman").replace(/_/g, ' ')) || "roman";
  const estTermine = livre.statut === "termine";
  const totalMots = compterMotsLivreNyx(livre);
  const plan = (livre.plan_editorial && typeof livre.plan_editorial === "object") ? livre.plan_editorial : {};
  const intentionPdf = nettoyerTextePourPdf(plan.intention_origine || plan.intention_narrative || "");
  const bilanPdf = nettoyerTextePourPdf(livre.bilan_final || "");
  const scoreCoherence = Number.isFinite(Number(livre.verification_coherence?.score_coherence))
    ? Math.round(Number(livre.verification_coherence.score_coherence))
    : null;
  const dateEdition = nettoyerTextePourPdf(obtenirHorodatageParis());

  const pageW = FORMAT_A5_PT[0];
  const pageH = FORMAT_A5_PT[1];
  const contentW = pageW - MARGES_A5.left - MARGES_A5.right;
  const contentBottomY = pageH - MARGES_A5.bottom;

  // Pré-chargement couverture (libérée dès dessinée)
  let coverBuf = await chargerBufferIllustration(livre.couverture, { supabaseClient, axiosClient, bucketName, workspaceDir });
  let hasCover = Boolean(coverBuf);
  let nbIllustrations = 0;

  const doc = new PDFDocument({
    size: FORMAT_A5_PT,
    margins: { ...MARGES_A5 },
    bufferPages: true,
    autoFirstPage: false,
    compress: true,
    info: {
      Title: titrePdf,
      Author: 'Nyx',
      Subject: intentionPdf || `${genrePdf} — écrit et illustré par Nyx`,
      Creator: 'Nyx — Édition autonome',
      Keywords: `${genrePdf}, livre, Nyx`
    }
  });

  const chunks = [];
  const pdfPromise = new Promise((resolve, reject) => {
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // ========================================================================
  // PAGE 1 — COUVERTURE (fond nuit profonde + illustration encadrée + titre)
  // ========================================================================
  doc.addPage({ size: FORMAT_A5_PT, margin: 0 });
  doc.rect(0, 0, pageW, pageH).fill('#141923');
  // Double cadre éditorial bronze discret
  doc.save();
  doc.strokeColor('#C8A97E').lineWidth(0.9).rect(18, 18, pageW - 36, pageH - 36).stroke();
  doc.strokeColor('#5D5244').lineWidth(0.4).rect(23, 23, pageW - 46, pageH - 46).stroke();
  doc.restore();

  doc.fillColor('#C8A97E').font('Helvetica').fontSize(8)
    .text(genrePdf.toUpperCase(), 38, 42, { width: pageW - 76, align: 'center', characterSpacing: 2.2, lineBreak: false });

  const tailleTitreCouv = titrePdf.length > 42 ? 17 : (titrePdf.length > 26 ? 21 : 25);
  doc.fillColor('#F5F1E8').font('Times-Bold').fontSize(tailleTitreCouv);
  const titreCouvY = 64;
  doc.text(titrePdf, 40, titreCouvY, { width: pageW - 80, align: 'center', lineGap: 3 });
  const apresTitreY = Math.min(185, doc.y + 12);
  dessinerOrnementCentre(doc, pageW / 2, apresTitreY, 54, '#C8A97E');

  const zoneImgTop = apresTitreY + 20;
  const zoneImgMaxH = Math.max(180, (pageH - 102) - zoneImgTop);
  const zoneImgMaxW = pageW - 92;

  if (coverBuf) {
    try {
      const dims = obtenirDimensionsImage(coverBuf);
      const fit = calculerFitRectangle(dims, zoneImgMaxW, zoneImgMaxH);
      const ix = (pageW - fit.width) / 2;
      const iy = zoneImgTop + (zoneImgMaxH - fit.height) / 2;
      doc.save();
      doc.rect(ix - 3, iy - 3, fit.width + 6, fit.height + 6).fill('#0D1017');
      doc.image(coverBuf, ix, iy, { width: fit.width, height: fit.height });
      doc.strokeColor('#C8A97E').lineWidth(0.7).rect(ix - 3, iy - 3, fit.width + 6, fit.height + 6).stroke();
      doc.restore();
    } catch (eCovImg) {
      hasCover = false;
    }
    coverBuf = null;
  }

  if (!hasCover) {
    // Couverture typographique sobre si aucune image Venice n'est encore attachée
    const cy = zoneImgTop + zoneImgMaxH / 2 - 8;
    doc.save();
    doc.strokeColor('#C8A97E').lineWidth(0.7);
    doc.circle(pageW / 2, cy, 42).stroke();
    doc.strokeColor('#6E604B').lineWidth(0.4);
    doc.circle(pageW / 2, cy, 34).stroke();
    doc.moveTo(pageW / 2, cy - 22).lineTo(pageW / 2 + 22, cy).lineTo(pageW / 2, cy + 22).lineTo(pageW / 2 - 22, cy).closePath().stroke();
    doc.restore();
  }

  doc.fillColor('#F5F1E8').font('Times-Roman').fontSize(15)
    .text('NYX', 40, pageH - 76, { width: pageW - 80, align: 'center', characterSpacing: 4, lineBreak: false });
  doc.fillColor('#9AA3B2').font('Helvetica').fontSize(7)
    .text(estTermine ? 'ÉDITION INTÉGRALE' : 'MANUSCRIT EN COURS', 40, pageH - 50, { width: pageW - 80, align: 'center', characterSpacing: 1.8, lineBreak: false });

  // ========================================================================
  // PAGE 2 — FAUX-TITRE & COLOPHON
  // ========================================================================
  doc.addPage({ size: FORMAT_A5_PT, margins: { ...MARGES_A5 } });
  doc.fillColor('#8A6F4E').font('Helvetica').fontSize(7.5)
    .text(genrePdf.toUpperCase(), MARGES_A5.left, 132, { width: contentW, align: 'center', characterSpacing: 2 });
  doc.fillColor('#1F2328').font('Times-Bold').fontSize(20)
    .text(titrePdf, MARGES_A5.left, 152, { width: contentW, align: 'center', lineGap: 3 });
  dessinerOrnementCentre(doc, pageW / 2, doc.y + 18, 42, '#8A6F4E');
  doc.fillColor('#343A40').font('Times-Roman').fontSize(12)
    .text('Nyx', MARGES_A5.left, doc.y + 34, { width: contentW, align: 'center' });
  doc.fillColor('#6E7781').font('Times-Italic').fontSize(9.5)
    .text('Écrit, illustré et mis en page en autonomie', MARGES_A5.left, doc.y + 6, { width: contentW, align: 'center' });

  if (intentionPdf) {
    doc.fillColor('#424A53').font('Times-Italic').fontSize(9.5)
      .text(`« ${intentionPdf} »`, MARGES_A5.left + 20, 315, { width: contentW - 40, align: 'center', lineGap: 3.5 });
  }

  const colophonLignes = [
    estTermine ? `Édition achevée — ${dateEdition}` : `Aperçu de travail — ${dateEdition}`,
    `${chaps.length} chapitre(s) · ${totalMots} mots${plan.format_vise ? ` · ${nettoyerTextePourPdf(plan.format_vise)}` : ''}`,
    `Couverture : ${hasCover ? 'illustrée' : 'typographique'} · Planches illustrées : ${compterIllustrationsLivre(livre).nbPlanches}`,
    scoreCoherence !== null ? `Vérification éditoriale : ${scoreCoherence}/100` : '',
    'Bibliothèque personnelle de Nyx & Doc'
  ].filter(Boolean);
  doc.strokeColor('#DFD9CE').lineWidth(0.5)
    .moveTo(MARGES_A5.left + 40, pageH - 122).lineTo(pageW - MARGES_A5.right - 40, pageH - 122).stroke();
  doc.fillColor('#6E7781').font('Helvetica').fontSize(7.2)
    .text(colophonLignes.join('\n'), MARGES_A5.left, pageH - 112, { width: contentW, align: 'center', lineGap: 3 });

  // ========================================================================
  // PAGES DE SOMMAIRE (réservées puis remplies avec les vrais numéros de page)
  // ========================================================================
  const nbPagesToc = Math.max(1, Math.ceil(chaps.length / ENTREES_SOMMAIRE_PAR_PAGE));
  const tocStartPageIdx = doc.bufferedPageRange().count; // généralement index 2
  for (let p = 0; p < nbPagesToc; p++) {
    doc.addPage({ size: FORMAT_A5_PT, margins: { ...MARGES_A5 } });
  }

  // Suivi des métadonnées par page pour en-têtes & bas de page précis
  const firstContentPageIdx = doc.bufferedPageRange().count;
  const metaPages = []; // { chapterTitle, isChapterStart, isClosing }
  const tocEntries = []; // { numero, titre, pageNum, hasIll }

  // ========================================================================
  // CHAPITRES
  // ========================================================================
  for (let cIdx = 0; cIdx < chaps.length; cIdx++) {
    const ch = chaps[cIdx] || {};
    const numCh = (Number(ch.numero) || 0) || extraireNumeroChapitreTitre(ch.titre) || (cIdx + 1);
    const titreChComplet = nettoyerTextePourPdf(ch.titre || `Chapitre ${numCh}`);
    // Retire "Chapitre N :" du titre affiché si on l'affiche déjà en surtitre
    const sousTitreMatch = titreChComplet.match(/^chapitre\s+\d+\s*[:–—-]\s*(.+)$/i);
    const titreCourtAffiche = sousTitreMatch ? sousTitreMatch[1].trim() : titreChComplet;
    const surtitre = ch.role_narratif === 'epilogue'
      ? `CHAPITRE ${numCh} · ÉPILOGUE`
      : `CHAPITRE ${numCh}`;

    doc.addPage({ size: FORMAT_A5_PT, margins: { ...MARGES_A5 } });
    const startPageIdx = doc.bufferedPageRange().count - 1;
    const pageDisplayNum = (startPageIdx - firstContentPageIdx) + 1;
    metaPages[startPageIdx] = { chapterTitle: titreChComplet, isChapterStart: true, isClosing: false };

    // En-tête littéraire du chapitre
    doc.fillColor('#8A6F4E').font('Helvetica').fontSize(7.5)
      .text(surtitre, MARGES_A5.left, 72, { width: contentW, align: 'center', characterSpacing: 2 });
    doc.fillColor('#1F2328').font('Times-Bold').fontSize(titreCourtAffiche.length > 42 ? 13.5 : 15.5)
      .text(titreCourtAffiche, MARGES_A5.left + 8, doc.y + 8, { width: contentW - 16, align: 'center', lineGap: 2.5 });
    dessinerOrnementCentre(doc, pageW / 2, doc.y + 14, 42, '#8A6F4E');
    doc.y = doc.y + 30;

    // Illustration éventuelle du chapitre
    let illBuf = await chargerBufferIllustration(ch.illustration, { supabaseClient, axiosClient, bucketName, workspaceDir });
    let chapHasIll = false;
    if (illBuf) {
      try {
        const dims = obtenirDimensionsImage(illBuf);
        const fit = calculerFitRectangle(dims, contentW - 20, 195);
        const ix = (pageW - fit.width) / 2;
        const iy = doc.y;
        if (iy + fit.height + 28 < contentBottomY) {
          doc.save();
          doc.image(illBuf, ix, iy, { width: fit.width, height: fit.height });
          doc.strokeColor('#D5CFC4').lineWidth(0.5).rect(ix - 2, iy - 2, fit.width + 4, fit.height + 4).stroke();
          doc.restore();
          doc.y = iy + fit.height + 7;
          const legende = nettoyerTextePourPdf(ch.illustration?.legende || "");
          if (legende) {
            doc.fillColor('#57606A').font('Times-Italic').fontSize(8.2)
              .text(legende, MARGES_A5.left + 12, doc.y, { width: contentW - 24, align: 'center', lineGap: 2 });
            doc.y += 8;
          } else {
            doc.y += 10;
          }
          chapHasIll = true;
          nbIllustrations++;
        }
      } catch (eIll) {}
      illBuf = null;
    }

    tocEntries.push({
      numero: numCh,
      titre: titreChComplet,
      pageNum: pageDisplayNum,
      hasIll: chapHasIll
    });

    // Corps du chapitre (typographie roman français : 1er paragraphe non alinéé, suivants alinéés)
    const paras = decouperParagraphesChapitre(ch.texte || "");
    let premierApresRupture = true;
    doc.fillColor('#1E1E22').font('Times-Roman').fontSize(10.2);

    for (const p of paras) {
      if (p.type === 'break') {
        if (doc.y > contentBottomY - 40) {
          doc.addPage({ size: FORMAT_A5_PT, margins: { ...MARGES_A5 } });
          metaPages[doc.bufferedPageRange().count - 1] = { chapterTitle: titreChComplet, isChapterStart: false, isClosing: false };
        }
        doc.y += 8;
        dessinerOrnementCentre(doc, pageW / 2, doc.y + 4, 22, '#8A6F4E');
        doc.y += 16;
        premierApresRupture = true;
        continue;
      }

      const indentVal = premierApresRupture ? 0 : 14;
      const hauteurEst = doc.heightOfString(p.text, { width: contentW, align: 'justify', indent: indentVal, lineGap: 3.4 });
      // Évite un titre/image totalement orphelin ou une ligne solitaire en bas de page
      if (doc.y > MARGES_A5.top + 10 && doc.y + Math.min(hauteurEst, 42) > contentBottomY) {
        doc.addPage({ size: FORMAT_A5_PT, margins: { ...MARGES_A5 } });
        metaPages[doc.bufferedPageRange().count - 1] = { chapterTitle: titreChComplet, isChapterStart: false, isClosing: false };
      }

      // Enregistre les pages additionnelles générées automatiquement par PDFKit lors du flush de longs paragraphes
      const nbAvant = doc.bufferedPageRange().count;
      doc.fillColor('#1E1E22').font('Times-Roman').fontSize(10.2)
        .text(p.text, MARGES_A5.left, doc.y, {
          width: contentW,
          align: 'justify',
          indent: indentVal,
          lineGap: 3.4,
          paragraphGap: 4
        });
      const nbApres = doc.bufferedPageRange().count;
      for (let pi = nbAvant; pi < nbApres; pi++) {
        metaPages[pi] = { chapterTitle: titreChComplet, isChapterStart: false, isClosing: false };
      }
      premierApresRupture = false;
    }
  }

  // ========================================================================
  // PAGE FINALE — FIN / BILAN D'AUTRICE
  // ========================================================================
  if (estTermine || bilanPdf) {
    doc.addPage({ size: FORMAT_A5_PT, margins: { ...MARGES_A5 } });
    const finIdx = doc.bufferedPageRange().count - 1;
    metaPages[finIdx] = { chapterTitle: 'Note finale', isChapterStart: true, isClosing: true };

    doc.fillColor('#8A6F4E').font('Times-Roman').fontSize(18)
      .text(estTermine ? 'FIN' : 'À SUIVRE', MARGES_A5.left, 170, { width: contentW, align: 'center', characterSpacing: 5 });
    dessinerOrnementCentre(doc, pageW / 2, doc.y + 18, 46, '#8A6F4E');

    if (bilanPdf) {
      doc.fillColor('#343A40').font('Times-Italic').fontSize(10)
        .text('Note de l’autrice', MARGES_A5.left, doc.y + 34, { width: contentW, align: 'center' });
      doc.fillColor('#1F2328').font('Times-Roman').fontSize(9.8)
        .text(bilanPdf, MARGES_A5.left + 16, doc.y + 12, { width: contentW - 32, align: 'justify', lineGap: 3.8 });
    }

    const bilanChiffres = [
      estTermine ? `Achevé le ${dateEdition}` : `État au ${dateEdition}`,
      `${chaps.length} chapitre(s) · ${totalMots} mots · ${nbIllustrations + (hasCover ? 1 : 0)} visuel(s)`,
      scoreCoherence !== null ? `Cohérence narrative vérifiée : ${scoreCoherence}/100` : '',
      plan.format_vise ? `Format : ${nettoyerTextePourPdf(plan.format_vise)}` : ''
    ].filter(Boolean);
    doc.fillColor('#6E7781').font('Helvetica').fontSize(7.5)
      .text(bilanChiffres.join('\n'), MARGES_A5.left, pageH - 122, { width: contentW, align: 'center', lineGap: 3.2 });
  }

  // ========================================================================
  // REMPLISSAGE DU SOMMAIRE (avec les vrais numéros de page)
  // ========================================================================
  for (let p = 0; p < nbPagesToc; p++) {
    doc.switchToPage(tocStartPageIdx + p);
    const oldBottom = doc.page.margins.bottom;
    const oldTop = doc.page.margins.top;
    doc.page.margins.bottom = 0;
    doc.page.margins.top = 0;

    if (p === 0) {
      doc.fillColor('#8A6F4E').font('Helvetica').fontSize(8)
        .text('TABLE DES MATIÈRES', MARGES_A5.left, 64, { width: contentW, align: 'center', characterSpacing: 2.2, lineBreak: false });
      doc.fillColor('#1F2328').font('Times-Bold').fontSize(17)
        .text('Sommaire', MARGES_A5.left, 80, { width: contentW, align: 'center', lineBreak: false });
      dessinerOrnementCentre(doc, pageW / 2, 108, 38, '#8A6F4E');
    }

    const slice = tocEntries.slice(p * ENTREES_SOMMAIRE_PAR_PAGE, (p + 1) * ENTREES_SOMMAIRE_PAR_PAGE);
    let y = p === 0 ? 130 : 72;
    const rowH = 19.5;
    for (const ent of slice) {
      const labelBrut = ent.titre + (ent.hasIll ? '  ·' : '');
      const numStr = String(ent.pageNum);
      doc.font('Helvetica').fontSize(8.2);
      const numW = doc.widthOfString(numStr) + 6;
      doc.font('Times-Roman').fontSize(9.2);
      const maxLabelW = contentW - numW - 18;
      let label = labelBrut;
      while (label.length > 8 && doc.widthOfString(label) > maxLabelW) {
        label = label.slice(0, -4).trim() + '…';
      }
      const labelW = doc.widthOfString(label);
      doc.fillColor('#1F2328').text(label, MARGES_A5.left, y, { lineBreak: false });
      // Pointillés sobres entre le titre et le numéro de page
      const dotStart = MARGES_A5.left + labelW + 6;
      const dotEnd = pageW - MARGES_A5.right - numW - 4;
      if (dotEnd > dotStart + 8) {
        doc.save();
        doc.strokeColor('#CFC8BC').lineWidth(0.5).dash(1, { space: 2.6 });
        doc.moveTo(dotStart, y + 8.5).lineTo(dotEnd, y + 8.5).stroke();
        doc.restore();
      }
      doc.fillColor('#6E7781').font('Helvetica').fontSize(8.2)
        .text(numStr, pageW - MARGES_A5.right - numW, y + 0.8, { width: numW, align: 'right', lineBreak: false });
      y += rowH;
    }

    doc.page.margins.bottom = oldBottom;
    doc.page.margins.top = oldTop;
  }

  // ========================================================================
  // EN-TÊTES & BAS DE PAGE (margins temporairement à 0 -> zéro page blanche parasite)
  // ========================================================================
  const totalPagesBuf = doc.bufferedPageRange().count;
  const titreCourtEntete = titrePdf.length > 36 ? titrePdf.slice(0, 34).trim() + '…' : titrePdf;

  for (let i = 0; i < totalPagesBuf; i++) {
    if (i === 0 || i === 1) continue; // Couverture et faux-titre nus

    doc.switchToPage(i);
    const oldBottom = doc.page.margins.bottom;
    const oldTop = doc.page.margins.top;
    doc.page.margins.bottom = 0;
    doc.page.margins.top = 0;

    if (i >= tocStartPageIdx && i < firstContentPageIdx) {
      // Pied de page discret en chiffres romains sur le sommaire
      doc.save();
      doc.strokeColor('#DFD9CE').lineWidth(0.4)
        .moveTo(MARGES_A5.left, pageH - 42).lineTo(pageW - MARGES_A5.right, pageH - 42).stroke();
      doc.restore();
      const rom = enRomainMinuscule((i - tocStartPageIdx) + 1);
      doc.fillColor('#7A8088').font('Times-Italic').fontSize(8)
        .text(`— ${rom} —`, MARGES_A5.left, pageH - 34, { width: contentW, align: 'center', lineBreak: false });
    } else if (i >= firstContentPageIdx) {
      const m = metaPages[i] || { chapterTitle: '', isChapterStart: false, isClosing: false };
      const displayNum = (i - firstContentPageIdx) + 1;

      if (!m.isChapterStart && !m.isClosing) {
        const chapCourt = String(m.chapterTitle || '');
        const chapAffiche = chapCourt.length > 36 ? chapCourt.slice(0, 34).trim() + '…' : chapCourt;
        const estPaire = displayNum % 2 === 0;
        doc.fillColor('#7A8088').font('Helvetica').fontSize(7.2)
          .text(estPaire ? titreCourtEntete.toUpperCase() : chapAffiche, MARGES_A5.left, 23, {
            width: contentW,
            align: estPaire ? 'left' : 'right',
            lineBreak: false
          });
        doc.save();
        doc.strokeColor('#DFD9CE').lineWidth(0.45)
          .moveTo(MARGES_A5.left, 35).lineTo(pageW - MARGES_A5.right, 35).stroke();
        doc.restore();
      }

      if (!m.isClosing) {
        doc.save();
        doc.strokeColor('#DFD9CE').lineWidth(0.45)
          .moveTo(MARGES_A5.left, pageH - 42).lineTo(pageW - MARGES_A5.right, pageH - 42).stroke();
        doc.restore();
        doc.fillColor('#57606A').font('Times-Roman').fontSize(8.5)
          .text(`— ${displayNum} —`, MARGES_A5.left, pageH - 34, { width: contentW, align: 'center', lineBreak: false });
      }
    }

    doc.page.margins.bottom = oldBottom;
    doc.page.margins.top = oldTop;
  }

  doc.flushPages();
  doc.end();
  const pdfBuffer = await pdfPromise;
  const filename = nomFichierPdfLivre(livre);

  return {
    pdfBuffer,
    filename,
    pageCount: totalPagesBuf,
    nbChapters: chaps.length,
    nbWords: totalMots,
    hasCover,
    nbIllustrations
  };
}

module.exports = {
  BUCKET_LIVRE_DEFAUT,
  estBufferImagePdfCompatible,
  obtenirDimensionsImage,
  nettoyerTextePourPdf,
  decouperParagraphesChapitre,
  nomFichierPdfLivre,
  compterIllustrationsLivre,
  sauvegarderIllustrationLivre,
  chargerBufferIllustration,
  compilerPdfLivreNyx
};
