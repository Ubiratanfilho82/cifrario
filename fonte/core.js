// ===== Núcleo: análise e transposição de cifras =====
var Cifra = (function () {
  var SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  // Tons oferecidos no seletor (grafia usual no Brasil)
  var MAJOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  var MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

  // Sufixo válido de acorde: m, 7, maj7, sus4, add9, dim, °, aug, +, (9), 7(b9), m7(b5), 6/9 ...
  var SUFFIX_RE = /^(?:maj|min|dim|aug|sus|add|mi|ma|m|M|º|°|ø|o|\+|-|#|b|\d|\(|\)|,|\.|\/(?=\d))*$/;
  var CHORD_RE = /^([A-G])(#|b)?([^/]*?)(?:\/([A-G])(#|b)?)?$/;
  // Itens que podem aparecer numa linha de acordes sem serem acordes
  var FILLER_RE = /^(?:\|+|:?\|\|?:?|-+|~+|\.+|%|\(|\)|\(?\d+x\)?|\(?x\d+\)?|\*+)$/i;

  function noteIndex(letter, acc) {
    var i = BASE[letter];
    if (acc === '#') i += 1;
    if (acc === 'b') i -= 1;
    return (i + 12) % 12;
  }

  function parseChord(tok) {
    var m = CHORD_RE.exec(tok);
    if (!m) return null;
    var suffix = m[3] || '';
    if (!SUFFIX_RE.test(suffix)) return null;
    // "o" isolado só é aceito como diminuto se vier depois da nota (Co); evita "Do", "Go"
    if (/^o/.test(suffix) && suffix !== 'o' && !/^o\d/.test(suffix)) return null;
    // parênteses precisam fechar
    if ((suffix.match(/\(/g) || []).length !== (suffix.match(/\)/g) || []).length) return null;
    return {
      root: noteIndex(m[1], m[2]),
      suffix: suffix,
      bass: m[4] ? noteIndex(m[4], m[5]) : null,
      minor: /^(m(?!aj|a)|mi(?!n)|min|-)/.test(suffix) && !/^m(aj|a)/.test(suffix)
    };
  }

  function useFlats(keyName) {
    if (keyName.indexOf('b') > 0 || /^[A-G]b/.test(keyName)) return true;
    if (keyName.indexOf('#') > 0) return false;
    return ['F', 'Dm', 'Gm', 'Cm', 'Fm'].indexOf(keyName) >= 0;
  }

  function noteName(i, flats) {
    return (flats ? FLAT : SHARP)[((i % 12) + 12) % 12];
  }

  function transposeChord(tok, semis, flats) {
    var c = parseChord(tok);
    if (!c) return tok;
    var out = noteName(c.root + semis, flats) + c.suffix;
    if (c.bass !== null) out += '/' + noteName(c.bass + semis, flats);
    return out;
  }

  // Separa uma linha em tokens com coluna
  function tokens(line) {
    var res = [], re = /\S+/g, m;
    while ((m = re.exec(line))) res.push({ text: m[0], col: m.index });
    return res;
  }

  // Uma linha é de acordes quando todos os itens (fora marcadores) são acordes
  function isChordLine(line) {
    var t = tokens(stripLabel(line).rest);
    if (!t.length) return false;
    var chords = 0;
    for (var i = 0; i < t.length; i++) {
      if (parseChord(t[i].text)) chords++;
      else if (!FILLER_RE.test(t[i].text)) return false;
    }
    return chords > 0;
  }

  // "[Intro] G D Em" -> label "[Intro] ", resto
  function stripLabel(line) {
    var m = /^(\s*\[[^\]]*\]\s*|\s*[A-Za-zÀ-ú ]{2,15}:\s+)/.exec(line);
    if (m && !parseChord(m[1].trim())) return { label: m[1], rest: line.slice(m[1].length) };
    return { label: '', rest: line };
  }

  // Transpõe uma linha de acordes mantendo o alinhamento com a letra
  function transposeChordLine(line, semis, flats) {
    var sl = stripLabel(line);
    var offset = sl.label.length;
    var out = sl.label;
    var t = tokens(sl.rest);
    for (var i = 0; i < t.length; i++) {
      var txt = parseChord(t[i].text) ? transposeChord(t[i].text, semis, flats) : t[i].text;
      var target = t[i].col + offset;
      var min = i === 0 ? out.length : out.length + 1;
      if (target < min) target = min;
      while (out.length < target) out += ' ';
      out += txt;
    }
    return out;
  }

  // Converte formato ChordPro "Eu [G]canto a[D]qui" em duas linhas
  function expandInline(line) {
    if (!/\[[^\]]+\]/.test(line)) return null;
    var chordLine = '', lyric = '', re = /\[([^\]]+)\]/g, last = 0, m, anyChord = false;
    while ((m = re.exec(line))) {
      if (!parseChord(m[1].trim())) return null;
      anyChord = true;
      lyric += line.slice(last, m.index);
      var col = lyric.length;
      if (chordLine.length > col) col = chordLine.length + 1;
      while (chordLine.length < col) chordLine += ' ';
      chordLine += m[1].trim();
      last = re.lastIndex;
    }
    lyric += line.slice(last);
    if (!anyChord) return null;
    if (!lyric.trim()) return [chordLine];
    return [chordLine, lyric];
  }

  // Normaliza o texto colado: remove linha "Tom:", expande ChordPro, tira tabs
  function normalize(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
    var out = [], key = null;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].replace(/\s+$/, '');
      var km = /^\s*(?:tom|key|\{key:)\s*:?\s*([A-G][#b]?m?)\b.*$/i.exec(l);
      if (km && !key) { key = km[1]; continue; }
      if (/^\s*\{(title|t|artist|subtitle|st):/i.test(l)) continue;
      var ex = expandInline(l);
      if (ex) { out.push.apply(out, ex); continue; }
      out.push(l);
    }
    while (out.length && !out[0].trim()) out.shift();
    while (out.length && !out[out.length - 1].trim()) out.pop();
    return { body: out.join('\n'), key: key };
  }

  function canonicalKey(root, minor) {
    var list = minor ? MINOR_KEYS : MAJOR_KEYS;
    return list[((root % 12) + 12) % 12];
  }

  function parseKey(k) {
    var c = parseChord(String(k || '').trim());
    if (!c) return null;
    return { root: c.root, minor: c.minor };
  }

  // Tom provável: primeiro acorde da música
  function detectKey(body) {
    var lines = body.split('\n');
    for (var i = 0; i < lines.length; i++) {
      if (!isChordLine(lines[i])) continue;
      var t = tokens(stripLabel(lines[i]).rest);
      for (var j = 0; j < t.length; j++) {
        var c = parseChord(t[j].text);
        if (c) return canonicalKey(c.root, c.minor);
      }
    }
    return 'C';
  }

  function semitones(fromKey, toKey) {
    var a = parseKey(fromKey), b = parseKey(toKey);
    if (!a || !b) return 0;
    return ((b.root - a.root) % 12 + 12) % 12;
  }

  // Transpõe o corpo inteiro. Retorna array de {type:'chord'|'lyric'|'blank', text}
  function render(body, fromKey, toKey) {
    var semis = semitones(fromKey, toKey);
    var flats = useFlats(toKey);
    return body.split('\n').map(function (l) {
      if (!l.trim()) return { type: 'blank', text: '' };
      if (/^\s*\[[^\]]*\]\s*$/.test(l)) return { type: 'label', text: l.trim() };
      if (isChordLine(l)) return { type: 'chord', text: transposeChordLine(l, semis, flats) };
      return { type: 'lyric', text: l };
    });
  }

  // Acordes usados (para mostrar o campo harmônico efetivo da música)
  function chordsUsed(lines) {
    var seen = {}, list = [];
    lines.forEach(function (l) {
      if (l.type !== 'chord') return;
      tokens(stripLabel(l.text).rest).forEach(function (t) {
        if (parseChord(t.text) && !seen[t.text]) { seen[t.text] = 1; list.push(t.text); }
      });
    });
    return list;
  }

  // Campo harmônico diatônico do tom
  function harmonicField(keyName) {
    var k = parseKey(keyName);
    if (!k) return [];
    var flats = useFlats(keyName);
    var steps = k.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
    var quals = k.minor ? ['m', '°', '', 'm', 'm', '', ''] : ['', 'm', 'm', '', '', 'm', '°'];
    var degs = k.minor ? ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'] : ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
    return steps.map(function (s, i) {
      return { degree: degs[i], chord: noteName(k.root + s, flats) + quals[i] };
    });
  }

  return {
    MAJOR_KEYS: MAJOR_KEYS, MINOR_KEYS: MINOR_KEYS,
    parseChord: parseChord, parseKey: parseKey, transposeChord: transposeChord,
    isChordLine: isChordLine, transposeChordLine: transposeChordLine,
    normalize: normalize, detectKey: detectKey, semitones: semitones,
    render: render, chordsUsed: chordsUsed, harmonicField: harmonicField,
    canonicalKey: canonicalKey, useFlats: useFlats
  };
})();
if (typeof module !== 'undefined') module.exports = Cifra;
