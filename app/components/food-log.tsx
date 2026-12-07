"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronDownIcon } from "@heroicons/react/24/outline";

import { FoodLogCard } from "@/app/components/food-log-card";
import {
  addDays,
  formatDisplayDate,
  getTodayString,
} from "@/app/components/daily-navigator/utilities";
import type { FoodLogEntry } from "@/lib/services/food-log.service";

interface FoodLogProps {
  showDayNavigation?: boolean;
  showHistoryLink?: boolean;
  compact?: boolean;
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
  compact = false,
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
  const [isCollapsed, setIsCollapsed] = useState(true);
  const isEditing = editingEntryId !== null;
  const mealEntries = entries.filter(entry => entry.entryType === "meal");
  const waterEntries = entries.filter(entry => entry.entryType === "water");
  const waterTotalMl = waterEntries.reduce(
    (total, entry) => total + (entry.waterAmountMl ?? 0),
    0
  );
  const calorieEntries = mealEntries.filter(entry => entry.calories !== null);
  const calorieTotal = calorieEntries.reduce(
    (total, entry) => total + (entry.calories ?? 0),
    0
  );
  const dateLabel = selectedDate ? formatDisplayDate(selectedDate) : "";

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

  const actionButtons = (
    <>
      <button
        type="button"
        onClick={() => openAddForm("meal")}
        className="rounded-lg bg-mono-600 px-3 py-2 text-xs font-medium text-mono-100 transition hover:bg-mono-500"
      >
        + Meal
      </button>
      <button
        type="button"
        onClick={() => openAddForm("water")}
        className="rounded-lg border border-mint-700/70 px-3 py-2 text-xs font-medium text-mint-300 transition hover:bg-mint-950/40"
      >
        + Water
      </button>
    </>
  );

  const editActions = (entry: FoodLogEntry, showActions: boolean) => ({
    onEdit: () => editEntry(entry),
    onDelete: () => deleteEntry(entry),
    deleting: deletingId === entry._id,
    showActions,
  });

  return (
    <div
      className={
        compact
          ? "flex flex-col gap-4 rounded-2xl border border-mono-600/60 bg-mono-700 p-5"
          : "flex flex-col gap-5"
      }
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {compact ? ( // this is used in the dashboard, so we can collapse it to save space
            <button
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() => setIsCollapsed(collapsed => !collapsed)}
              className="flex items-center gap-1 text-left font-semibold text-sm text-mono-100"
            >
              Food &amp; Water
              <ChevronDownIcon
                aria-hidden="true"
                className={`size-4 transition-transform ${isCollapsed ? "" : "rotate-180"}`}
              />
            </button>
          ) : (
            <p className="font-semibold text-lg text-mono-100">Daily entries</p>
          )}
          <p className="mt-0.5 text-xs text-mono-400">
            {selectedDate ? dateLabel : "Loading day"}
            {compact ? " · Daily overview" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showHistoryLink && (
            <Link
              href="/food-log"
              className="mr-1 text-xs text-mono-400 transition hover:text-mono-100"
            >
              Full history <span aria-hidden="true">→</span>
            </Link>
          )}
          {formOpen ? (
            <button
              type="button"
              disabled={saving}
              onClick={cancelForm}
              className="rounded-lg border border-mono-500 px-3 py-2 text-xs text-mono-200 transition hover:bg-mono-600 disabled:opacity-50"
            >
              Cancel
            </button>
          ) : actionButtons}
        </div>
      </header>

