import { connectToDatabase } from "@/lib/mongodb";

export interface FoodLogEntry {
  _id: string;
  date: string;
  mealType: "Breakfast" | "Lunch" | "Dinner" | "Snack";
  items: { name: string; quantity?: string }[];
  calories?: number;
  caloriesSource: "manual" | "estimated" | "unknown";
  notes?: string;
}

export async function getFoodLogEntries(userId: string): Promise<FoodLogEntry[]> {
  const db = await connectToDatabase();
  const entries = await db.collection("foodLogs").find({ userId }).sort({ date: -1 }).toArray();

  return entries.map((entry: FoodLogEntry) => ({
    _id: entry._id.toString(),
    date: entry.date,
    mealType: entry.mealType,
    items: entry.items,
    calories: entry.calories,
    caloriesSource: entry.caloriesSource,
    notes: entry.notes,
  }));
}

