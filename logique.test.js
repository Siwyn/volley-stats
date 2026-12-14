import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  moyennes, matriceLien, passesAnormales, evolution, tendance, validerEffectif, etapeSuivante,
  premiereTouche, joueursEligibles, compoDepuisPasseur, tourner, etatSet, terrain, vainqueurSet,
} from './logique.js';

const t = (g, j, n) => ({ g, j, n });
const ech = [
  { touches: [t('rec', 'a', 5), t('pas', 'p', 1), t('att', 'b', 4), t('def', 'a', 3), t('pas', 'p', 3)], gagne: 'nous' },
  { touches: [t('rec', 'b', 1)], gagne: 'eux' },
  { touches: [t('def', 'a', 5), t('pas', 'p', 2), t('att', 'b', 2)], gagne: 'eux' },
];

test('moyennes par joueur et par geste, défense comprise', () => {
  assert.deepEqual(moyennes(ech, 'rec').get('a'), { moy: 5, n: 1 });
  assert.deepEqual(moyennes(ech, 'def').get('a'), { moy: 4, n: 2 });
  assert.deepEqual(moyennes(ech, 'att').get('b'), { moy: 3, n: 2 });
  assert.equal(moyennes([], 'rec').size, 0);
});

test('lien : seule la passe qui suit directement la réception (ou la défense) compte', () => {
  const r = matriceLien(ech, 'rec');
  assert.equal(r[4][0], 1);
  assert.equal(r.flat().reduce((s, x) => s + x, 0), 1);
  const d = matriceLien(ech, 'def');
  assert.equal(d[2][2], 1); assert.equal(d[4][1], 1);
});

test('passe anormale = première touche ≥ 4 et passe ≤ 2, par passeur', () => {
  assert.equal(passesAnormales(ech, 'rec').get('p'), 1);
  assert.equal(passesAnormales(ech, 'def').get('p'), 1);
});

test('évolution et tendance', () => {
  assert.deepEqual(evolution([{ echanges: ech }, { echanges: [] }], 'a', 'rec'), [5, null]);
  assert.equal(tendance([2, 3, 4]), 'hausse');
  assert.equal(tendance([4, 4, 2]), 'baisse');
  assert.equal(tendance([3, null, 3.1]), 'stable');
  assert.equal(tendance([]), 'stable');
});

test('effectif : 14 max, 2 libéros max, 6 joueurs de champ min', () => {
  const j = (poste) => ({ poste });
  assert.deepEqual(validerEffectif(Array(6).fill(j('R4'))), []);
  assert.ok(validerEffectif([...Array(5).fill(j('R4')), j('L')]).some(e => e.includes('6 joueurs')));
  assert.ok(validerEffectif([...Array(6).fill(j('R4')), j('L'), j('L'), j('L')]).some(e => e.includes('libéros')));
  assert.ok(validerEffectif(Array(15).fill(j('R4'))).some(e => e.includes('14')));
});

test('enchaînement : réc ou déf → passe → attaque → défense, tant que le point continue', () => {
  assert.equal(premiereTouche('eux'), 'rec');
  assert.equal(premiereTouche('nous'), 'def');
  assert.equal(etapeSuivante('rec'), 'pas');
  assert.equal(etapeSuivante('pas'), 'att');
  assert.equal(etapeSuivante('att'), 'def');
  assert.equal(etapeSuivante('def'), 'pas');
});

test('le libéro ne peut pas attaquer', () => {
  const j = [{ j: 'a', libero: false }, { j: 'l', libero: true }];
  assert.deepEqual(joueursEligibles(j, 'att').map(x => x.j), ['a']);
  assert.equal(joueursEligibles(j, 'def').length, 2);
});

// Passeur en zone 1 : R4 en 2, central en 3, pointu en 4, R4 en 5, central en 6.
const compo = compoDepuisPasseur(1, ['P', 'R4a', 'C1', 'Pt', 'R4b', 'C2'], 'L', 'eux');

test('composition à partir de la zone du passeur', () => {
  assert.deepEqual(compo.zones, { 1: 'P', 2: 'R4a', 3: 'C1', 4: 'Pt', 5: 'R4b', 6: 'C2' });
  assert.deepEqual(compoDepuisPasseur(4, ['P', 'R4a', 'C1', 'Pt', 'R4b', 'C2']).zones,
    { 4: 'P', 5: 'R4a', 6: 'C1', 1: 'Pt', 2: 'R4b', 3: 'C2' });
});

test('rotation : la zone 2 va au service, la zone 1 passe en 6', () => {
  assert.deepEqual(tourner(compo.zones), { 1: 'R4a', 2: 'C1', 3: 'Pt', 4: 'R4b', 5: 'C2', 6: 'P' });
});

test('score et rotation : on tourne seulement quand on reprend le service', () => {
  const e = (gagne) => ({ touches: [], gagne });
  const s = etatSet(compo, [e('nous'), e('nous'), e('eux'), e('nous')]);
  assert.equal(s.nous, 3); assert.equal(s.eux, 1);
  assert.equal(s.rotations, 2); // 1er point (on recevait) et 4e point
  assert.equal(s.service, 'nous');
});

test('le libéro remplace le central arrière, sauf au service', () => {
  const surTerrain = terrain(compo, { zones: compo.zones, service: 'eux' });
  assert.deepEqual(surTerrain.find(x => x.zone === 6), { zone: 6, j: 'L', libero: true, remplace: 'C2' });
  assert.equal(surTerrain.find(x => x.zone === 3).j, 'C1'); // central avant : reste
  // C2 en zone 1 qui sert : il reste sur le terrain
  const auService = { 1: 'C2', 2: 'P', 3: 'R4a', 4: 'C1', 5: 'Pt', 6: 'R4b' };
  assert.equal(terrain(compo, { zones: auService, service: 'nous' }).find(x => x.zone === 1).j, 'C2');
  assert.equal(terrain(compo, { zones: auService, service: 'eux' }).find(x => x.zone === 1).j, 'L');
  assert.ok(terrain({ ...compo, libero: null }, { zones: compo.zones, service: 'eux' }).every(x => !x.libero));
});

test('fin de set : 25 (15 au 5e) avec 2 points d\'écart', () => {
  assert.equal(vainqueurSet(25, 23, 1), 'nous');
  assert.equal(vainqueurSet(25, 24, 1), null);
  assert.equal(vainqueurSet(24, 26, 2), 'eux');
  assert.equal(vainqueurSet(15, 13, 5), 'nous');
  assert.equal(vainqueurSet(15, 13, 4), null);
});
