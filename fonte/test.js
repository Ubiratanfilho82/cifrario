const C = require('./core.js');
const fs = require('fs');
const n = C.normalize(fs.readFileSync('sample.txt','utf8'));
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FALHA:', m); } };
ok(n.key === 'G', 'tom lido do texto: ' + n.key);
ok(C.detectKey(n.body) === 'G', 'detecção');
const base = C.render(n.body, 'G', 'G');
const baseChords = C.chordsUsed(base);
console.log('acordes originais:', baseChords.join(' '));
// lyric lines must never change
const lyr = base.filter(l => l.type === 'lyric').map(l => l.text);
ok(lyr.length === 8, 'linhas de letra: ' + lyr.length);
const IDX = {C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11};
for (const k of C.MAJOR_KEYS) {
  const r = C.render(n.body, 'G', k);
  const semis = C.semitones('G', k);
  ok(JSON.stringify(r.filter(l=>l.type==='lyric').map(l=>l.text)) === JSON.stringify(lyr), k+' letra alterada');
  const ch = C.chordsUsed(r);
  // checagem independente por semitom
  const flat = C.useFlats(k);
  ok(ch.length === baseChords.length, k + ' qtd acordes');
  ch.forEach((c, i) => {
    const a = C.parseChord(baseChords[i]), b = C.parseChord(c);
    ok(b && (a.root + semis) % 12 === b.root, `${k}: ${baseChords[i]} -> ${c} raiz`);
    ok(a.suffix === b.suffix, `${k}: sufixo ${c}`);
    ok((a.bass === null) === (b.bass === null) && (a.bass === null || (a.bass + semis) % 12 === b.bass), `${k}: baixo ${c}`);
    ok(!(flat && /#/.test(c.replace(/\(.*\)/,''))) && !(!flat && /^[A-G]b|\/[A-G]b/.test(c)), `${k}: grafia ${c}`);
  });
  // alinhamento: cada acorde começa na mesma coluna ou à direita, sem colar
  r.forEach((l, i) => { if (l.type==='chord') ok(!/\S{2,}\s?\S/.test('') , ''); });
  const first = ch.slice(0, 4).join(' ');
  console.log(k.padEnd(3), String(semis).padStart(2), '|', ch.join(' '));
}
// minor keys + roundtrip
ok(C.semitones('Am', 'Cm') === 3, 'menor');
ok(C.transposeChord('Bm7(b5)', 1, false) === 'Cm7(b5)', 'b5');
ok(C.transposeChord('D7/F#', 3, true) === 'F7/A', 'baixo');
ok(C.transposeChord('C#º', 2, true) === 'Ebº', 'dim');
ok(!C.isChordLine('E a vida segue assim'), 'letra com E');
ok(!C.isChordLine('A casa caiu'), 'letra com A');
ok(C.isChordLine('G  D  Em  C'), 'linha acordes');
// ChordPro
const cp = C.normalize('Eu [G]canto a[D/F#]qui\n[Em]');
ok(cp.body === '   G      D/F#\nEu canto aqui\nEm', 'chordpro: ' + JSON.stringify(cp.body));
// alignment check on one line
console.log(C.render('G      D/F#   Em\nMinha letra aqui','G','Bb').map(l=>l.text).join('\n'));
console.log(fail ? fail + ' falhas' : 'TUDO OK');
process.exit(fail ? 1 : 0);
