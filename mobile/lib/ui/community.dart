import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api.dart';
import '../core/logic.dart';
import '../core/models.dart';
import 'detail.dart';
import 'theme.dart';
import 'widgets.dart';

/// Other people's collections and sniff sessions. Needs an account, a handle, and (for events) being 18 or over.
class CommunityScreen extends StatefulWidget {
  const CommunityScreen({super.key});
  @override
  State<CommunityScreen> createState() => _CommunityScreenState();
}

class _CommunityScreenState extends State<CommunityScreen> {
  Future<Json>? _me;
  String? _for;
  int _tab = 0;

  void _reload() => setState(() => _for = null);

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    if (app.user == null) return const _SignedOut();
    if (_for != app.user!.id) {
      _for = app.user!.id;
      _me = app.api.salon({'do': 'me'}).then((v) => Map<String, dynamic>.from(v));
    }
    return Scaffold(
      appBar: AppBar(title: Text('Community', style: display(30))),
      body: FutureBuilder<Json>(
        future: _me,
        builder: (context, snap) {
          if (snap.hasError) return _Retry(message: snap.error.toString(), onRetry: _reload);
          if (!snap.hasData) return const Center(child: CircularProgressIndicator(color: C.blush));
          final me = snap.data!, profile = me['profile'] as Map?;
          if (profile == null) return _Setup(onDone: _reload);
          return Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: SegmentedButton<int>(
                showSelectedIcon: false,
                segments: const [ButtonSegment(value: 0, label: Text('Collections')), ButtonSegment(value: 1, label: Text('Events'))],
                selected: {_tab},
                onSelectionChanged: (s) => setState(() => _tab = s.first),
              ),
            ),
            Expanded(child: _tab == 0 ? _Collections(me: profile, onChanged: _reload) : _Events(adult: profile['adult'] == true, onChanged: _reload)),
          ]);
        },
      ),
    );
  }
}

class _SignedOut extends StatelessWidget {
  const _SignedOut();
  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Scaffold(
      appBar: AppBar(title: Text('Community', style: display(30))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        const Icon(Icons.groups_outlined, size: 48, color: C.edge),
        const SizedBox(height: 16),
        Text('See what other people wear, and smell things together.', style: display(26, height: 1.15)),
        const SizedBox(height: 12),
        const Text('Collections shows the cabinets people choose to share. Events lists sniff sessions in public places. Both need an account. Yours stays private until you share it.', style: TextStyle(color: C.soft)),
        const SizedBox(height: 24),
        FilledButton.icon(onPressed: () => signInWithFeedback(context), icon: const Icon(Icons.login), label: const Text('Sign in with Google')),
        const SizedBox(height: 8),
        if (app.items.isNotEmpty) const Text('The bottles on this phone come with you into your account.', style: TextStyle(color: C.soft, fontSize: 13)),
      ]),
    );
  }
}

Future<void> signInWithFeedback(BuildContext context) async {
  final app = AppScope.read(context);
  try {
    await app.signIn();
  } on ApiError catch (e) {
    app.say(e.message);
  } catch (e) {
    // The person closed the browser: nothing to say.
    if (!e.toString().contains('CANCELED')) app.say('Google sign-in did not finish. Try again.');
  }
}

class _Retry extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;
  const _Retry({required this.message, required this.onRetry});
  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(message, textAlign: TextAlign.center, style: const TextStyle(color: C.soft)),
            const SizedBox(height: 14),
            OutlinedButton(onPressed: onRetry, child: const Text('Try again')),
          ]),
        ),
      );
}

/// A name and a handle before taking part, with the house rules agreed to.
class _Setup extends StatefulWidget {
  final VoidCallback onDone;
  const _Setup({required this.onDone});
  @override
  State<_Setup> createState() => _SetupState();
}

