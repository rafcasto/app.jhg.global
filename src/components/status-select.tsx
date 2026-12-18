"use client";
import { STATUSES, type Status } from "@/lib/journey";
import { setStatus, type Job } from "@/lib/client/data";

export function StatusSelect({ job }: { job: Job }) {
  return (
    <select
      aria-label="Status"
      className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm"
      value={job.status}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setStatus(job, e.target.value as Status)}
    >
      {STATUSES.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}
