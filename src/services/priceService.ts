require("dotenv").config(); // Load environment variables

import cleanPriceModel from "../models/cleaningPriceModel";
import priceModel from "../models/priceModel";
import { FilterQuery } from "mongoose";
const axios = require("axios");
const originDistance = "75430";
const SINGLETON_FILTER: FilterQuery<any> = {}; // we’ll use the first+only document

type ExtraServices = {
  packagingAllRooms: number;
  packagingKitchen: number;
  mounting: number;
};

type PricePayload = {
  pricePerKvm: number;
  travelFee: number;
  fixedPrice: number;
  extraServices: ExtraServices[]; // we’ll accept an array; use first entry
};

type ExtraServicesCleaning = {
  Persinner: number;
  ExtraBadrum: number;
  ExtraToalett: number;
  inglassadDusch: number;
};

type CleanPricePayload = {
  pricePerKvm: number;
  fixedPrice: number;
  extraServices: ExtraServicesCleaning[]; // use first entry
};

export const getPrices = async () => {
  return await priceModel.find();
};
export const getCleanPrices = async () => {
  return await cleanPriceModel.find();
};
export const seedInitialPrices = async () => {
  const prices = [
    {
      pricePerKvm: 50,
      travelFee: 10,
      fixedPrice: 2500,
      extraServices: [
        { packagingAllRooms: 25, packagingKitchen: 10, mounting: 10 },
      ],
    },
  ];
  const Allprices = await getPrices();

  if (Allprices.length === 0) {
    await priceModel.insertMany(prices);
  }
};

/**
 * Flyttstädning: fast pris efter RUT, kumulativ trappa.
 * Minimipris 1 750 kr; första 60 kvm 35 kr/kvm, 61–120 kvm 30 kr/kvm,
 * däröver 28 kr/kvm. Exempel: 50=1 750, 51=1 785, 70=2 400, 80=2 700,
 * 120=3 900, 150=4 740, 300=8 940. Exakt pris, ingen avrundning.
 * Samma formel som frontendens PriceCalculator – ändra alltid båda.
 * OBS: pricePerKvm/fixedPrice i databasen används inte längre för
 * grundpriset. Tillval är avskaffade – allt ingår (Ali 2026-12-28), extraServices returneras alltid som 0.
 */
export const calculateFlyttstadningPrice = (size: number): number => {
  const kvm = Number(size) || 0;
  const firstTier = Math.min(kvm, 60) * 35;
  const secondTier = Math.min(Math.max(kvm - 60, 0), 60) * 30;
  const thirdTier = Math.max(kvm - 120, 0) * 28;
  return Math.max(1750, firstTier + secondTier + thirdTier);
};

export const seedInitialPricesCleaning = async () => {
  const prices = [
    {
      // Legacy-fält, används ej för grundpriset (se ovan).
      pricePerKvm: 35,

      fixedPrice: 1750,
      extraServices: [
        {
          Persinner: 0,
          ExtraBadrum: 0,
          ExtraToalett: 0,
          inglassadDusch: 0,
        },
      ],
    },
  ];
  const Allprices = await getCleanPrices();

  if (Allprices.length === 0) {
    await cleanPriceModel.insertMany(prices);
  }
};

interface PriceParams {
  size: number;
  postNummer: string;
  postNummerTo: string;
}
export const calculatePrice = async ({
  size,
  postNummer,
  postNummerTo,
}: PriceParams) => {
  try {
    console.log("Starting calculatePrice function", postNummer, postNummerTo);

    // constants
    const FREE_KM = 31;

    console.log("Fetching prices from database");
    const prices = await priceModel
      .findOne(
        {},
        { pricePerKvm: 1, travelFee: 1, fixedPrice: 1, extraServices: 1 }
      )
      .lean();

    if (!prices) {
      console.error("Prices not found in database");
      return { data: "Prisdata saknas", statusCode: 500 };
    }

    console.log("Prices fetched successfully", prices);

    console.log("Fetching distance between postNummer and postNummerTo");
    const distance = await getDistance({ postNummer, postNummerTo });
    console.log("Distance fetched successfully", distance);

    console.log("Fetching distance between originDistance and postNummer");
    const originDistanceValue = await getDistance({
      postNummer: originDistance,
      postNummerTo: postNummer,
    });
    console.log("Origin distance fetched successfully", originDistanceValue);

    if (
      distance == null ||
      Number.isNaN(distance) ||
      originDistanceValue == null ||
      Number.isNaN(originDistanceValue)
    ) {
      console.error("Invalid distances fetched", {
        distance,
        originDistanceValue,
      });
      return { data: "Kontrollera Postnummer", statusCode: 404 };
    }

    // charge only for km above threshold
    const extraKmOut = Math.max(0, distance - FREE_KM);
    const extraKmBack = Math.max(0, originDistanceValue - FREE_KM);
    const extraKmCost = (extraKmOut + extraKmBack) * prices.travelFee;

    console.log("Extra KM cost calculated", extraKmCost);

    let movingPrice: number;

    if (size <= 50) {
      movingPrice = prices.fixedPrice + extraKmCost;
    } else {
      movingPrice = prices.pricePerKvm * size + extraKmCost;
    }

    const cleaning = await cleanPriceModel
      .findOne({}, { pricePerKvm: 1, fixedPrice: 1, extraServices: 1 })
      .lean();
    if (!cleaning) {
      console.error("Prices not found in database");
      return { data: "Prisdata saknas", statusCode: 500 };
    }

    const cleaningPrice = calculateFlyttstadningPrice(size);

    console.log("Moving price calculated", movingPrice);

    return {
      data: {
        movingPrice,
        extraServices: prices.extraServices ?? [],
        cleaningPrice,
        extraServicesCleaning: [{ Persinner: 0, ExtraBadrum: 0, ExtraToalett: 0, inglassadDusch: 0 }], // Allt ingår
        breakdown: {
          size,
          distanceOut: distance,
          distanceBack: originDistanceValue,
          chargedKm: extraKmOut + extraKmBack,
          kmRate: prices.travelFee,
          fixedPrice: size <= 50 ? prices.fixedPrice : 0,
          perKvm: size > 50 ? prices.pricePerKvm : 0,
          extraKmCost,
        },
      },
      statusCode: 200,
    };
  } catch (err) {
    console.error("Error in calculatePrice function", err);
    return { data: "Ett oväntat fel inträffade", statusCode: 500 };
  }
};

