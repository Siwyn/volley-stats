import {
  GESTES, MAX_JOUEURS, ORDRE_COMPO, moyennes, matriceLien, passesAnormales, paires, estAnormale,
  evolution, tendance, validerEffectif, etapeSuivante, premiereTouche, joueursEligibles,
  compoDepuisPasseur, etatSet, terrain, vainqueurSet,
} from './logique.js';

const CLE = 'volley-stats-v2';
const NOMS = { rec: 'Réception', def: 'Défense', pas: 'Passe', att: 'Attaque' };
const COURTS = { rec: 'RÉC', def: 'DÉF', pas: 'PAS', att: 'ATT' };
const POSTES = { P: 'Passeur', R4: 'Récep.-att.', C: 'Central', Pt: 'Pointu', L: 'Libéro' };
const ORDRE_ZONES = [4, 3, 2, 5, 6, 1]; // avant : 4 3 2, arrière : 5 6 1 (vu depuis notre camp)
const COULEURS = ['#fb8500', '#3a6ee8', '#2a9d4b', '#e63946', '#8338ec', '#0fa3b1', '#c99a00', '#ff5d8f',
  '#6b7280', '#14213d', '#8ac926', '#b5651d', '#00b4d8', '#9d4edd'];
const FENETRE = 10;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const id = () => Math.random().toString(36).slice(2, 10);
const fmt = (x) => x == null ? '–' : x.toFixed(1);
const classeNote = (x) => x == null ? '' : `c${Math.min(5, Math.max(1, Math.round(x)))}`;
const plur = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// ---------- État ----------
let etat = charger();
const ui = { onglet: 'match', geste: 'rec', joueur: null, compo: null, statsMatch: null, statsGeste: 'rec', lienDe: 'rec',
  histoGeste: 'rec', histoFin: null, histoVisibles: null, equipeVue: 'effectif' };

function charger() {
  try {
    const e = JSON.parse(localStorage.getItem(CLE));
    if (estEtatValide(e)) return e;
  } catch { /* stockage vide ou abîmé : on repart de zéro */ }
  return { equipes: [], active: null };
}
const sauver = () => localStorage.setItem(CLE, JSON.stringify(etat));

function estEtatValide(e) {
  return e && Array.isArray(e.equipes) && e.equipes.every(q =>
    typeof q.nom === 'string' && Array.isArray(q.joueurs) && Array.isArray(q.matchs) &&
    q.matchs.every(m => m.compos && Array.isArray(m.encours) && Array.isArray(m.echanges) && m.echanges.every(x => Array.isArray(x.touches))));
}

const equipe = () => etat.equipes.find(q => q.id === etat.active);
const matchEnCours = () => equipe()?.matchs.find(m => !m.fini);
const echangesDuSet = (m, s) => m.echanges.filter(e => e.set === s);
const etatCourant = (m) => etatSet(m.compos[m.set], echangesDuSet(m, m.set));
// Pour les stats d'un match en cours, on compte aussi le point pas encore terminé.
const echangesStats = (m) => m.encours.length ? [...m.echanges, { touches: m.encours }] : m.echanges;

function setsGagnes(m) {
  const r = { nous: 0, eux: 0 };
  for (const s of Object.keys(m.compos).map(Number)) {
    const e = etatSet(m.compos[s], echangesDuSet(m, s));
    const v = vainqueurSet(e.nous, e.eux, s) ?? (m.fini || s < m.set ? (e.nous > e.eux ? 'nous' : e.eux > e.nous ? 'eux' : null) : null);
    if (v) r[v]++;
  }
  return r;
}

// Nom d'un joueur, même supprimé depuis : on le retrouve dans les matchs.
function joueurDe(q, jid) {
  return q.joueurs.find(j => j.id === jid)
    ?? [...q.matchs].reverse().flatMap(m => m.joueurs).find(j => j.id === jid)
    ?? { id: jid, num: '?', prenom: 'Inconnu', poste: '' };
}

// ---------- Rendu ----------
function rendre() {
  document.querySelectorAll('#onglets button').forEach(b => b.classList.toggle('actif', b.dataset.onglet === ui.onglet));
  const q = equipe();
  const ecran = $('#ecran');
  if (!q && ui.onglet !== 'equipe') {
    ecran.innerHTML = `<div class="vide"><div style="font-size:48px">🏐</div>
      <p>Commence par créer ton équipe.</p>
      <button class="bouton plein" data-a="nouvelle-equipe">Créer une équipe</button>
      <button class="bouton" data-a="demo">Essayer avec une équipe de démo</button></div>`;
    return;
  }
  ecran.innerHTML = { match: vueMatch, stats: vueStats, histo: vueHisto, equipe: vueEquipe }[ui.onglet](q);
}

function segments(action, options, actif) {
  return `<div class="segments">${Object.entries(options).map(([v, t]) =>
    `<button data-a="${action}" data-v="${v}" class="${v === actif ? 'actif' : ''}">${t}</button>`).join('')}</div>`;
}

