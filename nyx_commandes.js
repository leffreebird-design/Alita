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
    acquitterBlocagesCoeur = null,
    restaurerEtNormaliserLivreNyx = null,
    compterMotsLivreNyx = null,
    synthetiserTrajectoireLivreNyx = null,
    normaliserArcsLivreNyx = null,
    construireMarkdownLivreNyx = null,
    compterIllustrationsLivre = null,
    compilerPdfLivreNyx = null,
    envoyerIpcSubconscient = null,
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
    resetReputationVoix = null,
    getReserveSuiteValide = null,
    viderReserveSuite = null,
    emettrePropositionPushAvecBoutons = null,
    proposerEvolutionOuFixCode = null,
    notifierSyncSubconscientV3 = null,
    pingSubconscientIpc = null,
    getSantePersistance = null,
    preparerRevertDernierPush = null,
    garantirClavierValidationOuiNon = null,
    construireTexteCarteValidationClaire = null,
    listerCommandesExecEnAttente = null,
    annulerCommandeExecEnAttente = null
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

    if (/^[\/!](?:sonde|perception|fenetre)(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      const argSonde = (texteMessageClavier.trim().replace(/^[\/!](?:sonde|perception|fenetre)\s*/i, '')).trim();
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

    if (/^[\/!]suite(?:\s+(clear|reset|purge))?$/i.test(texteMessageClavier.trim())) {
      const mS = texteMessageClavier.trim().match(/^[\/!]suite(?:\s+(clear|reset|purge))?$/i);
      if (mS && mS[1]) {
        if (typeof viderReserveSuite === 'function') await viderReserveSuite();
        return await envoyerTelegram(chatId, "🧹 *Réserve de suite vidée.*");
      }
      const resS = typeof getReserveSuiteValide === 'function' ? getReserveSuiteValide() : null;
      if (!resS) {
        return await envoyerTelegram(chatId, "💬 *Rien en réserve pour l'instant.* Tout a déjà été dit dans l'échange.");
      }
      return await envoyerTelegram(
        chatId,
        `💬 *EN RÉSERVE POUR LA SUITE*${resS.sujet ? ` _(${resS.sujet})_` : ""}\n\n${resS.texte}\n\n_Écris simplement \`suite\` dans le chat pour que Nyx le déroule avec sa voix, ou \`/suite clear\` pour l'effacer._`
      );
    }

    if (/^[\/!](?:purge_ame|reset_ame|nyx\s+purge|purge_creuset|atelier\s+purge)$/i.test(texteMessageClavier.trim())) {
      await reinitialiserCreuset();
      return await envoyerTelegram(
        chatId,
        "🔥 *Esprit remis à neuf* _(obsessions, convictions, leçons et intention du jour effacées)_."
      );
    }

    if (/^[\/!](?:coeur|cœur|ecg|battement)(?:\s+(reset|reset_bouclier|clear))?$/i.test(texteMessageClavier.trim())) {
      const mCoeurCmd = texteMessageClavier.trim().match(/^[\/!](?:coeur|cœur|ecg|battement)(?:\s+(reset|reset_bouclier|clear))?$/i);
      if (mCoeurCmd && mCoeurCmd[1]) {
        if (typeof acquitterBlocagesCoeur !== 'function') {
          return await envoyerTelegram(chatId, "⚠️ Fonction `acquitterBlocagesCoeur` non disponible.");
        }
        await synchroniserCarnetDepuisWorker();
        const rAcq = acquitterBlocagesCoeur(getEtatProfond());
        if (FIREBASE_DB_URL) {
          await axios.put(`${FIREBASE_DB_URL}/nyx/coeur.json`, rAcq.coeur).catch(() => {});
        }
        return await envoyerTelegram(
          chatId,
          `🛡️ *Compteur bouclier cardiaque acquitté* _(${rAcq.precedents} ancien(s) blocage(s) effacé(s)${rAcq.dernierMotif ? ` · dernier motif : ${rAcq.dernierMotif}` : ""})_. Signature HMAC-SHA256 rescellée.`
        );
      }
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
      const artTxt = (getEtatProfond().artefacts || []).slice(-5).map(a => `• \`${a.nom}\` — ${a.resume}${a.signedUrl ? ` ([lien](${a.signedUrl}))` : ""}`).join("\n") || "_Rien créé récemment_";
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

    if (/^[\/!](?:audit_projet|evaluer_projet|jauge_projet)(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      const ideeAudit = texteMessageClavier.replace(/^[\/!](?:audit_projet|evaluer_projet|jauge_projet)\s*/i, '').trim();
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

    if (/^[\/!](?:projets_nyx|volition_projets)(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      const argProj = texteMessageClavier.trim().replace(/^[\/!](?:projets_nyx|volition_projets)\s*/i, '').trim();
      await synchroniserCarnetDepuisWorker();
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
        listeP = (getEtatProfond().projetsAutonomes || []).filter(Boolean);
      }
      if (listeP.length === 0) {
        return await envoyerTelegram(chatId, "🧭 *Aucun projet autonome validé pour l'instant.* Nyx filtre sévèrement ses propres idées avant d'ouvrir un chantier.");
      }

      const arts = getEtatProfond().artefacts || [];
      const txtProjets = listeP.slice(-5).reverse().map(p => {
        const etapeTxt = p.etape ? `étape ${p.etape}/4` : "";
        const scoreTxt = p.score_total !== undefined ? ` · *${p.score_total}/100*` : "";
        const fichierTxt = p.fichier_mvp ? ` · \`${p.fichier_mvp}\`` : "";
        const errTxt = p.tentativesDebug ? ` · debug ${p.tentativesDebug}` : "";
        const artMatch = !p.signedUrl && p.fichier_mvp ? [...arts].reverse().find(a => a && a.nom === p.fichier_mvp && a.signedUrl) : null;
        const urlFinale = p.signedUrl || artMatch?.signedUrl || "";
        const livrTxt = p.livreTelegram ? " · ✅ livré Telegram" : (p.enAttenteLivraisonTelegram ? " · ⏳ livraison en file" : "");
        const gitTxt = p.proposeGitHub ? " · 🔘 boutons GitHub envoyés" : "";
        const lienTxt = urlFinale ? `\n  🔗 [Télécharger le fichier](${urlFinale})` : "";
        const descTxt = p.plan_mvp || p.diagnostic_cash || p.architecture || "";
        return `• *${p.titre}*${scoreTxt} — *${p.statut || "en_cours"}* (${p.avancement || 0}%${etapeTxt ? ` · ${etapeTxt}` : ""}${errTxt}${livrTxt}${gitTxt})${fichierTxt}\n  _${String(descTxt).slice(0, 180)}_${lienTxt}`;
      }).join("\n\n");

      await envoyerTelegram(chatId, `🚀 *PROJETS AUTONOMES DE NYX*\n\n${txtProjets}\n\n_Astuces : \`/projets_nyx livrer\` pour recevoir les fichiers · \`/projets_nyx push\` pour afficher la fiche explicative avec les boutons **Oui / Non** de push GitHub._`);

      if (/^(?:push|github|valider|boutons?)$/i.test(argProj)) {
        if (typeof emettrePropositionPushAvecBoutons !== 'function') {
          await envoyerTelegram(chatId, "⚠️ Générateur de fiche de validation GitHub non injecté.");
          return;
        }
        const fsMod = require('fs');
        const pathMod = require('path');
        const candidatsTermines = listeP.filter(p => p && p.fichier_mvp && p.statut === 'termine').slice(-2);
        if (candidatsTermines.length === 0) {
          await envoyerTelegram(chatId, "ℹ️ Aucun projet autonome terminé prêt à être proposé sur GitHub.");
          return;
        }
        let nbFiches = 0;
        for (const p of candidatsTermines) {
          let codeP = "";
          try {
            codeP = fsMod.readFileSync(pathMod.join('/tmp/nyx_workspace', pathMod.basename(p.fichier_mvp)), 'utf8');
          } catch (e) {
            codeP = String(p.codeSnapshot || "");
          }
          if (!codeP || codeP.trim().length < 40) continue;
          const explClaire = [
            `Projet autonome "${p.titre}" (${p.fichier_mvp}, stack ${p.stack_executable || "node"}${p.score_total !== undefined ? `, lucidité ${p.score_total}/100` : ""}).`,
            p.plan_mvp ? `Objectif : ${p.plan_mvp}` : "",
            (p.architecture && p.architecture !== p.plan_mvp) ? `Architecture : ${p.architecture}` : "",
            `Validation exécution : ${String(p.derniereSortie || "OK").slice(0, 140)}`
          ].filter(Boolean).join(" ");
          try {
            await emettrePropositionPushAvecBoutons(chatId, {
              repo: process.env.GITHUB_PROJECTS_REPO || "",
              cheminRepo: `projets_autonomes/${pathMod.basename(p.fichier_mvp)}`,
              fichierWorkspace: pathMod.basename(p.fichier_mvp),
              contenuDirect: codeP,
              messageCommit: `feat(projet-autonome): ${p.titre} (${pathMod.basename(p.fichier_mvp)})`,
              explicationNyx: explClaire
            });
            nbFiches++;
          } catch (eProp) {
            await envoyerTelegram(chatId, `⚠️ Impossible d'émettre la fiche pour \`${p.fichier_mvp}\` : ${eProp.message}`);
          }
        }
        if (nbFiches === 0) {
          await envoyerTelegram(chatId, "ℹ️ Code source absent du disque/snapshot pour ces projets.");
        }
        return;
      }

      if (/^(?:livrer|send|fichiers?)$/i.test(argProj)) {
        const fsMod = require('fs');
        const pathMod = require('path');
        let nbEnvoyes = 0;
        for (const p of listeP.slice(-3)) {
          if (!p || !p.fichier_mvp) continue;
          let codeP = "";
          try {
            codeP = fsMod.readFileSync(pathMod.join('/tmp/nyx_workspace', pathMod.basename(p.fichier_mvp)), 'utf8');
          } catch (e) {
            codeP = String(p.codeSnapshot || "");
          }
          if (codeP) {
            const mimeP = String(p.fichier_mvp).endsWith('.html') ? 'text/html' : 'text/javascript';
            await envoyerDocumentTelegram(chatId, Buffer.from(codeP, 'utf8'), pathMod.basename(p.fichier_mvp), mimeP, `🛠️ ${p.titre} (${p.statut || 'prototype'})`);
            nbEnvoyes++;
          }
        }
        if (nbEnvoyes === 0) {
          await envoyerTelegram(chatId, "ℹ️ Aucun code source trouvé sur le disque ou en snapshot pour ces projets.");
        }
      }
      return;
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

    const matchCmdLivre = texteMessageClavier.trim().match(/^[\/!](?:livre|mon_livre)(?:\s+(pdf|md|verifier|audit|illustrer|reviser)(?:\s+(.*))?)?$/i);
    if (matchCmdLivre) {
      const sousCmdLivre = String(matchCmdLivre[1] || "").toLowerCase();
      const argCmdLivre = String(matchCmdLivre[2] || "").trim();

      if (sousCmdLivre === "verifier" || sousCmdLivre === "audit") {
        const okIpc = typeof envoyerIpcSubconscient === 'function' && envoyerIpcSubconscient({ type: 'livre_verifier', chatId });
        return await envoyerTelegram(chatId, okIpc ? "🔎 _Vérification complète de l'histoire et de son sens lancée en arrière-plan..._" : "⚠️ Worker subconscient hors ligne — impossible de lancer la vérification maintenant.");
      }
      if (sousCmdLivre === "illustrer") {
        const cibleIll = argCmdLivre || "couverture";
        const okIpc = typeof envoyerIpcSubconscient === 'function' && envoyerIpcSubconscient({ type: 'livre_illustrer', cible: cibleIll, chatId });
        return await envoyerTelegram(chatId, okIpc ? `🎨 _Création de l'illustration (\`${cibleIll}\`) lancée via Venice..._` : "⚠️ Worker subconscient hors ligne — impossible d'illustrer maintenant.");
      }
      if (sousCmdLivre === "reviser") {
        const mRev = argCmdLivre.match(/^(\d+)(?:\s+([\s\S]+))?$/);
        if (!mRev) {
          return await envoyerTelegram(chatId, "Usage : `/livre reviser <numéro_chapitre> [ce qu'il faut améliorer]`");
        }
        const okIpc = typeof envoyerIpcSubconscient === 'function' && envoyerIpcSubconscient({
          type: 'livre_reviser',
          chapitre: parseInt(mRev[1], 10),
          consigne: (mRev[2] || "").trim(),
          chatId
        });
        return await envoyerTelegram(chatId, okIpc ? `✍️ _Révision du chapitre ${mRev[1]} lancée..._` : "⚠️ Worker subconscient hors ligne — impossible de réviser maintenant.");
      }

      await synchroniserCarnetDepuisWorker(true);
      const etat = getEtatProfond();
      const livreNyx = etat.livreNyx;
      if (livreNyx && typeof restaurerEtNormaliserLivreNyx === 'function' && Array.isArray(livreNyx.chapitres) && livreNyx.chapitres.length > 0) {
        await restaurerEtNormaliserLivreNyx(livreNyx, { supabaseClient: supabase, axiosClient: axios, firebaseDbUrl: FIREBASE_DB_URL });
      }
      const pauses = Array.isArray(etat.bibliothequePause) ? etat.bibliothequePause.slice(-5) : [];
      const chaps = Array.isArray(livreNyx?.chapitres) ? livreNyx.chapitres : [];
      const motsTot = (typeof compterMotsLivreNyx === 'function' && livreNyx) ? compterMotsLivreNyx(livreNyx) : 0;
      const trLiv = (typeof synthetiserTrajectoireLivreNyx === 'function' && livreNyx) ? synthetiserTrajectoireLivreNyx(livreNyx) : null;
      const pEd = (livreNyx?.plan_editorial && typeof livreNyx.plan_editorial === 'object') ? livreNyx.plan_editorial : null;
      const estFin = livreNyx?.statut === 'termine';
      const lignesPlan = [];
      if (pEd?.intention_origine) lignesPlan.push(`• *Intention d'origine :* _${pEd.intention_origine}_`);
      if (pEd?.format_vise || trLiv?.chapitreFinPrevu || pEd?.longueur_estimee_chapitres) {
        const chEstLbl = estFin
          ? `${chaps.length} ch.`
          : (trLiv?.chapitreFinPrevu ? `fin prévue ~ch. ${trLiv.chapitreFinPrevu}${trLiv.chapitresRestantsPrevus !== null ? ` (${trLiv.chapitresRestantsPrevus} restant(s))` : ""}` : (pEd?.longueur_estimee_chapitres ? `~${pEd.longueur_estimee_chapitres} ch. estimés` : ""));
        lignesPlan.push(`• *Format / cap :* ${[pEd?.format_vise, chEstLbl, trLiv?.avancementEstimePct !== null && trLiv?.avancementEstimePct !== undefined ? `${trLiv.avancementEstimePct}%` : ""].filter(Boolean).join(" · ")}`);
      }
      if (pEd?.justification_longueur) lignesPlan.push(`• *Justification :* _${pEd.justification_longueur}_`);
      if (typeof normaliserArcsLivreNyx === 'function' && Array.isArray(pEd?.arcs) && pEd.arcs.length > 0) {
        const arcsAff = normaliserArcsLivreNyx(pEd.arcs).map(a => `${a.etat === "accompli" ? "✅" : (a.etat === "en_cours" ? "🔄" : "⏳")} ${a.nom}`).join(" · ");
        lignesPlan.push(`• *Arcs (${trLiv ? `${trLiv.arcsAccomplis}/${trLiv.arcsTotal}` : pEd.arcs.length}) :* ${arcsAff}`);
      }
      if (!estFin && Array.isArray(pEd?.fils_ouverts) && pEd.fils_ouverts.length > 0) {
        lignesPlan.push(`• *Fils ouverts :* _${pEd.fils_ouverts.slice(0, 4).join(" · ")}_`);
      }
      if (!estFin && pEd?.fin_prevue?.resolution_prevue) {
        lignesPlan.push(`• *Fin logique prévue :* _${pEd.fin_prevue.resolution_prevue}_`);
      } else if (pEd?.condition_de_fin && !estFin) {
        lignesPlan.push(`• *Fin visée :* _${pEd.condition_de_fin}_`);
      }
      if (Array.isArray(pEd?.historique_revisions) && pEd.historique_revisions.length > 0) {
        const dRev = pEd.historique_revisions[pEd.historique_revisions.length - 1];
        lignesPlan.push(`• *Dernière révision :* ch.${dRev.chapitre} (${dRev.avant}→${dRev.apres} ch.) — _${dRev.motif}_`);
      }
      if (pEd?.derniere_note) lignesPlan.push(`• *Dernière réflexion :* _${pEd.derniere_note}_`);
      if (estFin && livreNyx?.bilan_final) lignesPlan.push(`• *Bilan final :* _${livreNyx.bilan_final}_`);
      const enPauseMat = !estFin && Number(livreNyx?.prochainElanApresTs) > Date.now();
      const labelStatut = estFin ? "ACHEVÉ" : (enPauseMat ? "en maturation" : (livreNyx?.etape_actuelle || "en cours"));

      const blocLivre = (livreNyx && (livreNyx.titre || chaps.length > 0))
        ? `${estFin ? "🏁" : "✍️"} *${livreNyx.titre || "Sans titre"}* _(${livreNyx.genre || "libre"} · ${labelStatut})_ — ${chaps.length} chapitre(s)${motsTot ? ` · ${motsTot} mots` : ""}\nDernier chapitre : _${chaps.slice(-1)[0]?.titre || "aucun"}_${lignesPlan.length ? `\n${lignesPlan.join("\n")}` : ""}${livreNyx.signedUrl ? `\n🔗 [Lien Supabase](${livreNyx.signedUrl})` : ""}`
        : "_Aucun chapitre rédigé par Nyx pour le moment._";

      const termArr = Array.isArray(etat.livresTermines) ? etat.livresTermines.slice(-5) : [];
      const blocTermines = termArr.length > 0
        ? `\n\n📚 *Œuvres achevées (${etat.livresTermines.length}) :*\n${termArr.map(b => `• *${b.titre}* _(${b.genre}, ${b.nbChapitres} ch., ${b.nbMots} mots)_`).join("\n")}`
        : "";
      const blocPauses = pauses.length > 0
        ? `\n\n🔖 *Marque-pages en pause :*\n${pauses.map(p => `• *${p.titre}* (${p.progression}) — _${p.raison || "pause"}_`).join("\n")}`
        : "";
      const illStats = (typeof compterIllustrationsLivre === 'function' && livreNyx)
        ? compterIllustrationsLivre(livreNyx)
        : { aCouverture: false, nbPlanches: 0, total: 0 };
      const cohScore = Number.isFinite(Number(livreNyx?.verification_coherence?.score_coherence))
        ? `${livreNyx.verification_coherence.score_coherence}/100${livreNyx.verification_coherence.pret_pour_pdf_final ? ' ✅' : ' ⚠️'}`
        : 'non vérifiée';
      const totalRevs = chaps.reduce((acc, c) => acc + (Number(c?.revisions) || 0), 0);
      const blocEdition = chaps.length > 0
        ? `\n• *Édition PDF :* couverture ${illStats.aCouverture ? '✅' : '⏳'} · ${illStats.nbPlanches} planche(s) · ${totalRevs} révision(s) · cohérence : ${cohScore}`
        : "";
      await envoyerTelegram(chatId, `📘 *CARNET D'ÉCRITURE DE NYX*\n\n${blocLivre}${blocEdition}${blocTermines}${blocPauses}\n\n_Sous-commandes : \`/livre pdf\` · \`/livre md\` · \`/livre verifier\` · \`/livre illustrer [couverture|<ch>]\` · \`/livre reviser <ch> [note]\`_`);
      if (chaps.length > 0) {
        if (sousCmdLivre === "md") {
          const mdLivre = (typeof construireMarkdownLivreNyx === 'function')
            ? construireMarkdownLivreNyx(livreNyx)
            : (`# ${livreNyx.titre || "Livre de Nyx"}\n_${livreNyx.genre || "roman"}_\n\n` + chaps.map(c => `## ${c.titre}\n*${c.date || ""}*\n\n${c.texte || ""}`).join("\n\n---\n\n"));
          await envoyerDocumentTelegram(
            chatId,
            Buffer.from(mdLivre, "utf8"),
            "livre_nyx.md",
            "text/markdown",
            `📄 Source Markdown : ${livreNyx.titre || "Livre de Nyx"} (${chaps.length} ch.${motsTot ? `, ${motsTot} mots` : ""})`
          );
        } else if (typeof compilerPdfLivreNyx === 'function') {
          await afficherFrappeTelegram(chatId);
          try {
            const pdfRes = await compilerPdfLivreNyx(livreNyx, {
              supabaseClient: supabase,
              axiosClient: axios,
              bucketName: "nyx-atelier",
              workspaceDir: "/tmp/nyx_workspace"
            });
            await envoyerDocumentTelegram(
              chatId,
              pdfRes.pdfBuffer,
              pdfRes.filename,
              "application/pdf",
              `${estFin ? "🏁 Livre achevé : " : "📖 Aperçu PDF : "}${livreNyx.titre || "Livre de Nyx"} (${pdfRes.pageCount} pages${motsTot ? `, ${motsTot} mots` : ""}, ${pdfRes.nbIllustrations + (pdfRes.hasCover ? 1 : 0)} visuel(s))`
            );
          } catch (ePdfCmd) {
            await envoyerTelegram(chatId, `⚠️ *Compilation PDF impossible :* ${ePdfCmd.message}`);
          }
        }
      }
      return;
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
      const argEvolBrut = texteMessageClavier.trim().replace(/^[\/!](?:evol|evolution|neuro|genome)\s*/i, '').trim();
      const argEvol = argEvolBrut.toLowerCase();
      if (argEvol === 'step') {
        if (!nyxGenome || !nyxEpisodes) {
          return await envoyerTelegram(chatId, "⚠️ Moteurs V3 (`nyx_genome.js` / `nyx_episodes.js`) non chargés en mémoire.");
        }
        const resGen = await nyxGenome.evoluerGeneration(nyxEpisodes.echantillonnerReplay({ taille: 48, ratioRecent: 0.7 }));
        if (typeof notifierSyncSubconscientV3 === 'function') notifierSyncSubconscientV3();
        return await envoyerTelegram(chatId, `🧬 *Génération MAP-Elites #${resGen.generation} exécutée*\n• Niches : ${resGen.cellulesActives}/${resGen.totalCellules} (+${resGen.ajouts} amélioration(s))\n• Fitness max : ${resGen.meilleureFitness} · Actuelle : ${resGen.fitnessActuelle} · Shadow : ${resGen.modeShadow ? 'oui' : 'non'}`);
      }
      if (/^(?:reve|contrefactuel|counterfactual)$/i.test(argEvol)) {
        if (!nyxCounterfactual || !nyxEpisodes) {
          return await envoyerTelegram(chatId, "⚠️ Moteur contrefactuel (`nyx_counterfactual.js`) non chargé.");
        }
        await afficherFrappeTelegram(chatId);
        const resCf = await nyxCounterfactual.executerReveContrefactuel(nyxEpisodes.echantillonnerReplay({ taille: 16, ratioRecent: 0.75 }), getEtatProfond());
        if (!resCf) return await envoyerTelegram(chatId, "ℹ️ Pas assez d'épisodes récents en mémoire pour un rejeu contrefactuel.");
        if (typeof notifierSyncSubconscientV3 === 'function') notifierSyncSubconscientV3();
        const mutTxt = resCf.mutationValidee
          ? `\n• *Mutation de prompt validée (${resCf.mutationValidee.cible}, score ${resCf.mutationValidee.metrics?.score}) :* _« ${resCf.mutationValidee.fragment} »_`
          : "\n• _Aucune mutation de prompt retenue sur ce passage._";
        return await envoyerTelegram(chatId, `🧪 *Rejeu contrefactuel terminé*\n• *Variante :* ${resCf.variante || 'N/A'}\n• *Leçon :* _${resCf.lecon || 'N/A'}_${mutTxt}`);
      }
      if (/^code\s+/i.test(argEvolBrut)) {
        if (typeof proposerEvolutionOuFixCode !== 'function') {
          return await envoyerTelegram(chatId, "⚠️ Pipeline d'évolution de code en sandbox non injecté.");
        }
        const specCode = argEvolBrut.replace(/^code\s+/i, '').trim();
        const partsCode = specCode.split('|').map(s => s.trim()).filter(Boolean);
        if (partsCode.length < 2) {
          return await envoyerTelegram(chatId, "⚠️ Format attendu : `/evol code <fichier.js> | <évolution précise à coder>`\n_(Vérifié en sandbox par `nyx_selfheal` + `nyx_immunite`, puis soumis avec explication claire et boutons Oui / Non)._");
        }
        await envoyerTelegram(chatId, `🧬 _Évolution en cours dans le bac à sable sur \`${partsCode[0]}\` (vérification syntaxe + contrats d'exports + zéro suppression)..._`);
        await afficherFrappeTelegram(chatId);
        try {
          await proposerEvolutionOuFixCode({
            mode: 'evolution',
            cible: partsCode[0],
            objectifOuErreur: partsCode.slice(1).join(' | '),
            chatId
          });
          return;
        } catch (eEvolCode) {
          return await envoyerTelegram(chatId, `⚠️ Évolution rejetée ou impossible : ${eEvolCode.message}`);
        }
      }
      if ((argEvol === 'shadow off' || argEvol === 'actif') && nyxGenome) {
        nyxGenome.setModeShadow(false);
        if (nyxNeuro) nyxNeuro.setModeShadow(false);
        await nyxGenome.persisterAsync();
        if (typeof notifierSyncSubconscientV3 === 'function') notifierSyncSubconscientV3();
        return await envoyerTelegram(chatId, "⚡ *Mode SHADOW désactivé* : MAP-Elites et CTRNN modulent désormais les seuils actifs (Cortex + Subconscient).");
      }
      if ((argEvol === 'shadow on' || argEvol === 'shadow') && nyxGenome) {
        nyxGenome.setModeShadow(true);
        if (nyxNeuro) nyxNeuro.setModeShadow(true);
        await nyxGenome.persisterAsync();
        if (typeof notifierSyncSubconscientV3 === 'function') notifierSyncSubconscientV3();
        return await envoyerTelegram(chatId, "🛡️ *Mode SHADOW activé* : MAP-Elites et CTRNN observent sans écraser les seuils historiques.");
      }
      if (argEvol === 'rollback' && nyxGenome) {
        const okRb = nyxGenome.rollback();
        if (okRb) {
          await nyxGenome.persisterAsync();
          if (typeof notifierSyncSubconscientV3 === 'function') notifierSyncSubconscientV3();
        }
        return await envoyerTelegram(chatId, okRb ? "↩️ *Rollback génome effectué* vers le dernier état sain." : "⚠️ Aucun génome sain de repli vérifié.");
      }
      const lignes = ["🧬 *ÉTAT ÉVOLUTIF DE NYX (V3 — CORTEX + SUBCONSCIENT)*"];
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
      if (nyxCounterfactual && typeof nyxCounterfactual.getResume === 'function') {
        const rCf = nyxCounterfactual.getResume();
        lignes.push(`• *Contrefactuel :* ${rCf.fragmentsActifs} fragments actifs · ${rCf.mutationsValidees} mutation(s) validée(s)${rCf.derniereMutation ? ` (dernier: \`${rCf.derniereMutation.cible}\`)` : ""}`);
      }
      lignes.push("\n_Commandes : `/evol step` · `/evol reve` · `/evol code <fichier.js> | <objectif>` · `/evol shadow on|off` · `/evol rollback` · `/selfheal fix`_");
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
        const j = nyxMesh.creerJob('map_elites_batch', {
          generations: 25,
          genomeState: nyxGenome ? nyxGenome.exporterEtat() : null,
          episodes: nyxEpisodes ? nyxEpisodes.echantillonnerReplay({ taille: 64, ratioRecent: 0.7 }) : [],
          requestedAt: Date.now()
        });
        return await envoyerTelegram(chatId, `🧩 *Job Mesh MAP-Elites créé :* \`${j.id}\` (25 générations + épisodes réels) — dès que ton PC le termine, l'archive évoluée est réimportée automatiquement.`);
      }
      const rM = nyxMesh.getResume();
      const listeN = rM.nodes.length
        ? rM.nodes.map(n => `• ${n.status === 'online' ? '🟢' : '⚪'} \`${n.nodeId}\` (${n.role} · ${n.vramGo} Go VRAM · Godot=${n.meta?.godotAvailable ? (n.meta.godotVersion || 'OK') : 'non'} · vu il y a ${n.ageSec}s)`).join('\n')
        : '• _Aucun nœud local connecté (lance `nyx_local_node.js` sur ton PC)._';
      return await envoyerTelegram(chatId, `🌐 *NYX MESH (FÉDÉRATION CLOUD/LOCAL)*\n• Horloge CRDT : ${rM.clock} · Clés : ${rM.crdtKeys}\n• Jobs : ${rM.jobs.pending} en attente · ${rM.jobs.running} en cours · ${rM.jobs.done} terminés\n${listeN}\n\n_Astuce : \`/mesh job\` pour pousser un calcul lourd vers le PC._`);
    }

    if (/^[\/!]selfheal(?:\s+(.*))?$/i.test(texteMessageClavier.trim())) {
      if (!nyxSelfHeal) return await envoyerTelegram(chatId, "⚠️ Module `nyx_selfheal.js` non chargé.");
      const argSh = texteMessageClavier.trim().replace(/^[\/!]selfheal\s*/i, '').trim();
      if (/^(?:fix|reparer|réparer|auto)(?:\s+|$)/i.test(argSh)) {
        if (typeof proposerEvolutionOuFixCode !== 'function') {
          return await envoyerTelegram(chatId, "⚠️ Pipeline d'auto-réparation non injecté.");
        }
        const resteSh = argSh.replace(/^(?:fix|reparer|réparer|auto)\s*/i, '').trim();
        const partsSh = resteSh ? resteSh.split('|').map(s => s.trim()).filter(Boolean) : [];
        await envoyerTelegram(chatId, "🩺 _Diagnostic & synthèse d'un correctif vérifié en bac à sable (`nyx_selfheal` + `nyx_immunite`)..._");
        await afficherFrappeTelegram(chatId);
        try {
          await proposerEvolutionOuFixCode({
            mode: 'selfheal',
            cible: partsSh[0] || '',
            objectifOuErreur: partsSh.slice(1).join(' | ') || '',
            chatId
          });
          return;
        } catch (eShFix) {
          return await envoyerTelegram(chatId, `⚠️ Auto-réparation non émise : ${eShFix.message}`);
        }
      }
      const rap = nyxSelfHeal.auditerErreursRecurrentes();
      const errs = rap.erreursRecurrentes.length
        ? rap.erreursRecurrentes.map(e => `• [${e.contexte}] (${e.occurrences}x) ${e.erreur}`).join('\n')
        : '• _Aucune erreur récurrente détectée._';
      return await envoyerTelegram(chatId, `🩺 *AUTO-RÉPARATION & INVARIANTS*\n• Statut : *${rap.statut.toUpperCase()}* · Immunité : ${rap.scoreImmunite ?? 'N/A'}/100\n${errs}\n\n_Astuce : \`/selfheal fix\` pour générer un correctif vérifié sur la principale erreur récurrente (ou \`/selfheal fix <fichier.js> | <bug>\`), soumis avec boutons **Oui / Non**._`);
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

    if (/^[\/!](?:aide|help|commandes)$/i.test(texteMessageClavier.trim())) {
      const msgAide = [
        "🧭 *COMMANDES & ORGANES DE NYX*",
        "",
        "*Vie, Cœur & Mémoire*",
        "• `/nyx` (`/pouls`) : état intérieur, besoins vitaux, obsessions & convictions",
        "• `/coeur [reset]` (`/ecg`) : tracé ECG `.svg`, chimie hormonale & acquittement HMAC",
        "• `/reve` · `/purge_reves` : plongée onirique ou purge des archives de rêves",
        "• `/memoriser <fait>` · `/apprendre` : graver un souvenir ou consolider le carnet",
        "• `/dispo` : voir ou régler ta fenêtre de disponibilité (Ne Pas Déranger)",
        "",
        "*Lecture, Monde & Création*",
        "• `/lire [thème]` · `/lire_suite` · `/lecture` : bibliothèque autonome",
        "• `/livre [pdf|md|verifier|illustrer|reviser]` : vrai livre PDF illustré, audit & révision",
        "• `/sonde [nom | url]` : veille RSS/web ouverte (0 €)",
        "• `/idee` (`/forge`) · `/bouclier <texte>` : étincelle créative ou tri anti-bruit",
        "",
        "*Atelier 3D, Code, GitHub & Godot 4*",
        "• `/stl <cotes mm>` (`/3mf`) · `/plan <schéma>` : CAO 3D imprimable & plan `.svg`",
        "• `/dropzone` · `/importer_url <lien>` : sas fichiers lourds (jusqu'à 100 Mo)",
        "• `/terminal` · `/term <cmd>` · `/zip [dossier]` : sandbox Linux & export `.zip`",
        "• `/git_status` · `/git_non` · `/git_revert` : file GitHub (validation par bouton Oui/Non) & retour arrière",
        "• `/exec_status` · `/exec_non` : commandes `[EXEC]` en attente de bouton Oui/Non",
        "• `/audit_projet <idée>` · `/projets_nyx` · `/stop_projet` : chantiers supervisés",
        "• `/godot` · `/godot_scaffold [nom]` · `/godot_qa [nom]` : atelier & QA Godot 4",
        "",
        "*Diagnostic, Immunité & Évolution V3*",
        "• `/diag` : test actif en direct (Telegram, Firebase, Supabase, IPC Subconscient, RAM, LLM)",
        "• `/immunite` · `/selfheal [fix]` : 22 contrats modules, erreurs récurrentes & auto-patch sandbox",
        "• `/suite [clear]` · `/relais` · `/voix [reset]` · `/eco [on|off]` : réserve de suite, relais LLM, voix & mode éco",
        "• `/evol [step|reve|code|shadow on|off|rollback]` · `/mesh [job]` : MAP-Elites, CTRNN & Mesh PC"
      ].join("\n");
      return await envoyerTelegram(chatId, msgAide);
    }

    if (/^[\/!](?:diag|diagnostic)$/i.test(texteMessageClavier.trim())) {
      await afficherFrappeTelegram(chatId);
      const tStart = Date.now();
      const memProc = process.memoryUsage();
      const rssCortexMo = Math.round(memProc.rss / 1048576);
      const heapCortexMo = Math.round(memProc.heapUsed / 1048576);

      const tgToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
      const probeTelegram = async () => {
        if (!tgToken) return { ok: false, detail: 'token absent' };
        const t0 = Date.now();
        try {
          const r = await axios.get(`https://api.telegram.org/bot${encodeURIComponent(tgToken)}/getMe`, { timeout: 4000 });
          return { ok: Boolean(r.data?.ok), ms: Date.now() - t0, user: r.data?.result?.username || 'bot' };
        } catch (e) {
          return { ok: false, ms: Date.now() - t0, detail: e.message };
        }
      };

      const probeFirebase = async () => {
        if (!FIREBASE_DB_URL) return { ok: false, detail: 'FIREBASE_DB_URL absent' };
        const t0 = Date.now();
        try {
          await axios.get(`${FIREBASE_DB_URL}/nyx/volition.json`, { timeout: 4000 });
          return { ok: true, ms: Date.now() - t0 };
        } catch (e) {
          return { ok: false, ms: Date.now() - t0, detail: e.message };
        }
      };

      const probeSupabase = async () => {
        if (!supabase) return { ok: false, detail: 'client non configuré' };
        const t0 = Date.now();
        try {
          const { count, error } = await supabase.from('nyx_souvenirs').select('id', { count: 'exact', head: true });
          if (error) return { ok: false, ms: Date.now() - t0, detail: error.message };
          return { ok: true, ms: Date.now() - t0, count: count ?? '?' };
        } catch (e) {
          return { ok: false, ms: Date.now() - t0, detail: e.message };
        }
      };

      const probeSub = async () => {
        if (typeof pingSubconscientIpc !== 'function') return { ok: false, detail: 'pont IPC non injecté' };
        return await pingSubconscientIpc(2500);
      };

      const [rTg, rFb, rSb, rSub] = await Promise.all([
        probeTelegram(),
        probeFirebase(),
        probeSupabase(),
        probeSub()
      ]);

      const santeP = typeof getSantePersistance === 'function' ? getSantePersistance() : null;
      const imm = nyxImmunite || require('./nyx_immunite');
      const rapImm = imm.verifierSysteme({ etat: getEtatProfond(), inclureLoadTest: false });
      const clesConf = [
        process.env.VENICE_API_KEY ? 'Venice' : null,
        (process.env.GEMINI_API_KEY_FREE || process.env.GEMINI_API_KEY) ? 'Gemini' : null,
        process.env.GROQ_API_KEY ? 'Groq' : null,
        process.env.OPENROUTER_API_KEY ? 'OpenRouter' : null,
        process.env.MISTRAL_API_KEY ? 'Mistral' : null,
        process.env.TAVILY_API_KEY ? 'Tavily' : null,
        process.env.GITHUB_TOKEN ? 'GitHub' : null
      ].filter(Boolean);

      const rEp = (nyxEpisodes && typeof nyxEpisodes.getResume === 'function') ? nyxEpisodes.getResume() : null;
      const rMesh = (nyxMesh && typeof nyxMesh.getResume === 'function') ? nyxMesh.getResume() : null;
      const rssTotalMo = rssCortexMo + (Number(rSub?.rssMo) || 0);

      const lignesDiag = [
        `🩺 *DIAGNOSTIC TEMPS RÉEL NYX* _(${Date.now() - tStart} ms)_`,
        "",
        `• *Telegram API :* ${rTg.ok ? `🟢 OK (@${rTg.user} · ${rTg.ms} ms)` : `🔴 KO (${rTg.detail})`}`,
        `• *Firebase RTDB :* ${rFb.ok ? `🟢 OK (${rFb.ms} ms)` : `🔴 KO (${rFb.detail})`}${santeP ? ` _(${santeP.firebase.okCount}✓/${santeP.firebase.errCount}✗)_` : ""}`,
        `• *Supabase pgvector :* ${rSb.ok ? `🟢 OK (${rSb.ms} ms · ${rSb.count} souvenirs)` : `🔴 KO (${rSb.detail})`}${santeP ? ` _(${santeP.supabase.okCount}✓/${santeP.supabase.errCount}✗)_` : ""}`,
        `• *Subconscient IPC :* ${rSub.ok ? `🟢 Vivant (PID ${rSub.pid} · ping ${rSub.latenceMs} ms · RSS ${rSub.rssMo} Mo)` : `🟠 ${rSub.raison || rSub.detail || 'injoignable'}`}`,
        `• *Mémoire Render :* Cortex ${rssCortexMo} Mo (heap ${heapCortexMo} Mo) + Worker ${Number(rSub?.rssMo) || 0} Mo = *${rssTotalMo} / 512 Mo*`,
        `• *Immunité Code :* ${rapImm.ok ? '🟢' : '🔴'} *${rapImm.score}/100* (${Object.values(rapImm.contrats || {}).filter(c => c.present && c.ok).length} contrats OK · ${rapImm.cycles.length} cycle)`,
        `• *Clés & Relais :* ${clesConf.join(', ') || 'aucune'} · /eco=${getEtatProfond().modeEco ? 'ON' : 'OFF'}${rEp ? ` · circuits ouverts=${rEp.ouverts}/${rEp.modelesSuivis} · liens causaux=${rEp.liensCausaux}` : ""}`,
        `• *Mesh PC & Chantier :* ${rMesh ? `${rMesh.nodesOnline}/${rMesh.nodesTotal} PC en ligne` : 'inactif'} · Projet actif=${projetManager?.estProjetActif() ? `oui (${projetManager.projet.nom})` : 'non'}`
      ];
      return await envoyerTelegram(chatId, lignesDiag.join("\n"));
    }

    if (/^[\/!]git_revert$/i.test(texteMessageClavier.trim())) {
      if (typeof preparerRevertDernierPush !== 'function') {
        return await envoyerTelegram(chatId, "⚠️ Fonction `preparerRevertDernierPush` non disponible.");
      }
      await afficherFrappeTelegram(chatId);
      try {
        const demRev = await preparerRevertDernierPush();
        const clav = typeof garantirClavierValidationOuiNon === 'function' ? garantirClavierValidationOuiNon(demRev) : null;
        const txtRev = typeof construireTexteCarteValidationClaire === 'function'
          ? construireTexteCarteValidationClaire(demRev, demRev.explicationNyx)
          : `↩️ *Revert prêt (${demRev.id})* sur \`${demRev.repo}/${demRev.chemin}\` — clique sur Oui pour restaurer.`;
        return await envoyerTelegram(chatId, txtRev, clav ? { reply_markup: clav } : {});
      } catch (eRev) {
        return await envoyerTelegram(chatId, `⚠️ ${eRev.message}`);
      }
    }

    if (/^[\/!]exec_(?:status|pending)$/i.test(texteMessageClavier.trim())) {
      if (typeof listerCommandesExecEnAttente !== 'function') {
        return await envoyerTelegram(chatId, "ℹ️ File `[EXEC]` non disponible.");
      }
      const fileE = await listerCommandesExecEnAttente();
      if (!fileE || fileE.length === 0) {
        return await envoyerTelegram(chatId, "ℹ️ Aucune commande `[EXEC]` en attente de validation.");
      }
      for (const demE of fileE) {
        await envoyerTelegram(
          chatId,
          `🛡️ *COMMANDE SHELL EN ATTENTE (${demE.id})*\n• *Commande :* \`${demE.cmd}\`\n• *Contexte :* ${demE.explicationNyx}`,
          {
            reply_markup: {
              inline_keyboard: [[
                { text: `✅ Oui — Exécuter (${demE.id})`, callback_data: `exec_ok:${demE.id}` },
                { text: "🛑 Non — Annuler", callback_data: `exec_non:${demE.id}` }
              ]]
            }
          }
        );
      }
      return;
    }

    if (/^[\/!]exec_non$/i.test(texteMessageClavier.trim())) {
      if (typeof annulerCommandeExecEnAttente !== 'function') {
        return await envoyerTelegram(chatId, "ℹ️ File `[EXEC]` non disponible.");
      }
      const ann = await annulerCommandeExecEnAttente();
      return await envoyerTelegram(chatId, ann ? `🛑 *Commande shell annulée :* \`${ann.cmd}\`.` : "ℹ️ Aucune commande `[EXEC]` en attente.");
    }

      commandeTraitee = false;
    })();
    return commandeTraitee;
  };
}

module.exports = { createCommandesHandler };
