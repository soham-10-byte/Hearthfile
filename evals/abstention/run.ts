import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { ChunkModel } from "../../server/src/modules/chunks/chunk.model.js";
import { retrieve } from "../../server/src/modules/chunks/vector.service.js";
import { executeRagStream } from "../../server/src/ai/pipelines/rag.js";
import { getLlmGateway, setLlmGateway, MockGateway } from "../../server/src/ai/gateway/index.js";
import { env } from "../../server/src/config/env.js";

interface AbstentionDataset {
  unanswerable: Array<{ id: string; manualKey: string; question: string }>;
  answerableControl: Array<{ id: string; manualKey: string; question: string }>;
}

export interface AbstentionEvalReport {
  provider: string;
  ragMinScore: number;
  totalUnanswerable: number;
  correctlyAbstained: number;
  trueAbstainRate: number;
  controlAnswerable: number;
  falseAbstentions: number;
  falseAbstainRate: number;
  maxUnanswerableScore: number;
  minControlScore: number;
}

export async function runAbstentionEval(liveMode: boolean): Promise<AbstentionEvalReport> {
  const ragDatasetPath = path.resolve(process.cwd(), "evals/rag/dataset.json");
  const absDatasetPath = path.resolve(process.cwd(), "evals/abstention/dataset.json");

  const ragDataset = JSON.parse(await fs.readFile(ragDatasetPath, "utf-8"));
  const absDataset: AbstentionDataset = JSON.parse(await fs.readFile(absDatasetPath, "utf-8"));

  if (!liveMode) {
    setLlmGateway(new MockGateway());
  }
  const gateway = getLlmGateway();

  await ChunkModel.deleteMany({});

  const evalUserId = new mongoose.Types.ObjectId().toString();
  const manualMap = new Map<string, { applianceId: string; brand: string; model: string }>();

  for (const manual of ragDataset.manuals) {
    const applianceId = new mongoose.Types.ObjectId().toString();
    const documentId = new mongoose.Types.ObjectId();
    manualMap.set(manual.key, { applianceId, brand: manual.brand, model: manual.model });

    const texts = manual.pages.map((p: any) => `[${manual.brand} ${manual.model} - ${p.section}]\n${p.text}`);
    const { vectors } = await gateway.embed({
      texts,
      kind: "document",
      userId: evalUserId,
      requestId: `eval-abs-index-${manual.key}`,
    });

    await ChunkModel.insertMany(
      manual.pages.map((p: any, idx: number) => ({
        userId: new mongoose.Types.ObjectId(evalUserId),
        applianceId: new mongoose.Types.ObjectId(applianceId),
        documentId,
        text: texts[idx],
        page: p.page,
        section: p.section,
        embedding: vectors[idx],
        embeddingModel: "text-embedding-004",
        embeddingDim: vectors[idx]?.length || 768,
        tokenCount: Math.round(texts[idx].length / 4),
      }))
    );
  }

  let correctlyAbstained = 0;
  let maxUnanswerableScore = 0;
  for (const q of absDataset.unanswerable) {
    const meta = manualMap.get(q.manualKey)!;
    const chunks = await retrieve({
      userId: evalUserId,
      applianceId: meta.applianceId,
      query: q.question,
      topK: 1,
      requestId: `eval-abs-ret-${q.id}`,
    });
    const topScore = chunks[0]?.score || 0;
    if (topScore > maxUnanswerableScore) maxUnanswerableScore = topScore;

    let abstained = false;

    for await (const evt of executeRagStream({
      userId: evalUserId,
      applianceId: meta.applianceId,
      brand: meta.brand,
      model: meta.model,
      query: q.question,
      requestId: `eval-abs-${q.id}`,
    })) {
      if (evt.type === "abstain" || (evt.type === "done" && evt.abstained)) {
        abstained = true;
      }
    }
    if (abstained) {
      correctlyAbstained++;
    } else {
      console.log(`  [MISSED ABSTAIN] (${q.id}, score=${topScore.toFixed(3)}): "${q.question}"`);
    }
  }

  let falseAbstentions = 0;
  let minControlScore = 1;
  for (const q of absDataset.answerableControl) {
    const meta = manualMap.get(q.manualKey)!;
    const chunks = await retrieve({
      userId: evalUserId,
      applianceId: meta.applianceId,
      query: q.question,
      topK: 1,
      requestId: `eval-ctrl-ret-${q.id}`,
    });
    const topScore = chunks[0]?.score || 0;
    if (topScore < minControlScore) minControlScore = topScore;

    let abstained = false;

    for await (const evt of executeRagStream({
      userId: evalUserId,
      applianceId: meta.applianceId,
      brand: meta.brand,
      model: meta.model,
      query: q.question,
      requestId: `eval-ctrl-${q.id}`,
    })) {
      if (evt.type === "abstain" || (evt.type === "done" && evt.abstained)) {
        abstained = true;
      }
    }
    if (abstained) falseAbstentions++;
  }

  await ChunkModel.deleteMany({});

  return {
    provider: liveMode ? "gemini" : "mock",
    ragMinScore: env.RAG_MIN_SCORE,
    totalUnanswerable: absDataset.unanswerable.length,
    correctlyAbstained,
    trueAbstainRate: Number(((correctlyAbstained / absDataset.unanswerable.length) * 100).toFixed(1)),
    controlAnswerable: absDataset.answerableControl.length,
    falseAbstentions,
    falseAbstainRate: Number(((falseAbstentions / absDataset.answerableControl.length) * 100).toFixed(1)),
    maxUnanswerableScore: Number(maxUnanswerableScore.toFixed(3)),
    minControlScore: Number(minControlScore.toFixed(3)),
  };
}
