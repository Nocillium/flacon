import 'dart:convert';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:material_ui/material_ui.dart';

import '../core/logic.dart';
import '../core/models.dart';
import '../core/store.dart';
import 'theme.dart';

/// Gives every screen the app's state, and rebuilds them when it changes.
class AppScope extends InheritedNotifier<Flacon> {
  const AppScope({super.key, required Flacon store, required super.child}) : super(notifier: store);
  static Flacon of(BuildContext c) => c.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;
  static Flacon read(BuildContext c) => c.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}

Color hex(String h) => Color(int.parse('FF${h.substring(1)}', radix: 16));

/// A styled scene fills its frame; a bottle cut-out or a personal photo sits whole on stone. With neither, the name
/// is set as a label over the scent's own colours.
class Bottle extends StatelessWidget {
  final Scent? scent;
  final bool pending, small;
  final BorderRadius radius;
  const Bottle(this.scent, {super.key, this.pending = false, this.small = false, this.radius = BorderRadius.zero});

  @override
  Widget build(BuildContext context) {
    final s = scent;
    Widget child;
    if (pending || s == null) {
      child = const ColoredBox(color: C.glass);
    } else {
      final p = s.photo;
      if (p != null && p.isUpload) {
        child = ColoredBox(color: C.stone, child: Image.memory(base64Decode(p.src.split(',').last), fit: BoxFit.contain, gaplessPlayback: true, errorBuilder: (_, _, _) => _label(s)));
      } else if (p != null) {
        final scene = p.src.endsWith('/campaign');
        child = ColoredBox(
          color: scene ? C.glass : C.stone,
          child: CachedNetworkImage(
            imageUrl: p.src,
            fit: scene ? BoxFit.cover : BoxFit.contain,
            fadeInDuration: const Duration(milliseconds: 220),
            memCacheWidth: small ? 240 : 900,
            placeholder: (_, _) => const ColoredBox(color: C.glass),
            errorWidget: (_, _, _) => _label(s),
          ),
        );
      } else {
        child = _label(s);
      }
    }
    return ClipRRect(borderRadius: radius, child: SizedBox.expand(child: child));
  }

  Widget _label(Scent s) {
    final top = topAccords(accordsOf(s.notes), 2);
    final c1 = top.isNotEmpty ? hex(accord(top[0].key).color) : const Color(0xFF5C7A72);
    final c2 = top.length > 1 ? hex(accord(top[1].key).color) : const Color(0xFF27433D);
    return DecoratedBox(
      decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [c1, c2])),
      child: small
          ? const SizedBox.expand()
          : Center(
              child: Container(
                margin: const EdgeInsets.all(18),
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                color: C.stone.withValues(alpha: 0.92),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text(s.name, textAlign: TextAlign.center, maxLines: 3, overflow: TextOverflow.ellipsis, style: display(20, color: C.ink)),
                  if (s.house.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(s.house.toUpperCase(), textAlign: TextAlign.center, style: const TextStyle(color: C.ink, fontSize: 10, letterSpacing: 1.4))),
                ]),
              ),
            ),
    );
  }
}

/// Set under the house wherever a scent is named. Nothing at all when it is not a dupe.
class DupeLine extends StatelessWidget {
  final Scent scent;
  final double size;
  const DupeLine(this.scent, {super.key, this.size = 13});
  @override
  Widget build(BuildContext context) {
    final of = dupeOf(scent);
    if (of == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 2),
      child: Text.rich(TextSpan(text: 'Dupe of ', children: [TextSpan(text: of, style: const TextStyle(color: C.text, fontWeight: FontWeight.w600))]),
          maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: C.blush, fontSize: size)),
    );
  }
}

/// A bottle in a grid: the photograph leads, the label follows.
class ScentCard extends StatelessWidget {
  final Scent? scent;
  final String? why, title, subtitle;
  final VoidCallback? onTap;
  final Widget? footer;
  final bool pending, today;
  const ScentCard({super.key, this.scent, this.why, this.onTap, this.footer, this.pending = false, this.title, this.subtitle, this.today = false});

  @override
  Widget build(BuildContext context) {
    final s = scent;
    return Semantics(
      button: onTap != null,
      label: [s?.name ?? title, s?.house ?? subtitle, if (today) 'worn today'].whereType<String>().join(', '),
      excludeSemantics: footer == null,
      child: InkWell(
        onTap: onTap,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          AspectRatio(
            aspectRatio: 4 / 5,
            child: Stack(fit: StackFit.expand, children: [
              Bottle(s, pending: pending, radius: BorderRadius.circular(2)),
              if (today) const Positioned(left: 8, top: 8, child: Tag('Today')),
            ]),
          ),
          const SizedBox(height: 10),
          Text(s?.name ?? title ?? '', maxLines: 2, overflow: TextOverflow.ellipsis, style: display(19, height: 1.1)),
          const SizedBox(height: 2),
          Text(s?.house ?? subtitle ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.soft, fontSize: 13)),
          if (s != null) DupeLine(s, size: 12),
          if (why != null && why!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(why!, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.soft, fontSize: 12))),
          ?footer,
        ]),
      ),
    );
  }
}

class Tag extends StatelessWidget {
  final String text;
  final Color color, on;
  const Tag(this.text, {super.key, this.color = C.blush, this.on = C.ink});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(2)),
        child: Text(text.toUpperCase(), style: TextStyle(color: on, fontSize: 10.5, fontWeight: FontWeight.w700, letterSpacing: 1.1)),
      );
}

/// A small heading over a group, as on a label.
class Eyebrow extends StatelessWidget {
  final String text;
  final EdgeInsets padding;
  const Eyebrow(this.text, {super.key, this.padding = const EdgeInsets.fromLTRB(20, 28, 20, 10)});
  @override
  Widget build(BuildContext context) => Padding(
        padding: padding,
        child: Semantics(header: true, child: Text(text.toUpperCase(), style: const TextStyle(color: C.soft, fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 1.6))),
      );
}

/// Loads a library record for a suggestion or search hit, and shows its card meanwhile.
class RecordCard extends StatelessWidget {
  final Pick pick;
  final void Function(Scent) onOpen;
  final Widget Function(Scent?)? footer;
  const RecordCard({super.key, required this.pick, required this.onOpen, this.footer});
  @override
  Widget build(BuildContext context) {
    final api = AppScope.read(context).api;
    return FutureBuilder<Scent>(
      future: api.record(pick.ref),
      builder: (context, snap) {
        final s = snap.data;
        return ScentCard(
          scent: s,
          title: pick.name,
          subtitle: pick.house,
          pending: snap.connectionState != ConnectionState.done,
          why: pick.why,
          onTap: s == null ? null : () => onOpen(s),
          footer: footer?.call(s),
        );
      },
    );
  }
}

/// Two columns with the app's spacing. Each card is as tall as its 4:5 photograph plus room for the label,
/// grown with the person's text size, so long names never spill.
Widget cardGrid(List<Widget> children, {double footer = 0}) => SliverLayoutBuilder(builder: (context, c) {
      final w = (c.crossAxisExtent - 40 - 14) / 2, scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 2.0);
      return SliverPadding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
        sliver: SliverGrid(
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: 26, crossAxisSpacing: 14, mainAxisExtent: w * 1.25 + 10 + 108 * scale + footer),
          delegate: SliverChildListDelegate(children),
        ),
      );
    });

String monthDay(DateTime d) => '${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1]} ${d.day}';
