import bcrypt from "bcryptjs";
import { UserModel, IUser } from "./user.model.js";
import { RegisterInput, LoginInput } from "@homevault/shared";
import { AppError } from "../../lib/errors.js";
import { signToken } from "./jwt.js";

const BCRYPT_ROUNDS = 12; // Enforcing Rule C3 (cost 12+)

export interface AuthResult {
  user: {
    id: string;
    email: string;
    name: string;
    timezone: string;
    settings: IUser["settings"];
  };
  token: string;
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const existing = await UserModel.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new AppError("VALIDATION_ERROR", "An account with this email address already exists.", 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const user = await UserModel.create({
    email: input.email.toLowerCase(),
    passwordHash,
    name: input.name,
  });

  const token = signToken({
    userId: user._id.toString(),
    email: user.email,
    tokenVersion: user.tokenVersion ?? 0,
  });

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      timezone: user.timezone,
      settings: user.settings,
    },
    token,
  };
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const user = await UserModel.findOne({ email: input.email.toLowerCase() });
  if (!user || !user.passwordHash) {
    throw AppError.unauthenticated("Invalid email or password");
  }

  const matches = await bcrypt.compare(input.password, user.passwordHash);
  if (!matches) {
    throw AppError.unauthenticated("Invalid email or password");
  }

  const token = signToken({
    userId: user._id.toString(),
    email: user.email,
    tokenVersion: user.tokenVersion ?? 0,
  });

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      timezone: user.timezone,
      settings: user.settings,
    },
    token,
  };
}

export async function getCurrentUser(userId: string) {
  const user = await UserModel.findById(userId).select("-passwordHash").lean();
  if (!user) {
    throw AppError.notFound("User not found");
  }

  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    timezone: user.timezone,
    settings: user.settings,
    createdAt: user.createdAt,
  };
}

/**
 * Finds or auto-provisions an internal MongoDB user record for an authenticated Clerk user.
 * Links by clerkId first, then safely links an existing email account if found.
 */
export async function findOrCreateUserByClerkId(params: {
  clerkId: string;
  email: string;
  name: string;
}): Promise<IUser> {
  const { clerkId, email, name } = params;
  const normalizedEmail = email.toLowerCase().trim();

  let user = await UserModel.findOne({ clerkId });
  if (user) {
    return user;
  }

  // Link existing account matching verified Clerk email only if not already bound to another Clerk user
  user = await UserModel.findOne({ email: normalizedEmail });
  if (user) {
    if (user.clerkId && user.clerkId !== clerkId) {
      throw new AppError("VALIDATION_ERROR", "This email is already linked to a different Clerk account.", 409);
    }
    user.clerkId = clerkId;
    await user.save();
    return user;
  }

  user = await UserModel.create({
    clerkId,
    email: normalizedEmail,
    name: name.trim() || normalizedEmail.split("@")[0] || "Hearthfile User",
  });

  return user;
}
