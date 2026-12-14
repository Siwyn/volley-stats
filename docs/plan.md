# Volley Stats — plan de construction

**Spec :** `docs/design.md`. HTML/CSS/JS sans dépendance, modules ES, tests `node --test`.

## Fichiers
- `logique.js` : fonctions pures (moyennes, matrice réc → passe, passes anormales, évolution, tendance, validation de l'effectif, étape suivante). Testé par `logique.test.js`.
- `app.js` : état (localStorage `volley-stats-v1`), rendu des écrans, saisie.
- `index.html`, `style.css` : coquille 100dvh, `overflow: hidden`, barre d'onglets en bas.
- `manifest.webmanifest`, `sw.js`, `icone-180.png`, `icone-512.png` : installation et hors ligne.

## Étapes
1. `logique.js` + tests (test d'abord).
2. Équipe : équipes, effectif (14 max, 2 libéros max, 6 titulaires non libéros), données (export / import).
3. Match : saisie RÉC › PAS › ATT, libéro exclu de l'attaque, réc 1 = fin, annuler.
4. Stats du match : onglets Réc / Pas / Att / Lien.
5. Historique : courbes sur 10 matchs, ◀ ▶, jauges et tendance.
6. PWA : manifest, service worker, icônes.
7. Vérif en 375×667 et 390×844 : aucun défilement (`scrollHeight <= clientHeight` sur chaque écran).

## Points à surveiller
- Effectif plein (14 joueurs) : doit tenir sans défiler.
- Équipe sans passeur titulaire : la passe démarre sans présélection.
- Match sans aucune note : les stats affichent « pas encore de données ».
- Import d'un fichier invalide : refusé, données existantes intactes.
- Un joueur supprimé apparaît encore dans l'historique : on garde son prénom dans le match.
