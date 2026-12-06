import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/logic.dart';
import '../core/models.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> openScent(BuildContext context, Scent s) =>
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => DetailScreen(scent: s)));

/// One fragrance, whole: photograph first, then what it is, when to wear it and what it is made of.
class DetailScreen extends StatelessWidget {
  final Scent scent;
  const DetailScreen({super.key, required this.scent});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final item = app.find(scent.id);
    final f = item ?? scent;
    final moods = moodsOf(f), auto = moodsOf(f.copyWith({'moods': null}));
    final c = classify(f.notes, f.concentration);
    final dupes = knownDupes(f.name, f.house);
    final today = app.wornOn(dayKey(DateTime.now()));
    final h = MediaQuery.sizeOf(context).height;
    const tiers = [('top', 'Opening'), ('heart', 'Heart'), ('base', 'Drydown')];
    final shown = tiers.where((t) => f.notes.tier(t.$1).isNotEmpty).toList();

    return Scaffold(
      body: CustomScrollView(slivers: [
        SliverAppBar(
          expandedHeight: h * 0.56,
          pinned: true,
          backgroundColor: C.night,
          leading: Padding(padding: const EdgeInsets.all(6), child: IconButton.filledTonal(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.arrow_back), tooltip: 'Back', style: IconButton.styleFrom(backgroundColor: C.night.withValues(alpha: 0.7)))),
          flexibleSpace: FlexibleSpaceBar(background: Bottle(f)),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 48),
          sliver: SliverList.list(children: [
            if (item?.shelf != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Tag(item!.shelf == 'cabinet' ? 'In your Cabinet' : 'Coveted', color: C.glass, on: C.soft)),
            Semantics(header: true, child: Text(f.name, style: display(36))),
            const SizedBox(height: 6),
            Text(f.house, style: const TextStyle(color: C.soft, fontSize: 16)),
            DupeLine(f, size: 15),
            if (item != null) _DupeEditor(item: item),
            const SizedBox(height: 8),
            Text([f.concentration, f.year?.toString(), c.seasons.length == 4 ? 'Any season' : c.seasons.join(', ')].where((x) => x != null && x.isNotEmpty).join('  ·  '), style: const TextStyle(color: C.soft)),
            const SizedBox(height: 22),
            if (item?.shelf == 'cabinet')
              today?.ref == f.id
                  ? _Note(icon: Icons.check_circle, text: 'Your fragrance of the day.')
                  : FilledButton.icon(onPressed: () { HapticFeedback.lightImpact(); app.wearToday(item!); }, icon: const Icon(Icons.today), label: const Text('Wearing it today')),
            if (item?.shelf != 'cabinet') Row(children: [
              Expanded(child: FilledButton(onPressed: () => app.add(f, 'cabinet'), child: Text(item != null ? 'It’s mine now' : 'I own it'))),
              if (item == null) ...[const SizedBox(width: 12), Expanded(child: OutlinedButton(onPressed: () => app.add(f, 'coveted'), child: const Text('I want it')))],
            ]),
            const Eyebrow('Filed under', padding: EdgeInsets.only(top: 30, bottom: 12)),
            if (item != null) ...[
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final m in moodKeys)
                  FilterChip(
                    label: Text(mood(m).label),
                    tooltip: mood(m).gloss,
                    selected: moods.contains(m),
                    labelStyle: TextStyle(color: moods.contains(m) ? C.ink : C.text),
                    onSelected: (_) => app.patch(f.id, {'moods': moods.contains(m) ? moods.where((x) => x != m).toList() : [...moods, m]}),
                  ),
              ]),
              if (item.moods != null && auto.isNotEmpty) TextButton(onPressed: () => app.patch(f.id, {'moods': null}), child: const Text('Restore automatic filing')),
            ] else
              Text(moods.isEmpty ? 'Not filed yet: no notes.' : moods.map((m) => '${mood(m).label} (${mood(m).gloss.toLowerCase()})').join(', ')),
            if (moods.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(mood(moods.first).line, style: const TextStyle(color: C.soft, fontStyle: FontStyle.italic))),
            const Eyebrow('Notes', padding: EdgeInsets.only(top: 30, bottom: 12)),
            if (shown.isEmpty) const Text('No notes known for this one yet.', style: TextStyle(color: C.soft)),
            for (final (k, label) in shown)
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  SizedBox(width: 86, child: Text(label, style: const TextStyle(color: C.soft, fontSize: 14))),
                  Expanded(child: Text(f.notes.tier(k).join(', '))),
                ]),
              ),
            if (c.accords.isNotEmpty) ...[
              const Eyebrow('Character', padding: EdgeInsets.only(top: 18, bottom: 12)),
              _Accords(c.accords),
            ],
            if (dupes.isNotEmpty) ...[
              const Eyebrow('Known dupes', padding: EdgeInsets.only(top: 30, bottom: 10)),
              Text(dupes.join(', ')),
            ],
            if (item?.shelf == 'cabinet') ...[
              const Eyebrow('Your rating', padding: EdgeInsets.only(top: 30, bottom: 4)),
              Row(children: [
                for (var n = 1; n <= 5; n++)
                  IconButton(
                    tooltip: '$n of 5',
                    isSelected: item!.rating >= n,
                    onPressed: () => app.patch(f.id, {'rating': item.rating == n ? 0 : n}),
                    icon: const Icon(Icons.water_drop_outlined, color: C.blush),
                    selectedIcon: const Icon(Icons.water_drop, color: C.blush),
                  ),
              ]),
            ],
            if (item != null) ...[
              const SizedBox(height: 28),
              const Divider(),
              TextButton.icon(
                style: TextButton.styleFrom(foregroundColor: C.bad, alignment: Alignment.centerLeft),
                onPressed: () { app.remove(f.id); Navigator.pop(context); },
                icon: const Icon(Icons.delete_outline),
                label: Text('Remove from ${item.shelf == 'cabinet' ? 'Cabinet' : 'Coveted'}'),
              ),
            ],
            if (f.photo?.credit != null)
              _Link('Photo: ${f.photo!.credit}', f.photo!.href),
            if (f.source != null) _Link('Notes from ${f.source!['label']}', f.source!['url'] as String?),
          ]),
        ),
      ]),
    );
  }
}

