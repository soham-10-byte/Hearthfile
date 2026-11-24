import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { UserModel } from "../modules/auth/user.model.js";
import { ApplianceModel } from "../modules/appliances/appliance.model.js";
import { logger } from "../lib/logger.js";

async function seed() {
  await mongoose.connect(env.MONGODB_URI);
  logger.info("Connected to database for seeding");

  const email = "demo@homevault.app";
  let user = await UserModel.findOne({ email });

  if (!user) {
    const passwordHash = await bcrypt.hash("Password123!", 12);
    user = await UserModel.create({
      email,
      name: "Priya Sharma",
      passwordHash,
      timezone: "Asia/Kolkata",
    });
    logger.info({ userId: user._id.toString() }, "Created demo user demo@homevault.app / Password123!");
  } else {
    logger.info({ userId: user._id.toString() }, "Demo user already exists");
  }

  // Clear existing demo appliances for this user to allow clean re-seeding
  await ApplianceModel.deleteMany({ userId: user._id });

  const now = new Date();

  const addDays = (days: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return d;
  };
  const addMonths = (months: number) => {
    const d = new Date(now);
    d.setMonth(d.getMonth() + months);
    return d;
  };

  const appliances = [
    {
      userId: user._id,
      name: "LG 7kg 5 Star Front Load Washing Machine",
      brand: "LG",
      model: "FHM1207ZDL",
      serialNumber: "LG-WM-8839201",
      category: "washing_machine",
      purchase: {
        date: addMonths(-10),
        seller: "Croma Retail",
        amount: 32990,
        currency: "INR",
        invoiceNumber: "CROMA-INV-2024-9182",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-10),
        endDate: addMonths(14),
        endDateSource: "printed",
        terms: "2 years comprehensive, 10 years on inverter direct drive motor",
      },
      remindersMuted: false,
    },
    {
      userId: user._id,
      name: "Daikin 1.5 Ton 5 Star Inverter Split AC",
      brand: "Daikin",
      model: "FTKM50U",
      serialNumber: "DKN-AC-559102",
      category: "ac",
      purchase: {
        date: addMonths(-12),
        seller: "Reliance Digital",
        amount: 45990,
        currency: "INR",
        invoiceNumber: "RD-2023-77192",
      },
      warranty: {
        durationMonths: 12,
        startDate: addMonths(-12),
        endDate: addDays(7), // Expiring soon in 7 days!
        endDateSource: "printed",
        terms: "1 year complete machine warranty, 5 years on PCB, 10 years on compressor",
      },
      remindersMuted: false,
    },
    {
      userId: user._id,
      name: "Samsung 253L 3 Star Frost Free Double Door Refrigerator",
      brand: "Samsung",
      model: "RT28C3053S8/HL",
      serialNumber: "SAM-REF-992144",
      category: "refrigerator",
      purchase: {
        date: addMonths(-6),
        seller: "Amazon India",
        amount: 24490,
        currency: "INR",
        invoiceNumber: "AMZN-IN-88219401",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-6),
        endDate: addMonths(18),
        endDateSource: "derived",
        terms: "1 year comprehensive warranty, 20 years on digital inverter compressor",
      },
      remindersMuted: false,
    },
    {
      userId: user._id,
      name: "Sony Bravia 55-inch 4K Ultra HD Smart LED Google TV",
      brand: "Sony",
      model: "KD-55X74L",
      serialNumber: "SNY-TV-449102",
      category: "tv",
      purchase: {
        date: addMonths(-26),
        seller: "Vijay Sales",
        amount: 57990,
        currency: "INR",
        invoiceNumber: "VS-INV-44129",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-26),
        endDate: addMonths(-2), // Expired 2 months ago
        endDateSource: "printed",
        terms: "1 year standard + 1 year extended panel warranty",
      },
      remindersMuted: false,
    },
    {
      userId: user._id,
      name: "IFB 20L Convection Microwave Oven",
      brand: "IFB",
      model: "20SC2",
      serialNumber: "IFB-MW-109283",
      category: "microwave",
      purchase: {
        date: addMonths(-4),
        seller: "Flipkart",
        amount: 10490,
        currency: "INR",
        invoiceNumber: "FLIP-INV-552199",
      },
      warranty: {
        durationMonths: 12,
        startDate: addMonths(-4),
        endDate: addMonths(8),
        endDateSource: "printed",
        terms: "1 year on machine + 3 years on magnetron & cavity",
      },
      remindersMuted: false,
    },
    {
      userId: user._id,
      name: "Kent Grand Plus RO+UV+UF Water Purifier",
      brand: "Kent",
      model: "Grand Plus 11001",
      serialNumber: "KNT-WP-772910",
      category: "water_purifier",
      purchase: {
        date: addMonths(-12),
        seller: "Kent Authorized Dealer",
        amount: 16500,
        currency: "INR",
        invoiceNumber: "KNT-RET-9102",
      },
      warranty: {
        durationMonths: 12,
        startDate: addMonths(-12),
        endDate: addDays(18), // Expiring in 18 days!
        endDateSource: "printed",
        terms: "1 year warranty + 3 years no service charge",
      },
      remindersMuted: false,
    },
    {
      userId: user._id,
      name: "Havells 25L Storage Water Heater (Geyser)",
      brand: "Havells",
      model: "Monza EC 25",
      serialNumber: "HVL-GY-338291",
      category: "geyser",
      purchase: {
        date: addMonths(-2),
        seller: "Local Electricals",
        amount: 8990,
        currency: "INR",
        invoiceNumber: "LE-2024-0012",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-2),
        endDate: addMonths(22),
        endDateSource: "printed",
        terms: "2 years comprehensive, 4 years on heating element, 7 years on inner tank",
      },
      remindersMuted: false,
    },
    {
      userId: user._id,
      name: "Philips HL7756/00 750W Mixer Grinder with 3 Jars",
      brand: "Philips",
      model: "HL7756/00",
      serialNumber: "PHL-MG-665512",
      category: "mixer_grinder",
      purchase: {
        date: addMonths(-36),
        seller: "Amazon India",
        amount: 3499,
        currency: "INR",
        invoiceNumber: "AMZN-IN-1192837",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-36),
        endDate: addMonths(-12), // Expired 12 months ago
        endDateSource: "printed",
        terms: "2 years comprehensive warranty on product",
      },
      remindersMuted: true,
    },
  ];

  await ApplianceModel.insertMany(appliances);
  logger.info({ count: appliances.length }, "Seeded 8 demo appliances across all status categories");

  await mongoose.disconnect();
  logger.info("Database connection closed");
}

seed().catch((err) => {
  logger.fatal({ err }, "Seed script failed");
  process.exit(1);
});
