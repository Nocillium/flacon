/// The website's rules, ported: how scents are filed (src/lib/scent.ts), what is a dupe of what (src/lib/dupes.ts),
/// what to wear now and what to ask for suggestions (src/lib/ask.ts), syncing (src/lib/merge.ts) and calendar days
/// (src/lib/days.ts). The word lists and weights are not copied by hand: they come from assets/tables.json, which
/// the website's tests generate and check (npm run app:tables).
library;

import 'dart:convert';
import 'dart:math' as math;

import 'package:diacritic/diacritic.dart';
import 'package:flutter/services.dart' show rootBundle;

import 'models.dart';

/* ---------------------------------------------------------------- text */

String normalize(String s) => removeDiacritics(s)
    .toLowerCase()
    .replaceAll('°', '')
    .replaceAll(RegExp("['’]"), '')
    .replaceAll(RegExp(r'[^a-z0-9]+'), ' ')
    .trim()
    .replaceAllMapped(RegExp(r'\b(?:no|n) (?=\d)'), (_) => 'n');

String scentKey(String name, String house) => normalize('$house $name');

String cleanNote(String s) => removeDiacritics(s).toLowerCase().replaceAll(RegExp(r'[^a-z\s-]'), ' ').replaceAll(RegExp(r'\s+'), ' ').trim();

/* ---------------------------------------------------------------- tables */

class Label {
  final String label, gloss, line, color, family;
  const Label(this.label, {this.gloss = '', this.line = '', this.color = '#5c7a72', this.family = ''});
}

typedef Vec = Map<String, double>;
Vec _vec(Object? o) => {for (final e in (o as Map).entries) e.key as String: (e.value as num).toDouble()};

class Tables {
  final Map<String, Label> accords, moods;
  final List<String> seasons;
  final Vec tier, potency;
  final Map<String, Vec> moodWeights, seasonWeights, exact;
  final List<(RegExp, Vec)> lexicon;
  final List<(String, String)> pairs; // original "House|Name", dupes "House|Name; ~House|Name"
  final List<(RegExp, String)> sameHouse;
  Tables._(this.accords, this.moods, this.seasons, this.tier, this.potency, this.moodWeights, this.seasonWeights, this.exact, this.lexicon, this.pairs, this.sameHouse);

  static late Tables t;
  static Future<void> load() async => t = parse(await rootBundle.loadString('assets/tables.json'));
  static Tables parse(String text) {
    final j = jsonDecode(text) as Map<String, dynamic>, s = j['scent'], d = j['dupes'];
    return Tables._(
      {for (final e in (s['accords'] as Map).entries) e.key: Label(e.value['label'], color: e.value['color'], family: e.value['family'])},
      {for (final e in (s['moods'] as Map).entries) e.key: Label(e.value['label'], gloss: e.value['gloss'], line: e.value['line'])},
      List<String>.from(s['seasons']),
      _vec(s['tier']), _vec(s['potency']),
      {for (final e in (s['moodWeights'] as Map).entries) e.key: _vec(e.value)},
      {for (final e in (s['seasonWeights'] as Map).entries) e.key: _vec(e.value)},
      {for (final e in (s['exact'] as Map).entries) e.key: _vec(e.value)},
      [for (final l in s['lexicon'] as List) (RegExp(l[0] as String), _vec(l[1]))],
      [for (final p in d['pairs'] as List) (p[0] as String, p[1] as String)],
      [for (final p in d['sameHouse'] as List) (RegExp(p[0] as String), p[1] as String)],
    );
  }
}

Tables get _t => Tables.t;
List<String> get accordKeys => _t.accords.keys.toList();
List<String> get moodKeys => _t.moods.keys.toList();
Label mood(String k) => _t.moods[k] ?? Label(k);
Label accord(String k) => _t.accords[k] ?? Label(k);

/* ---------------------------------------------------------------- classifier */

Vec? noteAccords(String note) {
  final n = cleanNote(note);
  final hit = _t.exact[n];
  if (hit != null) return hit;
  for (final (re, v) in _t.lexicon) {
    if (re.hasMatch(n)) return v;
  }
  return null;
}

