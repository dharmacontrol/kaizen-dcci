import mongoose, { Document, Model, Schema } from "mongoose";
import {
  ALL_VALID_CATEGORIES,
  SuggestionCategory,
  WORK_TYPES,
  WorkType,
} from "@/lib/suggestionConstants";

export interface ISuggestion extends Document {
  createdAt: Date;
  updatedAt: Date;
  title: string;
  problem?: string;
  solution?: string;
  category?: SuggestionCategory;
  workType?: WorkType;
  images: {
    before?: string;
    after?: string;
    additional?: string[];
  };
  status: "Draft" | "Pending" | "Approved" | "Rejected" | "Revision";
  submittedAt?: Date;
  pointsAwarded: number;
  costImpact: number;
  costEffective?: {
    explanation?: string;
    nominal?: number;
  };
  author: mongoose.Types.ObjectId;
  department?: mongoose.Types.ObjectId;
  comments: {
    text: string;
    author: mongoose.Types.ObjectId;
    createdAt: Date;
  }[];
  assessment?: {
    original: number;
    hoshinKanri: number;
    yokoten: number;
    sqcdmpe: {
      safety: number;
      quality: number;
      cost: number;
      delivery: number;
      morale: number;
      productivity: number;
      environment: number;
      peopleDevelopment: number;
    };
    notes?: string;
  };
  reviewNote?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  revisionHistory?: {
    title?: string;
    problem?: string;
    solution?: string;
    category?: SuggestionCategory;
    workType?: WorkType;
    department?: mongoose.Types.ObjectId;
    costEffective?: {
      explanation?: string;
      nominal?: number;
    };
    images: {
      before?: string;
      after?: string;
      additional?: string[];
    };
    editedAt: Date;
  }[];
}

const SuggestionSchema = new Schema<ISuggestion>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    problem: {
      type: String,
    },
    solution: {
      type: String,
    },
    category: {
      type: String,
      enum: [...ALL_VALID_CATEGORIES],
    },
    workType: {
      type: String,
      enum: [...WORK_TYPES],
    },
    images: {
      before: { type: String },
      after: { type: String },
      additional: [{ type: String }],
    },
    status: {
      type: String,
      enum: ["Draft", "Pending", "Approved", "Rejected", "Revision"],
      default: "Pending",
    },
    submittedAt: {
      type: Date,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
    },
    costImpact: {
      type: Number,
      default: 0,
    },
    costEffective: {
      explanation: { type: String, trim: true },
      nominal: { type: Number, default: 0 },
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    department: {
      type: Schema.Types.ObjectId,
      ref: "Department",
    },
    comments: [
      {
        text: { type: String, required: true },
        author: { type: Schema.Types.ObjectId, ref: "User", required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    assessment: {
      original: { type: Number, default: 0, max: 25 },
      hoshinKanri: { type: Number, default: 0, max: 20 },
      yokoten: { type: Number, default: 0, max: 15 },
      sqcdmpe: {
        safety: { type: Number, default: 0, min: 0, max: 5 },
        quality: { type: Number, default: 0, min: 0, max: 5 },
        cost: { type: Number, default: 0, min: 0, max: 5 },
        delivery: { type: Number, default: 0, min: 0, max: 5 },
        morale: { type: Number, default: 0, min: 0, max: 5 },
        productivity: { type: Number, default: 0, min: 0, max: 5 },
        environment: { type: Number, default: 0, min: 0, max: 5 },
        peopleDevelopment: { type: Number, default: 0, min: 0, max: 5 },
      },
      notes: { type: String, trim: true },
    },
    reviewNote: {
      type: String,
      trim: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    reviewedAt: {
      type: Date,
    },
    revisionHistory: [
      {
        title: { type: String },
        problem: { type: String },
        solution: { type: String },
        category: {
          type: String,
          enum: [...ALL_VALID_CATEGORIES],
        },
        workType: {
          type: String,
          enum: [...WORK_TYPES],
        },
        department: { type: Schema.Types.ObjectId, ref: "Department" },
        costEffective: {
          explanation: { type: String, trim: true },
          nominal: { type: Number, default: 0 },
        },
        images: {
          before: { type: String },
          after: { type: String },
          additional: [{ type: String }],
        },
        editedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

if (mongoose.models.Suggestion) {
  delete mongoose.models.Suggestion;
}
const Suggestion: Model<ISuggestion> = mongoose.model<ISuggestion>("Suggestion", SuggestionSchema);

export default Suggestion;
