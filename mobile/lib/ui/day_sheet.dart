import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../core/logic.dart';
import '../core/models.dart';
import 'theme.dart';
import 'widgets.dart';

/// "What did you wear?" for one day, as a sheet that rises from the bottom: thumb-reachable, quick to dismiss.
Future<void> openDay(BuildContext context, String day, {String? suggest}) => showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => DaySheet(day: day, suggest: suggest),
    );

class DaySheet extends StatefulWidget {
  final String day;
  final String? suggest;
  const DaySheet({super.key, required this.day, this.suggest});
  @override
  State<DaySheet> createState() => _DaySheetState();
}

class _DaySheetState extends State<DaySheet> {
  String? _pick;
  final _note = TextEditingController(), _q = TextEditingController();
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    final held = AppScope.read(context).wornOn(widget.day);
    _pick = held?.ref ?? widget.suggest;
    _note.text = held?.note ?? '';
  }

  @override
  void dispose() {
    _note.dispose();
    _q.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final held = app.wornOn(widget.day);
    final last = lastWorn(app.cabinet.worn);
    final mine = app.items.where((i) => i.shelf == 'cabinet').toList();
    final words = normalize(_q.text);
    final shown = mine.where((i) => normalize('${i.name} ${i.house}').contains(words)).toList()
      ..sort((a, b) {
        int first(Scent s) => s.id == held?.ref || s.id == widget.suggest ? 1 : 0;
        final f = first(b) - first(a);
        if (f != 0) return f;
        final l = (last[b.id] ?? '').compareTo(last[a.id] ?? '');
        return l != 0 ? l : a.name.compareTo(b.name);
      });
    // Worn then, gone from the cabinet since: still shown, so the day reads true.
    final gone = held != null && !mine.any((i) => i.id == held.ref) ? Scent({'id': held.ref, 'name': held.name, 'house': held.house, 'notes': const Notes().toJson()}) : null;
    final chosen = _pick == null ? null : (mine.where((i) => i.id == _pick).firstOrNull ?? (gone?.id == _pick ? gone : null));
    final date = fromKey(widget.day), isToday = widget.day == dayKey(DateTime.now());

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.88),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 4),
            child: Text(isToday ? 'Today' : DateFormat('EEEE').format(date), style: const TextStyle(color: C.blush, fontSize: 14, fontWeight: FontWeight.w600)),
          ),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: Text(DateFormat('d MMMM').format(date), style: display(32))),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 6, 20, 12),
            child: Text(isToday ? 'What are you wearing?' : 'What did you wear?', style: const TextStyle(color: C.soft)),
          ),
          if (mine.isEmpty && gone == null)
            const Padding(padding: EdgeInsets.fromLTRB(20, 8, 20, 32), child: Text('Your Cabinet is empty. Add the bottles you own from Discover, and they will appear here.'))
          else ...[
            if (mine.length > 6)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
                child: TextField(controller: _q, onChanged: (_) => setState(() {}), decoration: const InputDecoration(hintText: 'Find a bottle', prefixIcon: Icon(Icons.search))),
              ),
            Flexible(
              child: ListView(shrinkWrap: true, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
                if (gone != null) _option(gone, 'No longer in your Cabinet'),
                for (final i in shown)
                  _option(i, [
                    if (i.id == widget.suggest && held == null) 'Suggested',
                    last[i.id] != null ? 'Last worn ${monthDay(fromKey(last[i.id]!))}' : 'Not worn yet',
                  ].join(' · ')),
                if (shown.isEmpty) Padding(padding: const EdgeInsets.all(12), child: Text('No bottle called “${_q.text}”.', style: const TextStyle(color: C.soft))),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
              child: TextField(controller: _note, maxLength: 200, textCapitalization: TextCapitalization.sentences, decoration: const InputDecoration(labelText: 'Note (optional)', hintText: 'Where you went, compliments, the weather')),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
              child: Row(children: [
                if (held != null)
                  TextButton(
                    style: TextButton.styleFrom(foregroundColor: C.bad),
                    onPressed: () { app.wear(widget.day, null); Navigator.pop(context); },
                    child: const Text('Clear day'),
                  ),
                const Spacer(),
                FilledButton(
                  onPressed: chosen == null ? null : () {
                    HapticFeedback.lightImpact();
                    app.wear(widget.day, chosen, note: _note.text);
                    Navigator.pop(context);
                  },
                  child: const Text('Save'),
                ),
              ]),
            ),
          ],
        ]),
      ),
    );
  }

  Widget _option(Scent s, String sub) {
    final on = _pick == s.id;
    return Semantics(
      selected: on,
      inMutuallyExclusiveGroup: true,
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        shape: RoundedRectangleBorder(side: BorderSide(color: on ? C.blush : Colors.transparent), borderRadius: BorderRadius.circular(4)),
        tileColor: on ? C.glass : null,
        onTap: () => setState(() => _pick = s.id),
        leading: SizedBox(width: 44, height: 55, child: Bottle(s, small: true, radius: BorderRadius.circular(2))),
        title: Text(s.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text('${s.house} · $sub', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.soft, fontSize: 13)),
        trailing: on ? const Icon(Icons.check_circle, color: C.blush) : const Icon(Icons.circle_outlined, color: C.edge),
      ),
    );
  }
}