// --- Match ---
function vueMatch(q) {
  const m = matchEnCours();
  if (!m) {
    const erreurs = validerEffectif(q.joueurs);
    return `<div class="entete"><h1>${esc(q.nom)}</h1></div>
      <div class="vide"><div style="font-size:48px">🏐</div>
      <p>${plur(q.matchs.length, 'match')} enregistré${q.matchs.length > 1 ? 's' : ''}</p>
      ${erreurs.map(e => `<p class="erreur">${esc(e)}</p>`).join('')}
      <button class="bouton plein" data-a="nouveau-match" ${erreurs.length ? 'disabled' : ''}>Nouveau match</button>
      ${erreurs.length ? '<button class="bouton" data-a="onglet" data-v="equipe">Compléter l’effectif</button>' : ''}</div>`;
  }
  if (!m.compos[m.set]) return vueCompo(q, m);

  const compo = m.compos[m.set];
  const courant = etatCourant(m);
  const surTerrain = terrain(compo, courant);
  const eligibles = new Set(joueursEligibles(surTerrain, ui.geste).map(x => x.j));
  const moy = moyennes(echangesStats(m), ui.geste);
  const sets = setsGagnes(m);
  const zonePasseur = surTerrain.find(x => joueurDe(q, x.j).poste === 'P')?.zone;
  const premier = ui.geste === 'rec' || ui.geste === 'def' ? ui.geste : premiereTouche(courant.service);
  const chaine = m.encours.map(t => `${esc(joueurDe(q, t.j).prenom)} <b class="c${t.n}">${COURTS[t.g][0]}${t.n}</b>`).join(' › ');
  const aide = chaine || (!ui.joueur ? `Touche le joueur qui fait la ${NOMS[ui.geste].toLowerCase()}`
    : `Note la ${NOMS[ui.geste].toLowerCase()} de ${esc(joueurDe(q, ui.joueur).prenom)}`);
  const tuiles = ORDRE_ZONES.map(z => surTerrain.find(x => x.zone === z)).map(x => {
    const j = joueurDe(q, x.j), s = moy.get(x.j);
    return `<button class="tuile ${x.libero ? 'libero' : ''} ${ui.joueur === x.j ? 'choisi' : ''}"
      data-a="joueur" data-v="${x.j}" ${eligibles.has(x.j) ? '' : 'disabled'}>
      <span class="zone">${x.zone}</span>
      <span class="num">#${esc(j.num)} ${j.poste}</span><span class="nom">${esc(j.prenom)}</span>
      <span class="moy ${classeNote(s?.moy)}">${fmt(s?.moy)}</span></button>`;
  });
  return `<div class="entete"><h1>vs ${esc(m.adversaire)} <small>· set ${m.set} · sets ${sets.nous}–${sets.eux}${zonePasseur ? ` · passeur en ${zonePasseur}` : ''}</small></h1>
      <button class="bouton sombre" data-a="terminer">Fin</button></div>
    <div class="score">
      <span class="equipe-score">${courant.service === 'nous' ? '<i>🏐</i>' : ''}Nous</span>
      <b>${courant.nous}</b><span class="tiret">–</span><b>${courant.eux}</b>
      <span class="equipe-score">Eux${courant.service === 'eux' ? '<i>🏐</i>' : ''}</span></div>
    <div class="etapes">
      <button data-a="etape" data-v="${premier}" class="${ui.geste === premier ? 'actif' : ''}">${COURTS[premier]}</button>
      ${['pas', 'att'].map(g => `<button data-a="etape" data-v="${g}" class="${g === ui.geste ? 'actif' : ''}">${COURTS[g]}</button>`).join('')}</div>
    <div class="terrain">${tuiles.join('')}</div>
    <div class="aide chaine">${aide}</div>
    <div class="notes">${[1, 2, 3, 4, 5].map(n =>
      `<button class="n${n}" data-a="note" data-v="${n}" ${ui.joueur ? '' : 'disabled'}>${n}</button>`).join('')}</div>
    <div class="points">
      <button class="bouton" data-a="annuler" title="Annuler (⌫)" ${m.encours.length || echangesDuSet(m, m.set).length ? '' : 'disabled'}>↶</button>
      <button class="bouton point-nous" data-a="point" data-v="nous" title="Raccourci : +">Point pour nous</button>
      <button class="bouton point-eux" data-a="point" data-v="eux" title="Raccourci : −">Point pour eux</button></div>
    <div class="aide ordi">Clavier : 1–5 note · + point pour nous · − point pour eux · ⌫ annuler</div>`;
}

function choisirEtape(geste) {
  ui.geste = geste;
  ui.joueur = null;
  if (geste !== 'pas') return;
  // Présélection du passeur, sauf s'il vient de toucher le ballon.
  const q = equipe(), m = matchEnCours();
  const p = terrain(m.compos[m.set], etatCourant(m)).find(x => joueurDe(q, x.j).poste === 'P');
  if (p && m.encours.at(-1)?.j !== p.j) ui.joueur = p.j;
}

function noter(n) {
  const q = equipe(), m = matchEnCours();
  const j = joueurDe(q, ui.joueur);
  if (!m.joueurs.some(x => x.id === j.id)) m.joueurs.push({ id: j.id, num: j.num, prenom: j.prenom, poste: j.poste });
  m.encours.push({ g: ui.geste, j: j.id, n });
  choisirEtape(etapeSuivante(ui.geste));
  sauver();
}