class _Note extends StatelessWidget {
  final IconData icon;
  final String text;
  const _Note({required this.icon, required this.text});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        color: C.glass,
        child: Row(children: [Icon(icon, color: C.blush), const SizedBox(width: 12), Expanded(child: Text(text, style: const TextStyle(fontWeight: FontWeight.w600)))]),
      );
}

class _Link extends StatelessWidget {
  final String text;
  final String? href;
  const _Link(this.text, this.href);
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 10),
        child: InkWell(
          onTap: href == null ? null : () => launchUrl(Uri.parse(href!), mode: LaunchMode.externalApplication),
          child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Text(text, style: TextStyle(color: C.soft, fontSize: 13, decoration: href == null ? null : TextDecoration.underline))),
        ),
      );
}

/// What it is made of, strongest first, drawn to scale.
class _Accords extends StatelessWidget {
  final Vec v;
  const _Accords(this.v);
  @override
  Widget build(BuildContext context) {
    final top = topAccords(v, 5);
    return Column(children: [
      for (final t in top)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(children: [
            SizedBox(width: 120, child: Text(accord(t.key).label, style: const TextStyle(fontSize: 14))),
            Expanded(
              child: LayoutBuilder(builder: (_, c) => Align(
                    alignment: Alignment.centerLeft,
                    child: Container(height: 8, width: c.maxWidth * t.share / top.first.share, decoration: BoxDecoration(color: hex(accord(t.key).color), borderRadius: BorderRadius.circular(4))),
                  )),
            ),
          ]),
        ),
    ]);
  }
}

/// "Dupe of": change it, say it is not one, or add one that is missing. The wording stays private.
class _DupeEditor extends StatefulWidget {
  final Scent item;
  const _DupeEditor({required this.item});
  @override
  State<_DupeEditor> createState() => _DupeEditorState();
}

class _DupeEditorState extends State<_DupeEditor> {
  TextEditingController? _text;

  @override
  void dispose() {
    _text?.dispose();
    super.dispose();
  }

  void _save(String? v) {
    AppScope.read(context).patch(widget.item.id, {'dupeOf': v});
    setState(() => _text = null);
  }

  @override
  Widget build(BuildContext context) {
    final i = widget.item, said = dupeOf(i), known = knownOriginal(i.name, i.house);
    if (_text == null) {
      return Align(
        alignment: Alignment.centerLeft,
        child: TextButton(
          style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 40), textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
          onPressed: () => setState(() => _text = TextEditingController(text: said ?? '')),
          child: Text(said != null ? 'Change this' : 'Is it a dupe? Say of what'),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(top: 12, bottom: 8),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        TextField(controller: _text, autofocus: true, maxLength: 120, decoration: const InputDecoration(labelText: 'Dupe of', hintText: 'For example: Creed Aventus'), onSubmitted: (v) { if (v.trim().isNotEmpty) _save(v.trim()); }),
        Wrap(spacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
          FilledButton(onPressed: () { final v = _text!.text.trim(); if (v.isNotEmpty) _save(v); }, child: const Text('Save')),
          if (said != null) TextButton(onPressed: () => _save(''), child: const Text('Not a dupe')),
          if (known != null && known != said) TextButton(onPressed: () => _save(null), child: Text('Use $known')),
          TextButton(onPressed: () => setState(() => _text = null), child: const Text('Cancel', style: TextStyle(color: C.soft))),
        ]),
        const Text('Only you see what you write here.', style: TextStyle(color: C.soft, fontSize: 12)),
      ]),
    );
  }
}
