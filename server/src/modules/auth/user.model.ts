import { Schema, model, Document, Types } from "mongoose";

export interface IUser extends Document {
  _id: Types.ObjectId;
  clerkId?: string | null;
  email: string;
  passwordHash?: string;
  tokenVersion?: number;
  name: string;
  timezone: string;
  settings: {
    remindersEnabled: boolean;
    reminderOffsets: number[];
  };
  llmBudget: {
    dayKey: string;
    tokensUsed: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    clerkId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    timezone: {
      type: String,
      default: "Asia/Kolkata",
    },
    settings: {
      remindersEnabled: {
        type: Boolean,
        default: true,
      },
      reminderOffsets: {
        type: [Number],
        default: [30, 7, 1],
      },
    },
    llmBudget: {
      dayKey: {
        type: String,
        default: () => new Date().toISOString().slice(0, 10),
      },
      tokensUsed: {
        type: Number,
        default: 0,
      },
    },
  },
  {
    timestamps: true,
  }
);

export const UserModel = model<IUser>("User", UserSchema);
