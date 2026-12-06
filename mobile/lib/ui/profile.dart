import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api.dart';
import '../core/logic.dart';
import '../core/reminder.dart';
import '../core/store.dart';
import 'community.dart';
import 'theme.dart';
import 'widgets.dart';

Future<void> openProfile(BuildContext context) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ProfileScreen()));

const audiences = [('f', 'Female', 'Feminine and unisex scents'), ('m', 'Male', 'Masculine and unisex scents'), ('u', 'Open to everything', 'No filter at all')];
const lovesList = [
  ('citrus', 'Bergamot, grapefruit'), ('aquatic', 'Sea salt, rain'), ('aromatic', 'Lavender, sage'), ('floral', 'Rose, peony'),
  ('white', 'Jasmine, tuberose'), ('fruity', 'Pear, cherry'), ('gourmand', 'Vanilla, coffee'), ('spice', 'Cinnamon, saffron'),
  ('amber', 'Resin, incense'), ('wood', 'Cedar, sandalwood'), ('smoke', 'Leather, oud'), ('musk', 'Skin, clean linen'),
];

String clock(BuildContext context, int minutes) => MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay(hour: minutes ~/ 60, minute: minutes % 60));

/// Taste, account and the reminder: everything that is about you rather than your bottles.
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final p = app.cabinet.profile;
    return Scaffold(
      appBar: AppBar(title: Text('You', style: display(30))),
      body: ListView(padding: const EdgeInsets.only(bottom: 40), children: [
        const Eyebrow('Account', padding: EdgeInsets.fromLTRB(20, 8, 20, 6)),
        if (app.user != null) ...[
          ListTile(
            leading: const Icon(Icons.account_circle_outlined),
            title: Text(app.user!.name),
            subtitle: Text(app.user!.email, style: const TextStyle(color: C.soft)),
          ),
          ListTile(
            leading: Icon(switch (app.sync) { SyncState.saving => Icons.sync, SyncState.offline => Icons.cloud_off, _ => Icons.cloud_done_outlined }),
            title: Text(switch (app.sync) { SyncState.saving => 'Saving…', SyncState.offline => 'Not saved yet. Will try again.', SyncState.saved => 'Saved to your account', SyncState.idle => 'Saved to your account' }),
            subtitle: const Text('Same list and calendar as on the website', style: TextStyle(color: C.soft)),
            onTap: app.push,
          ),
          ListTile(
            leading: const Icon(Icons.logout),
            title: const Text('Sign out'),
            onTap: () async {
              if (!await app.signOut()) {
                if (!context.mounted) return;
                final go = await showDialog<bool>(
                  context: context,
                  builder: (c) => AlertDialog(
                    backgroundColor: C.night,
                    title: const Text('Some changes are not saved yet'),
                    content: const Text('You seem to be offline. Signing out now loses the changes made since the last save.'),
                    actions: [
                      TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Stay signed in')),
                      TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Sign out anyway', style: TextStyle(color: C.bad))),
                    ],
                  ),
                );
                if (go == true) await app.signOut(evenIfUnsaved: true);
              }
              if (context.mounted) Navigator.of(context).popUntil((r) => r.isFirst);
            },
          ),
          ListTile(
            leading: const Icon(Icons.delete_outline),
            title: const Text('Delete account'),
            subtitle: const Text('On the website, under Profile', style: TextStyle(color: C.soft)),
            onTap: () => launchUrl(Uri.parse('$apiBase/profile'), mode: LaunchMode.externalApplication),
          ),
        ] else
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Your list is saved on this phone only. Sign in to keep it safe, see it on the website, and use Community.', style: TextStyle(color: C.soft)),
              const SizedBox(height: 12),
              FilledButton.icon(onPressed: () => signInWithFeedback(context), icon: const Icon(Icons.login), label: const Text('Sign in with Google')),
            ]),
          ),
        const Eyebrow('Daily reminder'),
        SwitchListTile(
          value: app.reminderOn,
          title: const Text('Remind me to write it down'),
          subtitle: Text(app.reminderOn ? 'Every day at ${clock(context, app.reminderMinutes)}, unless you already have' : 'A nudge with a suggestion, once a day', style: const TextStyle(color: C.soft)),
          onChanged: (on) async {
            if (on && !await Reminder.askPermission()) {
              app.say('Notifications are off for Flacon. Turn them on in your phone’s settings.');
              return;
            }
            await app.setReminder(on, app.reminderMinutes);
          },
        ),
        ListTile(
          enabled: app.reminderOn,
          leading: const Icon(Icons.schedule),
          title: const Text('Time'),
          trailing: Text(clock(context, app.reminderMinutes), style: const TextStyle(color: C.blush, fontWeight: FontWeight.w600, fontSize: 16)),
          onTap: () async {
            final t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: app.reminderMinutes ~/ 60, minute: app.reminderMinutes % 60), helpText: 'Remind me at');
            if (t != null) await app.setReminder(true, t.hour * 60 + t.minute);
          },
        ),
        const Eyebrow('Your taste'),
        if (p != null) _Taste(key: ValueKey(p.updatedAt), audience: p.audience, loves: p.loves),
        const Eyebrow('About'),
        ListTile(leading: const Icon(Icons.privacy_tip_outlined), title: const Text('Privacy'), onTap: () => launchUrl(Uri.parse('$apiBase/privacy'), mode: LaunchMode.externalApplication)),
        ListTile(leading: const Icon(Icons.gavel_outlined), title: const Text('House rules'), onTap: () => launchUrl(Uri.parse('$apiBase/rules'), mode: LaunchMode.externalApplication)),
        const Padding(
          padding: EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: Text(
            'Search, notes, suggestions and most photos come live from Scento. Other photos come from Open Beauty Facts and Wikimedia Commons contributors. “Dupe of” is the general opinion of fragrance wearers: it means the two are said to smell alike, not that they are the same or made by the same house. Flacon is not affiliated with any perfume house.',
            style: TextStyle(color: C.soft, fontSize: 13),
          ),
        ),
      ]),
    );
  }
}