class _SetupState extends State<_Setup> {
  final _display = TextEditingController(), _handle = TextEditingController();
  bool _adult = false, _rules = false, _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final app = AppScope.read(context);
    final first = app.user!.name.split(' ').first;
    _display.text = first;
    final base = normalize(first).replaceAll(' ', '_');
    _handle.text = '${base.isEmpty ? 'scent' : base.substring(0, base.length.clamp(0, 14))}_${1000 + DateTime.now().millisecond * 9 % 9000}';
  }

  @override
  void dispose() {
    _display.dispose();
    _handle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 32), children: [
        Text('Choose how people see you', style: display(28, height: 1.1)),
        const SizedBox(height: 8),
        const Text('Your Google name and email are never shown. Your own collection stays private until you turn sharing on.', style: TextStyle(color: C.soft)),
        const SizedBox(height: 20),
        TextField(controller: _display, maxLength: 30, decoration: const InputDecoration(labelText: 'Name')),
        const SizedBox(height: 8),
        TextField(controller: _handle, maxLength: 20, decoration: const InputDecoration(labelText: 'Handle', prefixText: '@', helperText: '3 to 20 small letters, numbers or underscores')),
        CheckboxListTile(contentPadding: EdgeInsets.zero, value: _adult, onChanged: (v) => setState(() => _adult = v!), title: const Text('I am 18 or older')),
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          value: _rules,
          onChanged: (v) => setState(() => _rules = v!),
          title: const Text('I agree to the house rules'),
          subtitle: InkWell(onTap: () => launchUrl(Uri.parse('$apiBase/rules'), mode: LaunchMode.externalApplication), child: const Text('Read the rules', style: TextStyle(color: C.blush, decoration: TextDecoration.underline))),
        ),
        if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_error!, style: const TextStyle(color: C.bad))),
        FilledButton(
          onPressed: !_adult || !_rules || _busy ? null : () async {
            setState(() { _busy = true; _error = null; });
            try {
              await AppScope.read(context).api.salon({'do': 'setup', 'username': _handle.text.trim().toLowerCase(), 'display': _display.text.trim(), 'adult': true, 'rules': true});
              widget.onDone();
            } catch (e) {
              setState(() { _error = e.toString(); _busy = false; });
            }
          },
          child: const Text('Join'),
        ),
      ]);
}

/* ---------------------------------------------------------------- collections */

class _Collections extends StatefulWidget {
  final Map me;
  final VoidCallback onChanged;
  const _Collections({required this.me, required this.onChanged});
  @override
  State<_Collections> createState() => _CollectionsState();
}

class _CollectionsState extends State<_Collections> {
  String _q = '';
  late Future<Json> _list = _load();
  Future<Json> _load() async => Map<String, dynamic>.from(await AppScope.read(context).api.salon({'do': 'browse', 'q': _q, 'page': 0}));

  Future<void> _set(Json change) async {
    final app = AppScope.read(context);
    try {
      await app.api.salon({'do': 'settings', ...change});
      widget.onChanged();
    } catch (e) {
      app.say(e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.me;
    return RefreshIndicator(
      color: C.blush,
      onRefresh: () async => setState(() => _list = _load()),
      child: ListView(padding: const EdgeInsets.only(bottom: 32), children: [
        ExpansionTile(
          tilePadding: const EdgeInsets.symmetric(horizontal: 20),
          title: Text('You are @${me['username']}', style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: Text(me['sharing'] == true ? 'Your collection is shared' : 'Your collection is private', style: TextStyle(color: me['sharing'] == true ? C.blush : C.soft)),
          children: [
            SwitchListTile(value: me['sharing'] == true, onChanged: (v) => _set({'sharing': v}), title: const Text('Share my collection'), subtitle: const Text('People signed in to Flacon can see the bottles you own')),
            SwitchListTile(value: me['showWishlist'] == true, onChanged: me['sharing'] == true ? (v) => _set({'showWishlist': v}) : null, title: const Text('Show my Coveted list')),
            SwitchListTile(value: me['showRatings'] == true, onChanged: me['sharing'] == true ? (v) => _set({'showRatings': v}) : null, title: const Text('Show my ratings')),
            ListTile(title: const Text('See mine as others do'), trailing: const Icon(Icons.chevron_right), onTap: () => _open(me['username'] as String)),
          ],
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
          child: TextField(
            textInputAction: TextInputAction.search,
            onSubmitted: (v) => setState(() { _q = v.trim(); _list = _load(); }),
            decoration: const InputDecoration(hintText: 'Find a person or a fragrance', prefixIcon: Icon(Icons.search)),
          ),
        ),
        FutureBuilder<Json>(
          future: _list,
          builder: (context, snap) {
            if (snap.hasError) return _Retry(message: snap.error.toString(), onRetry: () => setState(() => _list = _load()));
            if (!snap.hasData) return const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator(color: C.blush)));
            final members = (snap.data!['members'] as List).cast<Map>();
            if (members.isEmpty) return Padding(padding: const EdgeInsets.all(20), child: Text(_q.isEmpty ? 'No one is sharing yet. Be the first.' : 'No one matches “$_q”.', style: const TextStyle(color: C.soft)));
            return Column(children: [
              for (final m in members)
                InkWell(
                  onTap: () => _open(m['username'] as String),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(20, 10, 20, 14),
                    child: Row(children: [
                      SizedBox(
                        width: 96, height: 72,
                        child: Row(children: [
                          for (final c in (m['covers'] as List).take(3))
                            Expanded(child: Padding(padding: const EdgeInsets.only(right: 2), child: Bottle(Scent({'id': '', ...Map<String, dynamic>.from(c)}), small: true))),
                        ]),
                      ),
                      const SizedBox(width: 14),
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${m['display']}', style: display(20)),
                        Text('@${m['username']} · ${m['count']} ${m['count'] == 1 ? 'bottle' : 'bottles'}', style: const TextStyle(color: C.soft, fontSize: 13)),
                      ])),
                      const Icon(Icons.chevron_right, color: C.soft),
                    ]),
                  ),
                ),
            ]);
          },
        ),
      ]),
    );
  }

  void _open(String username) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => _Collection(username: username)));
}

