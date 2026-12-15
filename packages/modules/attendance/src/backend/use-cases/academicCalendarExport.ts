import {
  academicCalendarTransferSchema,
  buildCsvContent,
  type AcademicCalendarEvent,
} from "@mms/contracts";
import { streamIcalCalendar } from "@mms/be-core/datetime/icalFormat";

export function* streamAcademicCalendarCsv(
  events: AcademicCalendarEvent[],
): Generator<string, void, undefined> {
  const columns = academicCalendarTransferSchema.exportColumns;
  yield buildCsvContent([columns.map((column) => column.label)]);
  for (const event of events) {
    const dataRows = academicCalendarTransferSchema.buildGrid([event], columns).slice(1);
    if (dataRows.length > 0) {
      yield `\n${buildCsvContent(dataRows)}`;
    }
  }
}

export function* streamAcademicCalendarIcs(
  events: AcademicCalendarEvent[],
  timeZone: string,
): Generator<string, void, undefined> {
  yield* streamIcalCalendar(
    { name: "Academic calendar", timeZone },
    events.map((event) => ({
      uid: `academic-calendar-${event.id}`,
      startOn: event.startOn,
      endOn: event.endOn,
      summary: event.title,
      description: event.notes ?? null,
      categories: [event.kind, event.scope],
    })),
  );
}
