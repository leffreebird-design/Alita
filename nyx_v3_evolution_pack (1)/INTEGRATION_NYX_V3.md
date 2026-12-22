# Guide d'intégration — Nyx V3 (Pack Correctifs + Évolution + Immunité)

## Contenu de l'archive `nyx_v3_evolution_pack.zip`

### A. 8 modules existants corrigés et durcis (remplacement direct à l'identique)
1. **`nyx_perception.js`** : passage obligatoire par `pulserCoeur()` pour ne plus casser la signature HMAC-SHA256 du cœur ; `maxContentLength: 512 Ko` (à la place de `maxBytes` ignoré par axios) ; encapsulation anti-injection des flux RSS/web ; hook optionnel `onEpisode`.
2. **`lecture.js`** : encapsulation anti-injection du texte des livres ; quota quotidien Tavily (12/jour par défaut ou branchable sur le compteur global) ; nettoyage `<think>` et fences Markdown avant `JSON.parse` ; affichage des marque-pages en pause (`bibliothequePause`) dans le prompt ; nouvelle méthode `listerPause()` ; hook optionnel `onEpisode`.
3. **`nyx_terminal.js`** : suppression de l'auth par `?token=` (Bearer uniquement) ; protection anti-symlink via `fs.realpathSync()` ; export de `resoudreCheminWorkspace` et `setErrorListener()` ; nouvelle route authentifiée `GET /api/terminal/zip?dir=...`.
4. **`nyx_cao_formats.js`** : plafonds ZIP globaux (`120` entrées max, `120 Mo` cumulés, vérification taille décompressée) ; suppression du double calcul CSG quand OpenSCAD CLI génère déjà STL + 3MF ; nouvelle fonction `compresserDossierEnZipBuffer()`.
5. **`nyx_project_manager.js`** : `MATRICE_COMPETENCES` mise à jour (sandbox `/tmp/nyx_workspace`, CAO CSG/`.3mf`, GitHub HITL, Godot 4, mode `/eco`, sobriété ~3 Go VRAM si cible locale) ; respect du mode `/eco` avant d'appeler Venice ; suppression du code mort `traiterRetourBen()` ; parsing JSON durci (`<think>` + fences) ; hooks optionnels `onError` et `onEpisode`.
6. **`atelier.js`** : suppression du `axios.delete('/nyx/mission.json')` parasite dans l'upload Supabase ; `[3D_STL]`, `[3D_3MF]` et `[CAO_3D]` passent par `genererPiece3DAvancee()` (CSG + `.3mf` + `.scad`) avec secours legacy ; respect du mode `/eco` pour Venice ; `extraireTextePdfBuffer()` respecte `/eco`, découvre dynamiquement les modèles vision Gemini et branche les hooks de quota de `nyx_etat.js` s'ils existent ; export `exporterDossierWorkspaceZip()`.
7. **`nyx_commandes.js`** : cohérence `/eco status` ; `/coeur` affiche `empathie`, `indignation`, `fatigueOrganique`, `poidsHormonaux` et alertes `interoception` ; `/projets_nyx` supporte les deux schémas (`score_total` et `etape`/`fichier_mvp`) ; `/importer_url` gère aussi `.pdf`, `.docx`, `.zip`, `.gz` et fichiers texte/code ; `raviverFlammeLecture` appelée sur `/lecture` et `/lire_suite` ; nouvelles commandes `/livre`, `/dispo`, `/zip <dossier>`, `/immunite` et `/evol`.
8. **`reve.js`** : réactivation de `blocTerritoires` pour empêcher la répétition des décors récents sur `/reve`.

