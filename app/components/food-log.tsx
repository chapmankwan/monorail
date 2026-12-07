"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { FoodLogCard } from "@/app/components/food-log-card";
import { addDays, getTodayString } from "@/app/components/daily-navigator/utilities";
import type { FoodLogEntry } from "@/lib/services/food-log.service";

interface FoodLogProps {
  showDayNavigation?: boolean;
  showHistoryLink?: boolean;
}

const mealTypes: NonNullable<FoodLogEntry["mealType"]>[] = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snack",
];

export default function FoodLog({
  showDayNavigation = false,
  showHistoryLink = false,
}: FoodLogProps) {
  const [entries, setEntries] = useState<FoodLogEntry[]>([]);
  const [selectedDate, setSelectedDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [entryType, setEntryType] = useState<FoodLogEntry["entryType"]>("meal");
  const [mealType, setMealType] = useState<NonNullable<FoodLogEntry["mealType"]>>("Breakfast");
  const [itemsInput, setItemsInput] = useState("");
  const [caloriesInput, setCaloriesInput] = useState("");
  const [waterAmountInput, setWaterAmountInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const isEditing = editingEntryId !== null;

  useEffect(() => {
    const today = getTodayString();
    setSelectedDate(today);
    setDate(today);
  }, []);

  useEffect(() => {
    if (!selectedDate) return;

    let active = true;
    async function fetchFoodLog() {
      setLoading(true);
      try {
        const res = await fetch(`/api/food-log?date=${selectedDate}`);
        if (!res.ok) throw new Error("Failed to fetch food log");
        const data: FoodLogEntry[] = await res.json();
        if (active) setEntries(data);
      } catch {
        if (active) toast.error("Failed to load food log");
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchFoodLog();
    return () => {
      active = false;
    };
  }, [selectedDate]);

  function resetForm() {
    setDate(selectedDate);
    setEntryType("meal");
    setMealType("Breakfast");
    setItemsInput("");
    setCaloriesInput("");
    setWaterAmountInput("");
    setNotesInput("");
    setEditingEntryId(null);
  }

  function openAddForm(type: FoodLogEntry["entryType"]) {
    resetForm();
    setEntryType(type);
    setFormOpen(true);
  }

  function cancelForm() {
    resetForm();
    setFormOpen(false);
  }

  function editEntry(entry: FoodLogEntry) {
    setEditingEntryId(entry._id);
    setDate(new Date(entry.date).toISOString().slice(0, 10));
    setEntryType(entry.entryType);
    setMealType(entry.mealType ?? "Breakfast");
    setItemsInput(entry.items.map(item => item.name).join("\n"));
    setCaloriesInput(entry.calories == null ? "" : String(entry.calories));
    setWaterAmountInput(entry.waterAmountMl == null ? "" : String(entry.waterAmountMl));
    setNotesInput(entry.notes ?? "");
    setFormOpen(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    let body: Record<string, unknown>;
    if (entryType === "water") {
      const waterAmountMl = Number(waterAmountInput);
      if (!Number.isInteger(waterAmountMl) || waterAmountMl < 1) {
        toast.error("Water amount must be a positive whole number of milliliters");
        return;
      }
      body = { entryType, date, waterAmountMl, notes: notesInput.trim() };
    } else {
      const originalItems =
        entries.find(entry => entry._id === editingEntryId)?.items ?? [];
      const items = itemsInput
        .split("\n")
        .map(name => name.trim())
        .filter(Boolean)
        .map(name => {
          const existingItem = originalItems.find(item => item.name === name);
          return existingItem?.quantity
            ? { name, quantity: existingItem.quantity }
            : { name };
        });

      if (items.length === 0) {
        toast.error("Add at least one food item");
        return;
      }

      const calories = caloriesInput.trim() === "" ? null : Number(caloriesInput);
      if (calories !== null && (!Number.isFinite(calories) || calories < 0)) {
        toast.error("Calories must be a non-negative number");
        return;
      }

      body = {
        entryType,
        date,
        mealType,
        items,
        calories,
        notes: notesInput.trim(),
      };
    }

    setSaving(true);
    try {
      const res = await fetch(
        isEditing ? `/api/food-log/${editingEntryId}` : "/api/food-log",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );

      if (!res.ok) {
        const error = await res.json().catch(() => null);
        throw new Error(error?.error ?? "Failed to save food log entry");
      }

      const entry: FoodLogEntry = await res.json();
      if (date !== selectedDate) {
        setSelectedDate(date);
      } else {
        setEntries(previous =>
          [entry, ...previous.filter(existing => existing._id !== entry._id)].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          )
        );
      }

      cancelForm();
      toast.success(isEditing ? "Food log entry updated" : "Food log entry added");
    } catch (error) {
      toast.error("Failed to save food log entry", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(entry: FoodLogEntry) {
    if (!window.confirm("Delete this food log entry?")) return;

    setDeletingId(entry._id);
    try {
      const res = await fetch(`/api/food-log/${entry._id}`, { method: "DELETE" });
      if (!res.ok) {
        const error = await res.json().catch(() => null);
        throw new Error(error?.error ?? "Failed to delete food log entry");
      }

      setEntries(previous => previous.filter(item => item._id !== entry._id));
      if (editingEntryId === entry._id) cancelForm();
      toast.success("Food log entry deleted");
    } catch (error) {
      toast.error("Failed to delete food log entry", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="rounded-xl bg-mono-700 p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase text-pale-300">Food Log</p>
        <div className="flex items-center gap-3">
          {!loading && (
            <span className="text-xs text-pale-500/70">
              {entries.length} {entries.length === 1 ? "entry" : "entries"}
            </span>
          )}
          {showHistoryLink && (
            <Link
              href="/food-log"
              className="text-xs text-mono-400 hover:text-mono-100"
            >
              Full log
            </Link>
          )}
          {formOpen ? (
            <button
              type="button"
              disabled={saving}
              className="text-xs text-mint-500 hover:underline underline-offset-2 cursor-pointer disabled:opacity-50"
              onClick={cancelForm}
            >
              Cancel
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openAddForm("meal")}
                className="text-xs text-mint-500 hover:underline underline-offset-2 cursor-pointer"
              >
                Add meal
              </button>
              <button
                type="button"
                onClick={() => openAddForm("water")}
                className="text-xs text-mint-500 hover:underline underline-offset-2 cursor-pointer"
              >
                Log water
              </button>
            </>
          )}
        </div>
      </div>

      {showDayNavigation ? (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Previous day"
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            className="rounded border border-mono-500 px-2 py-1 text-sm text-mono-200 hover:bg-mono-600"
          >
            ←
          </button>
          <input
            type="date"
            aria-label="Selected food log date"
            value={selectedDate}
            onChange={event => setSelectedDate(event.target.value || getTodayString())}
            className="rounded border border-mono-500 bg-mono-700 px-2 py-1 text-sm text-mono-100"
          />
          <button
            type="button"
            aria-label="Next day"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            className="rounded border border-mono-500 px-2 py-1 text-sm text-mono-200 hover:bg-mono-600"
          >
            →
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(getTodayString())}
            disabled={selectedDate === getTodayString()}
            className="text-xs text-mint-500 hover:underline disabled:opacity-50"
          >
            Today
          </button>
        </div>
      ) : (
        <label className="flex items-center gap-2 text-xs text-mono-400">
          Date
          <input
            type="date"
            value={selectedDate}
            onChange={event => setSelectedDate(event.target.value || getTodayString())}
            className="rounded border border-mono-500 bg-mono-700 px-2 py-1 text-sm text-mono-100"
          />
        </label>
      )}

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

          {entryType === "water" ? (
            <label className="flex flex-col gap-1 text-xs text-mono-300">
              Amount <span className="text-mono-500">Milliliters</span>
              <input
                type="number"
                required
                min="1"
                step="1"
                value={waterAmountInput}
                onChange={event => setWaterAmountInput(event.target.value)}
                placeholder="250"
                className="rounded border border-mono-500 bg-mono-700 px-2 py-1.5 text-sm text-mono-100 placeholder:text-mono-500"
              />
            </label>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-xs text-mono-300">
                Meal
                <select
                  value={mealType}
                  onChange={event => setMealType(event.target.value as NonNullable<FoodLogEntry["mealType"]>)}
                  className="rounded border border-mono-500 bg-mono-700 px-2 py-1.5 text-sm text-mono-100"
                >
                  {mealTypes.map(type => <option key={type}>{type}</option>)}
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
            </>
          )}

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
            {saving
              ? "Saving..."
              : isEditing
                ? "Update entry"
                : entryType === "water"
                  ? "Log water"
                  : "Save meal"}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-mono-400 dark:text-mono-500">Loading food log...</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-mono-400 dark:text-mono-500">
          No food log entries for this day.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {mealTypes.map(type => {
            const mealEntries = entries.filter(
              entry => entry.entryType === "meal" && entry.mealType === type
            );
            if (mealEntries.length === 0) return null;

            return (
              <section key={type} className="flex flex-col gap-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-mono-400">
                  {type}
                </h3>
                <div className="flex flex-col gap-2">
                  {mealEntries.map(entry => (
                    <FoodLogCard
                      key={entry._id}
                      entry={entry}
                      onEdit={() => editEntry(entry)}
                      onDelete={() => deleteEntry(entry)}
                      deleting={deletingId === entry._id}
                    />
                  ))}
                </div>
              </section>
            );
          })}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium uppercase tracking-wide text-mono-400">
                Water
              </h3>
              <span className="text-xs text-mono-300">
                {entries
                  .filter(entry => entry.entryType === "water")
                  .reduce((total, entry) => total + (entry.waterAmountMl ?? 0), 0)}{" "}
                mL
              </span>
            </div>
            {entries.filter(entry => entry.entryType === "water").length > 0 ? (
              <div className="flex flex-col gap-2">
                {entries
                  .filter(entry => entry.entryType === "water")
                  .map(entry => (
                    <FoodLogCard
                      key={entry._id}
                      entry={entry}
                      onEdit={() => editEntry(entry)}
                      onDelete={() => deleteEntry(entry)}
                      deleting={deletingId === entry._id}
                    />
                  ))}
              </div>
            ) : (
              <p className="text-sm text-mono-500">No water logged for this day.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
