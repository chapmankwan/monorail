import mongoose from "mongoose";

const FoodLogEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    entryType: {
      type: String,
      enum: ["meal", "water"],
      default: "meal",
      required: true,
    },
    mealType: {
      type: String,
      enum: ["Breakfast", "Lunch", "Dinner", "Snack"],
      required: function (this: { entryType?: string }): boolean {
        return this.entryType === "meal";
      },
    },
    items: {
      type: [
        {
          name: {
            type: String,
            required: true,
            trim: true,
          },
          quantity: {
            type: String,
            trim: true,
            default: null,
          },
        },
      ],
      default: [],
    },
    waterAmountMl: {
      type: Number,
      min: 1,
      default: null,
      required: function (this: { entryType?: string }): boolean {
        return this.entryType === "water";
      },
    },
    calories: {
      type: Number,
      min: 0,
      default: null,
    },
    caloriesSource: {
      type: String,
      enum: ["manual", "estimated", "unknown"],
      default: "unknown",
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

FoodLogEntrySchema.index({ userId: 1, date: -1 });

export default FoodLogEntrySchema;
