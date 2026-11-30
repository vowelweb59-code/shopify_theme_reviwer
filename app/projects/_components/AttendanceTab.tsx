"use client";

import { AttendanceView } from "@/app/attendance/_components/AttendanceView";

/** Attendance of the Product Team members, inside the Product Team page (owner 2026-11-30). */
export function AttendanceTab({ initialMonth }: { initialMonth: string }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">Attendance</h2>
        <p className="mt-1 max-w-3xl text-sm text-zinc-500">
          Leaves are announced in the attendance Chat space. Monday to Friday, everyone is expected to have a report in Upwork or the theme team unless a leave
          was announced; a day with neither is flagged. Saturdays are flexible and never flagged, Sundays are off.
        </p>
      </div>
      <AttendanceView initialMonth={initialMonth} />
    </div>
  );
}