class _Collection extends StatefulWidget {
  final String username;
  const _Collection({required this.username});
  @override
  State<_Collection> createState() => _CollectionState();
}

class _CollectionState extends State<_Collection> {
  late Future<Json> _view = _load();
  Future<Json> _load() async => Map<String, dynamic>.from(await AppScope.read(context).api.salon({'do': 'view', 'username': widget.username}));

  @override
  Widget build(BuildContext context) => Scaffold(
        body: FutureBuilder<Json>(
          future: _view,
          builder: (context, snap) {
            if (snap.hasError) return Scaffold(appBar: AppBar(), body: _Retry(message: snap.error.toString(), onRetry: () => setState(() => _view = _load())));
            if (!snap.hasData) return const Center(child: CircularProgressIndicator(color: C.blush));
            final v = snap.data!, items = (v['items'] as List).map((i) => Map<String, dynamic>.from(i)).toList();
            final own = items.where((i) => i['shelf'] == 'cabinet').toList(), want = items.where((i) => i['shelf'] == 'coveted').toList();
            Widget grid(List<Json> list) => cardGrid([
                  for (final i in list)
                    ScentCard(
                      scent: Scent(i),
                      why: [if ((i['rating'] ?? 0) > 0) '${i['rating']} of 5', '♥ ${i['likes']}', '${i['comments']} ${i['comments'] == 1 ? 'comment' : 'comments'}'].join('  ·  '),
                      onTap: () => _thread(Scent(i)),
                    ),
                ]);
            return CustomScrollView(slivers: [
              SliverAppBar(pinned: true, title: Text('${v['display']}', style: display(26)), actions: [
                if (v['mine'] != true)
                  PopupMenuButton<String>(onSelected: (a) => _act(a), itemBuilder: (_) => const [PopupMenuItem(value: 'block', child: Text('Block')), PopupMenuItem(value: 'report', child: Text('Report'))]),
              ]),
              SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 8), child: Text('@${v['username']}${v['mine'] == true && v['sharing'] != true ? ' · Only you can see this' : ''}', style: const TextStyle(color: C.soft)))),
              if (own.isNotEmpty) ...[const SliverToBoxAdapter(child: Eyebrow('Owns')), grid(own)],
              if (want.isNotEmpty) ...[const SliverToBoxAdapter(child: Eyebrow('Wants')), grid(want)],
              if (items.isEmpty) const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(20), child: Text('Nothing shared yet.', style: TextStyle(color: C.soft)))),
              const SliverToBoxAdapter(child: SizedBox(height: 32)),
            ]);
          },
        ),
      );

  Future<void> _act(String a) async {
    final app = AppScope.read(context);
    try {
      if (a == 'block') {
        await app.api.salon({'do': 'block', 'username': widget.username, 'on': true});
        app.say('Blocked. You will not see each other in Collections or Events.');
        if (mounted) Navigator.pop(context);
      } else {
        final why = await _ask(context, 'Report @${widget.username}', 'What is wrong?');
        if (why == null) return;
        await app.api.salon({'do': 'report', 'username': widget.username, 'reason': why});
        app.say('Reported. Thank you.');
      }
    } catch (e) {
      app.say(e.toString());
    }
  }

  void _thread(Scent s) => showModalBottomSheet(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => _Thread(username: widget.username, scent: s)).then((_) => setState(() => _view = _load()));
}

