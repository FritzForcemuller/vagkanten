import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, splitSentences, buildHistories } from '../server/text.js';

test('cleanText normaliserar blankstyrning och tar bort kontrolltecken', () => {
  assert.equal(cleanText('  Hej   världen\u00a0\n\n  igen  '), 'Hej världen\nigen');
  assert.equal(cleanText(null), '');
  assert.equal(cleanText(undefined), '');
  assert.equal(cleanText('a\u0000b'), 'ab');
});

test('cleanText tar bort sektionsrubriker och kapar referens-/externlänksavsnitt', () => {
  const extract = [
    'Kastelholms slott är en slottsruin. Det är Ålands enda medeltida borg.',
    '',
    '== Historia ==',
    'Borgen nämndes första gången 1388. Den belägrades flera gånger.',
    '',
    '=== 1400-talet ===',
    'År 1419 tilldelades slottet Bengt Pogwisch.',
    '',
    '== Referenser ==',
    'Källor: en massa böcker och webbplatser.',
    '',
    '== Externa länkar ==',
    'Wikimedia Commons har media.'
  ].join('\n');
  const cleaned = cleanText(extract);
  assert.doesNotMatch(cleaned, /==/);
  assert.doesNotMatch(cleaned, /Referenser|Externa länkar|Wikimedia Commons/);
  assert.match(cleaned, /^Kastelholms slott är en slottsruin\./);
  assert.match(cleaned, /Borgen nämndes första gången 1388\./);
  assert.match(cleaned, /År 1419 tilldelades slottet Bengt Pogwisch\./);
});

test('splitSentences skyddar svenska förkortningar', () => {
  const text =
    'Kyrkan byggdes ca. 1300. Den ligger t.ex. vid torget. Sedan renoverades den bl.a. 1950. Klart.';
  assert.deepEqual(splitSentences(text), [
    'Kyrkan byggdes ca. 1300.',
    'Den ligger t.ex. vid torget.',
    'Sedan renoverades den bl.a. 1950.',
    'Klart.'
  ]);
});

test('splitSentences delar på radbrytningar och hanterar citattecken', () => {
  const text = 'Första meningen.\nAndra meningen?\n"Tredje" står här! Fjärde utan punkt';
  assert.deepEqual(splitSentences(text), [
    'Första meningen.',
    'Andra meningen?',
    '"Tredje" står här!',
    'Fjärde utan punkt'
  ]);
});

test('splitSentences delar inte på decimaltal eller förkortningar med punkter', () => {
  const text = 'Området är 184 km² stort och ligger 20 km bort. Det är d.v.s. ganska stort.';
  assert.deepEqual(splitSentences(text), [
    'Området är 184 km² stort och ligger 20 km bort.',
    'Det är d.v.s. ganska stort.'
  ]);
  assert.deepEqual(splitSentences('Priset är 3.14 kronor. Klart.'), ['Priset är 3.14 kronor.', 'Klart.']);
});

test('buildHistories ger högst 4 meningar i kort text och längre text när det finns fler', () => {
  const sentences = [
    'Sund är en kommun på Åland i Finland.',
    'Den ligger i nordost på den åländska huvudön.',
    'Sund har cirka 1 000 invånare.',
    'Kommunen har en yta på 184 kvadratkilometer.',
    'Sedan 2004 har kommunfullmäktige 15 ledamöter.'
  ];
  const result = buildHistories(sentences.join(' '));
  assert.equal(result.short.length, 4);
  assert.equal(result.long.split(' ').length > result.short.join(' ').split(' ').length, true);
  assert.equal(result.sentences.length, 5);
});

test('buildHistories ger long = null när texten inte är längre än den korta', () => {
  const result = buildHistories('Första meningen. Andra meningen. Tredje meningen. Fjärde meningen.');
  assert.equal(result.short.length, 4);
  assert.equal(result.long, null);
});

test('buildHistories respekterar ordgränsen men behåller alltid första meningen', () => {
  const longFirst = Array.from({ length: 120 }, (_, i) => `ord${i}`).join(' ') + '.';
  const result = buildHistories(`${longFirst} Andra meningen är kort.`);
  assert.equal(result.short.length, 1);
  assert.equal(result.short[0], longFirst);
  // Den långa texten får in nästa mening eftersom den ryms inom 200 ord.
  assert.equal(result.long, `${longFirst} Andra meningen är kort.`);
});

test('buildHistories hanterar tom text', () => {
  assert.deepEqual(buildHistories(''), { short: [], long: null, sentences: [] });
  assert.deepEqual(buildHistories(null), { short: [], long: null, sentences: [] });
});

test('buildHistories kapar lång text till 200 ord', () => {
  const sentences = Array.from({ length: 12 }, (_, i) =>
    `Mening nummer ${i + 1} handlar om platsen och har ganska många ord för att testa gränsen.`
  ).join(' ');
  const result = buildHistories(sentences);
  const words = result.long.split(/\s+/).length;
  assert.ok(words <= 200, `long var ${words} ord`);
  assert.ok(result.long.length > result.short.join(' ').length);
});
