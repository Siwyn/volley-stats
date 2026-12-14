// Fonctions pures : aucune lecture du stockage ni du DOM.
// Un échange = { set, service: 'nous'|'eux', touches: [{ g, j, n }], gagne: 'nous'|'eux' }
export const GESTES = ['rec', 'def', 'pas', 'att'];
export const MAX_JOUEURS = 14;
export const MAX_LIBEROS = 2;
export const ORDRE_COMPO = ['P', 'R4', 'C', 'Pt', 'R4', 'C']; // à partir du passeur, zone après zone
export const ARRIERE = [5, 6, 1];

const touches = (echanges) => echanges.flatMap(e => e.touches);

export function moyennes(echanges, geste) {
  const somme = new Map();
  for (const t of touches(echanges)) {
    if (t.g !== geste) continue;
    const s = somme.get(t.j) ?? { total: 0, n: 0 };
    s.total += t.n; s.n++;
    somme.set(t.j, s);
  }
  return new Map([...somme].map(([j, s]) => [j, { moy: s.total / s.n, n: s.n }]));
}

// Couples [première touche, passe qui suit directement]
export function paires(echanges, premier = 'rec') {
  const p = [];
  for (const { touches: t } of echanges)
    for (let i = 0; i < t.length - 1; i++) if (t[i].g === premier && t[i + 1].g === 'pas') p.push([t[i], t[i + 1]]);
  return p;
}

// m[note première touche - 1][note passe - 1] = nombre
export function matriceLien(echanges, premier = 'rec') {
  const m = Array.from({ length: 5 }, () => Array(5).fill(0));
  for (const [a, b] of paires(echanges, premier)) m[a.n - 1][b.n - 1]++;
  return m;
}

export const estAnormale = ([a, b]) => a.n >= 4 && b.n <= 2;

export function passesAnormales(echanges, premier = 'rec') {
  const r = new Map();
  for (const p of paires(echanges, premier)) if (estAnormale(p)) r.set(p[1].j, (r.get(p[1].j) ?? 0) + 1);
  return r;
}

export const evolution = (matchs, joueurId, geste) =>
  matchs.map(m => moyennes(m.echanges, geste).get(joueurId)?.moy ?? null);

export function tendance(valeurs) {
  const v = valeurs.filter(x => x != null);
  if (v.length < 2) return 'stable';
  const avant = v.slice(0, -1).reduce((s, x) => s + x, 0) / (v.length - 1);
  const ecart = v.at(-1) - avant;
  return ecart > 0.25 ? 'hausse' : ecart < -0.25 ? 'baisse' : 'stable';
}

export function validerEffectif(joueurs) {
  const erreurs = [];
  if (joueurs.length > MAX_JOUEURS) erreurs.push(`${MAX_JOUEURS} joueurs maximum.`);
  if (joueurs.filter(j => j.poste === 'L').length > MAX_LIBEROS) erreurs.push(`${MAX_LIBEROS} libéros maximum.`);
  const champ = joueurs.filter(j => j.poste !== 'L').length;
  if (champ < 6) erreurs.push(`Il faut au moins 6 joueurs hors libéro (actuellement ${champ}).`);
  return erreurs;
}

export const premiereTouche = (service) => service === 'eux' ? 'rec' : 'def';
export const etapeSuivante = (geste) => ({ rec: 'pas', def: 'pas', pas: 'att', att: 'def' })[geste];

// Règle du libéro : il réceptionne, défend et fait la passe, mais n'attaque pas.
export const joueursEligibles = (joueurs, geste) =>
  geste === 'att' ? joueurs.filter(j => !j.libero) : joueurs;

// ordre = 6 ids dans l'ordre ORDRE_COMPO ; le passeur est en zonePasseur, les suivants en zones +1, +2…
export function compoDepuisPasseur(zonePasseur, ordre, libero = null, service = 'nous') {
  const zones = {};
  ordre.forEach((jid, k) => { zones[(zonePasseur - 1 + k) % 6 + 1] = jid; });
  return { zones, centraux: [ordre[2], ordre[5]], libero, service, zonePasseur, ordre };
}

// Rotation dans le sens des aiguilles d'une montre : la zone 2 passe au service (zone 1).
export function tourner(zones) {
  const r = {};
  for (let z = 1; z <= 6; z++) r[z === 1 ? 6 : z - 1] = zones[z];
  return r;
}

// Rejoue les échanges du set : score, service et rotation courante.
export function etatSet(compo, echanges) {
  let { zones, service } = compo, nous = 0, eux = 0, rotations = 0;
  for (const e of echanges) {
    if (e.gagne === 'nous') { nous++; if (service === 'eux') { zones = tourner(zones); rotations++; } }
    else eux++;
    service = e.gagne;
  }
  return { zones, service, nous, eux, rotations };
}

// Le libéro remplace le central de la ligne arrière, sauf quand ce central est au service.
export function terrain(compo, { zones, service }) {
  return [1, 2, 3, 4, 5, 6].map(zone => {
    const j = zones[zone];
    const remplace = compo.libero && compo.centraux.includes(j) && ARRIERE.includes(zone) && !(zone === 1 && service === 'nous');
    return remplace ? { zone, j: compo.libero, libero: true, remplace: j } : { zone, j, libero: false };
  });
}

export function vainqueurSet(nous, eux, set) {
  const cible = set === 5 ? 15 : 25;
  if (Math.max(nous, eux) < cible || Math.abs(nous - eux) < 2) return null;
  return nous > eux ? 'nous' : 'eux';
}