Future<String?> _ask(BuildContext context, String title, String label) {
  final t = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (c) => AlertDialog(
      backgroundColor: C.night,
      title: Text(title, style: display(24)),
      content: TextField(controller: t, maxLength: 1000, minLines: 2, maxLines: 5, autofocus: true, decoration: InputDecoration(labelText: label)),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c), child: const Text('Cancel', style: TextStyle(color: C.soft))),
        TextButton(onPressed: () => Navigator.pop(c, t.text.trim().isEmpty ? null : t.text.trim()), child: const Text('Send')),
      ],
    ),
  );
}

/// Likes and comments on one shared bottle.
class _Thread extends StatefulWidget {
  final String username;
  final Scent scent;
  const _Thread({required this.username, required this.scent});
  @override
  State<_Thread> createState() => _ThreadState();
}

class _ThreadState extends State<_Thread> {
  late Future<Json> _t = _call({'do': 'thread'});
  final _text = TextEditingController();

  Future<Json> _call(Json a) async => Map<String, dynamic>.from(await AppScope.read(context).api.salon({...a, 'username': widget.username, 'itemId': widget.scent.id}));

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.85),
          child: FutureBuilder<Json>(
            future: _t,
            builder: (context, snap) {
              final t = snap.data;
              return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                ListTile(
                  leading: SizedBox(width: 44, height: 55, child: Bottle(widget.scent, small: true)),
                  title: Text(widget.scent.name, style: display(22)),
                  subtitle: Text(widget.scent.house, style: const TextStyle(color: C.soft)),
                  trailing: IconButton(tooltip: 'See this fragrance', icon: const Icon(Icons.open_in_full), onPressed: () => openScent(context, Scent({...widget.scent.raw}..removeWhere((k, _) => const ['shelf', 'rating', 'likes', 'comments', 'liked', 'moods'].contains(k))))),
                ),
                if (t == null)
                  snap.hasError ? Padding(padding: const EdgeInsets.all(20), child: Text(snap.error.toString(), style: const TextStyle(color: C.bad))) : const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator(color: C.blush)))
                else ...[
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: TextButton.icon(
                      onPressed: () => setState(() => _t = _call({'do': 'like', 'on': t['liked'] != true})),
                      icon: Icon(t['liked'] == true ? Icons.favorite : Icons.favorite_border, color: C.blush),
                      label: Text('${t['likes']} ${t['likes'] == 1 ? 'like' : 'likes'}', style: const TextStyle(color: C.text)),
                    ),
                  ),
                  const Divider(),
                  Flexible(
                    child: ListView(shrinkWrap: true, padding: const EdgeInsets.symmetric(horizontal: 20), children: [
                      if ((t['comments'] as List).isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Text('No comments yet.', style: TextStyle(color: C.soft))),
                      for (final c in (t['comments'] as List).cast<Map>())
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Row(children: [
                              Expanded(child: Text('${c['display']}  @${c['username']}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14))),
                              Text(DateFormat('d MMM').format(DateTime.fromMillisecondsSinceEpoch(c['at'] as int)), style: const TextStyle(color: C.soft, fontSize: 12)),
                            ]),
                            const SizedBox(height: 3),
                            Text('${c['body']}'),
                            Row(children: [
                              if (c['canRemove'] == true) TextButton(onPressed: () async { await AppScope.read(context).api.salon({'do': 'uncomment', 'id': c['id']}); setState(() => _t = _call({'do': 'thread'})); }, child: const Text('Remove', style: TextStyle(fontSize: 13))),
                              if (c['mine'] != true) TextButton(onPressed: () async {
                                final app = AppScope.read(context);
                                final why = await _ask(context, 'Report this comment', 'What is wrong?');
                                if (why == null) return;
                                try { await app.api.salon({'do': 'report', 'commentId': c['id'], 'reason': why}); app.say('Reported. Thank you.'); } catch (e) { app.say(e.toString()); }
                              }, child: const Text('Report', style: TextStyle(fontSize: 13, color: C.soft))),
                            ]),
                          ]),
                        ),
                    ]),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 8, 12, 16),
                    child: Row(children: [
                      Expanded(child: TextField(controller: _text, maxLength: 2000, minLines: 1, maxLines: 4, textCapitalization: TextCapitalization.sentences, decoration: const InputDecoration(hintText: 'Add a comment', counterText: ''))),
                      IconButton(
                        tooltip: 'Send',
                        icon: const Icon(Icons.send, color: C.blush),
                        onPressed: () {
                          final body = _text.text.trim();
                          if (body.isEmpty) return;
                          _text.clear();
                          setState(() => _t = _call({'do': 'comment', 'body': body}));
                        },
                      ),
                    ]),
                  ),
                ],
              ]);
            },
          ),
        ),
      );
}

