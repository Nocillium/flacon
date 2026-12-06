import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'core/logic.dart';
import 'core/reminder.dart';
import 'core/store.dart';
import 'ui/calendar.dart';
import 'ui/community.dart';
import 'ui/day_sheet.dart';
import 'ui/discover.dart';
import 'ui/onboarding.dart';
import 'ui/shelf.dart';
import 'ui/theme.dart';
import 'ui/today.dart';
import 'ui/widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(statusBarColor: Colors.transparent, statusBarIconBrightness: Brightness.light, systemNavigationBarColor: C.deep));
  final store = Flacon();
  await Future.wait([store.start(), Reminder.init()]);
  store.onWornChanged = () => Reminder.reschedule(store);
  unawaited(Reminder.reschedule(store));
  runApp(FlaconApp(store: store));
}

final messenger = GlobalKey<ScaffoldMessengerState>();
final navigator = GlobalKey<NavigatorState>();

class FlaconApp extends StatelessWidget {
  final Flacon store;
  const FlaconApp({super.key, required this.store});
  @override
  Widget build(BuildContext context) => AppScope(
        store: store,
        child: MaterialApp(
          title: 'Flacon',
          debugShowCheckedModeBanner: false,
          theme: flaconTheme(),
          scaffoldMessengerKey: messenger,
          navigatorKey: navigator,
          home: const Gate(),
        ),
      );
}

/// Newcomers answer two questions first; everyone else lands on Today.
class Gate extends StatelessWidget {
  const Gate({super.key});
  @override
  Widget build(BuildContext context) => AppScope.of(context).setUp ? const Shell() : const Onboarding();
}

class Shell extends StatefulWidget {
  const Shell({super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with WidgetsBindingObserver {
  int _tab = 0;
  final _search = FocusNode();
  StreamSubscription<Note>? _notes;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final app = AppScope.read(context);
    _notes = app.notes.stream.listen((n) {
      messenger.currentState
        ?..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(
          content: Text(n.text),
          duration: const Duration(seconds: 6),
          persist: false, // Undo is a convenience, not a question: let it go after a few seconds
          action: n.undo == null ? null : SnackBarAction(label: 'Undo', onPressed: n.undo!),
        ));
    });
    Reminder.taps.addListener(_tapped);
    WidgetsBinding.instance.addPostFrameCallback((_) => _tapped());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    Reminder.taps.removeListener(_tapped);
    _notes?.cancel();
    _search.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) {
      final app = AppScope.read(context);
      app.refresh();
      Reminder.reschedule(app);
      setState(() {}); // the hour may have changed what to wear
    }
  }

  /// A reminder was tapped: write the day down, or open it to choose.
  void _tapped() {
    final t = Reminder.taps.value;
    if (t == null || !mounted) return;
    Reminder.taps.value = null;
    final app = AppScope.read(context);
    navigator.currentState?.popUntil((r) => r.isFirst);
    setState(() => _tab = 0);
    final s = t.wearRef == null ? null : app.find(t.wearRef!);
    if (s != null && t.day == dayKey(DateTime.now())) {
      app.wearToday(s);
    } else {
      final ctx = navigator.currentContext;
      if (ctx != null) openDay(ctx, t.day, suggest: t.suggest);
    }
  }

  void _discover() {
    setState(() => _tab = 3);
    WidgetsBinding.instance.addPostFrameCallback((_) => _search.requestFocus());
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      TodayScreen(onDiscover: _discover),
      ShelfScreen(onDiscover: _discover),
      const CalendarScreen(),
      DiscoverScreen(focus: _search),
      const CommunityScreen(),
    ];
    return Scaffold(
      body: IndexedStack(index: _tab, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) {
          HapticFeedback.selectionClick();
          setState(() => _tab = i);
        },
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        destinations: const [
          NavigationDestination(icon: Icon(Icons.wb_twilight_outlined), selectedIcon: Icon(Icons.wb_twilight), label: 'Today'),
          NavigationDestination(icon: Icon(Icons.inventory_2_outlined), selectedIcon: Icon(Icons.inventory_2), label: 'Shelf'),
          NavigationDestination(icon: Icon(Icons.calendar_month_outlined), selectedIcon: Icon(Icons.calendar_month), label: 'Calendar'),
          NavigationDestination(icon: Icon(Icons.explore_outlined), selectedIcon: Icon(Icons.explore), label: 'Discover'),
          NavigationDestination(icon: Icon(Icons.groups_outlined), selectedIcon: Icon(Icons.groups), label: 'Community'),
        ],
      ),
    );
  }
}
