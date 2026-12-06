import 'dart:ui' show Color;

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import 'logic.dart';
import 'store.dart';

/// What a tapped reminder asks the app to do.
class ReminderTap {
  final String day;
  final String? wearRef; // "Wearing it" was pressed for this bottle
  final String? suggest; // the bottle the reminder suggested
  ReminderTap(this.day, this.wearRef, this.suggest);
}

/// "What are you wearing today?" once a day, at the person's time. Days already written down are skipped, so it
/// never nags about something done. A week is scheduled at a time and topped up whenever the app opens.
class Reminder {
  static final _n = FlutterLocalNotificationsPlugin();
  static final taps = ValueNotifier<ReminderTap?>(null);
  static const _days = 8;

  static Future<void> init() async {
    tzdata.initializeTimeZones();
    try {
      tz.setLocalLocation(tz.getLocation((await FlutterTimezone.getLocalTimezone()).identifier));
    } catch (_) {/* stays UTC; times may be off, never missing */}
    try {
      await _n.initialize(
        settings: const InitializationSettings(android: AndroidInitializationSettings('ic_stat_flacon')),
        onDidReceiveNotificationResponse: _tapped,
      );
      final launch = await _n.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp == true && launch!.notificationResponse != null) _tapped(launch.notificationResponse!);
    } catch (e) {
      debugPrint('[reminder] $e'); // the app must open even if reminders cannot
    }
  }

  static void _tapped(NotificationResponse r) {
    final p = Uri.splitQueryString(r.payload ?? '');
    final day = p['day'] ?? dayKey(DateTime.now());
    taps.value = ReminderTap(day, r.actionId == 'wear' ? p['ref'] : null, p['ref']);
  }

  /// Android 13 and later ask the person first. false: they said no.
  static Future<bool> askPermission() async =>
      await _n.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.requestNotificationsPermission() ?? true;

  static Future<void> reschedule(Flacon s) async {
    try {
      await _n.cancelAll();
      if (!s.reminderOn) return;
      final now = tz.TZDateTime.now(tz.local), at = s.reminderMinutes;
      final worn = wornDays(s.cabinet.worn);
      for (var i = 0; i < _days; i++) {
        final when = tz.TZDateTime(tz.local, now.year, now.month, now.day + i, at ~/ 60, at % 60);
        final day = dayKey(DateTime(when.year, when.month, when.day));
        if (when.isBefore(now) || worn.containsKey(day)) continue;
        final pick = wearNow(s.items, DateTime(when.year, when.month, when.day, when.hour, when.minute));
        await _n.zonedSchedule(
          id: 1000 + i,
          scheduledDate: when,
          title: 'What are you wearing today?',
          body: pick == null ? 'Write it down in your calendar. It takes a second.' : 'Maybe ${pick.item.name}, for ${periodWords[pick.period]}. Tap to write it down.',
          payload: Uri(queryParameters: {'day': day, if (pick != null) 'ref': pick.item.id}).query,
          androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
          notificationDetails: NotificationDetails(
            android: AndroidNotificationDetails(
              'daily', 'Daily reminder',
              channelDescription: 'A daily nudge to write down your fragrance of the day',
              importance: Importance.defaultImportance,
              priority: Priority.defaultPriority,
              category: AndroidNotificationCategory.reminder,
              color: const Color(0xFFE8B9A4),
              actions: [
                if (pick != null) AndroidNotificationAction('wear', 'Wearing ${pick.item.name}', showsUserInterface: true, cancelNotification: true),
                const AndroidNotificationAction('choose', 'Choose another', showsUserInterface: true, cancelNotification: true),
              ],
            ),
          ),
        );
      }
    } catch (e) {
      debugPrint('[reminder] $e');
    }
  }
}
