import 'dart:convert';
import 'dart:io';

import 'package:flacon/core/logic.dart';
import 'package:flacon/core/models.dart';
import 'package:flutter_test/flutter_test.dart';

/// The website writes down its own answers (tests/app-tables.test.ts); the app must reach the same ones.
void main() {
  Tables.t = Tables.parse(File('assets/tables.json').readAsStringSync());
  final want = jsonDecode(File('test/expected.json').readAsStringSync()) as Map<String, dynamic>;
  // The same sample bottles the website used, built the same way.
  final rows = (want['classify'] as List).cast<Map<String, dynamic>>();

  test('files every sample scent as the website does', () {
    for (final r in rows) {
      final c = classify(Notes.fromJson(r['notes']), r['concentration'] as String?);
      expect(c.moods, r['moods'], reason: '${r['notes']}');
      expect(c.seasons, r['seasons'], reason: '${r['notes']}');
      final a = (r['accords'] as Map).map((k, v) => MapEntry(k as String, (v as num).toDouble()));
      expect(c.accords.keys, a.keys);
      for (final k in a.keys) {
        expect(c.accords[k], closeTo(a[k]!, 1e-9));
      }
    }
  });

  test('names dupes and originals as the website does', () {
    for (final d in (want['dupes'] as List).cast<Map<String, dynamic>>()) {
      final s = Scent({'id': 'x', 'name': d['name'], 'house': d['house']});
      expect(dupeOf(s), d['of'], reason: '${d['house']} ${d['name']}');
      expect(knownDupes(d['name'], d['house']), d['dupes'], reason: '${d['house']} ${d['name']}');
    }
    expect(dupeOf(Scent({'id': 'x', 'name': 'Club de Nuit Intense Man', 'house': 'Armaf', 'dupeOf': ''})), isNull, reason: 'the person said it is not a dupe');
    expect(dupeOf(Scent({'id': 'x', 'name': 'Anything', 'house': 'Else', 'dupeOf': 'My own'})), 'My own');
  });

  test('normalizes text as the website does', () {
    for (final p in want['normalize'] as List) {
      expect(normalize(p[0]), p[1], reason: p[0]);
    }
  });

  Scent item(int i, Map<String, dynamic> r, [Map<String, dynamic> over = const {}]) => Scent({
        'id': 'r$i', 'name': 'n$i', 'house': 'h$i', 'audience': null, 'year': null, 'concentration': r['concentration'], 'notes': r['notes'], 'hint': null, 'photo': null, 'source': null,
        'shelf': 'cabinet', 'moods': null, 'rating': 0, 'addedAt': i, 'updatedAt': i, 'removed': false, ...over,
      });

  test('suggests what to wear at each hour as the website does', () {
    final items = [for (var i = 0; i < 30; i++) item(i, rows[i])];
    for (final w in (want['wear'] as List).cast<Map<String, dynamic>>()) {
      final a = (w['at'] as List).cast<int>();
      expect(wearNow(items, DateTime(a[0], a[1], a[2], a[3], a[4]))?.item.id, w['pick'], reason: '$a');
      expect([for (final i in items.take(5)) moodsOf(i)], w['moods']);
    }
  });

  test('asks for suggestions as the website does', () {
    final a = want['ask'] as Map<String, dynamic>;
    final items = [for (var n = 0; n < 12; n++) item(n, rows[n], {'rating': n % 6, 'shelf': n % 4 != 0 ? 'cabinet' : 'coveted'})];
    final got = askFor(Cabinet(profile: const Profile('f', ['citrus', 'wood'], 1), items: items));
    expect(got['audience'], a['audience']);
    expect(got['loves'], a['loves']);
    expect(got['gaps'], a['gaps']);
    expect((got['anchors'] as List).length, (a['anchors'] as List).length);
  });

  test('merges like the website, per bottle and per day', () {
    final m = want['merge'] as Map<String, dynamic>;
    final i0 = item(0, rows[0]), i1 = item(1, rows[1]);
    final got = merge(
      Cabinet(items: [i0, i1.copyWith({'updatedAt': 9})], worn: const [Worn('2026-12-01', 'a', 'A', 'H', 2), Worn('2026-12-02', 'b', 'B', 'H', 1)]),
      Cabinet(profile: const Profile('m', [], 3), items: [i0.copyWith({'rating': 4, 'updatedAt': 5}), i1], worn: const [Worn('2026-12-01', '', '', '', 3)]),
    );
    expect(got.profile?.audience, m['profile']['audience']);
    expect([for (final i in got.items) [i.id, i.rating, i.updatedAt]], [for (final i in m['items']) [i['id'], i['rating'], i['updatedAt']]]);
    expect([for (final w in got.worn) w.toJson()], m['worn']);
  });

  test('calendar days', () {
    expect(dayKey(DateTime(2026, 1, 5, 23, 59)), '2026-01-05');
    const worn = [Worn('2026-12-04', 'a', 'A', 'H', 1), Worn('2026-12-05', 'b', 'B', 'H', 1), Worn('2026-12-06', 'a', 'A', 'H', 1), Worn('2026-12-03', '', '', '', 1)];
    expect(streak(worn, DateTime(2026, 12, 6, 9)), 3);
    expect(streak(worn, DateTime(2026, 12, 7, 9)), 3, reason: 'today is still open');
    expect(streak(worn, DateTime(2026, 12, 9)), 0);
    expect(tally(worn, '2026-12').map((t) => [t.ref, t.days]), [['a', 2], ['b', 1]]);
    expect(lastWorn(worn), {'a': '2026-12-06', 'b': '2026-12-05'});
  });

  test('a cabinet survives a round trip, keeping fields the app does not know', () {
    final c = Cabinet.fromJson({'profile': null, 'items': [{...item(0, rows[0]).raw, 'future': 1}], 'worn': [], 'other': true});
    expect(c.toJson()['items'][0]['future'], 1);
  });
}
