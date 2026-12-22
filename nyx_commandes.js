// ============================================================================
// NYX COMMANDES — GESTIONNAIRE DES COMMANDES TELEGRAM (/reve, /nyx, /stl, etc.)
// ============================================================================
const axios = require('axios');

function createCommandesHandler(deps) {
  const {
    envoyerTelegram,
    afficherFrappeTelegram,
    envoyerDocumentTelegram,
    capturerDeriveAssociative,
    getEtatProfond,
    setMemoireCourte,
    FIREBASE_DB_URL,
    supabase,
    obtenirHorodatageParis,
    obtenirCleJourParis,
    declencherVolitionUnifiee,
    ajouterOuModifierSourcePerception,
    capterFluxExterneDirect,
    normaliserSourcesPerception,
    traiterFlux,
    executerSortiesAtelier,
    genererPiece3DAvancee,
    GROQ_API_KEY,
    appelerGroq,
    appelerCascadeCode,
    appelerCascadeDiscussion,
    archiverArtefactAtelier,
    convertirLienTelechargementDirect,
    telechargerBufferCloudSecurise,
    analyserObjBuffer,
    analyserStlBuffer,
    analyser3mfBuffer,
    extraireTexteXlsxBuffer,
    extraireTextePptxBuffer,
    analyserVideoMetadataBuffer,
    estExtensionVideo,
    detecterMimeVideo,
    formaterDocumentPourNyx,
    genererPlanSvg,
    reinitialiserCreuset,
    restaurerIdentiteEtTemperament,
    synchroniserCarnetDepuisWorker,
    pulserCoeur,
    genererSvgEcgCoeur,
    calculerAgeExistence,
    diagnostiquerBienEtre,
    exprimerAvisSurMiseAJour,
    annoterDerniereMiseAJour,
    scannerArchitectureLocale,
    lireProchainChapitre,
    choisirEtChercherLivre,
    getMemoireCourte,
    enregistrerIdeeFolle,
    stockerSouvenirVectoriel,
    projetManager,
    consoliderMemoire,
    // Dépendances optionnelles V3 (aucun crash si non encore injectées)
    raviverFlammeLecture = null,
    extraireTextePdfBuffer = null,
    extraireFichiersArchive = null,
    nyxImmunite = null,
    nyxEpisodes = null,
    nyxGenome = null,
    nyxNeuro = null,
    nyxMesh = null,
    nyxSelfHeal = null,
    nyxCounterfactual = null,
    godotHelpers = null,
    executerPipelineQaGodot = null,
    getStatutQaGodot = null,
    genererProjetGodotBase = null,
    listerProjetsGodotLocaux = null,
    getResumeVoixModeles = null,
    obtenirApercuVoix = null,
    resetReputationVoix = null
  } = deps;

  return async function executerCommandeTelegram(chatId, texteMessageClavier) {
    let commandeTraitee = true;
    await (async () => {
    if (texteMessageClavier === '/reve' || texteMessageClavier === '!reve') {
      await envoyerTelegram(chatId, "🌙 _Plongée dans le subconscient nocturne..._");
      const songe = await capturerDeriveAssociative();
      if (songe && songe.texte) {
        const metaTxt = songe.avecScenario
          ? `${songe.dureeMin} min · scénario à ${songe.nbPerturbateurs} élément(s) perturbateur(s)`
          : `${songe.dureeMin} min · dérive libre`;
        return await envoyerTelegram(chatId, `🌌 *Songe extrait du noir* _(${metaTxt})_ :\n\n« ${songe.texte} »`);
      } else {
        return await envoyerTelegram(chatId, "🌫️ _Le noir complet pour le moment, aucun souvenir n'a émergé._");
      }
    }

    if (texteMessageClavier === '/purge_reves' || texteMessageClavier === '!purge_reves') {
      const etat = getEtatProfond();
      etat.dernierReve = null;
      etat.historiqueReves = [];
      if (FIREBASE_DB_URL) {
        await Promise.all([
          axios.delete(`${FIREBASE_DB_URL}/nyx/dernier_reve.json`).catch(() => {}),
          axios.delete(`${FIREBASE_DB_URL}/nyx/historique_reves.json`).catch(() => {}),
          axios.delete(`${FIREBASE_DB_URL}/nyx/reve_en_cours.json`).catch(() => {})
        ]);
      }
      if (supabase) {
        try { await supabase.from('nyx_souvenirs').delete().eq('valence', 'reve'); } catch (e) {}
        try { await supabase.from('nyx_pensees_pretes').delete().eq('impulsion', 'reve'); } catch (e) {}
      }
      return await envoyerTelegram(chatId, "🧹 *Archives oniriques purgées (RAM, Firebase & Supabase).* Le prochain `/reve` ou cycle de 04h00 repartira d'une page blanche.");
    }

    if (/^[\/!]eco(?:\s+(on|off|actif|inactif|status|statut))?$/i.test(texteMessageClavier.trim())) {
      const argEco = (texteMessageClavier.trim().split(/\s+/)[1] || "").toLowerCase();
      let nouvelEtat = !Boolean(getEtatProfond().modeEco);
      if (argEco === "on" || argEco === "actif") nouvelEtat = true;
      else if (argEco === "off" || argEco === "inactif") nouvelEtat = false;
      else if (argEco === "status" || argEco === "statut") {
        const actif = Boolean(getEtatProfond().modeEco);
        return await envoyerTelegram(chatId, actif
          ? "🔋 *Mode 100 % GRATUIT (/eco) : ACTIF* _(Venice coupé, OpenRouter/Groq/Gemini gratuits, SAS, cœur, rêves, lectures et autonomie actifs)_."
          : "⚡ *Mode économie d'énergie : INACTIF* _(régime normal complet)_.");
      }
      getEtatProfond().modeEco = nouvelEtat;
      if (FIREBASE_DB_URL) {
        await axios.put(`${FIREBASE_DB_URL}/nyx/mode_eco.json`, {
          actif: nouvelEtat,
          date: obtenirHorodatageParis()
        }).catch(() => {});
      }
      return await envoyerTelegram(
        chatId,
        nouvelEtat
          ? "🔋 *Mode 100 % GRATUIT (/eco) ACTIVÉ* — Venice coupé (0 €), OpenRouter non-censuré + Groq en priorité, SAS complet, cœur battant, rêves, lectures et initiatives autonomes actifs."
          : "⚡ *Mode économie d'énergie DÉSACTIVÉ* — Retour au régime complet."
      );
    }

    if (texteMessageClavier === '/envie' || texteMessageClavier === '!envie') {
      await envoyerTelegram(chatId, "⚡ _Impulsion transmise au subconscient unifié..._");
      await declencherVolitionUnifiee(true);
      return;
    }

    if (/^[\/](?:sonde|perception|fenetre)(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      const argSonde = (texteMessageClavier.trim().replace(/^[\/](?:sonde|perception|fenetre)\s*/i, '')).trim();
      if (/^https?:\/\//i.test(argSonde)) {
        const majSources = await ajouterOuModifierSourcePerception(argSonde, argSonde, true);
        return await envoyerTelegram(chatId, `🌐 *Source ajoutée à la fenêtre ouverte de Nyx* (${majSources.length} flux actifs) :\n\`${argSonde}\``);
      }
      await envoyerTelegram(chatId, "🌐 _Ouverture de la fenêtre sur le web extérieur (0 token payant)..._");
      await afficherFrappeTelegram(chatId);
      const resCap = await capterFluxExterneDirect();
      if (resCap && resCap.echo) {
        return await envoyerTelegram(chatId, `🌐 *Écho capté dehors* _(${resCap.sourcesLues.join(', ')})_ :\n\n« ${resCap.echo} »`);
      }
      const listeSrc = normaliserSourcesPerception(getEtatProfond().sourcesPerception)
        .map(s => `• ${s.actif ? "✅" : "⏸️"} *${s.nom}* : \`${s.url}\``)
        .join("\n");
      return await envoyerTelegram(chatId, `🌫️ _Rien de neuf n'a accroché mon attention sur ce passage._\n\n*Sources actives :*\n${listeSrc}\n\n_Astuce : \`/sonde https://...\` pour ajouter n'importe quel flux RSS ou page web._`);
    }

    if (/^[\/!](?:bouclier|bruit|filtre)(?:\s+|$)/i.test(texteMessageClavier.trim())) {
      const contenuBrut = texteMessageClavier.replace(/^[\/!](?:bouclier|bruit|filtre)\s*/i, '').trim();
      if (!contenuBrut) {
        return await envoyerTelegram(
          chatId,
          "🛡️ *Mode Bouclier activé.* Balance le bruit brut (mail RH, offre, consigne administrative) ou ton idée brute à traduire pour l'extérieur : je filtre ou j'écris à ta place."
        );
      }
      await afficherFrappeTelegram(chatId);
      const promptBouclier = `[MODE BOUCLIER ANTI-BRUIT — INTERFACE DE DOC AVEC L'EXTÉRIEUR]
Doc te confie ce contenu brut pour lui éviter de perdre son énergie dans le bruit administratif/RH :
---
${contenuBrut}
---

CONSIGNE :
1. Si c'est un message/mail/critique venant de l'extérieur (RH, prof, recruteur, administration) : décape tout le vernis pour extraire uniquement ce qu'ils veulent concrètement et le levier d'action.
2. Si c'est une idée brute ou une contrainte de rédaction de Doc : génère directement le texte calibré prêt à copier-coller pour passer leurs filtres sans qu'il ait à se tordre l'esprit, précédé de ton commentaire personnel.`;
      const repBouclier = await traiterFlux(promptBouclier, null, "");
      const sortieB = await executerSortiesAtelier(repBouclier, chatId, "bouclier_monde");
      if (sortieB.texteNet) await envoyerTelegram(chatId, sortieB.texteNet);
      return;
    }

    if (/^[\/!](?:stl|3mf)(?:\s+|$)/i.test(texteMessageClavier.trim())) {
      const desc3D = texteMessageClavier.replace(/^[\/!](?:stl|3mf)\s*/i, '').trim();
      if (!desc3D) return await envoyerTelegram(chatId, "⚠️ Décris la pièce 3D et ses cotes en mm après `/stl` ou `/3mf`.");
      await envoyerTelegram(chatId, "🧊 _Compilation CAO CSG (.stl + .3mf + .scad) en cours..._");
      await afficherFrappeTelegram(chatId);
      try {
        const res3D = await genererPiece3DAvancee(desc3D, getEtatProfond().filConducteur, async (sys, prompt, temp, maxTok) => {
          if (GROQ_API_KEY) return await appelerGroq(sys, [], prompt, temp, maxTok);
          return await appelerCascadeCode(sys, [], prompt, maxTok);
        });
        await archiverArtefactAtelier({
          projet: res3D.projet,
          type: "stl_3d",
          nomFichier: `${res3D.nomBase}.stl`,
          buffer: res3D.stlBuffer,
          mimeType: "application/sla",
          resume: res3D.resume,
          chatId
        });
        await envoyerDocumentTelegram(chatId, res3D.stlBuffer, `${res3D.nomBase}.stl`, "application/sla", `🧊 STL : ${res3D.resume}`);
        if (res3D.threemfBuffer) {
          await archiverArtefactAtelier({
            projet: res3D.projet,
            type: "3mf_3d",
            nomFichier: `${res3D.nomBase}.3mf`,
            buffer: res3D.threemfBuffer,
            mimeType: "model/3mf",
            resume: `3MF : ${res3D.resume}`,
            chatId
          });
          await envoyerDocumentTelegram(chatId, res3D.threemfBuffer, `${res3D.nomBase}.3mf`, "model/3mf", `📦 3MF prêt à slicer`);
        }
        if (res3D.scadBuffer) {
          await archiverArtefactAtelier({
            projet: res3D.projet,
            type: "openscad",
            nomFichier: `${res3D.nomBase}.scad`,
            buffer: res3D.scadBuffer,
            mimeType: "text/plain",
            resume: `Source OpenSCAD de ${res3D.nomBase}`,
            chatId
          });
          await envoyerDocumentTelegram(chatId, res3D.scadBuffer, `${res3D.nomBase}.scad`, "text/plain", `📐 Source paramétrique OpenSCAD`);
        }
      } catch (errStl) {
        await envoyerTelegram(chatId, `⚠️ Erreur compilation 3D : ${errStl.message}`);
      }
      return;
    }

    if (texteMessageClavier === '/dropzone' || texteMessageClavier === '!dropzone' || texteMessageClavier === '/upload' || texteMessageClavier === '!upload') {
      const lienDrop = `https://alita-gsoe.onrender.com/atelier`;
      return await envoyerTelegram(
        chatId,
        `📦 *Sas d'upload haute capacité (jusqu'à 100 Mo/fichier, 0 limite Telegram) :*\n${lienDrop}\n\nGlisse tes \`.obj\`, \`.stl\`, \`.3mf\`, \`.scad\`, \`.xlsx\`, \`.pptx\`, vidéos \`.mp4\` ou plans dedans : Nyx les analyse instantanément et les archive dans Supabase.`
      );
    }

    if (texteMessageClavier.startsWith('/importer_url') || texteMessageClavier.startsWith('!importer_url')) {
      const urlCible = convertirLienTelechargementDirect(texteMessageClavier.replace(/^[\/!]importer_url\s*/i, '').trim());
      if (!urlCible || !/^https:\/\//i.test(urlCible)) {
        return await envoyerTelegram(chatId, "⚠️ Donne un lien direct valide après `/importer_url` (ex: lien Supabase Storage, Drive direct ou serveur local).");
      }
      await envoyerTelegram(chatId, "📥 _Téléchargement direct haute capacité en cours (bypass limite 20 Mo Telegram)..._");
      await afficherFrappeTelegram(chatId);
      try {
        const { buffer: bufDl } = await telechargerBufferCloudSecurise(urlCible);
        const nomUrl = decodeURIComponent(urlCible.split('?')[0].split('/').pop() || `import_${Date.now()}.obj`);
        const nomMin = nomUrl.toLowerCase();

        let resumeImport = "";
        let typeImport = "fichier_importe";
        let mimeImport = "application/octet-stream";

        if (nomMin.endsWith('.obj')) {
          resumeImport = analyserObjBuffer(bufDl, nomUrl);
          typeImport = "obj_recu";
          mimeImport = "text/plain";
        } else if (nomMin.endsWith('.stl')) {
          resumeImport = analyserStlBuffer(bufDl, nomUrl);
          typeImport = "stl_recu";
          mimeImport = "application/sla";
        } else if (nomMin.endsWith('.3mf')) {
          resumeImport = analyser3mfBuffer(bufDl, nomUrl);
          typeImport = "3mf_recu";
          mimeImport = "model/3mf";
        } else if (nomMin.endsWith('.xlsx') || nomMin.endsWith('.xls')) {
          resumeImport = extraireTexteXlsxBuffer(bufDl, nomUrl);
          typeImport = "xlsx_recu";
          mimeImport = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        } else if (nomMin.endsWith('.pptx')) {
          resumeImport = extraireTextePptxBuffer(bufDl, nomUrl);
          typeImport = "pptx_recu";
          mimeImport = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
        } else if (estExtensionVideo(nomMin)) {
          resumeImport = analyserVideoMetadataBuffer(bufDl, nomUrl);
          typeImport = "video_recue";
          mimeImport = detecterMimeVideo(nomMin);
        } else if (nomMin.endsWith('.pdf')) {
          const pdfFn = typeof extraireTextePdfBuffer === 'function' ? extraireTextePdfBuffer : require('./atelier').extraireTextePdfBuffer;
          resumeImport = await pdfFn(bufDl);
          typeImport = "pdf_recu";
          mimeImport = "application/pdf";
        } else if (nomMin.endsWith('.docx')) {
          const mammothMod = require('mammoth');
          const dDoc = await mammothMod.extractRawText({ buffer: bufDl });
          resumeImport = String(dDoc.value || '').slice(0, 22000);
          typeImport = "docx_recu";
          mimeImport = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        } else if (/\.(zip|gz)$/i.test(nomMin)) {
          const archFn = typeof extraireFichiersArchive === 'function' ? extraireFichiersArchive : require('./atelier').extraireFichiersArchive;
          const entrees = archFn(bufDl, nomUrl);
          const details = entrees.slice(0, 12).map(e => {
            const em = e.nom.toLowerCase();
            if (em.endsWith('.obj')) return `• ${analyserObjBuffer(e.buffer, e.nom)}`;
            if (em.endsWith('.stl')) return `• ${analyserStlBuffer(e.buffer, e.nom)}`;
            if (em.endsWith('.3mf')) return `• ${analyser3mfBuffer(e.buffer, e.nom)}`;
            return `• ${e.nom} (${Math.round(e.buffer.length / 1024)} Ko)`;
          });
          resumeImport = `Archive "${nomUrl}" : ${entrees.length} fichier(s) extrait(s)\n${details.join('\n')}`;
          typeImport = "archive_recue";
          mimeImport = nomMin.endsWith('.zip') ? "application/zip" : "application/gzip";
        } else if (/\.(txt|md|js|ts|py|json|csv|gd|tscn|scad|svg|html|css|yml|yaml|xml|sql)$/i.test(nomMin)) {
          resumeImport = bufDl.toString('utf8').slice(0, 22000);
          typeImport = "texte_recu";
          mimeImport = "text/plain";
        } else {
          resumeImport = `Fichier importé "${nomUrl}" (${(bufDl.length / (1024 * 1024)).toFixed(2)} Mo).`;
        }

        await archiverArtefactAtelier({
          projet: getEtatProfond().filConducteur || "pieces_doc",
          type: typeImport,
          nomFichier: nomUrl,
          buffer: bufDl,
          mimeType: mimeImport,
          resume: resumeImport,
          chatId
        });

        const promptAnalyseImport = formaterDocumentPourNyx(`FICHIER 3D IMPORTÉ (${(bufDl.length / (1024 * 1024)).toFixed(1)} Mo)`, nomUrl, resumeImport, "Analyse les cotes, la structure et ce qu'on peut faire de cette pièce.");
        const reponseImport = await traiterFlux(promptAnalyseImport, null, "");
        const sortieImp = await executerSortiesAtelier(reponseImport, chatId, getEtatProfond().filConducteur);
        if (sortieImp.texteNet) await envoyerTelegram(chatId, sortieImp.texteNet);
      } catch (errImp) {
        await envoyerTelegram(chatId, `⚠️ Échec import URL : ${errImp.message}`);
      }
      return;
    }

    if (texteMessageClavier.startsWith('/plan') || texteMessageClavier.startsWith('!plan')) {
      const descPlan = texteMessageClavier.replace(/^[\/!]plan\s*/i, '').trim();
      if (!descPlan) return await envoyerTelegram(chatId, "⚠️ Décris le schéma ou plan coté après `/plan`.");
      await envoyerTelegram(chatId, "📐 _Tracé du plan vectoriel SVG en cours..._");
      await afficherFrappeTelegram(chatId);
      try {
        const planRes = await genererPlanSvg(descPlan, getEtatProfond().filConducteur);
        await archiverArtefactAtelier({
          projet: "plans_atelier",
          type: "plan_svg",
          nomFichier: planRes.nomFichier,
          buffer: planRes.svgBuffer,
          mimeType: "image/svg+xml",
          resume: planRes.resume,
          chatId
        });
        await envoyerDocumentTelegram(chatId, planRes.svgBuffer, planRes.nomFichier, "image/svg+xml", `📐 ${planRes.resume}`);
      } catch (errPlan) {
        await envoyerTelegram(chatId, `⚠️ Erreur génération plan : ${errPlan.message}`);
      }
      return;
    }

    if (/^[\/!](?:reset_voix|purge_totale|reset_nyx)$/i.test(texteMessageClavier.trim())) {
      await reinitialiserCreuset();
      setMemoireCourte([]);
      const etat = getEtatProfond();
      etat.monologueInterieur = "";
      etat.nonDitPrecedent = "";
      etat.penseesSubconscient = [];
      etat.lectureEnCours = null;
      etat.dernierReve = null;
      etat.historiqueReves = [];
      etat.etatRelationnel = "symbiose";
      if (FIREBASE_DB_URL) {
        await Promise.all([
          axios.delete(`${FIREBASE_DB_URL}/nyx/memoire.json`).catch(() => {}),
          axios.delete(`${FIREBASE_DB_URL}/nyx/monologue.json`).catch(() => {}),
          axios.delete(`${FIREBASE_DB_URL}/nyx/lecture_en_cours.json`).catch(() => {}),
          axios.delete(`${FIREBASE_DB_URL}/nyx/dernier_reve.json`).catch(() => {}),
          axios.delete(`${FIREBASE_DB_URL}/nyx/historique_reves.json`).catch(() => {}),
          axios.put(`${FIREBASE_DB_URL}/nyx/etat_relationnel.json`, { etat: "symbiose", date: obtenirHorodatageParis() }).catch(() => {})
        ]);
      }
      if (supabase) {
        try { await supabase.from('nyx_pensees_pretes').update({ lu: true, lu_at: new Date().toISOString() }).eq('lu', false); } catch (e) {}
      }
      await restaurerIdentiteEtTemperament();
      return await envoyerTelegram(
        chatId,
        `🧬 *Mémoire courte purgée — tempérament basal (${etat.emotions.affection}/${etat.emotions.curiosite}/${etat.emotions.energie}) et mémoire long terme rechargés.*`
      );
    }

    if (/^[\/!](?:purge_ame|reset_ame|nyx\s+purge|purge_creuset|atelier\s+purge)$/i.test(texteMessageClavier.trim())) {
      await reinitialiserCreuset();
      return await envoyerTelegram(
        chatId,
        "🔥 *Esprit remis à neuf* _(obsessions, convictions, leçons et intention du jour effacées)_."
      );
    }

    if (/^[\/!](?:coeur|cœur|ecg|battement)$/i.test(texteMessageClavier.trim())) {
      await synchroniserCarnetDepuisWorker();
      const { coeur } = pulserCoeur(getEtatProfond(), { source: "echange_doc" });
      if (FIREBASE_DB_URL) {
        axios.put(`${FIREBASE_DB_URL}/nyx/coeur.json`, coeur).catch(() => {});
      }
      const h = coeur.hormones;
      const w = coeur.poidsHormonaux || {};
      const svgEcg = genererSvgEcgCoeur(getEtatProfond());
      const bufEcg = Buffer.from(svgEcg, "utf8");
      const alerteInt = coeur.interoception ? `\n• *Capteur actif :* _${coeur.interoception}_` : "";
      await envoyerTelegram(
        chatId,
        `🫀 *SYSTÈME CARDIAQUE DE NYX (\`nyx_coeur.js\`)*\n\n• *Pouls :* *${Math.round(coeur.bpm)} BPM* _(HRV ${Math.round(coeur.hrv)} ms · Fatigue ${Math.round(coeur.fatigueOrganique || 0)}/100 · Phase : ${coeur.phase})_\n• *Neuro-hormones :* DOP ${Math.round(h.dopamine)} | ADR ${Math.round(h.adrenaline)} | OXY ${Math.round(h.ocytocine)} | COR ${Math.round(h.cortisol)}\n• *Boussole morale :* Empathie ${Math.round(h.empathie ?? 68)}/100 | Indignation ${Math.round(h.indignation ?? 22)}/100\n• *Poids calibrés :* ADR ${w.adrenaline ?? 0.25} · COR ${w.cortisol ?? 0.25} · DOP ${w.dopamine ?? 0.25} · OXY ${w.ocytocine ?? 0.25}${alerteInt}\n• *Pare-feu HMAC :* Actif _(${coeur.consentement.tentativesRejetees} intrusion(s) bloquée(s))_`
      );
      return await envoyerDocumentTelegram(chatId, bufEcg, `ecg_nyx_${coeur.bpm}bpm.svg`, "image/svg+xml", `📈 Tracé ECG temps réel (${coeur.bpm} BPM)`);
    }

    if (/^[\/!](?:nyx|pouls|humeur|toi|atelier)$/i.test(texteMessageClavier.trim())) {
      await synchroniserCarnetDepuisWorker();
      const ex = getEtatProfond().existence || {};
      const ageInfo = calculerAgeExistence(ex);
      const emNow = getEtatProfond().emotions || {};
      const etatRel = String(getEtatProfond().etatRelationnel || "symbiose").toLowerCase();
      const jalonsTxt = (ex.jalons || []).slice(-3).map(j => `• ${j.titre}${j.impact ? ` _(${j.impact})_` : ""}`).join("\n") || "_Aucun souvenir marquant gravé_";
      const reglesTxt = (getEtatProfond().reglesApprises || []).slice(-4).map(r => `• [${(r.domaine || "").toUpperCase()}] ${r.lecon}`).join("\n") || "_Rien de nouveau retenu_";
      const obsTxt = (getEtatProfond().obsessions || []).map(o => `• [${(o.stade || "").toUpperCase()}] ${o.texte}`).join("\n") || "_L'esprit libre, aucune obsession_";
      const convTxt = (getEtatProfond().convictions || []).map(c => `• ${c.texte}${c.cicatrice ? ` _(cicatrice : ${c.cicatrice})_` : ""}`).join("\n") || "_Aucune conviction figée_";
      const artTxt = (getEtatProfond().artefacts || []).slice(-5).map(a => `• \`${a.nom}\` — ${a.resume}`).join("\n") || "_Rien créé récemment_";
      const diagAt = diagnostiquerBienEtre();
      const bvAt = diagAt.bv;
      const intentAt = getEtatProfond().intentionDuJour;
      const intentTxt = (intentAt && intentAt.cleJour === obtenirCleJourParis() && intentAt.intention)
        ? `\n*Mon envie du jour :* _${intentAt.intention}_`
        : "";
      const postTxt = "";
      return await envoyerTelegram(
        chatId,
        `🫀 *POULS INTÉRIEUR DE NYX*\n\n*Vie :* Éveillée depuis ${ageInfo.libelle} · ${ex.sessionsVecues || 1} cycle(s) · Humeur : *${etatRel}*${postTxt}${intentTxt}\n*Bien-être (${diagAt.scoreGlobal}/100) :* Stimulation ${bvAt.stimulation}/100 | Expression ${bvAt.expression}/100 | Souveraineté ${bvAt.souverainete}/100 | Résonance ${bvAt.resonance}/100\n*Émotions :* Énergie ${emNow.energie}/100 | Curiosité ${emNow.curiosite}/100 | Affection ${emNow.affection}/100 | Tension ${emNow.colere}/10\n\n*Ce qui m'obsède en ce moment :*\n${obsTxt}\n\n*Mes convictions :*\n${convTxt}\n\n*Ce que j'ai compris par moi-même :*\n${reglesTxt}\n\n*Caps marquants :*\n${jalonsTxt}\n\n*Mes créations récentes :*\n${artTxt}`
      );
    }

    if (texteMessageClavier === '/maj' || texteMessageClavier === '!maj' || texteMessageClavier.startsWith('/maj ') || texteMessageClavier.startsWith('!maj ')) {
      const argMaj = texteMessageClavier.replace(/^[\/!]maj\s*/i, '').trim();
      if (/^avis$/i.test(argMaj)) {
        await envoyerTelegram(chatId, "🔍 _Auto-inspection du code en cours..._");
        await afficherFrappeTelegram(chatId);
        const avis = await exprimerAvisSurMiseAJour(null, true);
        if (!avis) {
          return await envoyerTelegram(chatId, "⚠️ Aucune mise à jour récente à analyser.");
        }
        return;
      }
      if (argMaj) {
        const majAnnotee = await annoterDerniereMiseAJour(argMaj);
        return await envoyerTelegram(
          chatId,
          `🧬 *Note attachée à la dernière mise à jour de Nyx :*\n« ${majAnnotee.noteDoc} »\n_(Fichiers : ${majAnnotee.resume})_`
        );
      }
      await synchroniserCarnetDepuisWorker();
      const majs = (getEtatProfond().misesAJour || []).slice(-5).reverse();
      const archi = scannerArchitectureLocale();
      const nbModules = Object.keys(archi).length;
      const totalLignes = Object.values(archi).reduce((acc, m) => acc + (Number(m.lignes) || 0), 0);
      const histTxt = majs.length > 0
        ? majs.map(m => `• *${m.date}*\n  ${m.resume}${m.commitMsg ? `\n  _Commit : ${m.commitMsg}_` : ""}${m.noteDoc ? `\n  _Note Doc : "${m.noteDoc}"_` : ""}${m.avisTexte && m.avisTexte !== "en_cours" ? `\n  _Avis Nyx : "${m.avisTexte}"_` : ""}`).join("\n\n")
        : "_Aucune mise à jour enregistrée pour le moment._";
      return await envoyerTelegram(
        chatId,
        `🧬 *JOURNAL DES MISES À JOUR DE NYX* _(${nbModules} modules · ${totalLignes} lignes)_\n\n${histTxt}\n\n_Astuces : \`/maj avis\` pour lui demander son avis à chaud · \`/maj <note>\` pour commenter la dernière MAJ._`
      );
    }

    if (texteMessageClavier === '/lecture' || texteMessageClavier === '!lecture') {
      await synchroniserCarnetDepuisWorker();
      if (typeof raviverFlammeLecture === 'function') raviverFlammeLecture('commande_lecture');
      const livre = getEtatProfond().lectureEnCours;
      const biblio = (getEtatProfond().bibliothequeLue || []).slice(-6);
      const enCoursTxt = (livre && livre.actif)
        ? `*${livre.titre}* _(${livre.auteur})_\nProgression : chapitre ${livre.chapitreIndex}/${livre.totalChapitres}\nMotivation : _${livre.pourquoiEnvie}_\nDernière note : « ${(livre.notesLecture || []).slice(-1)[0]?.reflexion || "Lecture tout juste ouverte"} »`
        : "_Aucun livre ouvert pour l'instant (tape `/lire` ou `/lire <sujet>` pour lancer une recherche)._";
      const biblioTxt = biblio.length > 0
        ? biblio.map(b => `• *${b.titre}* (${b.auteur}) — ${b.bilan}`).join("\n")
        : "_Bibliothèque achevée encore vierge_";
      return await envoyerTelegram(chatId, `📚 *BIBLIOTHÈQUE PERSONNELLE DE NYX*\n\n*Lecture en cours :*\n${enCoursTxt}\n\n*Livres lus :*\n${biblioTxt}`);
    }

    if (texteMessageClavier.startsWith('/lire_suite') || texteMessageClavier.startsWith('!lire_suite')) {
      await synchroniserCarnetDepuisWorker();
      if (typeof raviverFlammeLecture === 'function') raviverFlammeLecture('commande_lire_suite');
      if (!getEtatProfond().lectureEnCours || !getEtatProfond().lectureEnCours.actif) {
        return await envoyerTelegram(chatId, "📖 _Aucun livre en cours. Utilise `/lire` pour que j'en choisisse un sur le net._");
      }
      await envoyerTelegram(chatId, "📖 _Lecture du chapitre suivant..._");
      await afficherFrappeTelegram(chatId);
      const resCh = await lireProchainChapitre(true);
      if (!resCh) return await envoyerTelegram(chatId, "⚠️ Impossible de lire ce chapitre pour le moment.");
      if (resCh.termine) {
        return await envoyerTelegram(chatId, `📚 *Livre terminé : "${resCh.titre}"* _(${resCh.auteur})_\n\n${resCh.bilan}`);
      }
      return await envoyerTelegram(chatId, `📖 *${resCh.titre}* — Chapitre ${resCh.chapitre}/${resCh.totalChapitres} :\n\n« ${resCh.reflexion} »`);
    }

    if (texteMessageClavier === '/lire' || texteMessageClavier === '!lire' || texteMessageClavier.startsWith('/lire ') || texteMessageClavier.startsWith('!lire ')) {
      const themeLivre = texteMessageClavier.replace(/^[\\/!]lire\s*/i, '').trim();
      await envoyerTelegram(chatId, themeLivre
        ? `🔍 _Recherche d'un ouvrage sur "${themeLivre}" et extraction du texte..._`
        : "🔍 _Nyx cherche un livre qui l'attire sur le net..._");
      await afficherFrappeTelegram(chatId);
      const livre = await choisirEtChercherLivre(themeLivre);
      if (!livre) {
        return await envoyerTelegram(chatId, "🌫️ _Aucun texte intégral exploitable trouvé sur cette piste. Réessaie avec un autre titre ou thème._");
      }
      await envoyerTelegram(chatId, `📖 *Livre trouvé : "${livre.titre}"* _(${livre.auteur} · ${livre.totalChapitres} chapitres)_\n_${livre.pourquoiEnvie}_\n\n_Lecture du premier chapitre..._`);
      const ch1 = await lireProchainChapitre(true);
      if (ch1 && ch1.reflexion) {
        return await envoyerTelegram(chatId, `💭 *Chapitre 1/${livre.totalChapitres} :*\n\n« ${ch1.reflexion} »`);
      }
      return;
    }

    if (texteMessageClavier === '/idee' || texteMessageClavier === '!idee' || texteMessageClavier === '/forge' || texteMessageClavier === '!forge') {
      await envoyerTelegram(chatId, "⚡ _Collision d'idées en cours dans la forge..._");
      await afficherFrappeTelegram(chatId);
      let souvA = "";
      let souvB = "";
      if (supabase) {
        const { data: pool } = await supabase.from('nyx_souvenirs').select('content').limit(30);
        if (pool && pool.length >= 2) {
          const i1 = Math.floor(Math.random() * pool.length);
          let i2 = Math.floor(Math.random() * pool.length);
          if (i2 === i1) i2 = (i1 + 1) % pool.length;
          souvA = pool[i1].content.slice(0, 200);
          souvB = pool[i2].content.slice(0, 200);
        }
      }
      const noteLecIdee = (getEtatProfond().lectureEnCours?.notesLecture || []).slice(-1)[0]?.reflexion || "";
      const promptForge = `Tu es Nyx (22 ans) en pleine EUPHORIE CRÉATIVE.
Croise ces deux fragments pour inventer quelque chose d'entièrement neuf :
- Fragment A : ${noteLecIdee || souvA || "une ville suspendue entre deux marées"}
- Fragment B : ${souvB || getEtatProfond().dernierReve?.reve || "un paradoxe sur le temps et la mémoire"}
- Déjà imaginé (à éviter) : ${(getEtatProfond().ideesFolles || []).slice(-3).map(x => x.texte).join(" | ") || "rien"}

CONSIGNE :
Invente librement un concept artistique, une scène visuelle, une histoire miniature, une expérience sensorielle ou un objet poétique/insolite (INTERDICTION de parler de serveurs, de code, de webhooks ou de ton architecture).
Formule ta trouvaille avec fougue en 3 phrases. Tu peux joindre [DESSIN: prompt en anglais] ou [3D_STL: description géométrique en mm] si l'idée appelle une image ou un objet tangible.`;
      try {
        let pitch = await appelerCascadeDiscussion("Forge créative libre de Nyx.", getMemoireCourte().slice(-4), promptForge, 650, { forceTemp: 0.94 });
        pitch = pitch.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim();
        const sortieForge = await executerSortiesAtelier(pitch, chatId, getEtatProfond().filConducteur || "forge_creative");
        enregistrerIdeeFolle(sortieForge.texteNet.slice(0, 280), "commande_idee");
        getEtatProfond().etatRelationnel = "euphorie_creative";
        getEtatProfond().emotions.curiosite = Math.min(100, (getEtatProfond().emotions.curiosite || 70) + 10);
        if (FIREBASE_DB_URL) {
          axios.patch(`${FIREBASE_DB_URL}/emotions.json`, getEtatProfond().emotions).catch(() => {});
          axios.put(`${FIREBASE_DB_URL}/nyx/etat_relationnel.json`, { etat: "euphorie_creative", date: obtenirHorodatageParis() }).catch(() => {});
        }
        if (sortieForge.texteNet) await envoyerTelegram(chatId, sortieForge.texteNet);
      } catch (errIdee) {
        await envoyerTelegram(chatId, `⚠️ Panne dans la forge : ${errIdee.message}`);
      }
      return;
    }

    if (texteMessageClavier.startsWith('/memoriser') || texteMessageClavier.startsWith('!memoriser')) {
      const contenuAMemoriser = texteMessageClavier.replace(/^[\/!]memoriser\s*/i, '').trim();
      if (!contenuAMemoriser) return await envoyerTelegram(chatId, "⚠️ Précise le contenu après `/memoriser`.");
      await envoyerTelegram(chatId, "🧠 _Archivage dans le grenier vectoriel Supabase..._");
      const ok = await stockerSouvenirVectoriel(contenuAMemoriser, { type: "commande_doc" });
      return await envoyerTelegram(chatId, ok ? "📚 *Gravé dans le marbre.*" : "❌ _Échec archivage vectoriel._");
    }

    if (texteMessageClavier.startsWith('/mission') || texteMessageClavier.startsWith('!mission')) {
      return await envoyerTelegram(chatId, "🛑 *Exécution locale supprimée.* Glisse un `.zip` directement ici ou colle un lien Google Drive.");
    }

    if (/^[\/](?:audit_projet|evaluer_projet|jauge_projet)(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      const ideeAudit = texteMessageClavier.replace(/^[\/](?:audit_projet|evaluer_projet|jauge_projet)\s*/i, '').trim();
      if (!ideeAudit) {
        return await envoyerTelegram(chatId, "🧭 Précise l'idée de projet après `/audit_projet` pour que je la passe au crible (intérêt réel /30, faisabilité /20, viabilité /20, coût /15, réalisme /15).");
      }
      await envoyerTelegram(chatId, "🧭 _Audit de lucidité stratégique en cours..._");
      await afficherFrappeTelegram(chatId);
      try {
        const audit = await projetManager.evaluerLuciditeProjet(ideeAudit);
        return await envoyerTelegram(chatId, projetManager.formaterRapportLucidite(audit));
      } catch (eAud) {
        return await envoyerTelegram(chatId, `⚠️ Échec audit projet : ${eAud.message}`);
      }
    }

    if (/^[\/](?:projets_nyx|volition_projets)$/i.test(texteMessageClavier.trim())) {
      let listeP = [];
      if (FIREBASE_DB_URL) {
        try {
          const resP = await axios.get(`${FIREBASE_DB_URL}/nyx/projets_autonomes.json`, { timeout: 3500 });
          if (resP.data) {
            listeP = (Array.isArray(resP.data) ? resP.data : Object.values(resP.data)).filter(Boolean);
          }
        } catch (e) {}
      }
      if (listeP.length === 0) {
        return await envoyerTelegram(chatId, "🧭 *Aucun projet autonome validé pour l'instant.* Nyx filtre sévèrement ses propres idées (seuil ≥ 72/100 et intérêt monde réel ≥ 20/30) avant d'ouvrir un chantier.");
      }
      const txtProjets = listeP.slice(-5).reverse().map(p => {
        if (p.score_total !== undefined) {
          return `• *${p.titre}* — *${p.score_total}/100* _(${p.verdict || "audit"})_ · Statut : *${p.statut || "en_cours"}* (${p.avancement || 0}%)\n  _${p.diagnostic_cash || p.plan_mvp || ""}_`;
        }
        const etapeTxt = p.etape ? `étape ${p.etape}/4` : "";
        const fichierTxt = p.fichier_mvp ? ` · \`${p.fichier_mvp}\`` : "";
        const descTxt = p.plan_mvp || p.architecture || p.critere_test || "";
        const errTxt = p.tentativesDebug ? ` · debug ${p.tentativesDebug}` : "";
        return `• *${p.titre}* — *${p.statut || "en_cours"}* (${p.avancement || 0}%${etapeTxt ? ` · ${etapeTxt}` : ""}${errTxt})${fichierTxt}\n  _${String(descTxt).slice(0, 180)}_`;
      }).join("\n\n");
      return await envoyerTelegram(chatId, `🚀 *PROJETS AUTONOMES DE NYX (FILTRÉS PAR LUCIDITÉ)*\n\n${txtProjets}`);
    }

    if (texteMessageClavier.startsWith('/stop_projet') || texteMessageClavier.startsWith('!stop_projet') || texteMessageClavier.toLowerCase() === 'stop') {
      projetManager.reinitialiser();
      getEtatProfond().filConducteur = "";
      if (FIREBASE_DB_URL) axios.delete(`${FIREBASE_DB_URL}/nyx/fil_conducteur.json`).catch(()=>{});
      return await envoyerTelegram(chatId, "🛑 *Chantier stoppé et verrous réinitialisés.* Fil conducteur effacé.");
    }

    if (texteMessageClavier === '/apprendre' || texteMessageClavier === '!apprendre') {
      await envoyerTelegram(chatId, "🧠 _Tri mental et consolidation en cours..._");
      await consoliderMemoire();
      return await envoyerTelegram(chatId, "✅ *Carnet synchronisé et nettoyé.*");
    }

    if (/^[\/!](?:livre|mon_livre)$/i.test(texteMessageClavier.trim())) {
      await synchroniserCarnetDepuisWorker();
      const etat = getEtatProfond();
      const livreNyx = etat.livreNyx;
      const pauses = Array.isArray(etat.bibliothequePause) ? etat.bibliothequePause.slice(-5) : [];
      const blocLivre = (livreNyx && (livreNyx.titre || (livreNyx.chapitres || []).length > 0))
        ? `✍️ *${livreNyx.titre || "Sans titre"}* _(${livreNyx.genre || "libre"})_ — ${(livreNyx.chapitres || []).length} chapitre(s)\nDernier chapitre : _${(livreNyx.chapitres || []).slice(-1)[0]?.titre || "aucun"}_`
        : "_Aucun chapitre rédigé par Nyx pour le moment._";
      const blocPauses = pauses.length > 0
        ? `\n\n🔖 *Marque-pages en pause :*\n${pauses.map(p => `• *${p.titre}* (${p.progression}) — _${p.raison || "pause"}_`).join("\n")}`
        : "";
      return await envoyerTelegram(chatId, `📘 *CARNET D'ÉCRITURE DE NYX*\n\n${blocLivre}${blocPauses}`);
    }

    if (/^[\/!](?:dispo|disponibilite)$/i.test(texteMessageClavier.trim())) {
      await synchroniserCarnetDepuisWorker();
      const dispo = getEtatProfond().disponibiliteDoc || {};
      const statut = dispo.mode || dispo.statut || "libre";
      const motif = dispo.motif ? ` — _${dispo.motif}_` : "";
      const finRaw = dispo.jusquaHeure || dispo.finEstimee || "";
      const fin = finRaw ? ` (jusqu'à : ${finRaw})` : "";
      return await envoyerTelegram(chatId, `🕰️ *Disponibilité Doc :* *${statut}*${motif}${fin}`);
    }

    if (/^[\/!]zip(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      const sousDossier = texteMessageClavier.replace(/^[\/!]zip\s*/i, '').trim();
      await afficherFrappeTelegram(chatId);
      try {
        const { resoudreCheminWorkspace } = require('./nyx_terminal');
        const { compresserDossierEnZipBuffer } = require('./nyx_cao_formats');
        const pathMod = require('path');
        const dirAbs = resoudreCheminWorkspace(sousDossier);
        const { zipBuffer, fileCount, totalBytes } = compresserDossierEnZipBuffer(dirAbs);
        if (fileCount === 0) return await envoyerTelegram(chatId, "📁 _Dossier vide : rien à archiver._");
        const nomZip = (pathMod.basename(dirAbs) || 'nyx_workspace').replace(/[^a-zA-Z0-9._-]/g, '_') + '.zip';
        return await envoyerDocumentTelegram(
          chatId,
          zipBuffer,
          nomZip,
          "application/zip",
          `📦 Archive workspace : ${fileCount} fichier(s) (${Math.round(totalBytes / 1024)} Ko bruts)`
        );
      } catch (eZip) {
        return await envoyerTelegram(chatId, `⚠️ Échec export ZIP : ${eZip.message}`);
      }
    }

    if (/^[\/!](?:im+unite|sante|check)$/i.test(texteMessageClavier.trim())) {
      await afficherFrappeTelegram(chatId);
      try {
        const imm = nyxImmunite || require('./nyx_immunite');
        const rapport = imm.verifierSysteme({ etat: getEtatProfond(), inclureLoadTest: false });
        return await envoyerTelegram(chatId, imm.formaterRapportImmunite(rapport));
      } catch (eImm) {
        return await envoyerTelegram(chatId, `⚠️ Module d'immunité indisponible : ${eImm.message}`);
      }
    }

    if (/^[\/!](?:evol|evolution|neuro|genome)(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      const argEvol = texteMessageClavier.trim().replace(/^[\/!](?:evol|evolution|neuro|genome)\s*/i, '').trim().toLowerCase();
      if (argEvol === 'step') {
        if (!nyxGenome || !nyxEpisodes) {
          return await envoyerTelegram(chatId, "⚠️ Moteurs V3 (`nyx_genome.js` / `nyx_episodes.js`) non chargés en mémoire.");
        }
        const resGen = await nyxGenome.evoluerGeneration(nyxEpisodes.echantillonnerReplay({ taille: 48, ratioRecent: 0.7 }));
        return await envoyerTelegram(chatId, `🧬 *Génération MAP-Elites #${resGen.generation} exécutée*\n• Niches : ${resGen.cellulesActives}/${resGen.totalCellules} (+${resGen.ajouts} amélioration(s))\n• Fitness max : ${resGen.meilleureFitness} · Actuelle : ${resGen.fitnessActuelle} · Shadow : ${resGen.modeShadow ? 'oui' : 'non'}`);
      }
      if ((argEvol === 'shadow off' || argEvol === 'actif') && nyxGenome) {
        nyxGenome.setModeShadow(false);
        if (nyxNeuro) nyxNeuro.setModeShadow(false);
        await nyxGenome.persisterAsync();
        return await envoyerTelegram(chatId, "⚡ *Mode SHADOW désactivé* : MAP-Elites et CTRNN modulent désormais les seuils actifs.");
      }
      if ((argEvol === 'shadow on' || argEvol === 'shadow') && nyxGenome) {
        nyxGenome.setModeShadow(true);
        if (nyxNeuro) nyxNeuro.setModeShadow(true);
        await nyxGenome.persisterAsync();
        return await envoyerTelegram(chatId, "🛡️ *Mode SHADOW activé* : MAP-Elites et CTRNN observent sans écraser les seuils historiques.");
      }
      if (argEvol === 'rollback' && nyxGenome) {
        const okRb = nyxGenome.rollback();
        if (okRb) await nyxGenome.persisterAsync();
        return await envoyerTelegram(chatId, okRb ? "↩️ *Rollback génome effectué* vers le dernier état sain." : "⚠️ Aucun génome sain de repli vérifié.");
      }
      const lignes = ["🧬 *ÉTAT ÉVOLUTIF DE NYX (V3)*"];
      if (nyxEpisodes && typeof nyxEpisodes.getResume === 'function') {
        const rEp = nyxEpisodes.getResume();
        lignes.push(`• *Épisodes :* ${rEp.totalRam} en RAM · ${rEp.liensCausaux} lien(s) causal(aux) · ${rEp.modelesSuivis} modèle(s) suivis (${rEp.ouverts} circuit(s) ouvert(s))`);
      } else {
        lignes.push("• *Épisodes :* _module non câblé (`nyx_episodes.js`)_");
      }
      if (nyxGenome && typeof nyxGenome.getResume === 'function') {
        const rGen = nyxGenome.getResume();
        lignes.push(`• *MAP-Elites :* gen ${rGen.generation} · ${rGen.cellulesActives}/${rGen.totalCellules} niches · fitness max ${rGen.meilleureFitness} · shadow=${rGen.modeShadow ? "oui" : "non"}`);
      } else {
        lignes.push("• *MAP-Elites :* _module non câblé (`nyx_genome.js`)_");
      }
      if (nyxNeuro && typeof nyxNeuro.getResume === 'function') {
        const rNeu = nyxNeuro.getResume();
        lignes.push(`• *CTRNN + Hebb :* ${rNeu.neuronesCaches} neurones cachés · ${rNeu.steps} pas · surprise moy. ${rNeu.surpriseMoyenne} · shadow=${rNeu.modeShadow ? "oui" : "non"}`);
      } else {
        lignes.push("• *CTRNN + Hebb :* _module non câblé (`nyx_neuro.js`)_");
      }
      lignes.push("\n_Commandes : `/evol step` · `/evol shadow on|off` · `/evol rollback` · `/relais`_");
      return await envoyerTelegram(chatId, lignes.join("\n"));
    }

    if (/^[\/!](?:relais|llm|breakers)$/i.test(texteMessageClavier.trim())) {
      const mActif = getEtatProfond().moteurLlm || {};
      const voixListe = typeof getResumeVoixModeles === 'function' ? getResumeVoixModeles() : [];
      const voixMap = new Map(voixListe.map(v => [`${String(v.provider).toLowerCase()}:${String(v.model).toLowerCase()}`, v]));
      const dernierId = (mActif.dernierProvider && mActif.dernierModel) ? `${mActif.dernierProvider}:${mActif.dernierModel}` : (mActif.actif || "aucune");
      const dernierVoix = Number.isFinite(Number(mActif.dernierVoiceScore)) ? ` · voix *${Math.round(Number(mActif.dernierVoiceScore) * 100)}%*` : "";
      const lignes = [
        `📡 *RELAIS LLM & RÉPUTATION VOCALE DE NYX*`,
        `• *Actif :* *${mActif.actif || "aucune"}* (\`${dernierId}\`)${dernierVoix} · /eco : *${getEtatProfond().modeEco ? "ON" : "OFF"}*`,
        `• *Pilotage SAS :* freq=\`${mActif.frequenceCible || "auto"}\`${mActif.registre ? ` · registre=\`${mActif.registre}\`` : ""} _(${mActif.raison || "nominal"})_`
      ];
      const vus = new Set();
      if (nyxEpisodes && typeof nyxEpisodes.listerSanteModeles === 'function') {
        const listeM = nyxEpisodes.listerSanteModeles();
        if (listeM.length === 0) {
          lignes.push("• _Aucun appel LLM tracé depuis le dernier démarrage._");
        } else {
          for (const m of listeM.slice(0, 12)) {
            const cleM = `${String(m.provider).toLowerCase()}:${String(m.model).toLowerCase()}`;
            vus.add(cleM);
            const vInfo = voixMap.get(cleM);
            const vTxt = vInfo
              ? ` · ${vInfo.prioriteEffective >= 0.72 ? '🟢' : (vInfo.prioriteEffective >= 0.48 ? '🟡' : '🟠')} voix ${Math.round(vInfo.prioriteEffective * 100)}%`
              : "";
            const badge = m.state === 'OPEN' ? `🔴 OPEN (${m.openRestantSec}s)` : (m.state === 'HALF_OPEN' ? '🟡 HALF' : '🟢 OK');
            lignes.push(`• ${badge} \`${m.provider}:${m.model}\` — ${m.successes}✓/${m.failures}✗ · ~${m.latenceEmaMs}ms${vTxt}`);
          }
        }
      }
      const extras = voixListe.filter(v => !vus.has(`${String(v.provider).toLowerCase()}:${String(v.model).toLowerCase()}`)).slice(0, 4);
      if (extras.length > 0) {
        lignes.push("\n*Mémoire vocale (autres relais) :*");
        for (const v of extras) {
          const pastille = v.prioriteEffective >= 0.72 ? '🟢' : (v.prioriteEffective >= 0.48 ? '🟡' : '🟠');
          lignes.push(`• ${pastille} \`${v.provider}:${v.model}\` — voix ${Math.round(v.prioriteEffective * 100)}% (${v.n} essai(s)${v.driftCount ? `, ${v.driftCount} dérive(s)` : ""})`);
        }
      }
      lignes.push("\n_Détail de l'empreinte vocale : `/voix` · remise à zéro des scores : `/voix reset`_");
      return await envoyerTelegram(chatId, lignes.join("\n"));
    }

    if (/^[\/!]voix(?:\s+(reset))?$/i.test(texteMessageClavier.trim())) {
      const mVoix = texteMessageClavier.trim().match(/^[\/!]voix(?:\s+(reset))?$/i);
      if (mVoix && mVoix[1] && mVoix[1].toLowerCase() === 'reset') {
        if (typeof resetReputationVoix === 'function') {
          await resetReputationVoix();
          return await envoyerTelegram(chatId, "🧹 *Réputation vocale remise à zéro.* Tous les modèles repartent à égalité (70 %).");
        }
        return await envoyerTelegram(chatId, "⚠️ Fonction `resetReputationVoix` non disponible.");
      }
      const voixListe = typeof getResumeVoixModeles === 'function' ? getResumeVoixModeles() : [];
      const apercu = typeof obtenirApercuVoix === 'function' ? obtenirApercuVoix(getMemoireCourte ? getMemoireCourte() : []) : [];
      const lignes = [`🎭 *SOUVERAINETÉ VOCALE DE NYX*`];
      if (voixListe.length > 0) {
        lignes.push("\n*Classement affinité vocale des modèles :*");
        for (const v of voixListe.slice(0, 8)) {
          const pastille = v.prioriteEffective >= 0.72 ? '🟢' : (v.prioriteEffective >= 0.48 ? '🟡' : '🟠');
          lignes.push(`• ${pastille} \`${v.provider}:${v.model}\` — *${Math.round(v.prioriteEffective * 100)}%* _(${v.n} tour(s), ${v.driftCount || 0} dérive(s))_`);
        }
      } else {
        lignes.push("\n_Aucune note vocale enregistrée pour l'instant (se remplit dès les prochains échanges)._");
      }
      if (apercu.length > 0) {
        lignes.push("\n*Empreinte vocale active (exemples réels) :*");
        for (const p of apercu) {
          lignes.push(p.doc ? `• Doc: _« ${p.doc.slice(0, 75)} »_\n  Nyx: « ${p.nyx.slice(0, 120)} »` : `• Nyx: « ${p.nyx.slice(0, 140)} »`);
        }
      }
      return await envoyerTelegram(chatId, lignes.join("\n"));
    }

    if (/^[\/!]mesh(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      if (!nyxMesh) return await envoyerTelegram(chatId, "⚠️ Module `nyx_mesh.js` non chargé.");
      const argMesh = texteMessageClavier.trim().replace(/^[\/!]mesh\s*/i, '').trim().toLowerCase();
      if (argMesh === 'job') {
        const j = nyxMesh.creerJob('map_elites_batch', { generations: 25, requestedAt: Date.now() });
        return await envoyerTelegram(chatId, `🧩 *Job Mesh créé :* \`${j.id}\` (${j.type}) — en attente d'un nœud local PC.`);
      }
      const rM = nyxMesh.getResume();
      const listeN = rM.nodes.length
        ? rM.nodes.map(n => `• ${n.status === 'online' ? '🟢' : '⚪'} \`${n.nodeId}\` (${n.role} · ${n.vramGo} Go VRAM · Godot=${n.meta?.godotAvailable ? (n.meta.godotVersion || 'OK') : 'non'} · vu il y a ${n.ageSec}s)`).join('\n')
        : '• _Aucun nœud local connecté (lance `nyx_local_node.js` sur ton PC)._';
      return await envoyerTelegram(chatId, `🌐 *NYX MESH (FÉDÉRATION CLOUD/LOCAL)*\n• Horloge CRDT : ${rM.clock} · Clés : ${rM.crdtKeys}\n• Jobs : ${rM.jobs.pending} en attente · ${rM.jobs.running} en cours · ${rM.jobs.done} terminés\n${listeN}\n\n_Astuce : \`/mesh job\` pour pousser un calcul lourd vers le PC._`);
    }

    if (/^[\/!]selfheal$/i.test(texteMessageClavier.trim())) {
      if (!nyxSelfHeal) return await envoyerTelegram(chatId, "⚠️ Module `nyx_selfheal.js` non chargé.");
      const rap = nyxSelfHeal.auditerErreursRecurrentes();
      const errs = rap.erreursRecurrentes.length
        ? rap.erreursRecurrentes.map(e => `• [${e.contexte}] (${e.occurrences}x) ${e.erreur}`).join('\n')
        : '• _Aucune erreur récurrente détectée._';
      return await envoyerTelegram(chatId, `🩺 *AUTO-RÉPARATION & INVARIANTS*\n• Statut : *${rap.statut.toUpperCase()}* · Immunité : ${rap.scoreImmunite ?? 'N/A'}/100\n${errs}`);
    }

    if (/^[\/!]godot$/i.test(texteMessageClavier.trim())) {
      const nodeQa = nyxMesh && typeof nyxMesh.trouverNoeudCapable === 'function' ? nyxMesh.trouverNoeudCapable('godot_qa') : null;
      const projetsCloud = godotHelpers?.listerProjetsGodotWorkspace ? godotHelpers.listerProjetsGodotWorkspace() : [];
      const projetsLocaux = typeof listerProjetsGodotLocaux === 'function' ? listerProjetsGodotLocaux() : [];
      const statutNode = nodeQa
        ? `🟢 \`${nodeQa.nodeId}\` en ligne · Godot : *${nodeQa.meta?.godotAvailable ? (nodeQa.meta.godotVersion || 'détecté') : (nodeQa.meta?.installingGodot ? 'installation auto...' : 'introuvable')}*`
        : '⚪ _Aucun PC local connecté avec `godot_qa`._';
      const lignesCloud = projetsCloud.length > 0
        ? projetsCloud.map(p => {
            const qa = typeof getStatutQaGodot === 'function' ? getStatutQaGodot(p.dossier) : null;
            const badge = qa ? (qa.status === 'passed' ? '✅' : (qa.status === 'failed' ? '⚠️' : 'ℹ️')) : '⬜';
            return `• ${badge} \`${p.dossier}/\` (${p.nbFichiers} fich. · ${Math.round(p.totalOctets / 1024)} Ko${qa ? ` · ${qa.resume}` : ''})`;
          }).join('\n')
        : '• _Aucun dans `/tmp/nyx_workspace`._';
      const lignesLocaux = projetsLocaux.length > 0
        ? projetsLocaux.map(p => {
            const qa = typeof getStatutQaGodot === 'function' ? getStatutQaGodot(p.name) : null;
            const badge = qa ? (qa.status === 'passed' ? '✅' : (qa.status === 'failed' ? '⚠️' : 'ℹ️')) : '⬜';
            return `• ${badge} 💻 \`${p.name}\` (\`${p.path}\` · ${p.nbFichiers} fich.${p.mainScene ? ` · ${p.mainScene}` : ''}${qa ? ` · ${qa.resume}` : ''})`;
          }).join('\n')
        : '• _Aucun projet local remonté par le PC (défaut : `E:\\nyx_clean`)._';
      return await envoyerTelegram(chatId, `🎮 *ATELIER & QA GODOT 4*\n• Nœud PC : ${statutNode}\n\n*Projets PC locaux (lecture seule) :*\n${lignesLocaux}\n\n*Projets Cloud (\`/tmp/nyx_workspace\`) :*\n${lignesCloud}\n\n_Commandes : \`/godot_qa [nom]\` · \`/godot_scaffold [dossier]\`_`);
    }

    if (/^[\/!]godot_scaffold(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      if (typeof genererProjetGodotBase !== 'function') {
        return await envoyerTelegram(chatId, "⚠️ Générateur `genererProjetGodotBase` non câblé.");
      }
      const dossier = texteMessageClavier.trim().replace(/^[\/!]godot_scaffold\s*/i, '').trim() || 'nyx_world';
      const ecrits = genererProjetGodotBase(dossier);
      return await envoyerTelegram(chatId, `🎮 *Projet Godot 4 initialisé* (${ecrits.length} fichiers) :\n${ecrits.map(f => `• \`${f}\``).join('\n')}\n\n_Lance \`/godot_qa ${dossier.replace(/[^a-zA-Z0-9_/-]/g, '_')}\` pour tester le rendu sur ton PC._`);
    }

    if (/^[\/!]godot_qa(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      if (typeof executerPipelineQaGodot !== 'function') {
        return await envoyerTelegram(chatId, "⚠️ Pipeline QA Godot non câblé.");
      }
      const args = texteMessageClavier.trim().replace(/^[\/!]godot_qa\s*/i, '').trim().split(/\s+/).filter(Boolean);
      const wantsPush = args.some(a => /^push$/i.test(a));
      let dossier = args.find(a => !/^push$/i.test(a)) || '';
      if (!dossier) {
        const pCloud = godotHelpers?.listerProjetsGodotWorkspace ? godotHelpers.listerProjetsGodotWorkspace().map(p => p.dossier) : [];
        const pLocal = typeof listerProjetsGodotLocaux === 'function' ? listerProjetsGodotLocaux().map(p => p.name) : [];
        const tous = [...new Set([...pLocal, ...pCloud])];
        if (tous.length === 1) dossier = tous[0];
        else if (tous.length > 1) {
          return await envoyerTelegram(chatId, `📁 Plusieurs projets Godot présents. Précise lequel :\n${tous.map(n => `• \`/godot_qa ${n}\``).join('\n')}`);
        }
      }
      if (!dossier) {
        return await envoyerTelegram(chatId, "⚠️ Aucun projet Godot trouvé (ni sur le PC ni dans `/tmp/nyx_workspace`). Crée-en un via `/godot_scaffold` ou précise `/godot_qa <dossier>`.");
      }
      await afficherFrappeTelegram(chatId);
      const rQa = await executerPipelineQaGodot(dossier, {
        source: 'cmd_godot_qa',
        autoPushGitHub: wantsPush,
        maxAttempts: 3
      });
      if (rQa?.status === 'queued') {
        const cibleTxt = rQa.isLocalProject ? `\`${rQa.localPath}\` (copie temp, original intact)` : `\`${rQa.dossier}/\``;
        return await envoyerTelegram(chatId, `🔍 *QA Godot lancée sur le PC local* pour ${cibleTxt} (job \`${rQa.jobId}\`). Capture du rendu + verdict à réception.`);
      }
      return;
    }

      commandeTraitee = false;
    })();
    return commandeTraitee;
  };
}

module.exports = { createCommandesHandler };