function marquer(gagne) {
  const m = matchEnCours();
  m.echanges.push({ set: m.set, service: etatCourant(m).service, touches: m.encours, gagne });
  m.encours = [];
  sauver();
  const e = etatCourant(m);
  const v = vainqueurSet(e.nous, e.eux, m.set);
  if (v && confirm(`Set ${m.set} ${v === 'nous' ? 'gagné' : 'perdu'} ${e.nous}–${e.eux}. Passer au set suivant ?`)) {
    const sets = setsGagnes(m);
    if (Math.max(sets.nous, sets.eux) === 3 && confirm(`Match ${sets.nous > sets.eux ? 'gagné' : 'perdu'} ${sets.nous}–${sets.eux}. Le terminer ?`))
      return terminerMatch();
    m.set++; ui.compo = null; sauver();
    return;
  }
  choisirEtape(premiereTouche(e.service));
}

function annuler() {
  const m = matchEnCours();
  if (!m.encours.length) {
    const i = m.echanges.findLastIndex(e => e.set === m.set);
    if (i < 0) return;
    m.encours = m.echanges.splice(i, 1)[0].touches; // on annule le point, ses touches reviennent
    const derniere = m.encours.at(-1);
    choisirEtape(derniere ? etapeSuivante(derniere.g) : premiereTouche(etatCourant(m).service));
  } else {
    const t = m.encours.pop();
    ui.geste = t.g; ui.joueur = t.j;
  }
  sauver();
}

function terminerMatch() {
  const m = matchEnCours();
  if (!m.compos[m.set]) m.set--; // set suivant jamais commencé
  m.fini = true; sauver();
  ui.onglet = 'stats'; ui.statsMatch = null;
}

// --- Composition du set ---
// ui.compo = { passeur, zone, ordre: [ids…], libero, etape }
function vueCompo(q, m) {
  const c = ui.compo ??= { ordre: [], libero: undefined, zone: null };
  const champ = q.joueurs.filter(j => j.poste !== 'L').sort((a, b) => a.num - b.num);
  const liberos = q.joueurs.filter(j => j.poste === 'L');
  const precedente = m.compos[m.set - 1];
  if (c.libero === undefined && liberos.length < 2 && c.ordre.length === 6) c.libero = liberos[0]?.id ?? null;

  // Ce qu'on demande maintenant
  let question, choix;
  const k = c.ordre.length;
  if (k === 0) {
    question = 'Qui est le passeur ?';
    choix = champ.sort((a, b) => (b.poste === 'P') - (a.poste === 'P')).map(j => carteJoueur(j, 'compo-joueur'));
  } else if (!c.zone) {
    question = `Dans quelle zone est ${esc(joueurDe(q, c.ordre[0]).prenom)} (passeur) ?`;
    choix = null; // on touche le terrain
  } else if (k < 6) {
    const poste = ORDRE_COMPO[k];
    question = `Zone ${(c.zone - 1 + k) % 6 + 1} : qui est ${({ R4: 'le réceptionneur-attaquant', C: 'le central', Pt: 'le pointu' })[poste]} ?`;
    choix = champ.filter(j => !c.ordre.includes(j.id)).sort((a, b) => (b.poste === poste) - (a.poste === poste))
      .map(j => carteJoueur(j, 'compo-joueur', j.poste === poste));
  } else if (c.libero === undefined) {
    question = 'Quel libéro entre sur le central arrière ?';
    choix = [...liberos.map(j => carteJoueur(j, 'compo-libero')), `<button class="fiche choix" data-a="compo-libero" data-v="">Sans libéro</button>`];
  } else {
    question = 'Qui sert en premier ?';
    choix = [`<button class="bouton plein grand" data-a="compo-service" data-v="nous">🏐 Nous</button>`,
      `<button class="bouton sombre grand" data-a="compo-service" data-v="eux">🏐 Eux</button>`];
  }

  const zones = c.zone ? compoDepuisPasseur(c.zone, c.ordre).zones : {};
  const plan = ORDRE_ZONES.map(z => {
    const jid = zones[z], j = jid && joueurDe(q, jid);
    const role = c.zone ? ORDRE_COMPO[(z - c.zone + 6) % 6] : '';
    const cliquable = k === 1 && !c.zone;
    return `<button class="zone-compo ${jid ? 'rempli' : ''}" ${cliquable ? `data-a="compo-zone" data-v="${z}"` : 'disabled'}>
      <span class="zone">${z}</span>${j ? `<b>${esc(j.prenom)}</b><small>#${esc(j.num)}</small>` : `<small>${cliquable ? 'ici ?' : POSTES[role] ?? ''}</small>`}</button>`;
  }).join('');

  return `<div class="entete"><h1>Set ${m.set} <small>· composition · vs ${esc(m.adversaire)}</small></h1>
      ${k ? '<button class="bouton" data-a="compo-retour">↶ Retour</button>' : ''}
      ${m.set > 1 ? '<button class="bouton sombre" data-a="terminer">Fin</button>' : ''}</div>
    <div class="filet">FILET</div>
    <div class="plan">${plan}</div>
    <p class="question">${question}</p>
    ${choix ? `<div class="choix ${choix.length <= 2 ? 'deux' : ''}">${choix.join('')}</div>` : '<div class="remplir"></div>'}
    ${k === 0 && precedente ? '<button class="bouton" data-a="compo-reprendre">Même composition qu’au set précédent</button>' : ''}`;
}

