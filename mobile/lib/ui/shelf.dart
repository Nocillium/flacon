import 'package:material_ui/material_ui.dart';

import '../core/logic.dart';
import 'detail.dart';
import 'theme.dart';
import 'widgets.dart';

/// What you own and what you want, filed by when to wear it.
class ShelfScreen extends StatefulWidget {
  final VoidCallback onDiscover;
  const ShelfScreen({super.key, required this.onDiscover});
  @override
  State<ShelfScreen> createState() => _ShelfScreenState();
}

class _ShelfScreenState extends State<ShelfScreen> {
  String _shelf = 'cabinet', _sort = 'new', _q = '';
  String? _mood;
  bool _searching = false;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final mine = app.items.where((i) => i.shelf == _shelf).toList();
    final counts = {for (final m in moodKeys) m: mine.where((i) => moodsOf(i).contains(m)).length};
    final active = _mood != null && (counts[_mood] ?? 0) > 0 ? _mood : null; // a mood can empty out under you
    final words = normalize(_q);
    final shown = mine.where((i) => (active == null || moodsOf(i).contains(active)) && normalize('${i.name} ${i.house} ${dupeOf(i) ?? ''}').contains(words)).toList();
    if (_sort == 'name') shown.sort((a, b) => a.name.compareTo(b.name));
    if (_sort == 'rating') shown.sort((a, b) => b.rating.compareTo(a.rating));
    final today = app.wornOn(dayKey(DateTime.now()))?.ref;
    final own = _shelf == 'cabinet';

    return Scaffold(
      body: CustomScrollView(slivers: [
        SliverAppBar(
          pinned: true,
          title: _searching
              ? TextField(
                  autofocus: true,
                  onChanged: (v) => setState(() => _q = v),
                  style: const TextStyle(fontSize: 17),
                  decoration: const InputDecoration(hintText: 'Filter by name, house or dupe', filled: false, border: InputBorder.none, enabledBorder: InputBorder.none, focusedBorder: InputBorder.none),
                )
              : Text(own ? 'Cabinet' : 'Coveted', style: display(30)),
          actions: [
            IconButton(
              tooltip: _searching ? 'Stop filtering' : 'Filter this shelf',
              onPressed: () => setState(() { _searching = !_searching; if (!_searching) _q = ''; }),
              icon: Icon(_searching ? Icons.close : Icons.search),
            ),
            PopupMenuButton<String>(
              tooltip: 'Sort',
              icon: const Icon(Icons.sort),
              initialValue: _sort,
              onSelected: (v) => setState(() => _sort = v),
              itemBuilder: (_) => [
                const PopupMenuItem(value: 'new', child: Text('Newest first')),
                const PopupMenuItem(value: 'name', child: Text('A to Z')),
                if (own) const PopupMenuItem(value: 'rating', child: Text('Top rated')),
              ],
            ),
            const SizedBox(width: 8),
          ],
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
            child: SegmentedButton<String>(
              showSelectedIcon: false,
              segments: [
                ButtonSegment(value: 'cabinet', label: Text('Own  ${app.items.where((i) => i.shelf == 'cabinet').length}')),
                ButtonSegment(value: 'coveted', label: Text('Want  ${app.items.where((i) => i.shelf == 'coveted').length}')),
              ],
              selected: {_shelf},
              onSelectionChanged: (s) => setState(() { _shelf = s.first; _mood = null; }),
            ),
          ),
        ),
        if (mine.isNotEmpty)
          SliverToBoxAdapter(
            child: SizedBox(
              height: 52,
              child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 6), children: [
                Padding(padding: const EdgeInsets.only(right: 8), child: ChoiceChip(label: Text('All ${mine.length}'), selected: active == null, onSelected: (_) => setState(() => _mood = null), labelStyle: TextStyle(color: active == null ? C.ink : C.text))),
                for (final m in moodKeys.where((m) => counts[m]! > 0))
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text('${mood(m).label} ${counts[m]}'),
                      tooltip: mood(m).gloss,
                      selected: active == m,
                      labelStyle: TextStyle(color: active == m ? C.ink : C.text),
                      onSelected: (_) => setState(() => _mood = active == m ? null : m),
                    ),
                  ),
              ]),
            ),
          ),
        if (active != null) SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.fromLTRB(20, 6, 20, 6), child: Text(mood(active).line, style: const TextStyle(color: C.soft, fontStyle: FontStyle.italic)))),
        if (mine.isEmpty)
          SliverFillRemaining(
            hasScrollBody: false,
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(own ? Icons.inventory_2_outlined : Icons.favorite_border, size: 44, color: C.edge),
                const SizedBox(height: 16),
                Text(own ? 'Start with the bottle you reach for most.' : 'Save a scent you would like to try.', textAlign: TextAlign.center, style: display(24, height: 1.2)),
                const SizedBox(height: 20),
                FilledButton(onPressed: widget.onDiscover, child: const Text('Find a fragrance')),
              ]),
            ),
          )
        else if (shown.isEmpty)
          SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.all(20), child: Text('No match for “$_q” here.', style: const TextStyle(color: C.soft))))
        else
          cardGrid([
            for (final i in shown)
              ScentCard(
                scent: i,
                today: i.id == today,
                why: moodsOf(i).take(3).map((m) => mood(m).label).join(', '),
                onTap: () => openScent(context, i),
                footer: own ? null : Padding(padding: const EdgeInsets.only(top: 8), child: SizedBox(height: 40, child: OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 12)), onPressed: () => app.add(i, 'cabinet'), child: const Text('It’s mine now', style: TextStyle(fontSize: 14))))),
              ),
          ], footer: own ? 0 : 48),
        const SliverToBoxAdapter(child: SizedBox(height: 24)),
      ]),
    );
  }
}

