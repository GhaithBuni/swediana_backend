// server/models/CleaningBooking.ts
import mongoose, { Schema, Document } from "mongoose";

const YES_NO = ["JA", "NEJ"] as const;
type YesNo = (typeof YES_NO)[number];
type HomeType = "lagenhet" | "Hus" | "forrad" | "kontor";
type Access = "stairs" | "elevator" | "large-elevator";

export interface ICleaningAddress {
  postcode: string;
  homeType: HomeType;
  floor: string; // "1".."10+"
  access: Access;
  parkingDistance: number;
}

export interface ICleaningBooking extends Document {
  bookingNumber: number; // Auto-incrementing booking number
  // inputs
  size: number; // m²
  address: ICleaningAddress; // one address for cleaning
  discountCode?: string; // the actual code used (e.g., "SUMMER2024")
  discountCodeId?: mongoose.Types.ObjectId; // reference to DiscountCode
  discountAmount?: number; // calculated discount amount applied

  // extras (fixed/qty)
  Persienner?: number; // quantity
  badrum?: YesNo;
  toalett?: YesNo;
  Inglasadduschhörna?: YesNo;

  // customer
  name: string;
  email: string;
  phone?: string;
  personalNumber?: string;
  message?: string;
  addressStreet: string;
  apartmentKeys?: "Jag ska lämna nycklarna til er" | "Jag ska vara hemma";
  cleanType?: string;

  // schedule
  date: Date;
  time: string;

  // snapshot of the pricing UI
  priceDetails?: {
    lines: Array<{ key: string; label: string; amount: number; meta?: string }>;
    totals: {
      base: number;
      extras: number;
      subtotal: number; // add this
      discount: number; // add this
      grandTotal: number;
    };
  };

  status: "pending" | "confirmed" | "cancelled";
  scriveDocumentId?: string;
  signingUrl?: string;
  signingStatus?: string;
  signedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<ICleaningAddress>(
  {
    postcode: { type: String, required: true, trim: true },
    homeType: {
      type: String,
      enum: ["lagenhet", "Hus", "forrad", "kontor"],
    },
    floor: { type: String },
    access: {
      type: String,
      enum: ["stairs", "elevator", "large-elevator"],
    },
    parkingDistance: { type: Number },
  },
  { _id: false },
);

const CleaningBookingSchema = new Schema<ICleaningBooking>(
  {
    bookingNumber: { type: Number, unique: true },
    size: { type: Number, required: true },
    address: { type: AddressSchema, required: true },

    Persienner: { type: Number, default: 0 },
    badrum: { type: String, enum: YES_NO, default: "NEJ" },
    toalett: { type: String, enum: YES_NO, default: "NEJ" },
    Inglasadduschhörna: { type: String, enum: YES_NO, default: "NEJ" },

    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true },
    personalNumber: { type: String, required: true },
    message: { type: String, trim: true },
    addressStreet: { type: String, required: true },
    discountCode: { type: String, uppercase: true, trim: true },
    discountCodeId: { type: Schema.Types.ObjectId, ref: "DiscountCode" },
    discountAmount: { type: Number, default: 0 },
    apartmentKeys: {
      type: String,
      enum: ["Jag ska lämna nycklarna til er", "Jag ska vara hemma"],
      trim: true,
    },
    cleanType: { type: String, trim: true, required: true },

    date: { type: Date, required: true },
    time: { type: String },

    priceDetails: {
      lines: [{ key: String, label: String, amount: Number, meta: String }],
      totals: {
        base: Number,
        extras: Number,
        subtotal: Number,
        discount: Number,
        grandTotal: Number,
      },
    },

    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
    },
    scriveDocumentId: { type: String },
    signingUrl: { type: String },
    signingStatus: { type: String },
    signedAt: { type: Date },
  },
  { timestamps: true },
);

// Pre-save hook to auto-increment bookingNumber
CleaningBookingSchema.pre("save", async function (next) {
  if (this.isNew) {
    try {
      // Find the highest booking number
      const lastBooking = await mongoose
        .model<ICleaningBooking>("CleaningBooking")
        .findOne()
        .sort({ bookingNumber: -1 })
        .select("bookingNumber")
        .lean();

      // Set the next booking number
      this.bookingNumber = (lastBooking?.bookingNumber || 0) + 1;
      next();
    } catch (error) {
      next(error as Error);
    }
  } else {
    next();
  }
});

// Create index on bookingNumber for faster lookups
CleaningBookingSchema.index({ bookingNumber: 1 });

const CleaningBookingModel =
  mongoose.models.CleaningBooking ||
  mongoose.model<ICleaningBooking>("CleaningBooking", CleaningBookingSchema);

export default CleaningBookingModel;
