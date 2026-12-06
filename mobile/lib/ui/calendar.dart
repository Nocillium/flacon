import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../core/logic.dart';
import '../core/models.dart';
import 'day_sheet.dart';
import 'theme.dart';
import 'widgets.dart';

/// Your fragrance of the day, month by month. Swipe between months; tap a day to say what you wore.
class CalendarScreen extends StatefulWidget {
  const CalendarScreen({super.key});
  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  static const _back = 120; // ten years of months to swipe back through
  final _pages = PageController(initialPage: _back);
  int _page = _back;

  DateTime _month(int page) {
    final now = DateTime.now();
    return DateTime(now.year, now.month - (_back - page));
  }

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final m = _month(_page);
    final app = AppScope.of(context);
    final top = tally(app.cabinet.worn, '${m.year}-${m.month.toString().padLeft(2, '0')}');
    final logged = top.fold(0, (n, t) => n + t.days);
    final w = MediaQuery.sizeOf(context).width;
    final cell = (w - 40 - 6 * 4) / 7;
    final rows = _weeks(m, MaterialLocalizations.of(context).firstDayOfWeekIndex).length;

    return Scaffold(
      appBar: AppBar(
        title: Text('Calendar', style: display(30)),
        actions: [
          if (_page != _back) TextButton(onPressed: () => _pages.animateToPage(_back, duration: const Duration(milliseconds: 350), curve: Curves.easeOutCubic), child: const Text('Today')),
          const SizedBox(width: 8),
        ],
      ),
      body: ListView(padding: const EdgeInsets.only(bottom: 32), children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 8, 6),
          child: Row(children: [
            Expanded(child: Semantics(header: true, liveRegion: true, child: Text(DateFormat('MMMM y').format(m), style: display(26)))),
            IconButton(tooltip: 'Previous month', onPressed: () => _pages.previousPage(duration: const Duration(milliseconds: 300), curve: Curves.easeOutCubic), icon: const Icon(Icons.chevron_left)),
            IconButton(tooltip: 'Next month', onPressed: _page >= _back ? null : () => _pages.nextPage(duration: const Duration(milliseconds: 300), curve: Curves.easeOutCubic), icon: const Icon(Icons.chevron_right)),
          ]),
        ),
        _WeekdayRow(),
        SizedBox(
          height: rows * (cell * 1.25 + 4) + 4,
          child: PageView.builder(
            controller: _pages,
            itemCount: _back + 1,
            onPageChanged: (p) => setState(() => _page = p),
            itemBuilder: (context, p) => _Month(month: _month(p), cell: cell),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 28, 20, 4),
          child: logged == 0
              ? Text(_page == _back ? 'Nothing written down this month yet. Tap today to start.' : 'Nothing written down for ${DateFormat('MMMM').format(m)}.', style: const TextStyle(color: C.soft))
              : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Most worn in ${DateFormat('MMMM').format(m)}', style: display(24)),
                  const SizedBox(height: 4),
                  Text('$logged ${logged == 1 ? 'day' : 'days'} written down, ${top.length} ${top.length == 1 ? 'fragrance' : 'different fragrances'}.', style: const TextStyle(color: C.soft)),
                  const SizedBox(height: 14),
                  for (final t in top.take(5))
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Row(children: [
                        SizedBox(width: 46, height: 57, child: Bottle(app.find(t.ref) ?? Scent({'id': t.ref, 'name': t.name, 'house': t.house}), small: true, radius: BorderRadius.circular(2))),
                        const SizedBox(width: 14),
                        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(t.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                          Text(t.house, style: const TextStyle(color: C.soft, fontSize: 13)),
                        ])),
                        const SizedBox(width: 8),
                        _Bar(days: t.days, most: top.first.days),
                      ]),
                    ),
                ]),
        ),
      ]),
    );
  }
}

