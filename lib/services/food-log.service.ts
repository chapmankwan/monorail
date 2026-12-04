import { connectToDatabase } from "@/lib/mongodb";
import { FoodLogEntry as FoodLogEntryModel } from "@/models";

export interface FoodLogEntry {
  _id: string;
  userId?: string;
  date: string;
  mealType: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  items: { name: string; quantity?: string }[];
  calories: number | null;
  caloriesSource: "manual" | "estimated" | "unknown";
  notes?: string;
}

export async function getFoodLogEntries(userId: string): Promise<FoodLogEntry[]> {
  await connectToDatabase();
  const entries = await FoodLogEntryModel.find({ userId })
    .sort({ date: -1, createdAt: -1 })
    .lean<
      Array<{
        _id: { toString(): string };
        date: Date;
        mealType: FoodLogEntry["mealType"];
        items: FoodLogEntry["items"];
        calories?: number | null;
        caloriesSource?: FoodLogEntry["caloriesSource"];
        notes?: string | null;
      }>
    >();

  return entries.map((entry) => ({
    _id: entry._id.toString(),
    date: entry.date.toISOString(),
    mealType: entry.mealType,
    items: entry.items,
    calories: entry.calories ?? null,
    caloriesSource: entry.caloriesSource ?? "unknown",
    notes: entry.notes ?? undefined,
  }));
}

