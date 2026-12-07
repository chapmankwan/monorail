import mongoose from "mongoose";
import { describe, expect, it } from "vitest";

import FoodLogEntrySchema from "../models/FoodLogEntry";

const FoodLogEntryModel =
  mongoose.models.FoodLogEntryTest ??
  mongoose.model("FoodLogEntryTest", FoodLogEntrySchema);

describe("Food Log entry model", () => {
  const sharedFields = {
    userId: new mongoose.Types.ObjectId(),
    date: new Date("2026-12-04T00:00:00.000Z"),
  };

  it("validates water entries with a positive milliliter amount", async () => {
    const entry = new FoodLogEntryModel({
      ...sharedFields,
      entryType: "water",
      waterAmountMl: 350,
    });

    await expect(entry.validate()).resolves.toBeUndefined();
  });

  it("requires a water amount for water entries", async () => {
    const entry = new FoodLogEntryModel({
      ...sharedFields,
      entryType: "water",
    });

    await expect(entry.validate()).rejects.toMatchObject({
      errors: {
        waterAmountMl: expect.anything(),
      },
    });
  });

  it("preserves meal as the default entry type", async () => {
    const entry = new FoodLogEntryModel({
      ...sharedFields,
      mealType: "Lunch",
      items: [{ name: "Rice" }],
    });

    await expect(entry.validate()).resolves.toBeUndefined();
    expect(entry.entryType).toBe("meal");
  });
});
