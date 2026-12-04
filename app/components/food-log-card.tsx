"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";

import type { FoodLogEntry } from "@/lib/services/food-log.service";

interface FoodLogCardProps {
  entry: FoodLogEntry;
}

export function FoodLogCard({ entry }: FoodLogCardProps) {
  const [calories, setCalories] = useState<number | null>(entry.calories ?? null);

  useEffect(() => {
    if (calories === null) {
      async function fetchCalories() {
        try {
          const res = await fetch(`/api/food-log/${entry._id}/calories`);
          if (!res.ok) throw new Error("Failed to fetch calories");
          const data = await res.json();
          setCalories(data.calories);
        } catch {
          toast.error("Failed to load calorie information");
        }
      }

      fetchCalories();
    }
  }, [entry._id, calories]);

  const formattedDate = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(entry.date));

  return (
    <div className="border-t border-mono-600/70 first:border-t-0 first:pt-0 pt-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-mono-900 dark:text-mono-100">
          {entry.mealType}
        </p>
        <span className="text-xs text-mono-400 dark:text-mono-500">
          {formattedDate}
        </span>
      </div>

      <ul className="mt-2 flex flex-col gap-1">
        {entry.items.map((item, index) => (
          <li key={`${item.name}-${index}`} className="text-sm text-mono-300">
            {item.quantity ? `${item.quantity} ${item.name}` : item.name}
          </li>
        ))}
      </ul>

      {calories !== null && (
        <p className="mt-2 text-xs text-mono-400">
          {calories} calories
        </p>
      )}

      {entry.notes && (
        <p className="mt-1 text-xs text-mono-400">
          {entry.notes}
        </p>
      )}
    </div>
  );
}