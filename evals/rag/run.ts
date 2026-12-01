import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { ChunkModel } from "../../server/src/modules/chunks/chunk.model.js";
import { retrieve } from "../../server/src/modules/chunks/vector.service.js";
import { executeRagStream } from "../../server/src/ai/pipelines/rag.js";
import { getLlmGateway, setLlmGateway, MockGateway } from "../../server/src/ai/gateway/index.js";

interface ManualFixture {
  key: string;
  brand: string;
  model: string;
  category: string;
  pages: Array<{ page: number; section: string; text: string }>;
}

interface RagQaItem {
  id: string;
  manualKey: string;
  question: string;
  expectedPage: number;
  expectedKeywords: string[];
}

export interface RagEvalReport {
  provider: string;
  totalQuestions: number;
  hitAt1: number;
  hitAt5: number;
  mrr: number;
  citationCorrectness: number;
  faithfulness: number;
  avgLatencyMs: number;
}

export async function runRagEval(liveMode: boolean): Promise<RagEvalReport> {
  const datasetPath = path.resolve(process.cwd(), "evals/rag/dataset.json");
  const raw = await fs.readFile(datasetPath, "utf-8");
  const dataset: { manuals: ManualFixture[]; qa: RagQaItem[] } = JSON.parse(raw);

  if (!liveMode) {
    setLlmGateway(new MockGateway());
  }
  const gateway = getLlmGateway();

  await ChunkModel.deleteMany({});

  const evalUserId = new mongoose.Types.ObjectId().toString();
  const manualMap = new Map<string, { applianceId: string; brand: string; model: string }>();

  // Index each manual's pages via gateway embeddings
  for (const manual of dataset.manuals) {
    const applianceId = new mongoose.Types.ObjectId().toString();
    const documentId = new mongoose.Types.ObjectId();
    manualMap.set(manual.key, { applianceId, brand: manual.brand, model: manual.model });

    const texts = manual.pages.map((p) => `[${manual.brand} ${manual.model} - ${p.section}]\n${p.text}`);
    const { vectors } = await gateway.embed({
      texts,
      kind: "document",
      userId: evalUserId,
      requestId: `eval-index-${manual.key}`,
    });

    await ChunkModel.insertMany(
      manual.pages.map((p, idx) => ({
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

  let hits1 = 0;
  let hits5 = 0;
  let rrSum = 0;
  let citationCorrectCount = 0;
  let faithfulCount = 0;
  let totalLatency = 0;

  for (const item of dataset.qa) {
    const manualMeta = manualMap.get(item.manualKey)!;
    const start = Date.now();

    const chunks = await retrieve({
      userId: evalUserId,
      applianceId: manualMeta.applianceId,
      query: item.question,
      topK: 5,
      requestId: `eval-rag-${item.id}`,
    });

    const rankIdx = chunks.findIndex((c) => c.page === item.expectedPage);
    if (rankIdx === 0) hits1++;
    if (rankIdx >= 0 && rankIdx < 5) {
      hits5++;
      rrSum += 1 / (rankIdx + 1);
    }

    // Run RAG pipeline to inspect citations & faithfulness
    let answerText = "";
    const emittedCitations: Array<{ page: number; text: string }> = [];

    for await (const evt of executeRagStream({
      userId: evalUserId,
      applianceId: manualMeta.applianceId,
      brand: manualMeta.brand,
      model: manualMeta.model,
      query: item.question,
      requestId: `eval-rag-stream-${item.id}`,
    })) {
      if (evt.type === "token" && evt.token) answerText += evt.token;
      if (evt.type === "citation" && evt.citation) emittedCitations.push(evt.citation);
      if (evt.type === "done" && evt.fullText) answerText = evt.fullText;
    }

    totalLatency += Date.now() - start;

    // Citation correctness: did cited/emitted chunks include the gold page?
    if (emittedCitations.some((c) => c.page === item.expectedPage)) {
      citationCorrectCount++;
    }

    // Faithfulness check: answer is non-empty and if keywords exist in top chunk, grounded citations were used
    const topChunkText = chunks[0]?.text?.toLowerCase() || "";
    const keywordPresentInSource = item.expectedKeywords.some((kw) => topChunkText.includes(kw.toLowerCase()));
    if (emittedCitations.length > 0 && answerText.length > 10 && (liveMode ? answerText.toLowerCase().includes(item.expectedKeywords[0].toLowerCase()) : keywordPresentInSource)) {
      faithfulCount++;
    }
  }

  await ChunkModel.deleteMany({});

  const n = dataset.qa.length;
  const pct = (c: number) => Number(((c / n) * 100).toFixed(1));

  return {
    provider: liveMode ? "gemini" : "mock",
    totalQuestions: n,
    hitAt1: pct(hits1),
    hitAt5: pct(hits5),
    mrr: Number((rrSum / n).toFixed(3)),
    citationCorrectness: pct(citationCorrectCount),
    faithfulness: pct(faithfulCount),
    avgLatencyMs: Number((totalLatency / n).toFixed(1)),
  };
}