Vec accordsOf(Notes notes) {
  final v = <String, double>{};
  var total = 0.0;
  for (final tier in ['top', 'heart', 'base']) {
    for (final note in notes.tier(tier)) {
      final hit = noteAccords(note);
      if (hit == null) continue;
      for (final k in accordKeys) {
        final add = (hit[k] ?? 0) * (_t.tier[tier] ?? 1) * (_t.potency[k] ?? 1);
        if (add != 0) {
          v[k] = (v[k] ?? 0) + add;
          total += add;
        }
      }
    }
  }
  return {for (final e in v.entries) if (e.value != 0) e.key: e.value / total}; // first-seen order, as the website keeps it
}

double _dot(Vec a, Vec b) => accordKeys.fold(0.0, (s, k) => s + (a[k] ?? 0) * (b[k] ?? 0));

/// Sorts by score, highest first, keeping the original order among equals (as the website's sort does).
List<String> _ranked(List<String> keys, double Function(String) score) {
  final idx = List.generate(keys.length, (i) => i)..sort((a, b) {
      final d = score(keys[b]).compareTo(score(keys[a]));
      return d != 0 ? d : a.compareTo(b);
    });
  return [for (final i in idx) keys[i]];
}

typedef Classified = ({Vec accords, List<String> moods, List<String> seasons});

Classified classify(Notes notes, [String? concentration]) {
  final accords = accordsOf(notes);
  if (accords.isEmpty) return (accords: accords, moods: <String>[], seasons: <String>[]);
  final rich = concentration == 'Parfum' ? 0.05 : concentration == 'Cologne' ? -0.05 : 0.0;
  const warm = {'afterdark', 'blacktie', 'rendezvous', 'fireside'};
  final scores = {for (final m in moodKeys) m: _dot(accords, _t.moodWeights[m]!) + (warm.contains(m) ? rich : -rich)};
  final ranked = _ranked(moodKeys, (m) => scores[m]!);
  final best = scores[ranked[0]]!;
  final moods = [
    for (var i = 0; i < ranked.length; i++)
      if (i == 0 || (i < 4 && scores[ranked[i]]! >= 0.22 && scores[ranked[i]]! >= best * 0.6)) ranked[i],
  ];
  final s = {for (final name in _t.seasons) name: _dot(accords, _t.seasonWeights[name]!)};
  final top = s.values.reduce(math.max);
  final seasons = [for (final name in _t.seasons) if (s[name]! >= math.max(0.1, top * 0.6) || s[name] == top) name];
  return (accords: accords, moods: moods, seasons: seasons);
}

List<({String key, double share})> topAccords(Vec v, [int n = 4]) {
  final keys = accordKeys.where((k) => (v[k] ?? 0) != 0).toList();
  return [for (final k in _ranked(keys, (k) => v[k]!).take(n)) (key: k, share: v[k]!)];
}

final _filed = Expando<List<String>>();

/// The person's own filing wins, then the source's hint, then the classifier.
List<String> moodsOf(Scent f) => f.moods ?? f.hint ?? (_filed[f] ??= classify(f.notes, f.concentration).moods);

/* ---------------------------------------------------------------- dupes */

typedef Named = ({String name, String house});

String _tag(String house) {
  final h = normalize(house);
  for (final (re, tag) in _t.sameHouse) {
    if (re.hasMatch(h)) return tag;
  }
  return h.replaceAll(RegExp(r' (perfumes?|parfums?|fragrances?)\b'), '').trim();
}

String _key(Named f) {
  var n = normalize(f.name).replaceAll(RegExp(r'\b(eau de (parfum|toilette|cologne)|extrait de parfum|edp|edt)\b'), ' ').replaceAll(RegExp(r'\s+'), ' ').trim();
  for (final h in [normalize(f.house), _tag(f.house)]) {
    if (h.isEmpty) continue;
    if (n.startsWith('$h ')) n = n.substring(h.length + 1);
    if (n.endsWith(' by $h')) n = n.substring(0, n.length - h.length - 4);
  }
  return '${_tag(f.house)}|${n.replaceAll(' ', '')}';
}