### B. 6 nouveaux fichiers V3 (0 token payant, RAM maîtrisée)
- **`nyx_immunite.js`** : vérification de syntaxe sans exécution (`vm.Script`), contrôle des exports obligatoires (attrape un `calculerModulationSomatique is not a function` avant le déploiement), détection de `require()` circulaires et audit des bornes du cœur. CLI : `node nyx_immunite.js`.
- **`nyx_episodes.js`** : journal d'épisodes `(state_vec, action, delayed_reward)`, circuit breakers persistants (`CLOSED`/`OPEN`/`HALF_OPEN`), bandit contextuel UCB/Beta pour le routage LLM gratuit, replay anti-oubli catastrophique (70 % récent / 30 % saillant ancien), graphe causal léger et suivi de quota Gemini partagé de secours.
- **`nyx_genome.js`** : génome de 28 paramètres bornés, archive MAP-Elites `4x4` (16 niches comportementales), population critique co-évolutive anti-Goodhart, gènes de prompts lents, sceau HMAC-SHA256, mode `shadow` par défaut et rollback `Last Known Good`.
- **`nyx_neuro.js`** : petit réseau CTRNN continu en `Float64Array` (`22 -> 32 -> 9`, ~36 Ko RAM), plasticité hebbienne neuromodulée (dopamine, cortisol, ocytocine, indignation), tête prédictive de surprise (inférence active), coupe-circuit déterministe `dnd`, mode `shadow` par défaut.
- **`nyx_episodes_schema.sql`** : schéma Supabase idempotent (`nyx_episodes`, `nyx_llm_health`, `nyx_causal_edges`, `nyx_genome_versions`, `nyx_mesh_nodes`).

## Ordre d'installation recommandé

1. Exécuter `nyx_episodes_schema.sql` dans le SQL Editor Supabase.
2. Remplacer les 8 fichiers existants sur GitHub depuis la racine du zip et ajouter les 4 nouveaux modules `.js`.
3. Tester en local ou Shell Render : `node nyx_immunite.js` (doit sortir code `0`).
4. Vérifier que `nyx_coeur.js` n'a pas été écrasé (il reste inchangé, SHA-256 `709b97c92aed`).

## Points restant à câbler dans les fichiers non présents dans cette session

Les 6 fichiers ci-dessous n'étaient plus présents dans l'environnement de travail ; dès que tu me les renvoies, je les patche proprement de la même manière :

1. **`ecoute.js`** :
   - Transmettre le 3e argument `maxTokens` dans `appelLLM: async (sys, prompt, maxTok) => appelerCascadeCode(sys, [], prompt, maxTok || 1400)` pour `ProjectManager`.
   - Passer `getEtatProfond` et `getMemoireCourte` à `monterRoutesGodot()`.
   - Brancher `nonDitPrecedent`, `modSomFlux.facteurLongueur`, `obtenirMoyenneLongueurDoc()` et `raviverFlammeLecture()`.
   - Instancier `nyxEpisodes`, `nyxGenome`, `nyxNeuro`, `nyxImmunite` et les passer dans `createCommandesHandler(...)`.
   - Appeler `nyxImmunite.verifierSysteme({ etat: getEtatProfond() })` au boot (alerte Telegram si critique).
   - Brancher `setErrorListener()` de `nyx_terminal.js` vers `enregistrerErreurTechnique`.
2. **`nyx_subconscient.js`** :
   - Unifier `execSync` dans `menerProjetsAutonomesNyx()` avec `executerCommandeTerminal()` + journalisation `memoireErreurs`.
   - Rebrancher `evaluerLuciditeProjetSubconscient()`.
   - Lever le verrou `VENICE_API_KEY` sur les mutations de convictions si mode `/eco` gratuit assumé.
   - Recharger `bibliotheque_pause` et lancer la boucle nocturne `nyxGenome.evoluerGeneration(nyxEpisodes.echantillonnerReplay())` + `nyxNeuro.step()`.
   - Utiliser `nettoyerSvgSecurise()` dans `genererPlanSvg()` du worker et la courbe d'oubli exponentielle dans `fouillerMemoireVectorielle()`.
3. **`nyx_etat.js`** :
   - Recharger `/nyx/bibliotheque_pause.json` au boot.
   - Exposer les 5 helpers de quota Gemini partagés (ou déléguer à `nyx_episodes.js`).
4. **`nyx_llm.js`** :
   - Corriger la condition `modePave && !OPENROUTER_API_KEY && GROQ_API_KEY`.
   - Brancher `nyxEpisodes.estModeleDisponible()`, `choisirModeleOptimal()` et `enregistrerResultatLlm()` dans la cascade gratuite.
5. **`nyx_github.js`** :
   - Inverser `GITHUB_DEFAULT_REPO || repoBrut` pour autoriser le ciblage d'un autre dépôt explicite.
   - Lancer `nyxImmunite.verifierSysteme()` avant d'approuver un push sur les fichiers JS du noyau.
6. **`nyx_godot.js`** :
   - Relier `/api/godot/tick` à `getEtatProfond()` / `getMemoireCourte()` et au flux d'épisodes/cœur.
