import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_web_auth_2/flutter_web_auth_2.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'logic.dart';
import 'models.dart';

enum SyncState { idle, saving, saved, offline }

/// A message for the person, with an optional way back.
class Note {
  final String text;
  final VoidCallback? undo;
  Note(this.text, [this.undo]);
}

/// Everything the app knows, saved on the phone first and sent to the account when there is one.
/// Each account has its own drawer on the phone, and so does "nobody", so two people never mix lists.
class Flacon extends ChangeNotifier {
  final api = Api();
  final _secure = const FlutterSecureStorage();
  late SharedPreferences _prefs;

  bool ready = false;
  Cabinet cabinet = Cabinet.empty;
  User? user;
  SyncState sync = SyncState.idle;
  final notes = StreamController<Note>.broadcast();
  /// Called after any change to the calendar, so the reminder can skip days already written down.
  VoidCallback? onWornChanged;
  Timer? _timer;

  String get _drawer => 'flacon.cabinet:${user?.id ?? 'anon'}';
  String get _dirtyKey => 'flacon.dirty:${user?.id}';
  List<Scent> get items => cabinet.live..sort((a, b) => b.addedAt.compareTo(a.addedAt));
  bool get setUp => cabinet.profile != null;

  void say(String text, [VoidCallback? undo]) => notes.add(Note(text, undo));

  Future<void> start() async {
    await Tables.load();
    _prefs = await SharedPreferences.getInstance();
    user = User.fromJson(_read('flacon.user'));
    if (user != null) {
      api.token = await _secure.read(key: 'flacon.token');
      api.userId = user!.id;
      if (api.token == null) user = null;
    }
    cabinet = Cabinet.fromJson(_read(_drawer));
    ready = true;
    notifyListeners();
    unawaited(refresh());
  }

  Object? _read(String k) {
    final s = _prefs.getString(k);
    if (s == null) return null;
    try {
      return jsonDecode(s);
    } catch (_) {
      return null;
    }
  }

  void _write() => _prefs.setString(_drawer, jsonEncode(cabinet.toJson()));

  /// On start and whenever the app comes back to the front: check the session, then sync.
  Future<void> refresh() async {
    if (user == null) return;
    try {
      final me = await api.get('/api/me');
      if (me['user'] == null) {
        await _endSession('You were signed out. Sign in again to see your list.');
        return;
      }
    } catch (_) {
      sync = SyncState.offline;
      notifyListeners();
      return;
    }
    await push();
  }

  /// Sends this phone's copy up and keeps the merge of both.
  Future<bool> push() async {
    final u = user;
    if (u == null) return false;
    final sent = cabinet;
    sync = SyncState.saving;
    notifyListeners();
    try {
      final remote = Cabinet.fromJson(await api.post('/api/cabinet', cabinet.toJson()));
      if (user?.id != u.id) return false;
      final settled = identical(cabinet, sent);
      cabinet = merge(cabinet, remote);
      _write();
      if (settled) await _prefs.remove(_dirtyKey);
      sync = settled ? SyncState.saved : SyncState.saving;
      notifyListeners();
      onWornChanged?.call();
      return true;
    } on ApiError catch (e) {
      sync = SyncState.offline;
      notifyListeners();
      if (e.status == 401 || e.status == 409) await _endSession('You were signed out. Sign in again to save your changes.');
      return false;
    }
  }

  void _commit(Cabinet next) {
    cabinet = next;
    _write();
    if (user != null) _prefs.setBool(_dirtyKey, true);
    notifyListeners();
    _timer?.cancel();
    if (user != null) _timer = Timer(const Duration(milliseconds: 1200), push);
  }

  /* ---------------------------------------------------------------- shelves */

  Scent? find(String id) {
    for (final i in cabinet.items) {
      if (i.id == id && !i.removed) return i;
    }
    return null;
  }

  void _put(Scent item) => _commit(cabinet.copyWith(items: [...cabinet.items.where((i) => i.id != item.id), item]));

  void patch(String id, Json change) {
    final i = find(id);
    if (i == null) return;
    final next = {...i.raw, ...change, 'updatedAt': DateTime.now().millisecondsSinceEpoch};
    // These may only be left out, never null: the website would refuse the whole list.
    for (final k in const ['dupeOf', 'noPhoto']) {
      if (next[k] == null) next.remove(k);
    }
    _put(Scent(next));
  }

  void add(Scent f, String shelf) {
    final t = DateTime.now().millisecondsSinceEpoch, held = find(f.id);
    _put(held != null
        ? held.copyWith({'shelf': shelf, 'updatedAt': t})
        : Scent({...f.bare, 'shelf': shelf, 'moods': null, 'rating': 0, 'addedAt': t, 'updatedAt': t, 'removed': false}));
    final filed = moodsOf(held ?? f).map((m) => mood(m).label).join(', ');
    say('${f.name} is ${shelf == 'cabinet' ? 'in your Cabinet' : 'on your Coveted list'}${filed.isNotEmpty ? ', filed under $filed' : ''}.');
    if (f.photo == null && held == null && f.house.isNotEmpty) {
      api.photoFor(f.name, f.house).then((p) {
        if (p != null && find(f.id)?.photo == null) patch(f.id, {'photo': p.toJson()});
      }).catchError((_) {});
    }
  }

