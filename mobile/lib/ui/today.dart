import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../core/logic.dart';
import '../core/models.dart';
import '../core/reminder.dart';
import 'day_sheet.dart';
import 'detail.dart';
import 'profile.dart';
import 'theme.dart';
import 'widgets.dart';

/// The app opens on an answer: what to wear right now, and one tap to write it down.
class TodayScreen extends StatelessWidget {
  final VoidCallback onDiscover;
  const TodayScreen({super.key, required this.onDiscover});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final now = DateTime.now(), today = dayKey(now);
    final held = app.wornOn(today);
    final pick = wearNow(app.items, now);
    final heldScent = held == null ? null : app.find(held.ref);
    final hero = heldScent ?? pick?.item;
    final run = streak(app.cabinet.worn, now);
    final hello = switch (periodOf(now)) { Period.morning => 'Good morning', Period.afternoon => 'Good afternoon', Period.evening => 'Good evening', Period.night => 'Good night' };

    return Scaffold(
      appBar: AppBar(
        title: Text(DateFormat('EEEE d MMMM').format(now), style: const TextStyle(color: C.soft, fontSize: 15, fontWeight: FontWeight.w500)),
        actions: [
          IconButton(tooltip: 'You and your settings', onPressed: () => openProfile(context), icon: const Icon(Icons.account_circle_outlined)),
          const SizedBox(width: 8),
        ],
      ),
      body: ListView(padding: const EdgeInsets.only(bottom: 32), children: [
        Padding(padding: const EdgeInsets.fromLTRB(20, 4, 20, 18), child: Semantics(header: true, child: Text(hello, style: display(40)))),
        if (hero == null)
          _Empty(onDiscover: onDiscover, hasBottles: app.items.any((i) => i.shelf == 'cabinet'), period: periodOf(now))
        else
          _Hero(scent: hero, worn: heldScent != null, suggested: heldScent == null ? pick?.mood : null, note: held?.note, when: periodWords[periodOf(now)]!),
        if (held != null && heldScent == null) // worn, but the bottle has since left the cabinet
          Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 12), child: Text('Today: ${held.name}', style: display(24))),
        if (!app.reminderOn && !app.askedReminder && app.cabinet.worn.isNotEmpty) const _ReminderAsk(),
        _Week(run: run),
      ]),
    );
  }
}

class _Hero extends StatelessWidget {
  final Scent scent;
  final bool worn;
  final String? suggested, note; // suggested: the mood it was picked for
  final String when;
  const _Hero({required this.scent, required this.worn, required this.suggested, required this.note, required this.when});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.read(context);
    final m = suggested ?? (moodsOf(scent).isEmpty ? null : moodsOf(scent).first);
    final tiers = [('top', 'Opening'), ('heart', 'Heart'), ('base', 'Drydown')].where((t) => scent.notes.tier(t.$1).isNotEmpty);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Semantics(
          button: true,
          label: 'See ${scent.name}',
          child: GestureDetector(
            onTap: () => openScent(context, scent),
            child: AspectRatio(
              aspectRatio: 1, // leaves the two buttons above the fold on a phone
              child: Stack(fit: StackFit.expand, children: [
                Hero(tag: 'today-${scent.id}', child: Bottle(scent, radius: BorderRadius.circular(4))),
                Positioned(left: 12, top: 12, child: Tag(worn ? 'Wearing today' : 'Wear $when')),
              ]),
            ),
          ),
        ),
        const SizedBox(height: 18),
        Text(scent.name, style: display(34)),
        const SizedBox(height: 4),
        Text(scent.house, style: const TextStyle(color: C.soft, fontSize: 16)),
        DupeLine(scent, size: 14),
        if (worn && note != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text('“$note”', style: const TextStyle(fontStyle: FontStyle.italic))),
        if (!worn && m != null)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Text.rich(TextSpan(children: [TextSpan(text: '${mood(m).label}. ', style: const TextStyle(fontWeight: FontWeight.w600)), TextSpan(text: mood(m).line, style: const TextStyle(color: C.soft))])),
          ),
        if (!worn && tiers.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(tiers.map((t) => scent.notes.tier(t.$1).take(3).join(', ')).join('  ·  '), style: const TextStyle(color: C.soft, fontSize: 13)),
          ),
        const SizedBox(height: 20),
        if (worn)
          OutlinedButton.icon(onPressed: () => openDay(context, dayKey(DateTime.now())), icon: const Icon(Icons.edit_outlined), label: const Text('Change or add a note'))
        else
          Row(children: [
            Expanded(
              flex: 3,
              child: FilledButton.icon(
                onPressed: () { HapticFeedback.mediumImpact(); app.wearToday(scent); },
                icon: const Icon(Icons.check),
                label: const Text('Wearing it'),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(flex: 2, child: OutlinedButton(onPressed: () => openDay(context, dayKey(DateTime.now())), child: const Text('Another'))),
          ]),
      ]),
    );
  }
}