class _Taste extends StatefulWidget {
  final String audience;
  final List<String> loves;
  const _Taste({super.key, required this.audience, required this.loves});
  @override
  State<_Taste> createState() => _TasteState();
}

class _TasteState extends State<_Taste> {
  late String _audience = widget.audience;
  late final Set<String> _loves = {...widget.loves};

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TasteFields(audience: _audience, loves: _loves, onAudience: (a) => setState(() => _audience = a), onLove: (k) => setState(() => _loves.contains(k) ? _loves.remove(k) : _loves.add(k))),
          const SizedBox(height: 16),
          OutlinedButton(
            onPressed: () {
              final app = AppScope.read(context);
              app.saveProfile(_audience, _loves.toList());
              app.say('Taste saved. Your suggestions are updated.');
            },
            child: const Text('Save taste'),
          ),
        ]),
      );
}

/// The two questions: who are we choosing for, and what do you love to smell.
class TasteFields extends StatelessWidget {
  final String? audience;
  final Set<String> loves;
  final ValueChanged<String> onAudience, onLove;
  final bool askAudience, askLoves; // onboarding asks one question per screen
  const TasteFields({super.key, required this.audience, required this.loves, required this.onAudience, required this.onLove, this.askAudience = true, this.askLoves = true});

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (askAudience) ...[
        Text('Who are we choosing for?', style: display(22)),
        const SizedBox(height: 10),
        for (final (k, label, sub) in audiences)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Semantics(
              inMutuallyExclusiveGroup: true,
              selected: audience == k,
              child: InkWell(
                onTap: () => onAudience(k),
                borderRadius: BorderRadius.circular(4),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  decoration: BoxDecoration(color: audience == k ? C.glass : C.deep, border: Border.all(color: audience == k ? C.blush : C.edge), borderRadius: BorderRadius.circular(4)),
                  child: Row(children: [
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(label, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 16)),
                      Text(sub, style: const TextStyle(color: C.soft, fontSize: 13)),
                    ])),
                    Icon(audience == k ? Icons.radio_button_checked : Icons.radio_button_off, color: audience == k ? C.blush : C.edge),
                  ]),
                ),
              ),
            ),
          ),
        ],
        if (askAudience && askLoves) const SizedBox(height: 18),
        if (askLoves) ...[
        Text('What do you love to smell?', style: display(22)),
        const Padding(padding: EdgeInsets.only(top: 4, bottom: 12), child: Text('Pick as many as you like, or skip this.', style: TextStyle(color: C.soft))),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          childAspectRatio: 2.6 / MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 1.6),
          children: [
            for (final (k, eg) in lovesList)
              Semantics(
                checked: loves.contains(k),
                child: InkWell(
                  onTap: () => onLove(k),
                  borderRadius: BorderRadius.circular(4),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: loves.contains(k) ? C.glass : C.deep,
                      border: Border(left: BorderSide(color: hex(accord(k).color), width: 4), top: BorderSide(color: loves.contains(k) ? C.blush : C.edge), right: BorderSide(color: loves.contains(k) ? C.blush : C.edge), bottom: BorderSide(color: loves.contains(k) ? C.blush : C.edge)),
                    ),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                      Row(children: [
                        Expanded(child: Text(accord(k).label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600))),
                        if (loves.contains(k)) const Icon(Icons.check, size: 16, color: C.blush),
                      ]),
                      Text(eg, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.soft, fontSize: 12)),
                    ]),
                  ),
                ),
              ),
          ],
        ),
        ],
      ]);
}
