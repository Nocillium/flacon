/// The same shapes the website stores and syncs (src/lib/types.ts). Unknown fields are kept as they came,
/// so an older app never drops something a newer website added.
library;

typedef Json = Map<String, dynamic>;

List<String> _strings(Object? v) => v is List ? v.whereType<String>().toList() : <String>[];

class Notes {
  final List<String> top, heart, base;
  const Notes({this.top = const [], this.heart = const [], this.base = const []});
  static const empty = Notes();
  factory Notes.fromJson(Object? j) {
    final m = j is Map ? j : const {};
    return Notes(top: _strings(m['top']), heart: _strings(m['heart']), base: _strings(m['base']));
  }
  Json toJson() => {'top': top, 'heart': heart, 'base': base};
  List<String> get all => [...top, ...heart, ...base];
  bool get isEmpty => top.isEmpty && heart.isEmpty && base.isEmpty;
  List<String> tier(String k) => k == 'top' ? top : k == 'heart' ? heart : base;
}

class Photo {
  final String src;
  final String? credit, href;
  const Photo(this.src, {this.credit, this.href});
  static Photo? fromJson(Object? j) => j is Map && j['src'] is String ? Photo(j['src'], credit: j['credit'] as String?, href: j['href'] as String?) : null;
  Json toJson() => {'src': src, if (credit != null) 'credit': credit, if (href != null) 'href': href};
  bool get isUpload => src.startsWith('data:');
}

/// A fragrance from the library, or on one of the person's shelves (then [shelf] is set).
class Scent {
  final Json raw; // everything as stored, edited copies go through [copyWith]
  Scent(this.raw);
  factory Scent.fromJson(Json j) => Scent(Map<String, dynamic>.from(j));

  String get id => raw['id'] as String;
  String get name => raw['name'] as String? ?? '';
  String get house => raw['house'] as String? ?? '';
  String? get audience => raw['audience'] as String?;
  int? get year => raw['year'] as int?;
  String? get concentration => raw['concentration'] as String?;
  Notes get notes => Notes.fromJson(raw['notes']);
  List<String>? get hint => raw['hint'] == null ? null : _strings(raw['hint']);
  Photo? get photo => Photo.fromJson(raw['photo']);
  String? get dupeOfOwn => raw['dupeOf'] as String?;
  bool get hasOwnDupe => raw.containsKey('dupeOf') && raw['dupeOf'] != null;
  Json? get source => raw['source'] as Json?;

  // shelf fields
  String? get shelf => raw['shelf'] as String?;
  List<String>? get moods => raw['moods'] == null ? null : _strings(raw['moods']);
  int get rating => (raw['rating'] as num?)?.toInt() ?? 0;
  num get addedAt => raw['addedAt'] as num? ?? 0;
  num get updatedAt => raw['updatedAt'] as num? ?? 0;
  bool get removed => raw['removed'] == true;
  bool get noPhoto => raw['noPhoto'] == true;

  Scent copyWith(Json change) => Scent({...raw, ...change});
  Json toJson() => raw;

  /// The library record without any shelf fields, for adding.
  Json get bare => {
        for (final k in ['id', 'name', 'house', 'audience', 'year', 'concentration', 'notes', 'hint', 'photo', 'source']) k: raw[k],
        if (raw.containsKey('dupeOf')) 'dupeOf': raw['dupeOf'],
      };
}

class Profile {
  final String audience; // m, f, u
  final List<String> loves;
  final num updatedAt;
  const Profile(this.audience, this.loves, this.updatedAt);
  static Profile? fromJson(Object? j) => j is Map ? Profile(j['audience'] as String? ?? 'u', _strings(j['loves']), j['updatedAt'] as num? ?? 0) : null;
  Json toJson() => {'audience': audience, 'loves': loves, 'updatedAt': updatedAt};
}

/// One day of the wear calendar. An empty [ref] means the day was cleared.
class Worn {
  final String day, ref, name, house;
  final String? note;
  final num updatedAt;
  const Worn(this.day, this.ref, this.name, this.house, this.updatedAt, {this.note});
  factory Worn.fromJson(Json j) => Worn(j['day'], j['ref'] ?? '', j['name'] ?? '', j['house'] ?? '', j['updatedAt'] ?? 0, note: j['note'] as String?);
  Json toJson() => {'day': day, 'ref': ref, 'name': name, 'house': house, if (note != null && note!.isNotEmpty) 'note': note, 'updatedAt': updatedAt};
  bool get worn => ref.isNotEmpty;
}

class Cabinet {
  final Profile? profile;
  final List<Scent> items;
  final List<Worn> worn;
  const Cabinet({this.profile, this.items = const [], this.worn = const []});
  static const empty = Cabinet();
  factory Cabinet.fromJson(Object? j) {
    if (j is! Map) return empty;
    return Cabinet(
      profile: Profile.fromJson(j['profile']),
      items: (j['items'] as List? ?? []).whereType<Map>().map((m) => Scent.fromJson(Map<String, dynamic>.from(m))).toList(),
      worn: (j['worn'] as List? ?? []).whereType<Map>().map((m) => Worn.fromJson(Map<String, dynamic>.from(m))).toList(),
    );
  }
  Json toJson() => {'profile': profile?.toJson(), 'items': items.map((i) => i.toJson()).toList(), 'worn': worn.map((w) => w.toJson()).toList()};
  Cabinet copyWith({Profile? profile, List<Scent>? items, List<Worn>? worn}) => Cabinet(profile: profile ?? this.profile, items: items ?? this.items, worn: worn ?? this.worn);
  List<Scent> get live => items.where((i) => !i.removed).toList();
}

class User {
  final String id, name, email;
  const User(this.id, this.name, this.email);
  static User? fromJson(Object? j) => j is Map && j['id'] is String ? User(j['id'], j['name'] ?? '', j['email'] ?? '') : null;
  Json toJson() => {'id': id, 'name': name, 'email': email};
}

/// A suggestion: just enough to show a card; the full record loads separately.
class Pick {
  final String ref, name, house, why;
  const Pick(this.ref, this.name, this.house, this.why);
  factory Pick.fromJson(Json j) => Pick(j['ref'] ?? '', j['name'] ?? '', j['house'] ?? '', j['why'] ?? '');
}

class Suggestions {
  final List<Pick> kin;
  final List<(String, List<Pick>)> gaps;
  final bool down;
  const Suggestions(this.kin, this.gaps, this.down);
  factory Suggestions.fromJson(Json j) => Suggestions(
        (j['kin'] as List? ?? []).map((p) => Pick.fromJson(p)).toList(),
        (j['gaps'] as List? ?? []).map((g) => (g['mood'] as String, (g['picks'] as List).map((p) => Pick.fromJson(p)).toList())).toList(),
        j['down'] == true,
      );
}
