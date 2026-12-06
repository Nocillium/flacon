import 'package:material_ui/material_ui.dart';

import 'community.dart';
import 'profile.dart';
import 'theme.dart';
import 'widgets.dart';

/// First open: what Flacon is, then two questions. Signing in is offered, never required.
class Onboarding extends StatefulWidget {
  const Onboarding({super.key});
  @override
  State<Onboarding> createState() => _OnboardingState();
}

class _OnboardingState extends State<Onboarding> {
  final _pages = PageController();
  int _page = 0;
  String? _audience;
  final _loves = <String>{};

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _next() => _pages.nextPage(duration: const Duration(milliseconds: 380), curve: Curves.easeOutCubic);

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Scaffold(
      body: SafeArea(
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
            child: Row(children: [
              Text('Flacon', style: display(26, style: FontStyle.italic)),
              const Spacer(),
              for (var i = 0; i < 3; i++)
                AnimatedContainer(duration: const Duration(milliseconds: 250), margin: const EdgeInsets.only(left: 6), width: i == _page ? 22 : 8, height: 4, color: i == _page ? C.blush : C.edge),
            ]),
          ),
          Expanded(
            child: PageView(
              controller: _pages,
              physics: const NeverScrollableScrollPhysics(),
              onPageChanged: (p) => setState(() => _page = p),
              children: [
                _Welcome(onNext: _next),
                _Step(
                  action: FilledButton(onPressed: _audience == null ? null : _next, child: const Text('Next')),
                  child: TasteFields(audience: _audience, loves: const {}, askLoves: false, onAudience: (a) => setState(() => _audience = a), onLove: (_) {}),
                ),
                _Step(
                  action: FilledButton(onPressed: () => app.saveProfile(_audience ?? 'u', _loves.toList()), child: Text(_loves.isEmpty ? 'Skip and open my cabinet' : 'Open my cabinet')),
                  child: TasteFields(audience: _audience, loves: _loves, askAudience: false, onAudience: (a) => setState(() => _audience = a), onLove: (k) => setState(() => _loves.contains(k) ? _loves.remove(k) : _loves.add(k))),
                ),
              ],
            ),
          ),
        ]),
      ),
    );
  }
}

class _Welcome extends StatelessWidget {
  final VoidCallback onNext;
  const _Welcome({required this.onNext});
  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return LayoutBuilder(
      builder: (context, c) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: c.maxHeight - 24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(height: c.maxHeight * 0.12),
              Text('Every bottle you own, and the one to wear tonight.', style: display(44, height: 1.02)),
              const SizedBox(height: 18),
              const Text('Flacon files your fragrances by when to wear them, suggests one every day, and keeps a calendar of what you wore.', style: TextStyle(color: C.soft, fontSize: 17)),
              const SizedBox(height: 28),
              for (final (icon, text) in const [
                (Icons.wb_twilight, 'A pick for the hour, from your own shelf'),
                (Icons.calendar_month, 'Your fragrance of the day, written down in a tap'),
                (Icons.notifications_none, 'A gentle daily reminder, if you want one'),
                (Icons.explore_outlined, 'Suggestions and dupes, found live'),
              ])
                Padding(padding: const EdgeInsets.only(bottom: 14), child: Row(children: [Icon(icon, color: C.blush), const SizedBox(width: 14), Expanded(child: Text(text, style: const TextStyle(fontSize: 16)))])),
            ]),
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const SizedBox(height: 24),
              FilledButton(onPressed: onNext, child: const Text('Set up my cabinet')),
              const SizedBox(height: 10),
              if (app.user == null) OutlinedButton.icon(onPressed: () => signInWithFeedback(context), icon: const Icon(Icons.login), label: const Text('I already have an account')),
            ]),
          ]),
        ),
      ),
    );
  }
}

/// One question per screen: less to read, bigger targets.
class _Step extends StatelessWidget {
  final Widget child, action;
  const _Step({required this.child, required this.action});
  @override
  Widget build(BuildContext context) => Column(children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 28, 20, 16),
            child: child,
          ),
        ),
        Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 20), child: SizedBox(width: double.infinity, child: action)),
      ]);
}
