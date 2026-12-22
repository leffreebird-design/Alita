# Guide d'intégration — Nyx V3 Carbon Pack (16 fichiers complets)

## Contenu de `nyx_v3_carbon_pack.zip` (racine du dépôt)

### 10 modules existants corrigés, durcis et câblés V3
1. **`ecoute.js`** : câblage complet V3 (`nyx_immunite`, `nyx_episodes`, `nyx_genome`, `nyx_neuro`), singleton `createCommandesHandler` avec logs `[CMD OK]`/`[CMD NON RECONNUE]`, repli gratuit résilient du SAS silencieux, suppression du modèle Groq codé en dur (`llama-3.1-8b-instant`) dans `/api/voix`, rechargement de `disponibilite_doc`/`bibliotheque_pause`/`genome`/`neuro`, injection de `nonDitPrecedent` et `facteurLongueur`, transmission de `maxTokens` à `ProjectManager` et `getEtatProfond`/`getMemoireCourte` à Godot.
2. **`nyx_llm.js`** : plafonnement de la boucle Gemini chat à 3 modèles (au lieu des 30 découverts), priorisation `flash`/`flash-lite` sur clé gratuite, `thinking_budget: 0` réservé aux Flash 2.5/3/4 avec retry auto HTTP 400, filtrage strict des IDs OpenRouter (`~...` exclus), 5 essais OpenRouter sans verrouillage global prématuré, découverte Groq à 2 paliers + refresh forcé anti-quarantaine totale, circuit breakers partagés Cortex/Worker + Bandit UCB1, désactivation de Tension Shield V2 sur les commandes `/...`, respect de `/eco` sur `appelerCascadeCode`.
3. **`nyx_commandes.js`** : `/immunite` (et alias `/imunite`, `/sante`, `/check`), `/relais` (état en direct des circuit breakers LLM), `/evol` (`step`, `shadow on|off`, `rollback`), `/dispo` compatible `mode`/`jusquaHeure`, `/livre`, `/zip`, `/coeur` enrichi, `/projets_nyx` multi-schéma, `/importer_url` multiformat.
4. **`nyx_perception.js`** : `pulserCoeur()` préservant le sceau HMAC-SHA256, `maxContentLength: 512 Ko`, encapsulation anti-injection.
5. **`lecture.js`** : encapsulation anti-injection des chapitres, quota Tavily, nettoyage JSON, marque-pages `bibliothequePause`.
6. **`nyx_terminal.js`** : auth `Bearer` stricte (sans `?token=`), anti-symlink `realpathSync`, `setErrorListener`, route `GET /api/terminal/zip`.
7. **`nyx_cao_formats.js`** : plafonds ZIP cumulés (`120` entrées, `120 Mo`), évitement du double CSG, `compresserDossierEnZipBuffer`.
8. **`nyx_project_manager.js`** : `MATRICE_COMPETENCES` 2026, respect `/eco`, hooks `onError`/`onEpisode`.
9. **`atelier.js`** : CSG + `.3mf` sur `[3D_STL]`/`[3D_3MF]`/`[CAO_3D]`, respect `/eco` sur Venice et OCR PDF Gemini, suppression du `delete mission.json` parasite.
10. **`reve.js`** : anti-répétition `blocTerritoires` actif + `appelerLlmGratuit`.

### 6 nouveaux fichiers V3
- **`nyx_immunite.js`** (contrats d'exports incluant `nyx_coeur.js`, `nyx_llm.js`, `nyx_project_manager.js`, `reve.js`...)
- **`nyx_episodes.js`** (épisodes 22D, circuit breakers partagés, bandit UCB1, replay 70/30, graphe causal)
- **`nyx_genome.js`** (MAP-Elites 4×4, co-évolution critique, sceau HMAC, shadow mode + rollback)
- **`nyx_neuro.js`** (CTRNN `Float64Array` 22→32→9, plasticité hebbienne neuromodulée, surprise prédictive, coupe-circuit `dnd`)
- **`nyx_episodes_schema.sql`** (schéma Supabase idempotent)
- **`INTEGRATION_NYX_V3.md`** (ce guide)

## Déploiement rapide en 1 passe
1. Glisser-déposer les fichiers à la racine du dépôt GitHub en un seul commit (`nyx_coeur.js` n'est volontairement pas dans le zip pour rester intact).
2. Exécuter `nyx_episodes_schema.sql` dans Supabase SQL Editor si pas encore fait.
3. Tester `/immunite`, `/relais` et `/evol` sur Telegram une fois Render au vert.
