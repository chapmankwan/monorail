"use client";

import type { FoodLogEntry } from "@/lib/services/food-log.service";

interface FoodLogCardProps {
  entry: FoodLogEntry;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
  showActions?: boolean;
}

export function FoodLogCard({
  entry,
  onEdit,
  onDelete,
  deleting,
  showActions = true,
}: FoodLogCardProps) {
  const entryLabel = entry.entryType === "water" ? "water" : entry.mealType ?? "meal";

  return (
    <article className="rounded-xl border border-mono-600/50 bg-mono-800/40 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {entry.entryType === "water" ? (
            <p className="text-sm font-medium text-mint-200">
              {entry.waterAmountMl?.toLocaleString()} mL water
            </p>
          ) : (
            <>
              <ul className="flex flex-col gap-1">
                {entry.items.map((item, index) => (
                  <li key={`${item.name}-${index}`} className="text-sm text-mono-200">
                    {item.quantity ? `${item.quantity} ${item.name}` : item.name}
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-xs text-mono-500">
                {entry.calories != null ? `${entry.calories} kcal` : "Calories not added"}
              </p>
            </>
          )}
        </div>

        {showActions && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${entryLabel} food log entry`}
              className="rounded-md px-2 py-1 text-xs text-mono-400 transition hover:bg-mono-600 hover:text-mono-100"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={deleting}
              aria-label={`Delete ${entryLabel} food log entry`}
              className="rounded-md px-2 py-1 text-xs text-blush-400 transition hover:bg-mono-600 hover:text-blush-300 disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        )}
      </div>

      {entry.notes && <p className="mt-2 text-xs text-mono-400">{entry.notes}</p>}
    </article>
  );
}