  void remove(String id) {
    final i = find(id);
    if (i == null) return;
    _put(i.copyWith({'photo': null, 'removed': true, 'updatedAt': DateTime.now().millisecondsSinceEpoch}));
    say('${i.name} removed.', () => _put(i.copyWith({'updatedAt': DateTime.now().millisecondsSinceEpoch})));
  }

  void saveProfile(String audience, List<String> loves) =>
      _commit(cabinet.copyWith(profile: Profile(audience, loves, DateTime.now().millisecondsSinceEpoch)));

  /* ---------------------------------------------------------------- calendar */

  Worn? wornOn(String day) => wornDays(cabinet.worn)[day];

  /// What was worn on a day. null clears it.
  void wear(String day, Scent? item, {String? note}) {
    final t = DateTime.now().millisecondsSinceEpoch, text = note?.trim();
    final w = item == null
        ? Worn(day, '', '', '', t)
        : Worn(day, item.id, item.name, item.house, t, note: (text == null || text.isEmpty) ? null : (text.length > 200 ? text.substring(0, 200) : text));
    _commit(cabinet.copyWith(worn: [...cabinet.worn.where((x) => x.day != day), w]..sort((a, b) => a.day.compareTo(b.day))));
    onWornChanged?.call();
  }

  /// "Wearing it today", with a way back.
  void wearToday(Scent item) {
    final today = dayKey(DateTime.now()), held = wornOn(today);
    wear(today, item);
    say(held != null && held.ref != item.id ? 'Today is now ${item.name}, instead of ${held.name}.' : '${item.name} is your fragrance of the day.', () {
      final back = held == null ? null : find(held.ref) ?? Scent({'id': held.ref, 'name': held.name, 'house': held.house});
      wear(today, back, note: held?.note);
    });
  }

  /* ---------------------------------------------------------------- account */

  /// Google sign-in in the phone's browser. Only this app holds the verifier, so a code caught by another app is useless.
  Future<void> signIn() async {
    final rnd = Random.secure();
    final verifier = base64Url.encode(List.generate(32, (_) => rnd.nextInt(256))).replaceAll('=', '');
    final challenge = base64Url.encode(sha256.convert(utf8.encode(verifier)).bytes).replaceAll('=', '');
    final back = Uri.parse(await FlutterWebAuth2.authenticate(
      url: '$apiBase/api/app/signin?challenge=$challenge',
      callbackUrlScheme: 'flacon',
      options: const FlutterWebAuth2Options(preferEphemeral: true),
    ));
    final code = back.queryParameters['code'];
    if (code == null) {
      throw ApiError(back.queryParameters['error'] == 'unavailable' ? 'Sign-in is not available right now.' : 'Google sign-in did not finish. Try again.', 0);
    }
    final api2 = Api();
    final r = await api2.post('/api/app/token', {'code': code, 'verifier': verifier});
    final u = User.fromJson(r['user'])!;
    final loose = cabinet; // what this phone had before signing in comes along
    await _secure.write(key: 'flacon.token', value: r['token'] as String);
    await _prefs.setString('flacon.user', jsonEncode(u.toJson()));
    user = u;
    api.token = r['token'] as String;
    api.userId = u.id;
    cabinet = merge(Cabinet.fromJson(_read(_drawer)), loose);
    _write();
    await _prefs.remove('flacon.cabinet:anon');
    notifyListeners();
    if (await push()) say('Signed in as ${u.email}. Your list is saved to your account.');
  }

  /// Chosen sign-out: unsaved changes are sent first, then nothing of the account stays on the phone.
  Future<bool> signOut({bool evenIfUnsaved = false}) async {
    if (user == null) return true;
    _timer?.cancel();
    if (!evenIfUnsaved && _prefs.getBool(_dirtyKey) == true && !await push()) return false;
    try {
      await api.post('/api/auth/sign-out', {});
    } catch (_) {/* the session expires by itself */}
    await _prefs.remove(_drawer);
    await _prefs.remove(_dirtyKey);
    await _endSession(null);
    return true;
  }

  Future<void> _endSession(String? why) async {
    await _secure.delete(key: 'flacon.token');
    await _prefs.remove('flacon.user');
    user = null;
    api.token = null;
    api.userId = null;
    cabinet = Cabinet.fromJson(_read(_drawer));
    sync = SyncState.idle;
    notifyListeners();
    onWornChanged?.call();
    if (why != null) say(why);
  }

  /* ---------------------------------------------------------------- settings kept on this phone */

  bool get reminderOn => _prefs.getBool('flacon.reminder.on') ?? false;
  int get reminderMinutes => _prefs.getInt('flacon.reminder.at') ?? 8 * 60;
  Future<void> setReminder(bool on, int minutes) async {
    await _prefs.setBool('flacon.reminder.on', on);
    await _prefs.setInt('flacon.reminder.at', minutes);
    notifyListeners();
    onWornChanged?.call();
  }

  /// For screens that change settings kept here and need to redraw.
  void touch() => notifyListeners();

  bool get askedReminder => _prefs.getBool('flacon.reminder.asked') ?? false;
  Future<void> markAskedReminder() => _prefs.setBool('flacon.reminder.asked', true);
}
