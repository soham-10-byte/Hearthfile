import mongoose, { Types } from "mongoose";
import { UserModel } from "../../modules/auth/user.model.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Checks whether the user still has remaining daily LLM token budget.
 * Throws AppError.budgetExceeded (HTTP 429) when exhausted per Rule E11 and NFR-5.
 */
export async function checkDailyTokenBudget(userId?: string): Promise<void> {
  if (!userId || !Types.ObjectId.isValid(userId) || mongoose.connection.readyState !== 1) {
    return;
  }

  const user = await UserModel.findById(userId).select("llmBudget").lean();
  if (!user) return;

  const todayKey = getTodayKey();
  if (user.llmBudget?.dayKey === todayKey && (user.llmBudget?.tokensUsed || 0) >= env.USER_DAILY_TOKEN_BUDGET) {
    logger.warn({ userId, tokensUsed: user.llmBudget.tokensUsed, limit: env.USER_DAILY_TOKEN_BUDGET }, "User exceeded daily LLM token budget");
    throw AppError.budgetExceeded("Daily AI limit reached; resets tomorrow");
  }
}

/**
 * Atomically increments the user's daily token consumption counter.
 */
export async function recordTokenUsage(userId: string | undefined, tokens: number): Promise<void> {
  if (!userId || !Types.ObjectId.isValid(userId) || tokens <= 0 || mongoose.connection.readyState !== 1) {
    return;
  }

  const todayKey = getTodayKey();
  try {
    const user = await UserModel.findById(userId).select("llmBudget").lean();
    if (!user) return;

    if (user.llmBudget?.dayKey === todayKey) {
      await UserModel.updateOne(
        { _id: new Types.ObjectId(userId) },
        { $inc: { "llmBudget.tokensUsed": tokens } }
      );
    } else {
      await UserModel.updateOne(
        { _id: new Types.ObjectId(userId) },
        { $set: { "llmBudget.dayKey": todayKey, "llmBudget.tokensUsed": tokens } }
      );
    }
  } catch (err) {
    logger.warn({ err, userId }, "Failed to update user daily token budget counter");
  }
}
