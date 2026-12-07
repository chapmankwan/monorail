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
    mealType: {
      type: String,
      enum: ["Breakfast", "Lunch", "Dinner", "Snack"],
      required: true,
    },
    items: [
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