const carteJoueur = (j, action, conseille = false) => `<button class="fiche choix ${conseille ? 'conseille' : ''}" data-a="${action}" data-v="${j.id}">
  <span class="num">${esc(j.num)}</span><span class="nom">${esc(j.prenom)}</span><span class="poste ${j.poste}">${j.poste}</span></button>`;

function validerCompo(service) {
  const m = matchEnCours(), c = ui.compo;
  m.compos[m.set] = compoDepuisPasseur(c.zone, c.ordre, c.libero, service);
  ui.compo = null;
  choisirEtape(premiereTouche(service));
  sauver();
}

// --- Stats du match ---
function vueStats(q) {
  if (!q.matchs.length) return `<div class="entete"><h1>Stats</h1></div><div class="vide"><p>Pas encore de match.</p></div>`;
  const i = Math.min(ui.statsMatch ?? q.matchs.length - 1, q.matchs.length - 1);
  const m = q.matchs[i];
  const echanges = echangesStats(m);
  const sets = setsGagnes(m);
  const date = new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const corps = ui.statsGeste === 'lien' ? statsLien(q, echanges) : statsGeste(q, echanges, ui.statsGeste);
  return `<div class="entete">
      <button class="bouton" data-a="stats-match" data-v="${i - 1}" ${i ? '' : 'disabled'}>◀</button>
      <h1 style="text-align:center">vs ${esc(m.adversaire)} <small>· ${sets.nous}–${sets.eux} · ${date}${m.fini ? '' : ' · en cours'}</small></h1>
      <button class="bouton" data-a="stats-match" data-v="${i + 1}" ${i < q.matchs.length - 1 ? '' : 'disabled'}>▶</button>
      <button class="bouton danger" data-a="suppr-match" data-v="${m.id}" title="Supprimer ce match">🗑</button></div>
    ${segments('stats-geste', { ...COURTS, lien: 'LIEN' }, ui.statsGeste)}
    ${corps}`;
}

function statsGeste(q, echanges, geste) {
  const notes = echanges.flatMap(e => e.touches).filter(t => t.g === geste).map(t => t.n);
  if (!notes.length) return `<div class="vide"><p>Pas encore de ${NOMS[geste].toLowerCase()} notée.</p></div>`;
  const moy = notes.reduce((s, x) => s + x, 0) / notes.length;
  const bons = notes.filter(n => n >= 4).length;
  const parNote = [1, 2, 3, 4, 5].map(n => notes.filter(x => x === n).length);
  const lignes = [...moyennes(echanges, geste)].sort((a, b) => b[1].moy - a[1].moy);
  return `<div class="carte chiffres">
      <div><b class="${classeNote(moy)}">${fmt(moy)}</b><span>moyenne</span></div>
      <div><b>${notes.length}</b><span>${NOMS[geste].toLowerCase()}s</span></div>
      <div><b>${Math.round(bons / notes.length * 100)} %</b><span>notées 4 ou 5</span></div></div>
    <div class="repartition">${parNote.map((c, k) => c ? `<div class="n${k + 1}" style="flex:${c}">${k + 1}·${c}</div>` : '').join('')}</div>
    <div class="carte lignes max remplir" style="--n:${Math.max(6, lignes.length)}">${lignes.map(([jid, s]) => {
      const j = joueurDe(q, jid);
      return `<div class="barre-joueur"><span class="qui">#${esc(j.num)} ${esc(j.prenom)} <small>×${s.n}</small></span>
        <div class="jauge"><div class="n${Math.round(s.moy)}" style="width:${s.moy / 5 * 100}%"></div></div>
        <span class="val ${classeNote(s.moy)}">${fmt(s.moy)}</span></div>`;
    }).join('')}</div>`;
}