class _Empty extends StatelessWidget {
  final VoidCallback onDiscover;
  final bool hasBottles;
  final Period period;
  const _Empty({required this.onDiscover, required this.hasBottles, required this.period});
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.symmetric(horizontal: 20),
        padding: const EdgeInsets.all(22),
        color: C.glass,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(hasBottles ? 'Nothing in your Cabinet is made for ${periodWords[period]}.' : 'Start with the bottle you reach for most.', style: display(24, height: 1.15)),
          const SizedBox(height: 10),
          Text(hasBottles ? 'You can still write down what you wear, or find something that suits the hour.' : 'Add the fragrances you own. Flacon files them by when to wear them and suggests one every day.', style: const TextStyle(color: C.soft)),
          const SizedBox(height: 18),
          Wrap(spacing: 10, runSpacing: 10, children: [
            FilledButton(onPressed: onDiscover, child: Text(hasBottles ? 'Find something' : 'Find a fragrance')),
            if (hasBottles) OutlinedButton(onPressed: () => openDay(context, dayKey(DateTime.now())), child: const Text('Write down today')),
          ]),
        ]),
      );
}

/// The last seven days at a glance; a gap is one tap from being filled.
class _Week extends StatelessWidget {
  final int run;
  const _Week({required this.run});
  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final now = DateTime.now();
    final days = [for (var i = 6; i >= 0; i--) DateTime(now.year, now.month, now.day - i)];
    final worn = wornDays(app.cabinet.worn);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 32, 20, 12),
        child: Row(children: [
          const Expanded(child: Text('THIS WEEK', style: TextStyle(color: C.soft, fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 1.6))),
          if (run > 1) Row(children: [const Icon(Icons.local_fire_department, color: C.blush, size: 18), const SizedBox(width: 4), Text('$run days in a row', style: const TextStyle(color: C.blush, fontWeight: FontWeight.w600, fontSize: 13))]),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20),
        child: Row(children: [ // seven days always fit, today last
          for (final (i, d) in days.indexed) ...[
            if (i > 0) const SizedBox(width: 6),
            Expanded(child: _DayCell(d: d, w: worn[dayKey(d)], isToday: i == days.length - 1)),
          ],
        ]),
      ),
    ]);
  }
}

class _DayCell extends StatelessWidget {
  final DateTime d;
  final Worn? w;
  final bool isToday;
  const _DayCell({required this.d, required this.w, required this.isToday});
  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final w = this.w;
    final s = w == null ? null : app.find(w.ref) ?? Scent({'id': w.ref, 'name': w.name, 'house': w.house});
    return Semantics(
      button: true,
      label: '${DateFormat('EEEE d MMMM').format(d)}${w != null ? ', ${w.name}' : ', nothing written down'}',
      excludeSemantics: true,
      child: InkWell(
        onTap: () => openDay(context, dayKey(d)),
        child: Column(children: [
          Text(isToday ? 'Today' : DateFormat('EEE').format(d), maxLines: 1, style: TextStyle(fontSize: 12, color: isToday ? C.blush : C.soft, fontWeight: isToday ? FontWeight.w700 : FontWeight.w500)),
          const SizedBox(height: 6),
          AspectRatio(
            aspectRatio: 0.72,
            child: Container(
              decoration: BoxDecoration(border: Border.all(color: isToday ? C.blush : C.edge, width: isToday ? 1.5 : 1), borderRadius: BorderRadius.circular(4)),
              clipBehavior: Clip.antiAlias,
              child: s != null ? Bottle(s, small: true) : const Center(child: Icon(Icons.add, color: C.edge, size: 20)),
            ),
          ),
          const SizedBox(height: 4),
          Text('${d.day}', style: const TextStyle(fontSize: 12, color: C.soft)),
        ]),
      ),
    );
  }
}

/// Asked once, after the first day is written down: the moment the reminder makes sense.
class _ReminderAsk extends StatelessWidget {
  const _ReminderAsk();
  @override
  Widget build(BuildContext context) {
    final app = AppScope.read(context);
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 28, 20, 0),
      padding: const EdgeInsets.fromLTRB(18, 16, 8, 8),
      decoration: BoxDecoration(color: C.glass, borderRadius: BorderRadius.circular(4)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Row(children: [Icon(Icons.notifications_none, color: C.blush), SizedBox(width: 10), Expanded(child: Text('A nudge each morning?', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16)))]),
        const Padding(padding: EdgeInsets.only(top: 6, right: 10), child: Text('Flacon can remind you to write down your fragrance of the day, with a suggestion. It stays quiet on days you already have.', style: TextStyle(color: C.soft))),
        Row(mainAxisAlignment: MainAxisAlignment.end, children: [
          TextButton(onPressed: () => app.markAskedReminder().then((_) => app.touch()), child: const Text('Not now', style: TextStyle(color: C.soft))),
          TextButton(
            onPressed: () async {
              final at = clock(context, app.reminderMinutes);
              await app.markAskedReminder();
              if (await Reminder.askPermission()) {
                await app.setReminder(true, app.reminderMinutes);
                app.say('Reminder set for $at each day. Change the time under You.');
              } else {
                app.touch();
                app.say('Notifications are off for Flacon. You can turn them on in your phone’s settings.');
              }
            },
            child: const Text('Remind me'),
          ),
        ]),
      ]),
    );
  }
}
