import { describe, expect, it } from "vitest";
import {
  buildGoogleCalendarEventPayload,
  parseIcsCalendarText,
  validateGoogleCalendarIcsUrl,
} from "../src/modules/ledge-system/google-calendar.js";

describe("Google Calendar ICS Sync Module", () => {
  it("validates HTTPS URLs and blocks localhost/private hosts", () => {
    const valid = validateGoogleCalendarIcsUrl(
      "https://calendar.google.com/calendar/ical/user%40gmail.com/private-abc/basic.ics"
    );
    expect(valid.hostname).toBe("calendar.google.com");

    expect(() => validateGoogleCalendarIcsUrl("http://calendar.google.com/basic.ics")).toThrow(/HTTPS/i);
    expect(() => validateGoogleCalendarIcsUrl("https://127.0.0.1/basic.ics")).toThrow(/lokal|privat/i);
    expect(() => validateGoogleCalendarIcsUrl("https://192.168.1.10/basic.ics")).toThrow(/lokal|privat/i);
  });

  it("parses unfolded VEVENT entries for timed and all-day events", () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    const ymd = `${y}${m}${d}`;

    const sampleIcs = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "X-WR-CALNAME:Jadwal Iqbal",
      "BEGIN:VEVENT",
      "UID:evt-1@google.com",
      `DTSTART;VALUE=DATE:${ymd}`,
      `DTEND;VALUE=DATE:${ymd}`,
      "SUMMARY:Rilis aiku v2\\, Demo",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:evt-2@google.com",
      `DTSTART:${ymd}T143000`,
      `DTEND:${ymd}T153000`,
      "SUMMARY:Standup Tim",
      "  Harian",
      "LOCATION:Google Meet",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const parsed = parseIcsCalendarText(sampleIcs);
    expect(parsed.calendarName).toBe("Jadwal Iqbal");
    expect(parsed.events.length).toBe(2);
    expect(parsed.events[0]?.title).toBe("Rilis aiku v2, Demo");
    expect(parsed.events[0]?.allDay).toBe(true);
    expect(parsed.events[1]?.title).toBe("Standup Tim Harian");
    expect(parsed.events[1]?.startTime).toBe("14:30");
    expect(parsed.events[1]?.location).toBe("Google Meet");
  });

  it("builds Google Calendar API v3 payloads for both timed schedules and all-day todos", () => {
    const timed = buildGoogleCalendarEventPayload({
      title: "Meeting Produk",
      dateKey: "2026-12-02",
      startTime: "14:00",
      durationMinutes: 60,
    });
    expect(timed.summary).toBe("Meeting Produk");
    expect((timed.start as { dateTime: string }).dateTime).toMatch(/^2026-12-02T14:00:00[+-]\d{2}:\d{2}$/);
    expect((timed.end as { dateTime: string }).dateTime).toMatch(/^2026-12-02T15:00:00[+-]\d{2}:\d{2}$/);

    const allDay = buildGoogleCalendarEventPayload({
      title: "[To-Do] Kirim Laporan",
      dateKey: "2026-12-02",
    });
    expect(allDay.summary).toBe("[To-Do] Kirim Laporan");
    expect((allDay.start as { date: string }).date).toBe("2026-12-02");
    expect((allDay.end as { date: string }).date).toBe("2026-12-03");
  });
});