function statsLien(q, echanges) {
  const de = ui.lienDe, nomDe = NOMS[de].toLowerCase();
  const choixDe = segments('lien-de', { rec: 'Réception → passe', def: 'Défense → passe' }, de);
  const m = matriceLien(echanges, de);
  const total = m.flat().reduce((s, x) => s + x, 0);
  if (!total) return `${choixDe}<div class="vide"><p>Il faut au moins une ${nomDe} suivie d’une passe.</p></div>`;
  const max = Math.max(...m.flat());
  const couples = paires(echanges, de);
  const anormales = couples.filter(estAnormale).length;
  const parPasseur = [...passesAnormales(echanges, de)].map(([jid, c]) => `${esc(joueurDe(q, jid).prenom)} : ${c}`).join(' · ');
  const passeApres = (test) => {
    const p = couples.filter(([a]) => test(a.n)).map(([, b]) => b.n);
    return p.length ? p.reduce((s, x) => s + x, 0) / p.length : null;
  };
  const cases = [];
  const lettre = de === 'rec' ? 'R' : 'D';
  for (let r = 5; r >= 1; r--) {
    cases.push(`<div class="axe">${lettre}${r}</div>`);
    for (let p = 1; p <= 5; p++) {
      const c = m[r - 1][p - 1];
      const fond = c ? `background:rgba(251,133,0,${0.15 + 0.85 * c / max});color:${c / max > .5 ? '#fff' : 'inherit'}` : 'background:#eef1f5;color:#b8bfcc';
      cases.push(`<div class="${r >= 4 && p <= 2 ? 'anormal' : ''}" style="${fond}">${c}</div>`);
    }
  }
  cases.push('<div></div>', ...[1, 2, 3, 4, 5].map(p => `<div class="axe">P${p}</div>`));
  const ap = passeApres(n => n >= 4), am = passeApres(n => n <= 2);
  return `${choixDe}<div class="carte chiffres">
      <div><b class="${anormales ? 'c1' : 'c5'}">${anormales}</b><span>passes anormales</span></div>
      <div><b class="${classeNote(ap)}">${fmt(ap)}</b><span>passe après ${nomDe} 4‑5</span></div>
      <div><b class="${classeNote(am)}">${fmt(am)}</b><span>passe après ${nomDe} 1‑2</span></div></div>
    <div class="carte remplir" style="display:flex;flex-direction:column;gap:6px">
      <div class="legende"><span>${NOMS[de]} (lignes) → passe (colonnes)</span><span>${total} fois</span></div>
      <div class="matrice">${cases.join('')}</div>
      <div class="legende"><span><b class="c1">▢</b> bonne ${nomDe}, passe ratée${parPasseur ? ` — ${parPasseur}` : ''}</span></div></div>`;
}

// --- Historique ---
function vueHisto(q) {
  const tous = q.matchs;
  if (!tous.length) return `<div class="entete"><h1>Historique</h1></div><div class="vide"><p>Pas encore de match.</p></div>`;
  const fin = Math.min(ui.histoFin ?? tous.length, tous.length);
  const debut = Math.max(0, fin - FENETRE);
  const matchs = tous.slice(debut, fin).map(m => ({ ...m, echanges: echangesStats(m) }));
  const g = ui.histoGeste;
  const ids = [...new Set(matchs.flatMap(m => m.echanges.flatMap(e => e.touches)).filter(t => t.g === g).map(t => t.j))];
  const series = ids.map((jid, k) => {
    const valeurs = evolution(matchs, jid, g);
    const v = valeurs.filter(x => x != null);
    return { jid, j: joueurDe(q, jid), valeurs, moy: v.reduce((s, x) => s + x, 0) / v.length, tend: tendance(valeurs), couleur: COULEURS[k % COULEURS.length] };
  }).sort((a, b) => b.moy - a.moy);
  const visibles = new Set(ui.histoVisibles ?? series.slice(0, 3).map(s => s.jid));
  const fleche = { hausse: '↑', baisse: '↓', stable: '→' };
  const d = (x) => new Date(x).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `<div class="entete"><h1>Évolution</h1></div>
    ${segments('histo-geste', COURTS, g)}
    <div class="carte graphe-boite">${graphe(series.filter(s => visibles.has(s.jid)), matchs.length)}</div>
    <div class="nav-fenetre"><button class="bouton" data-a="histo-fen" data-v="${fin - FENETRE}" ${debut ? '' : 'disabled'}>◀</button>
      <span>${plur(matchs.length, 'match')} · ${d(matchs[0].date)} → ${d(matchs.at(-1).date)}</span>
      <button class="bouton" data-a="histo-fen" data-v="${fin + FENETRE}" ${fin < tous.length ? '' : 'disabled'}>▶</button></div>
    ${series.length ? `<div class="carte lignes max remplir" style="--n:${Math.max(6, series.length)}">${series.map(s =>
      `<button class="ligne-histo ${visibles.has(s.jid) ? '' : 'off'}" data-a="histo-joueur" data-v="${s.jid}">
        <span class="pastille" style="background:${s.couleur}"></span>
        <span class="qui">#${esc(s.j.num)} ${esc(s.j.prenom)}</span>
        <div class="jauge"><div class="n${Math.round(s.moy)}" style="width:${s.moy / 5 * 100}%"></div></div>
        <span class="val ${classeNote(s.moy)}">${fmt(s.moy)}</span>
        <span class="${s.tend}">${fleche[s.tend]}</span></button>`).join('')}</div>`
      : `<div class="vide"><p>Aucune ${NOMS[g].toLowerCase()} notée sur ces matchs.</p></div>`}`;
}

