"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";

import { FoodLogCard } from "@/app/components/food-log-card";
import type { FoodLogEntry } from "@/lib/services/food-log.service";

export default function FoodLog() {
  const [entries, setEntries] = useState<FoodLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchFoodLog() {
      setLoading(true);
      try {
        const res = await fetch("/api/food-log");
        if (!res.ok) throw new Error("Failed to fetch food log");
        const data: FoodLogEntry[] = await res.json();
        setEntries(data);
      } catch {
        toast.error("Failed to load food log");
      } finally {
        setLoading(false);
      }
    }

    fetchFoodLog();
  }, []);

  return (
    <div className="rounded-xl bg-mono-700 p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase text-pale-300">
          Food Log
        </p>
        {!loading && entries.length > 0 && (
          <span className="text-xs text-pale-500/70">
            {entries.length} {entries.length === 1 ? "entry" : "entries"}
          </span>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-mono-400 dark:text-mono-500">
          Loading food log...
        </p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-mono-400 dark:text-mono-500">
          No food log entries found.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {entries.map(entry => (
            <FoodLogCard key={entry._id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}