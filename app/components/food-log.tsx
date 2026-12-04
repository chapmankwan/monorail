"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";

import { FoodLogCard } from "@/app/components/food-log-card";
import { getTodayString } from "@/app/components/daily-navigator/utilities";
import type { FoodLogEntry } from "@/lib/services/food-log.service";

export default function FoodLog() {
  const [entries, setEntries] = useState<FoodLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState("");
  const [mealType, setMealType] = useState<FoodLogEntry["mealType"]>("Breakfast");
  const [itemsInput, setItemsInput] = useState("");
  const [caloriesInput, setCaloriesInput] = useState("");
  const [notesInput, setNotesInput] = useState("");

  useEffect(() => {
    setDate(getTodayString());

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

  function resetForm() {
    setDate(getTodayString());
    setMealType("Breakfast");
    setItemsInput("");
    setCaloriesInput("");
    setNotesInput("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const items = itemsInput
      .split("\n")
      .map(name => name.trim())
      .filter(Boolean)
      .map(name => ({ name }));

    if (items.length === 0) {
      toast.error("Add at least one food item");
      return;
    }

    const calories = caloriesInput.trim() === "" ? null : Number(caloriesInput);
    if (calories !== null && (!Number.isFinite(calories) || calories < 0)) {
      toast.error("Calories must be a non-negative number");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/food-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          mealType,
          items,
          calories,
          notes: notesInput.trim(),
        }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => null);
        throw new Error(error?.error ?? "Failed to save food log entry");
      }

      const entry: FoodLogEntry = await res.json();
      setEntries(previous =>
        [entry, ...previous].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        )
      );
      resetForm();
      setFormOpen(false);
      toast.success("Food log entry added");
    } catch (error) {
      toast.error("Failed to add food log entry", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl bg-mono-700 p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase text-pale-300">
          Food Log
        </p>
        <div className="flex items-center gap-3">
          {!loading && entries.length > 0 && (
            <span className="text-xs text-pale-500/70">
              {entries.length} {entries.length === 1 ? "entry" : "entries"}
            </span>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => setFormOpen(open => !open)}
            className="text-xs text-mint-500 hover:underline underline-offset-2 cursor-pointer"
          >
            {formOpen ? "Cancel" : "Add entry"}
          </button>
        </div>
      </div>

      {formOpen && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 border-b border-mono-600/70 pb-4">
          <label className="flex flex-col gap-1 text-xs text-mono-300">
            Date
            <input
              type="date"
              required
              value={date}
              onChange={event => setDate(event.target.value)}
              className="rounded border border-mono-500 bg-mono-700 px-2 py-1.5 text-sm text-mono-100"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-mono-300">
            Meal
            <select
              value={mealType}
              onChange={event => setMealType(event.target.value as FoodLogEntry["mealType"])}
              className="rounded border border-mono-500 bg-mono-700 px-2 py-1.5 text-sm text-mono-100"
            >
              <option>Breakfast</option>
              <option>Lunch</option>
              <option>Dinner</option>
              <option>Snack</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs text-mono-300">
            Food items <span className="text-mono-500">One item per line</span>
            <textarea
              required
              rows={3}
              value={itemsInput}
              onChange={event => setItemsInput(event.target.value)}
              placeholder={"Oatmeal\nBanana"}
              className="rounded border border-mono-500 bg-mono-700 px-2 py-1.5 text-sm text-mono-100 placeholder:text-mono-500"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-mono-300">
            Calories <span className="text-mono-500">Optional; leave blank if unknown</span>
            <input
              type="number"
              min="0"
              step="any"
              value={caloriesInput}
              onChange={event => setCaloriesInput(event.target.value)}
              placeholder="Calories"
              className="rounded border border-mono-500 bg-mono-700 px-2 py-1.5 text-sm text-mono-100 placeholder:text-mono-500"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-mono-300">
            Notes <span className="text-mono-500">Optional</span>
            <textarea
              rows={2}
              value={notesInput}
              onChange={event => setNotesInput(event.target.value)}
              className="rounded border border-mono-500 bg-mono-700 px-2 py-1.5 text-sm text-mono-100"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="self-end rounded bg-mint-700 px-3 py-1.5 text-sm text-white hover:bg-mint-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save entry"}
          </button>
        </form>
      )}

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