function graphe(series, nb) {
  const L = 300, H = 140, g = 18, x = (i) => g + (nb > 1 ? i * (L - g - 8) / (nb - 1) : (L - g) / 2), y = (v) => 8 + (5 - v) * (H - 22) / 4;
  const grille = [1, 2, 3, 4, 5].map(v => `<line x1="${g}" x2="${L}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e7ee"/>
    <text x="4" y="${y(v) + 4}" font-size="10" fill="#6b7280">${v}</text>`).join('');
  const courbes = series.map(s => {
    let d = '', leve = true;
    s.valeurs.forEach((v, i) => { if (v == null) { leve = true; return; } d += `${leve ? 'M' : 'L'}${x(i)},${y(v)}`; leve = false; });
    const points = s.valeurs.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${s.couleur}"/>`).join('');
    return `<path d="${d}" fill="none" stroke="${s.couleur}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${points}`;
  }).join('');
  const vide = series.length ? '' : `<text x="${L / 2}" y="${H / 2}" text-anchor="middle" font-size="11" fill="#6b7280">Touche un joueur pour afficher sa courbe</text>`;
  return `<svg class="graphe" viewBox="0 0 ${L} ${H}" preserveAspectRatio="none">${grille}${courbes}${vide}</svg>`;
}

// --- Équipe ---
function vueEquipe(q) {
  const vue = q ? ui.equipeVue : 'equipes';
  const corps = { effectif: vueEffectif, equipes: vueEquipes, donnees: vueDonnees }[vue](q);
  return `<div class="entete"><h1>${q ? esc(q.nom) : 'Équipes'}</h1></div>
    ${segments('equipe-vue', { effectif: 'Effectif', equipes: 'Équipes', donnees: 'Données' }, vue)}${corps}`;
}

function vueEffectif(q) {
  const erreurs = validerEffectif(q.joueurs);
  const ordre = Object.keys(POSTES);
  const joueurs = [...q.joueurs].sort((a, b) => ordre.indexOf(a.poste) - ordre.indexOf(b.poste) || a.num - b.num);
  const fiches = joueurs.map(j => `<button class="fiche" data-a="editer" data-v="${j.id}">
      <span class="num">${esc(j.num)}</span><span class="nom">${esc(j.prenom)}</span>
      <span class="poste ${j.poste}">${POSTES[j.poste]}</span></button>`);
  if (q.joueurs.length < MAX_JOUEURS) fiches.push(`<button class="fiche ajout" data-a="editer">+ Ajouter un joueur</button>`);
  return `<div class="aide">Touche un joueur pour le modifier · la composition se fait au début de chaque set</div>
    <div class="effectif">${fiches.join('')}</div>
    ${erreurs.map(e => `<p class="erreur">${esc(e)}</p>`).join('')}`;
}

function vueEquipes() {
  return `<div class="lignes max" style="--n:${Math.max(7, etat.equipes.length + 1)}">${etat.equipes.map(q =>
    `<div class="ligne-equipe ${q.id === etat.active ? 'actif' : ''}">
      <button class="nom" data-a="choisir-equipe" data-v="${q.id}">${esc(q.nom)} <small>· ${plur(q.joueurs.length, 'joueur')} · ${plur(q.matchs.length, 'match')}</small></button>
      <button class="bouton danger" data-a="suppr-equipe" data-v="${q.id}">Suppr.</button></div>`).join('')}
    <button class="fiche ajout" data-a="nouvelle-equipe">+ Nouvelle équipe</button></div>`;
}

function vueDonnees() {
  return `<div class="carte" style="display:flex;flex-direction:column;gap:10px">
      <p>Tes données restent sur cet appareil. Exporte-les régulièrement pour ne rien perdre ou pour changer d’appareil.</p>
      <button class="bouton plein" data-a="exporter">Exporter une sauvegarde</button>
      <button class="bouton" data-a="importer">Importer une sauvegarde</button>
      <p class="aide">L’import remplace toutes les données actuelles.</p></div>`;
}

function ouvrirFiche(jid) {
  const q = equipe();
  const j = q.joueurs.find(x => x.id === jid) ?? { num: '', prenom: '', poste: 'R4' };
  let poste = j.poste;
  const modale = $('#modale');
  modale.innerHTML = `<form class="feuille">
    <h2>${jid ? 'Modifier le joueur' : 'Nouveau joueur'}</h2>
    <div class="champs"><label>Numéro<input name="num" type="number" inputmode="numeric" min="0" max="99" required value="${esc(j.num)}"></label>
      <label>Prénom<input name="prenom" required maxlength="20" value="${esc(j.prenom)}"></label></div>
    <label>Poste</label>
    <div class="postes">${Object.entries(POSTES).map(([k, t]) => `<button type="button" data-poste="${k}" class="${k === poste ? 'actif' : ''}">${t}</button>`).join('')}</div>
    <p class="erreur" id="err"></p>
    <div class="bas-feuille">${jid ? '<button type="button" class="bouton danger" data-x="suppr">Supprimer</button>' : ''}
      <button type="button" class="bouton" data-x="fermer">Annuler</button>
      <button class="bouton plein">Enregistrer</button></div></form>`;
  modale.hidden = false;
  const form = modale.querySelector('form');
  form.onclick = (ev) => {
    const b = ev.target.closest('button');
    if (b?.dataset.poste) { poste = b.dataset.poste; form.querySelectorAll('[data-poste]').forEach(x => x.classList.toggle('actif', x === b)); }
    if (b?.dataset.x === 'fermer') fermer();
    if (b?.dataset.x === 'suppr' && confirm(`Supprimer ${j.prenom} ? Ses stats passées restent dans l’historique.`)) {
      q.joueurs = q.joueurs.filter(x => x.id !== jid); sauver(); fermer();
    }
  };
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const nouveau = { ...j, id: j.id ?? id(), num: Number(d.get('num')), prenom: d.get('prenom').trim(), poste };
    const apres = jid ? q.joueurs.map(x => x.id === jid ? nouveau : x) : [...q.joueurs, nouveau];
    if (!nouveau.prenom) return void ($('#err').textContent = 'Le prénom est obligatoire.');
    if (apres.some(x => x !== nouveau && x.num === nouveau.num)) return void ($('#err').textContent = `Le numéro ${nouveau.num} est déjà pris.`);
    if (apres.filter(x => x.poste === 'L').length > 2) return void ($('#err').textContent = '2 libéros maximum.');
    q.joueurs = apres; sauver(); fermer();
  };
}
function fermer() { $('#modale').hidden = true; $('#modale').innerHTML = ''; rendre(); }