      {showDayNavigation && (
        <div className={`${compact && isCollapsed ? "hidden" : "flex"} items-center justify-between gap-3 rounded-xl border border-mono-600/60 bg-mono-800/50 p-2`}>
          <button
            type="button"
            aria-label="Previous day"
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            className="grid size-9 place-items-center rounded-lg text-mono-200 transition hover:bg-mono-600"
          >
            <span aria-hidden="true">←</span>
          </button>
          <label className="flex items-center gap-2 text-sm font-medium text-mono-100">
            <span className="hidden sm:inline">{dateLabel}</span>
            <input
              type="date"
              aria-label="Selected food log date"
              value={selectedDate}
              onChange={event => setSelectedDate(event.target.value || getTodayString())}
              className="rounded-lg border border-mono-600 bg-mono-700 px-2 py-1.5 text-sm text-mono-100"
            />
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Next day"
              onClick={() => setSelectedDate(addDays(selectedDate, 1))}
              className="grid size-9 place-items-center rounded-lg text-mono-200 transition hover:bg-mono-600"
            >
              <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(getTodayString())}
              disabled={selectedDate === getTodayString()}
              className="rounded-lg px-3 py-2 text-xs font-medium text-mint-300 transition hover:bg-mono-600 disabled:cursor-default disabled:text-mono-500"
            >
              Today
            </button>
          </div>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3" aria-label="Daily summary">
        <div className="rounded-xl border border-mono-600/60 bg-mono-800/60 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-mono-400">
            Known calories
          </p>
          <p className="mt-2 text-2xl font-semibold leading-none text-mono-100">
            {calorieEntries.length > 0 ? `${calorieTotal.toLocaleString()} kcal` : "—"}
          </p>
          <p className="mt-2 text-xs text-mono-500">
            {calorieEntries.length > 0
              ? `From ${calorieEntries.length} meal${calorieEntries.length === 1 ? "" : "s"}`
              : "Only totals with calories"}
          </p>
        </div>
        <div className="rounded-xl border border-mint-900/70 bg-mint-950/30 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-mint-300/80">
            Water
          </p>
          <p className="mt-2 text-2xl font-semibold leading-none text-mint-200">
            {waterTotalMl.toLocaleString()} mL
          </p>
          <p className="mt-2 text-xs text-mint-300/60">
            {waterEntries.length > 0
              ? `${(waterTotalMl / 1000).toFixed(2)} L logged`
              : "No water logged yet"}
          </p>
        </div>
      </section>

      {compact ? (
        <section className={`${isCollapsed ? "hidden" : "flex"} flex-col gap-2`} aria-label="Recent entries">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium uppercase tracking-wide text-mono-400">
              Recent entries
            </h2>
            {!loading && (
              <span className="text-xs text-mono-500">
                {entries.length} total
              </span>
            )}
          </div>
          {loading ? (
            <p className="py-2 text-sm text-mono-400">Loading today&apos;s log...</p>
          ) : entries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-mono-600 p-4 text-sm text-mono-400">
              Nothing logged today. Add a meal or water to get started.
            </p>
          ) : (
            entries.slice(0, 3).map(entry => (
              <FoodLogCard
                key={entry._id}
                entry={entry}
                {...editActions(entry, false)}
              />
            ))
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-mono-600/60 bg-mono-700 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-mono-100">Meals</h2>
                <p className="mt-1 text-xs text-mono-400">Food by meal</p>
              </div>
              <span className="rounded-full bg-mono-600 px-2.5 py-1 text-xs text-mono-300">
                {mealEntries.length}
              </span>
            </div>
            {loading ? (
              <p className="text-sm text-mono-400">Loading meals...</p>
            ) : mealEntries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-mono-600 p-4 text-sm text-mono-400">
                No meals logged for this day.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {mealTypes.map(type => {
                  const group = mealEntries.filter(entry => entry.mealType === type);
                  if (group.length === 0) return null;

                  return (
                    <div key={type} className="flex flex-col gap-2">
                      <h3 className="text-[11px] font-medium uppercase tracking-wide text-mono-500">
                        {type}
                      </h3>
                      {group.map(entry => (
                        <FoodLogCard
                          key={entry._id}
                          entry={entry}
                          {...editActions(entry, true)}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-mono-600/60 bg-mono-700 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-mono-100">Water</h2>
                <p className="mt-1 text-xs text-mono-400">Hydration through the day</p>
              </div>
              <span className="rounded-full bg-mint-950/60 px-2.5 py-1 text-xs text-mint-300">
                {waterTotalMl.toLocaleString()} mL
              </span>
            </div>
            {loading ? (
              <p className="text-sm text-mono-400">Loading water log...</p>
            ) : waterEntries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-mono-600 p-4 text-sm text-mono-400">
                No water logged for this day.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {waterEntries.map(entry => (
                  <FoodLogCard
                    key={entry._id}
                    entry={entry}
                    {...editActions(entry, true)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleSubmit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="food-log-form-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-mono-500 bg-mono-700 p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="food-log-form-title" className="text-lg font-semibold text-mono-100">
                  {isEditing
                    ? `Edit ${entryType === "water" ? "water" : "meal"} entry`
                    : entryType === "water" ? "Log water" : "Add a meal"}
                </h2>
                <p className="mt-1 text-sm text-mono-400">
                  {entryType === "water"
                    ? "Record how much water you drank."
                    : "Add the foods you had. Calories are optional."}
                </p>
              </div>
              <button
                type="button"
                onClick={cancelForm}
                disabled={saving}
                aria-label="Close entry form"
                className="rounded-lg px-2 py-1 text-mono-400 transition hover:bg-mono-600 hover:text-mono-100 disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-mono-300">
                Date
                <input
                  type="date"
                  required
                  value={date}
                  onChange={event => setDate(event.target.value)}
                  className="rounded-lg border border-mono-500 bg-mono-800 px-3 py-2.5 text-sm text-mono-100"
                />
              </label>

              {entryType === "water" ? (
                <label className="flex flex-col gap-1.5 text-xs font-medium text-mono-300">
                  Amount <span className="font-normal text-mono-500">Milliliters</span>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={waterAmountInput}
                    onChange={event => setWaterAmountInput(event.target.value)}
                    placeholder="250"
                    className="rounded-lg border border-mono-500 bg-mono-800 px-3 py-2.5 text-sm text-mono-100 placeholder:text-mono-500"
                  />
                </label>
              ) : (
                <>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-mono-300">
                    Meal
                    <select
                      value={mealType}
                      onChange={event => setMealType(event.target.value as NonNullable<FoodLogEntry["mealType"]>)}
                      className="rounded-lg border border-mono-500 bg-mono-800 px-3 py-2.5 text-sm text-mono-100"
                    >
                      {mealTypes.map(type => <option key={type}>{type}</option>)}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5 text-xs font-medium text-mono-300">
                    Food items <span className="font-normal text-mono-500">One item per line</span>
                    <textarea
                      required
                      rows={4}
                      value={itemsInput}
                      onChange={event => setItemsInput(event.target.value)}
                      placeholder={"Oatmeal\nBanana"}
                      className="rounded-lg border border-mono-500 bg-mono-800 px-3 py-2.5 text-sm text-mono-100 placeholder:text-mono-500"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5 text-xs font-medium text-mono-300">
                    Calories <span className="font-normal text-mono-500">Optional; leave blank if unknown</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={caloriesInput}
                      onChange={event => setCaloriesInput(event.target.value)}
                      placeholder="Calories"
                      className="rounded-lg border border-mono-500 bg-mono-800 px-3 py-2.5 text-sm text-mono-100 placeholder:text-mono-500"
                    />
                  </label>
                </>
              )}

              <label className="flex flex-col gap-1.5 text-xs font-medium text-mono-300">
                Notes <span className="font-normal text-mono-500">Optional</span>
                <textarea
                  rows={2}
                  value={notesInput}
                  onChange={event => setNotesInput(event.target.value)}
                  className="rounded-lg border border-mono-500 bg-mono-800 px-3 py-2.5 text-sm text-mono-100"
                />
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={cancelForm}
                disabled={saving}
                className="rounded-lg px-4 py-2 text-sm text-mono-300 transition hover:bg-mono-600 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-mint-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-mint-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving..." : isEditing ? "Save changes" : "Save entry"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
