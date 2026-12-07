"use client";

import type { FoodLogEntry } from "@/lib/services/food-log.service";

interface FoodLogCardProps {
  entry: FoodLogEntry;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}

export function FoodLogCard({ entry, onEdit, onDelete, deleting }: FoodLogCardProps) {
  const entryLabel = entry.entryType === "water" ? "water" : entry.mealType ?? "meal";

  return (
    <div className="border-t border-mono-600/70 first:border-t-0 first:pt-0 pt-3">
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${entryLabel} food log entry`}
          className="text-xs text-mono-400 hover:text-mono-100 cursor-pointer"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting}
          aria-label={`Delete ${entryLabel} food log entry`}
          className="text-xs text-blush-400 hover:text-blush-300 cursor-pointer disabled:opacity-50"
        >
          {deleting ? "Deleting..." : "Delete"}
        </button>
      </div>

      {entry.entryType === "water" ? (
        <p className="mt-2 text-sm text-mono-300">
          {entry.waterAmountMl} mL water
        </p>
      ) : (
        <>
          <ul className="mt-2 flex flex-col gap-1">
            {entry.items.map((item, index) => (
              <li key={`${item.name}-${index}`} className="text-sm text-mono-300">
                {item.quantity ? `${item.quantity} ${item.name}` : item.name}
              </li>
            ))}
          </ul>

          {entry.calories !== null && (
            <p className="mt-2 text-xs text-mono-400">
              {entry.calories} calories
            </p>
          )}
        </>
      )}

      {entry.notes && (
        <p className="mt-1 text-xs text-mono-400">
          {entry.notes}
        </p>
      )}
    </div>
  );
}