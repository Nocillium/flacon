import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';

import '../core/logic.dart';
import '../core/models.dart';
import 'detail.dart';
import 'theme.dart';
import 'widgets.dart';

/// Search the live library, or let Flacon suggest: one place for finding something new.
class DiscoverScreen extends StatefulWidget {
  final FocusNode focus;
  const DiscoverScreen({super.key, required this.focus});
  @override
  State<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends State<DiscoverScreen> {
  final _q = TextEditingController();
  Timer? _debounce;
  String _term = '';
  List<Pick> _hits = [];
  List<Scent>? _wider;
  String? _next, _error;
  bool _loading = false;
  int _asked = 0;

  Future<Suggestions>? _suggestions;
  String? _ask;

  @override
  void dispose() {
    _q.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  void _changed(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () => _search(v.trim()));
    setState(() {});
  }

  Future<void> _search(String term, {bool more = false}) async {
    if (term.length < 2) {
      setState(() { _term = ''; _hits = []; _wider = null; _error = null; });
      return;
    }
    final mine = ++_asked;
    setState(() { _term = term; _loading = true; _error = null; if (!more) { _hits = []; _wider = null; } });
    try {
      final r = await AppScope.read(context).api.search(term, more ? _next : null);
      if (mine != _asked) return;
      setState(() { _hits = [..._hits, ...r.hits]; _next = r.next; });
    } catch (e) {
      if (mine == _asked) setState(() => _error = e.toString());
    } finally {
      if (mine == _asked) setState(() => _loading = false);
    }
  }

  Future<void> _searchWider() async {
    setState(() { _loading = true; _error = null; });
    try {
      final w = await AppScope.read(context).api.searchWider(_term);
      setState(() => _wider = w);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _loading = false);
    }
  }

  Widget _ownWant(Scent? s) {
    final app = AppScope.of(context);
    if (s == null) return const SizedBox(height: 44);
    final held = app.find(s.id) ?? app.items.where((i) => scentKey(i.name, i.house) == scentKey(s.name, s.house)).firstOrNull;
    if (held != null) return Padding(padding: const EdgeInsets.only(top: 8), child: Text(held.shelf == 'cabinet' ? '✓ In your Cabinet' : '✓ Coveted', style: const TextStyle(color: C.blush, fontSize: 13, fontWeight: FontWeight.w600)));
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Row(children: [
        Expanded(child: SizedBox(height: 40, child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: EdgeInsets.zero), onPressed: () => app.add(s, 'cabinet'), child: Text('I own it', semanticsLabel: 'Add ${s.name} to Cabinet', style: const TextStyle(fontSize: 13.5))))),
        const SizedBox(width: 6),
        Expanded(child: SizedBox(height: 40, child: OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: EdgeInsets.zero), onPressed: () => app.add(s, 'coveted'), child: Text('Want', semanticsLabel: 'Add ${s.name} to Coveted', style: const TextStyle(fontSize: 13.5))))),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final ask = jsonEncode(askFor(app.cabinet));
    if (ask != _ask) {
      _ask = ask;
      _suggestions = app.api.suggest(askFor(app.cabinet));
    }
    final searching = _q.text.trim().length >= 2;

    return Scaffold(
      body: CustomScrollView(keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, slivers: [
        SliverAppBar(pinned: true, title: Text('Discover', style: display(30))),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: TextField(
              controller: _q,
              focusNode: widget.focus,
              onChanged: _changed,
              textInputAction: TextInputAction.search,
              onSubmitted: (v) => _search(v.trim()),
              decoration: InputDecoration(
                hintText: 'Search a name, house or note',
                prefixIcon: const Icon(Icons.search),
                suffixIcon: _q.text.isEmpty ? null : IconButton(tooltip: 'Clear', onPressed: () { _q.clear(); _changed(''); }, icon: const Icon(Icons.close)),
              ),
            ),
          ),
        ),
        if (searching) ..._results() else ..._suggested(),
        const SliverToBoxAdapter(child: SizedBox(height: 24)),
      ]),
    );
  }

  List<Widget> _results() => [
        if (_error != null) SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.all(20), child: Text(_error!, style: const TextStyle(color: C.bad)))),
        if (_hits.isNotEmpty) cardGrid([for (final h in _hits) RecordCard(pick: h, onOpen: (s) => openScent(context, s), footer: _ownWant)], footer: 48),
        if (_wider != null && _wider!.isNotEmpty) ...[
          const SliverToBoxAdapter(child: Eyebrow('From other libraries')),
          cardGrid([for (final s in _wider!) ScentCard(scent: s, onTap: () => openScent(context, s), footer: _ownWant(s))], footer: 48),
        ],
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
            child: _loading
                ? const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator(color: C.blush)))
                : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    if (_hits.isEmpty && _term.isNotEmpty && _error == null) Text('Nothing found for “$_term” in the main library.', style: const TextStyle(color: C.soft)),
                    if (_next != null) OutlinedButton(onPressed: () => _search(_term, more: true), child: const Text('Show more')),
                    if (_wider == null && _term.isNotEmpty) TextButton(onPressed: _searchWider, child: const Text('Not here? Search other libraries')),
                    if (_wider != null && _wider!.isEmpty) const Text('No other library knows it either.', style: TextStyle(color: C.soft)),
                    TextButton(onPressed: () => _byHand(_term), child: const Text('Add it by hand')),
                  ]),
          ),
        ),
      ];

  List<Widget> _suggested() => [
        SliverToBoxAdapter(
          child: FutureBuilder<Suggestions>(
            future: _suggestions,
            builder: (context, snap) => Padding(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
              child: Text(snap.hasData ? 'Chosen for you' : 'Finding scents for you…', style: display(26)),
            ),
          ),
        ),
        FutureBuilder<Suggestions>(
          future: _suggestions,
          builder: (context, snap) {
            final app = AppScope.of(context);
            if (!snap.hasData) return const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator(color: C.blush))));
            final s = unheld(snap.data!, app.items);
            if (s.down) {
              return SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('Suggestions could not be loaded. The fragrance library may be busy, or you are offline.', style: TextStyle(color: C.soft)),
                    const SizedBox(height: 12),
                    OutlinedButton(onPressed: () => setState(() => _ask = null), child: const Text('Try again')),
                  ]),
                ),
              );
            }
            final cabinet = app.items.any((i) => i.shelf == 'cabinet');
            return SliverMainAxisGroup(slivers: [
              if (s.kin.isNotEmpty) ...[
                SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(20, 4, 20, 14), child: Text(app.items.isEmpty ? 'From the scents you said you love.' : 'Close to what you own and rate highly.', style: const TextStyle(color: C.soft)))),
                cardGrid([for (final p in s.kin) RecordCard(pick: p, onOpen: (x) => openScent(context, x), footer: _ownWant)], footer: 48),
              ],
              for (final (m, picks) in s.gaps) ...[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(20, 30, 20, 4),
                    child: Text(cabinet ? 'Your cabinet has no ${mood(m).label}' : 'To begin your ${mood(m).label}', style: display(24, height: 1.15)),
                  ),
                ),
                SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 14), child: Text(mood(m).line, style: const TextStyle(color: C.soft)))),
                cardGrid([for (final p in picks) RecordCard(pick: p, onOpen: (x) => openScent(context, x), footer: _ownWant)], footer: 48),
              ],
            ]);
          },
        ),
      ];

  Future<void> _byHand(String name) => showModalBottomSheet(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => _ByHand(name: name));
}