/* ---------------------------------------------------------------- events */

class _Events extends StatefulWidget {
  final bool adult;
  final VoidCallback onChanged;
  const _Events({required this.adult, required this.onChanged});
  @override
  State<_Events> createState() => _EventsState();
}

class _EventsState extends State<_Events> {
  String _mode = 'upcoming';
  late Future<Json> _list = _load();
  Future<Json> _load() async => Map<String, dynamic>.from(await AppScope.read(context).api.salon({'do': 'sessions', 'mode': _mode, 'q': '', 'page': 0}));

  @override
  Widget build(BuildContext context) {
    if (!widget.adult) {
      return ListView(padding: const EdgeInsets.all(20), children: [
        Text('Events are for adults', style: display(26)),
        const SizedBox(height: 8),
        const Text('Sniff sessions meet in public places. Confirm you are 18 or older to see them.', style: TextStyle(color: C.soft)),
        const SizedBox(height: 16),
        FilledButton(onPressed: () async { await AppScope.read(context).api.salon({'do': 'adult', 'adult': true}); widget.onChanged(); }, child: const Text('I am 18 or older')),
      ]);
    }
    return RefreshIndicator(
      color: C.blush,
      onRefresh: () async => setState(() => _list = _load()),
      child: ListView(padding: const EdgeInsets.only(bottom: 32), children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 4),
          child: Wrap(spacing: 8, children: [
            for (final (k, label) in const [('upcoming', 'Upcoming'), ('mine', 'Going or hosting')])
              ChoiceChip(label: Text(label), selected: _mode == k, labelStyle: TextStyle(color: _mode == k ? C.ink : C.text), onSelected: (_) => setState(() { _mode = k; _list = _load(); })),
          ]),
        ),
        FutureBuilder<Json>(
          future: _list,
          builder: (context, snap) {
            if (snap.hasError) return _Retry(message: snap.error.toString(), onRetry: () => setState(() => _list = _load()));
            if (!snap.hasData) return const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator(color: C.blush)));
            final list = (snap.data!['list'] as List).map((s) => Map<String, dynamic>.from(s)).toList();
            if (list.isEmpty) return Padding(padding: const EdgeInsets.all(20), child: Text(_mode == 'mine' ? 'You are not going to anything yet.' : 'No sessions coming up.', style: const TextStyle(color: C.soft)));
            return Column(children: [for (final s in list) _SessionTile(s: s, onChanged: () => setState(() => _list = _load()))]);
          },
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: OutlinedButton.icon(onPressed: () => launchUrl(Uri.parse('$apiBase/events'), mode: LaunchMode.externalApplication), icon: const Icon(Icons.open_in_new), label: const Text('Host a session on the website')),
        ),
      ]),
    );
  }
}

