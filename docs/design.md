# Volley Stats — design (validé le 2026-12-14)

## Pourquoi
Noter vite, en direct au bord du terrain, la qualité des réceptions, passes et attaques (1 à 5),
et voir le lien entre elles : une passe à 1 après une réception à 5 n'est pas normale.

## Contraintes
- PWA installable sur iPhone (Safari → Sur l'écran d'accueil), hors ligne, gratuite.
- **Aucun défilement** : chaque écran tient dans un téléphone ; le surplus va dans des onglets ou des flèches ◀ ▶.
- Pas de curseur à glisser : tout se fait au tap.
- Données sur le téléphone uniquement (localStorage) + export / import d'un fichier JSON.

## Approches considérées
- Supabase (comptes en ligne) : écarté pour la v1, plus long, projet gratuit mis en pause si inutilisé.
- Firebase : idem.
- **Stockage local** (retenu) : le plus simple, gratuit ; les comptes pourront venir plus tard.

## Écrans
1. **Équipes** : créer / choisir / supprimer une équipe (remplace la connexion).
2. **Effectif** : jusqu'à 14 joueurs (numéro, prénom, poste : passeur, réceptionneur-attaquant, central, pointu, libéro),
   6 titulaires, 1 passeur, 0 à 2 libéros.
3. **Composition** au début de chaque set : passeur, sa zone, puis les zones suivantes dans l'ordre
   P / R4 / C / Pt / R4 / C, le libéro (choisi s'il y en a 2), et qui sert. Raccourci « même composition qu'au set précédent ».
4. **Match** : terrain par zones (4 3 2 / 5 6 1), score, service. Un point = RÉC (ou DÉF si on sert) › PAS › ATT › DÉF › PAS…
   jusqu'à « Point pour nous » ou « Point pour eux ». Rotation automatique quand on reprend le service.
   Fin de set proposée à 25 (15 au 5e) avec 2 points d'écart. Annuler défait la dernière note, puis le dernier point.
   Ordinateur : 1–5 note, + / − point, ⌫ annuler.
5. **Stats du match** : onglets Réc / Déf / Pas / Att / Lien. Lien = tableau 5×5 réception → passe (ou défense → passe)
   et compteur de passes anormales (≥ 4 puis passe ≤ 2) par passeur. Suppression du match (🗑).
5. **Historique** : courbe par joueur sur les 10 derniers matchs (◀ ▶ pour remonter), jauges et tendance ↑ ↓.
6. **Réglages** : export / import.

## Règles du libéro appliquées
- Maximum 2 par équipe, un seul sur le terrain par set.
- Remplace le central de la ligne arrière (zones 5, 6, 1), sauf quand ce central est au service.
- Peut réceptionner, défendre et faire la passe, **ne peut pas attaquer** : sa tuile est grisée à l'étape attaque.

## Hors périmètre v1
Comptes en ligne, accès joueurs, score du match, partage, rotations.

## Choix laissés au constructeur
HTML/CSS/JS sans framework ni build ; graphiques en SVG faits main ; service worker minimal pour le hors ligne.
