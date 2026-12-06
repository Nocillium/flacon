import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'models.dart';

/// The website the app talks to. A test build can point elsewhere: --dart-define=FLACON_API=http://localhost:3222
const apiBase = String.fromEnvironment('FLACON_API', defaultValue: 'https://flacon-three.vercel.app');

class ApiError implements Exception {
  final String message;
  final int status;
  ApiError(this.message, this.status);
  @override
  String toString() => message;
}

/// Every call says it is the app (the website refuses writes from anywhere else) and carries the session when there is one.
class Api {
  String? token;
  String? userId;
  final http.Client _c = http.Client();

  Map<String, String> get _headers => {
        'x-flacon-app': '1',
        'content-type': 'application/json',
        if (token != null) 'authorization': 'Bearer $token',
        'x-flacon-user': ?userId,
      };

  Future<dynamic> get(String path, [Map<String, String>? query]) => _send(() => _c.get(Uri.parse('$apiBase$path').replace(queryParameters: query), headers: _headers));
  Future<dynamic> post(String path, Object body) => _send(() => _c.post(Uri.parse('$apiBase$path'), headers: _headers, body: jsonEncode(body)));

  Future<dynamic> _send(Future<http.Response> Function() go) async {
    http.Response r;
    try {
      r = await go().timeout(const Duration(seconds: 25));
    } on TimeoutException {
      throw ApiError('Flacon is taking too long to answer. Check your connection.', 0);
    } catch (_) {
      throw ApiError('You seem to be offline. Your changes are kept on this phone.', 0);
    }
    dynamic body;
    try {
      body = jsonDecode(utf8.decode(r.bodyBytes));
    } catch (_) {
      body = null;
    }
    if (r.statusCode >= 400) throw ApiError((body is Map ? body['error'] as String? : null) ?? 'Something went wrong. Try again.', r.statusCode);
    return body;
  }

  /* ---------- the library: one request per scent, a few at a time, remembered while the app runs ---------- */
  final _records = <String, Future<Scent>>{};
  int _running = 0;
  final _queue = <Completer<void>>[];

  Future<T> _slot<T>(Future<T> Function() job) async {
    if (_running >= 4) {
      final c = Completer<void>();
      _queue.add(c);
      await c.future; // the finishing job hands its place over
    } else {
      _running++;
    }
    try {
      return await job();
    } finally {
      if (_queue.isNotEmpty) {
        _queue.removeAt(0).complete();
      } else {
        _running--;
      }
    }
  }

  Future<Scent> record(String ref) => _records.putIfAbsent(ref, () {
        final f = _slot(() async => Scent.fromJson(Map<String, dynamic>.from((await get('/api/fragrance', {'ref': ref}))['fragrance'])));
        f.catchError((_) {
          _records.remove(ref);
          return Scent({});
        });
        return f;
      });

  Future<({List<Pick> hits, String? next})> search(String q, [String? cursor]) async {
    final r = await get('/api/search', {'q': q, 'cursor': ?cursor});
    return (hits: [for (final h in r['hits'] as List) Pick(h['ref'], h['name'], h['house'] ?? '', '')], next: r['next'] as String?);
  }

  Future<List<Scent>> searchWider(String q) async {
    final r = await get('/api/search', {'q': q, 'wider': '1'});
    return [for (final f in r['fragrances'] as List) Scent.fromJson(Map<String, dynamic>.from(f))];
  }

  Future<Photo?> photoFor(String name, String house) async {
    final r = await get('/api/fragrance', {'name': name, 'house': house});
    return Photo.fromJson(r['photo']);
  }

  Future<Suggestions> suggest(Json ask) async {
    try {
      return Suggestions.fromJson(Map<String, dynamic>.from(await post('/api/suggest', ask)));
    } catch (_) {
      return const Suggestions([], [], true);
    }
  }

  Future<dynamic> salon(Json action) => post('/api/salon', action);
}