/// For a scent no library knows: name, house and whatever notes the person can read off the box.
class _ByHand extends StatefulWidget {
  final String name;
  const _ByHand({required this.name});
  @override
  State<_ByHand> createState() => _ByHandState();
}

class _ByHandState extends State<_ByHand> {
  late final _name = TextEditingController(text: widget.name);
  final _house = TextEditingController(), _notes = TextEditingController();
  String _shelf = 'cabinet';

  @override
  void dispose() {
    _name.dispose();
    _house.dispose();
    _notes.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
        child: SingleChildScrollView(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
            Text('Add it by hand', style: display(28)),
            const SizedBox(height: 16),
            TextField(controller: _name, maxLength: 120, decoration: const InputDecoration(labelText: 'Name')),
            const SizedBox(height: 8),
            TextField(controller: _house, maxLength: 120, decoration: const InputDecoration(labelText: 'House')),
            const SizedBox(height: 8),
            TextField(controller: _notes, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'Notes, separated by commas', hintText: 'Bergamot, vetiver, amber')),
            const SizedBox(height: 16),
            SegmentedButton<String>(
              showSelectedIcon: false,
              segments: const [ButtonSegment(value: 'cabinet', label: Text('I own it')), ButtonSegment(value: 'coveted', label: Text('I want it'))],
              selected: {_shelf},
              onSelectionChanged: (s) => setState(() => _shelf = s.first),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () {
                final name = _name.text.trim();
                if (name.isEmpty) return;
                final notes = _notes.text.split(',').map((n) => n.trim()).where((n) => n.isNotEmpty).take(30).toList();
                final house = _house.text.trim();
                AppScope.read(context).add(Scent({
                  'id': 'own-${DateTime.now().millisecondsSinceEpoch.toRadixString(36)}',
                  'name': name, 'house': house, 'audience': null, 'year': null, 'concentration': null,
                  'notes': Notes(heart: notes).toJson(), 'hint': null, 'photo': null, 'source': null,
                }), _shelf);
                Navigator.pop(context);
              },
              child: const Text('Add'),
            ),
          ]),
        ),
      );
}