class _Bar extends StatelessWidget {
  final int days, most;
  const _Bar({required this.days, required this.most});
  @override
  Widget build(BuildContext context) => SizedBox(
        width: 96,
        child: Row(mainAxisAlignment: MainAxisAlignment.end, children: [
          Flexible(child: FractionallySizedBox(widthFactor: days / most, child: Container(height: 6, decoration: BoxDecoration(color: C.blush, borderRadius: BorderRadius.circular(3))))),
          const SizedBox(width: 8),
          Text('$days', style: const TextStyle(color: C.blush, fontWeight: FontWeight.w700, fontFeatures: [FontFeature.tabularFigures()])),
        ]),
      );
}

/// Weeks of a month, null before the 1st and after the last. firstIndex: 0 = Sunday ... 6 = Saturday.
List<List<DateTime?>> _weeks(DateTime m, int firstIndex) {
  final lead = (DateTime(m.year, m.month, 1).weekday % 7 - firstIndex + 7) % 7;
  final days = DateTime(m.year, m.month + 1, 0).day;
  final cells = <DateTime?>[...List.filled(lead, null), for (var d = 1; d <= days; d++) DateTime(m.year, m.month, d)];
  while (cells.length % 7 != 0) {
    cells.add(null);
  }
  return [for (var i = 0; i < cells.length; i += 7) cells.sublist(i, i + 7)];
}

class _WeekdayRow extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final l = MaterialLocalizations.of(context), first = l.firstDayOfWeekIndex;
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 6),
      child: Row(children: [
        for (var i = 0; i < 7; i++)
          Expanded(child: Center(child: ExcludeSemantics(child: Text(l.narrowWeekdays[(first + i) % 7], style: const TextStyle(color: C.soft, fontSize: 12, fontWeight: FontWeight.w600))))),
      ]),
    );
  }
}

class _Month extends StatelessWidget {
  final DateTime month;
  final double cell;
  const _Month({required this.month, required this.cell});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final worn = wornDays(app.cabinet.worn);
    final now = dayKey(DateTime.now());
    final weeks = _weeks(month, MaterialLocalizations.of(context).firstDayOfWeekIndex);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Column(children: [
        for (final week in weeks)
          Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Row(children: [
              for (var i = 0; i < 7; i++) ...[
                if (i > 0) const SizedBox(width: 4),
                SizedBox(width: cell, height: cell * 1.25, child: week[i] == null ? null : _Day(date: week[i]!, w: worn[dayKey(week[i]!)], today: dayKey(week[i]!) == now, future: dayKey(week[i]!).compareTo(now) > 0)),
              ],
            ]),
          ),
      ]),
    );
  }
}

class _Day extends StatelessWidget {
  final DateTime date;
  final Worn? w;
  final bool today, future;
  const _Day({required this.date, required this.w, required this.today, required this.future});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.read(context);
    final s = w == null ? null : app.find(w!.ref) ?? Scent({'id': w!.ref, 'name': w!.name, 'house': w!.house});
    return Semantics(
      button: !future,
      enabled: !future,
      label: '${DateFormat('EEEE d MMMM').format(date)}${today ? ', today' : ''}${w != null ? ', ${w!.name}' : ''}',
      excludeSemantics: true,
      child: Opacity(
        opacity: future ? 0.35 : 1,
        child: InkWell(
          onTap: future ? null : () => openDay(context, dayKey(date)),
          borderRadius: BorderRadius.circular(3),
          child: Container(
            decoration: BoxDecoration(color: C.deep, borderRadius: BorderRadius.circular(3), border: today ? Border.all(color: C.blush, width: 2) : null),
            clipBehavior: Clip.antiAlias,
            child: Stack(fit: StackFit.expand, children: [
              if (s != null) Bottle(s, small: true),
              Positioned(
                left: 3, top: 3,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                  decoration: s != null ? BoxDecoration(color: today ? C.blush : C.stone, borderRadius: BorderRadius.circular(2)) : null,
                  child: Text('${date.day}', style: TextStyle(fontSize: 11.5, fontWeight: today ? FontWeight.w800 : FontWeight.w500, color: s != null ? C.ink : today ? C.blush : C.text)),
                ),
              ),
              if (w?.note != null) const Positioned(right: 3, bottom: 3, child: Icon(Icons.sticky_note_2, size: 12, color: C.blush)),
            ]),
          ),
        ),
      ),
    );
  }
}