Named _parse(String s) {
  final p = s.split('|');
  return (house: p[0].trim(), name: p[1].trim());
}

String _spoken(Named f) => normalize(f.name).split(' ').contains(normalize(f.house)) ? f.name : '${f.house.replaceFirst(RegExp(r'^By '), '')} ${f.name}';

Map<String, String>? _originalOf;
Map<String, List<String>>? _dupesOf;
void _index() {
  if (_originalOf != null) return;
  _originalOf = {};
  _dupesOf = {};
  for (final (o, list) in _t.pairs) {
    final original = _parse(o);
    for (final d in list.split(';')) {
      final dupe = _parse(d.replaceAll('~', ''));
      _originalOf![_key(dupe)] = _spoken(original);
      if (!d.contains('~')) (_dupesOf![_key(original)] ??= []).add(_spoken(dupe));
    }
  }
}

String? knownOriginal(String name, String house) {
  _index();
  return _originalOf![_key((name: name, house: house))];
}

List<String> knownDupes(String name, String house) {
  _index();
  return _dupesOf![_key((name: name, house: house))] ?? const [];
}

/// The person's own answer comes first. An empty one means they said it is not a dupe.
String? dupeOf(Scent f) {
  if (!f.hasOwnDupe) return knownOriginal(f.name, f.house);
  final own = f.dupeOfOwn!;
  return own.isEmpty ? null : own;
}

/* ---------------------------------------------------------------- what to wear now */

enum Period { morning, afternoon, evening, night }

Period periodOf(DateTime now) {
  final h = now.hour;
  return h >= 5 && h < 12 ? Period.morning : h >= 12 && h < 17 ? Period.afternoon : h >= 17 && h < 21 ? Period.evening : Period.night;
}

const periodWords = {Period.morning: 'this morning', Period.afternoon: 'this afternoon', Period.evening: 'this evening', Period.night: 'tonight'};

const _suits = {
  Period.morning: (want: ['daylight', 'polished', 'crisp', 'vigor'], not: ['afterdark', 'fireside']),
  Period.afternoon: (want: ['unhurried', 'daylight', 'crisp', 'vigor', 'polished'], not: ['afterdark', 'fireside']),
  Period.evening: (want: ['rendezvous', 'blacktie', 'afterdark', 'fireside'], not: ['vigor', 'crisp', 'daylight']),
  Period.night: (want: ['afterdark', 'rendezvous', 'fireside', 'blacktie'], not: ['daylight', 'crisp', 'vigor']),
};

/// The bottle to reach for now. Scents made for the hour come before ones that merely cope with it; it changes each day.
({Scent item, String mood, Period period})? wearNow(List<Scent> items, DateTime now) {
  final period = periodOf(now), s = _suits[period]!;
  final own = items.where((i) => i.shelf == 'cabinet' && (i.rating == 0 || i.rating >= 3)).toList()..sort((a, b) => a.id.compareTo(b.id));
  final d = now.subtract(const Duration(hours: 5)); // one night keeps one answer past midnight
  final day = DateTime.utc(d.year, d.month, d.day).millisecondsSinceEpoch ~/ 86400000;
  bool made(Scent i) => !moodsOf(i).any(s.not.contains);
  for (final pool in [own.where(made).toList(), own]) {
    for (final m in s.want) {
      final fits = pool.where((i) => moodsOf(i).contains(m)).toList();
      if (fits.isNotEmpty) return (item: fits[day % fits.length], mood: m, period: period);
    }
  }
  return null;
}

/* ---------------------------------------------------------------- suggestions */

double _weight(Scent i) => i.rating > 0 ? i.rating.toDouble() : i.shelf == 'cabinet' ? 3 : 2.5;