function exporter() {
  const blob = new Blob([JSON.stringify(etat, null, 1)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `volley-stats-${new Date().toISOString().slice(0, 10)}.json` });
  a.click(); URL.revokeObjectURL(a.href);
}

function importer() {
  const input = $('#fichier');
  input.onchange = async () => {
    try {
      const e = JSON.parse(await input.files[0].text());
      if (!estEtatValide(e)) throw new Error();
      if (!confirm('Remplacer toutes les données actuelles par cette sauvegarde ?')) return;
      etat = e; sauver(); rendre();
    } catch { alert('Ce fichier n’est pas une sauvegarde Volley Stats valide. Rien n’a été modifié.'); }
    input.value = '';
  };
  input.click();
}

// ---------- Démo ----------
function creerDemo() {
  const noms = [[1, 'Hugo', 'P'], [4, 'Léa', 'R4'], [9, 'Max', 'C'], [14, 'Sam', 'Pt'], [7, 'Tom', 'R4'], [11, 'Inès', 'C'], [5, 'Noé', 'L'], [12, 'Jade', 'R4']];
  const joueurs = noms.map(([num, prenom, poste]) => ({ id: id(), num, prenom, poste }));
  const ordre = joueurs.slice(0, 6).map(j => j.id);
  const borne = (v) => Math.max(1, Math.min(5, Math.round(v)));
  const hasard = (t) => t[Math.floor(Math.random() * t.length)];
  const matchs = ['Valmont', 'Les Aigles', 'ASPTT', 'Saint-Jean', 'Rive Droite', 'Olympique'].map((adversaire, k) => {
    const niveau = 2.4 + k * 0.2;
    const m = { id: id(), date: Date.now() - (6 - k) * 7 * 864e5, adversaire, set: 1, fini: true, compos: {}, encours: [], echanges: [],
      joueurs: joueurs.map(({ id, num, prenom, poste }) => ({ id, num, prenom, poste })) };
    for (let s = 1; s <= 5; s++) {
      m.set = s;
      m.compos[s] = compoDepuisPasseur(1 + (s % 6), ordre, joueurs[6].id, s % 2 ? 'nous' : 'eux');
      for (let garde = 0; garde < 90; garde++) {
        const e = etatCourant(m);
        if (vainqueurSet(e.nous, e.eux, s)) break;
        const surTerrain = terrain(m.compos[s], e);
        const passeur = surTerrain.find(x => x.j === ordre[0]).j;
        const autres = surTerrain.filter(x => x.j !== passeur);
        const touches = [];
        let gagne = null, g = premiereTouche(e.service);
        if (e.service === 'nous' && Math.random() < .35) gagne = Math.random() < .5 ? 'nous' : 'eux';
        for (let tour = 0; !gagne && tour < 4; tour++) {
          const premier = borne(niveau + Math.random() * 2.6 - (g === 'def' ? .4 : 0));
          touches.push({ g, j: hasard(autres).j, n: premier });
          if (premier === 1) { gagne = 'eux'; break; }
          const passe = borne(premier - 1 + Math.random() * 2.4 - (Math.random() < .08 ? 3 : 0));
          touches.push({ g: 'pas', j: passeur, n: passe });
          const att = borne(passe - 1 + Math.random() * 2.6);
          touches.push({ g: 'att', j: hasard(autres.filter(x => !x.libero)).j, n: att });
          if (att >= 4 && Math.random() < .75) gagne = 'nous';
          else if (att === 1) gagne = 'eux';
          else if (Math.random() < .45) gagne = 'eux';
          g = 'def';
        }
        m.echanges.push({ set: s, service: e.service, touches, gagne: gagne ?? 'nous' });
      }
      const sets = setsGagnes(m);
      if (Math.max(sets.nous, sets.eux) === 3) break;
    }
    return m;
  });
  const q = { id: id(), nom: 'Démo', joueurs, matchs };
  etat.equipes.push(q); etat.active = q.id; sauver();
}

