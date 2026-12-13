import mongoose, { Types } from "mongoose";
import { formatInTimeZone } from "date-fns-tz";
import { UserModel } from "../../modules/auth/user.model.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";

function getTodayKey(): string {
  return formatInTimeZone(new Date(), env.APP_TIMEZONE, "yyyy-MM-dd");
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
 * Atomically increments the user's daily token consumption counter without rollover race conditions.
 */
export async function recordTokenUsage(userId: string | undefined, tokens: number): Promise<void> {
  if (!userId || !Types.ObjectId.isValid(userId) || tokens <= 0 || mongoose.connection.readyState !== 1) {
    return;
  }

  const todayKey = getTodayKey();
  const uid = new Types.ObjectId(userId);
  try {
    // 1. Atomic increment if dayKey already matches today
    const sameDayResult = await UserModel.updateOne(
      { _id: uid, "llmBudget.dayKey": todayKey },
      { $inc: { "llmBudget.tokensUsed": tokens } }
    );

    if (sameDayResult.matchedCount > 0) {
      return;
    }

    // 2. Atomic conditional rollover if dayKey differs from today
    const rolloverResult = await UserModel.updateOne(
      { _id: uid, "llmBudget.dayKey": { $ne: todayKey } },
      { $set: { "llmBudget.dayKey": todayKey, "llmBudget.tokensUsed": tokens } }
    );

    // 3. If a concurrent request just rolled over dayKey between step 1 and 2, increment atomically
    if (rolloverResult.matchedCount === 0) {
      await UserModel.updateOne(
        { _id: uid, "llmBudget.dayKey": todayKey },
        { $inc: { "llmBudget.tokensUsed": tokens } }
      );
    }
  } catch (err) {
    logger.warn({ err, userId }, "Failed to update user daily token budget counter");
  }
}