interface DistanceParams {
  postNummer: string;
  postNummerTo: string;
}

async function getDistance({ postNummer, postNummerTo }: DistanceParams) {
  if (!postNummer || !postNummerTo) {
    throw new Error("Postnummer och destination måste anges.");
  }

  const postalCodeRegex = /^\d{5}$/;
  if (
    !postalCodeRegex.test(postNummer) ||
    !postalCodeRegex.test(postNummerTo)
  ) {
    throw new Error(
      "Ogiltigt postnummerformat. Ange giltiga svenska postnummer."
    );
  }

  const apiKey = process.env.GOOGLE_API_KEY; // Use environment variable for API key
  const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${postNummer},Sweden&destinations=${postNummerTo}, Sweden&region=se&key=${apiKey}`;

  try {
    const response = await axios.get(url);
    console.log(response);

    if (response.data.rows[0].elements[0].status === "OK") {
      console.log(
        "Distance fetched successfully:",
        response.data.rows[0].elements[0].status
      );
      const distanceInMeters = response.data.rows[0].elements[0].distance.value;

      console.log("Distance in kilometers:", distanceInMeters / 1000);
      return distanceInMeters / 1000; // Convert meters to kilometers
    } else {
      console.error("Google API Error: Invalid response structure or status");
      throw new Error("Ogiltiga postnummer eller API-kvot överskriden.");
    }
  } catch (error) {
    console.error("Error fetching distance:", error);
    throw new Error("Kunde inte hämta avståndet. Kontrollera postnumren.");
  }
}

interface calculateCleaning {
  size: number;
}

export const calculatePriceCleaning = async ({ size }: calculateCleaning) => {
  try {
    const prices = await cleanPriceModel
      .findOne({}, { pricePerKvm: 1, fixedPrice: 1, extraServices: 1 })
      .lean();
    if (!prices) {
      return { data: "Prisdata saknas", statusCode: 500 };
    }
    console.log(size);

    const cleaningPrice = calculateFlyttstadningPrice(size);

    return {
      data: { cleaningPrice, extraServices: [{ Persinner: 0, ExtraBadrum: 0, ExtraToalett: 0, inglassadDusch: 0 }] }, // Allt ingår
      statusCode: 200,
    };
  } catch (err) {
    console.error("Error in calculatePrice function", err);
    return { data: "Ett oväntat fel inträffade", statusCode: 500 };
  }
};

export async function getOrCreatePrice() {
  let doc: any = await priceModel.findOne(SINGLETON_FILTER).lean();
  if (!doc) {
    const saved = await new priceModel({
      pricePerKvm: 0,
      travelFee: 0,
      fixedPrice: 0,
      extraServices: [
        { packagingAllRooms: 0, packagingKitchen: 0, mounting: 0 },
      ],
    }).save();
    doc = saved.toObject() as any;
  }
  return doc;
}

export async function updatePrice(payload: PricePayload) {
  // Basic sanity checks
  const esc = payload.extraServices?.[0] ?? {
    packagingAllRooms: 0,
    packagingKitchen: 0,
    mounting: 0,
  };

  const update = {
    pricePerKvm: Number(payload.pricePerKvm) || 0,
    travelFee: Number(payload.travelFee) || 0,
    fixedPrice: Number(payload.fixedPrice) || 0,
    extraServices: [
      {
        packagingAllRooms: Number(esc.packagingAllRooms) || 0,
        packagingKitchen: Number(esc.packagingKitchen) || 0,
        mounting: Number(esc.mounting) || 0,
      },
    ],
  };

  const doc = await priceModel
    .findOneAndUpdate(SINGLETON_FILTER, update, { new: true, upsert: true })
    .lean();

  return doc;
}

export async function getOrCreateCleanPrice() {
  let doc = await cleanPriceModel.findOne(SINGLETON_FILTER).lean();
  if (!doc) {
    const saved = await new cleanPriceModel({
      pricePerKvm: 0,
      fixedPrice: 0,
      extraServices: [
        { Persinner: 0, ExtraBadrum: 0, ExtraToalett: 0, inglassadDusch: 0 },
      ],
    }).save();
    doc = saved.toObject() as any;
  }
  return doc;
}

export async function updateCleanPrice(payload: CleanPricePayload) {
  const es = payload.extraServices?.[0] ?? {
    Persinner: 0,
    ExtraBadrum: 0,
    ExtraToalett: 0,
    inglassadDusch: 0,
  };

  void es; // tillval avskaffade
  const update = {
    pricePerKvm: Number(payload.pricePerKvm) || 0,
    fixedPrice: Number(payload.fixedPrice) || 0,
    extraServices: [
      {
        Persinner: 0, // Allt ingår
        ExtraBadrum: 0,
        ExtraToalett: 0,
        inglassadDusch: 0,
      },
    ],
  };

  const doc = await cleanPriceModel
    .findOneAndUpdate(SINGLETON_FILTER, update, { new: true, upsert: true })
    .lean();

  return doc;
}