/// What the suggestions service is told: no more than it needs.
Json askFor(Cabinet c) {
  final live = c.live;
  final liked = live.where((i) => i.rating == 0 || i.rating >= 3).toList()
    ..sort((a, b) {
      final w = _weight(b).compareTo(_weight(a));
      return w != 0 ? w : b.addedAt.compareTo(a.addedAt);
    });
  final covered = {for (final i in live.where((i) => i.shelf == 'cabinet')) ...moodsOf(i)};
  final learned = [for (final i in liked.take(5)) ...topAccords(accordsOf(i.notes), 1).map((a) => a.key)];
  return {
    'audience': c.profile?.audience ?? 'u',
    'anchors': [for (final i in liked.take(3)) {'name': i.name, 'house': i.house}],
    'loves': {...?c.profile?.loves, ...learned}.take(3).toList(),
    'gaps': moodKeys.where((m) => !covered.contains(m)).take(3).toList(),
  };
}

Suggestions unheld(Suggestions s, List<Scent> items) {
  final held = {for (final i in items) scentKey(i.name, i.house)};
  bool keep(Pick p) => !held.contains(scentKey(p.name, p.house));
  return Suggestions(
    s.kin.where(keep).take(9).toList(),
    [for (final (m, picks) in s.gaps) if (picks.where(keep).isNotEmpty) (m, picks.where(keep).take(4).toList())],
    s.down,
  );
}

/* ---------------------------------------------------------------- sync */

bool _newer(Json x, num xu, Json y, num yu) => xu != yu ? xu > yu : jsonEncode(x).compareTo(jsonEncode(y)) > 0;

/// Last write wins per bottle and per day, so every device ends up the same whatever order changes arrive in.
Cabinet merge(Cabinet a, Cabinet b) {
  final items = <String, Scent>{};
  for (final i in [...a.items, ...b.items]) {
    final held = items[i.id];
    if (held == null || _newer(i.raw, i.updatedAt, held.raw, held.updatedAt)) items[i.id] = i;
  }
  final days = <String, Worn>{};
  for (final w in [...a.worn, ...b.worn]) {
    final held = days[w.day];
    if (held == null || _newer(w.toJson(), w.updatedAt, held.toJson(), held.updatedAt)) days[w.day] = w;
  }
  final pa = a.profile, pb = b.profile;
  final profile = pa == null ? pb : pb == null ? pa : (_newer(pb.toJson(), pb.updatedAt, pa.toJson(), pa.updatedAt) ? pb : pa);
  return Cabinet(
    profile: profile,
    items: items.values.toList()..sort((x, y) => x.id.compareTo(y.id)),
    worn: days.values.toList()..sort((x, y) => x.day.compareTo(y.day)),
  );
}

/* ---------------------------------------------------------------- calendar days */

String dayKey(DateTime d) => '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
DateTime fromKey(String k) {
  final p = k.split('-').map(int.parse).toList();
  return DateTime(p[0], p[1], p[2]);
}

Map<String, Worn> wornDays(List<Worn> worn) => {for (final w in worn) if (w.worn) w.day: w};

List<({String ref, String name, String house, int days})> tally(List<Worn> worn, String prefix) {
  final n = <String, ({String ref, String name, String house, int days})>{};
  for (final w in worn) {
    if (!w.worn || !w.day.startsWith(prefix)) continue;
    final t = n[w.ref];
    n[w.ref] = (ref: w.ref, name: w.name, house: w.house, days: (t?.days ?? 0) + 1);
  }
  return n.values.toList()
    ..sort((a, b) {
      final d = b.days.compareTo(a.days);
      return d != 0 ? d : a.name.compareTo(b.name);
    });
}

Map<String, String> lastWorn(List<Worn> worn) {
  final last = <String, String>{};
  for (final w in worn) {
    if (w.worn && (last[w.ref] ?? '').compareTo(w.day) < 0) last[w.ref] = w.day;
  }
  return last;
}

/// Days in a row with something written down, ending today (or yesterday, while today is still open).
int streak(List<Worn> worn, DateTime today) {
  final days = wornDays(worn);
  var d = DateTime(today.year, today.month, today.day);
  if (!days.containsKey(dayKey(d))) d = d.subtract(const Duration(days: 1));
  var n = 0;
  while (days.containsKey(dayKey(d))) {
    n++;
    d = DateTime(d.year, d.month, d.day - 1);
  }
  return n;
}