class _SessionTile extends StatelessWidget {
  final Json s;
  final VoidCallback onChanged;
  const _SessionTile({required this.s, required this.onChanged});
  @override
  Widget build(BuildContext context) {
    final start = DateTime.fromMillisecondsSinceEpoch(s['starts'] as int);
    return InkWell(
      onTap: () => showModalBottomSheet(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => _Session(id: s['id'] as String)).then((_) => onChanged()),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(
            width: 58, padding: const EdgeInsets.symmetric(vertical: 8), color: C.stone,
            child: Column(children: [
              Text('${start.day}', style: display(26, color: C.ink)),
              Text(DateFormat('MMM').format(start), style: const TextStyle(color: C.ink, fontSize: 12)),
            ]),
          ),
          const SizedBox(width: 16),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${s['title']}', style: display(20, height: 1.15)),
            const SizedBox(height: 3),
            Text('${DateFormat('EEE, h:mm a').format(start)} · ${s['area']}', style: const TextStyle(color: C.soft, fontSize: 13)),
            const SizedBox(height: 3),
            Text(s['cancelled'] == true ? 'Cancelled' : s['going'] == true ? 'You are going' : s['mine'] == true ? 'You are hosting' : s['full'] == true ? 'Full' : '${s['count']} going', style: TextStyle(color: s['cancelled'] == true ? C.bad : C.blush, fontSize: 13, fontWeight: FontWeight.w600)),
          ])),
        ]),
      ),
    );
  }
}

class _Session extends StatefulWidget {
  final String id;
  const _Session({required this.id});
  @override
  State<_Session> createState() => _SessionState();
}

class _SessionState extends State<_Session> {
  late Future<Json> _s = _load();
  Future<Json> _load() async => Map<String, dynamic>.from(await AppScope.read(context).api.salon({'do': 'session', 'id': widget.id}));

  Future<void> _rsvp(bool on) async {
    final app = AppScope.read(context);
    try {
      await app.api.salon({'do': 'rsvp', 'id': widget.id, 'on': on});
      setState(() => _s = _load());
    } catch (e) {
      app.say(e.toString());
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
        future: _s,
        builder: (context, snap) {
          if (snap.hasError) return Padding(padding: const EdgeInsets.all(24), child: Text(snap.error.toString(), style: const TextStyle(color: C.bad)));
          if (!snap.hasData) return const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator(color: C.blush)));
          final s = snap.data!, start = DateTime.fromMillisecondsSinceEpoch(s['starts'] as int), end = DateTime.fromMillisecondsSinceEpoch(s['ends'] as int);
          final host = s['host'] as Map;
          return SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (s['cancelled'] == true) const Padding(padding: EdgeInsets.only(bottom: 8), child: Tag('Cancelled', color: C.bad)),
              Text('${s['title']}', style: display(30, height: 1.1)),
              const SizedBox(height: 12),
              _row(Icons.event, '${DateFormat('EEEE d MMMM').format(start)}\n${DateFormat('h:mm a').format(start)} to ${DateFormat('h:mm a').format(end)} (${s['zone']})'),
              _row(Icons.place_outlined, '${s['place']}\n${s['area']}'),
              _row(Icons.person_outline, 'Hosted by ${host['display']} @${host['username']}'),
              _row(Icons.groups_outlined, '${s['count']} going${s['capacity'] != null ? ' of ${s['capacity']}' : ''}'),
              const SizedBox(height: 8),
              Text('${s['details']}'),
              if ((s['names'] as List).isNotEmpty) ...[
                const Eyebrow('Who is coming', padding: EdgeInsets.only(top: 20, bottom: 8)),
                Text((s['names'] as List).map((n) => '${n['display']} @${n['username']}').join('\n')),
              ],
              const SizedBox(height: 20),
              if (s['mine'] != true && s['cancelled'] != true)
                s['going'] == true
                    ? OutlinedButton(onPressed: () => _rsvp(false), child: const Text('I can’t go after all'))
                    : FilledButton(onPressed: s['full'] == true ? null : () => _rsvp(true), child: Text(s['full'] == true ? 'Full' : 'I’m going')),
              TextButton.icon(
                onPressed: () => launchUrl(Uri.parse('https://www.openstreetmap.org/search?query=${Uri.encodeQueryComponent('${s['place']}, ${s['area']}')}'), mode: LaunchMode.externalApplication),
                icon: const Icon(Icons.map_outlined),
                label: const Text('Open the map'),
              ),
            ]),
          );
        },
      );

  Widget _row(IconData icon, String text) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(icon, color: C.blush, size: 20), const SizedBox(width: 12), Expanded(child: Text(text))]),
      );
}