// ---------- Actions ----------
const actions = {
  onglet: (v) => { ui.onglet = v; },
  'nouvelle-equipe': () => {
    const nom = prompt('Nom de l’équipe ?')?.trim();
    if (!nom) return;
    const q = { id: id(), nom, joueurs: [], matchs: [] };
    etat.equipes.push(q); etat.active = q.id; ui.onglet = 'equipe'; ui.equipeVue = 'effectif'; sauver();
  },
  demo: creerDemo,
  'choisir-equipe': (v) => { etat.active = v; ui.statsMatch = null; ui.histoFin = null; ui.histoVisibles = null; ui.compo = null; ui.equipeVue = 'effectif'; sauver(); },
  'suppr-equipe': (v) => {
    const q = etat.equipes.find(x => x.id === v);
    if (!confirm(`Supprimer l’équipe « ${q.nom} » et ses ${plur(q.matchs.length, 'match')} ? C’est définitif (sauf sauvegarde exportée).`)) return;
    etat.equipes = etat.equipes.filter(x => x.id !== v);
    if (etat.active === v) etat.active = etat.equipes[0]?.id ?? null;
    sauver();
  },
  'nouveau-match': () => {
    const adversaire = prompt('Adversaire ?')?.trim();
    if (!adversaire) return;
    equipe().matchs.push({ id: id(), date: Date.now(), adversaire, set: 1, fini: false, compos: {}, encours: [], echanges: [], joueurs: [] });
    ui.statsMatch = null; ui.compo = null; sauver();
  },
  'suppr-match': (v) => {
    const q = equipe(), m = q.matchs.find(x => x.id === v);
    if (!confirm(`Supprimer le match contre ${m.adversaire} et toutes ses stats ? C’est définitif.`)) return;
    q.matchs = q.matchs.filter(x => x.id !== v);
    ui.statsMatch = null; ui.histoFin = null; sauver();
  },
  'compo-joueur': (v) => { ui.compo.ordre.push(v); },
  'compo-zone': (v) => { ui.compo.zone = Number(v); },
  'compo-libero': (v) => { ui.compo.libero = v || null; },
  'compo-service': validerCompo,
  'compo-retour': () => {
    const c = ui.compo;
    const choixLibero = equipe().joueurs.filter(j => j.poste === 'L').length >= 2;
    if (c.ordre.length === 6 && c.libero !== undefined && choixLibero) c.libero = undefined;
    else { c.libero = undefined; if (c.ordre.length === 1 && c.zone) c.zone = null; else c.ordre.pop(); }
  },
  'compo-reprendre': () => {
    const p = matchEnCours().compos[matchEnCours().set - 1];
    ui.compo = { zone: p.zonePasseur, ordre: [...p.ordre], libero: p.libero };
  },
  terminer: () => {
    if (!confirm('Terminer le match ? Il sera rangé dans l’historique.')) return;
    terminerMatch();
  },
  etape: choisirEtape,
  joueur: (v) => { ui.joueur = v; },
  note: (v) => noter(Number(v)),
  point: marquer,
  annuler,
  'stats-match': (v) => { ui.statsMatch = Number(v); },
  'stats-geste': (v) => { ui.statsGeste = v; },
  'lien-de': (v) => { ui.lienDe = v; },
  'histo-geste': (v) => { ui.histoGeste = v; ui.histoVisibles = null; },
  'histo-fen': (v) => { ui.histoFin = Number(v); },
  'histo-joueur': (v) => {
    const actuels = new Set(ui.histoVisibles ?? [...document.querySelectorAll('.ligne-histo:not(.off)')].map(b => b.dataset.v));
    actuels.has(v) ? actuels.delete(v) : actuels.add(v);
    ui.histoVisibles = [...actuels];
  },
  'equipe-vue': (v) => { ui.equipeVue = v; },
  editer: (v) => ouvrirFiche(v),
  exporter, importer,
};

function agir(action, valeur) {
  actions[action]?.(valeur);
  rendre();
}

document.body.addEventListener('click', (ev) => {
  if (ev.target.closest('#modale')) return;
  const cible = ev.target.closest('[data-a], [data-onglet]');
  if (!cible || cible.disabled) return;
  if (cible.dataset.onglet) { ui.onglet = cible.dataset.onglet; rendre(); }
  else agir(cible.dataset.a, cible.dataset.v);
});

// Raccourcis clavier (ordinateur), seulement pendant la saisie d'un set.
document.addEventListener('keydown', (ev) => {
  const m = matchEnCours();
  if (ui.onglet !== 'match' || !m?.compos[m.set] || !$('#modale').hidden || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (/^[1-5]$/.test(ev.key) && ui.joueur) agir('note', ev.key);
  else if (ev.key === '+') agir('point', 'nous');
  else if (ev.key === '-') agir('point', 'eux');
  else if (ev.key === 'Backspace') agir('annuler');
  else return;
  ev.preventDefault();
});

// Pas de cache hors ligne en local, sinon chaque modification resterait invisible.
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');

// Reprise après rechargement en plein échange : on repart à l'étape suivante.
const m0 = matchEnCours();
if (m0?.compos[m0.set]) choisirEtape(m0.encours.length ? etapeSuivante(m0.encours.at(-1).g) : premiereTouche(etatCourant(m0).service));
rendre();
