import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { env } from "../server/src/config/env.js";
import { runExtractionEval } from "./extraction/run.js";
import { runRagEval } from "./rag/run.js";
import { runAbstentionEval } from "./abstention/run.js";

const EVAL_DB_URI = "mongodb://localhost:27017/homevault_eval";

async function main() {
  const liveMode = process.env.EVAL_LIVE === "true" && Boolean(env.LLM_API_KEY);
  console.log(`\n=============================================================`);
  console.log(` HomeVault AI Evaluation Suite (Mode: ${liveMode ? "LIVE GEMINI" : "OFFLINE MOCK"})`);
  console.log(`=============================================================\n`);

  await mongoose.connect(EVAL_DB_URI);
  await mongoose.connection.dropDatabase();

  try {
    console.log("1. Running Extraction Eval (30 synthetic invoices/warranty cards)...");
    const extraction = await runExtractionEval(liveMode);

    console.log("2. Running RAG Retrieval & Grounding Eval (30 QA items over 3 manuals)...");
    const rag = await runRagEval(liveMode);

    console.log("3. Running Abstention Eval (15 unanswerable + 3 control queries)...");
    const abstention = await runAbstentionEval(liveMode);

    const report = {
      timestamp: new Date().toISOString(),
      mode: liveMode ? "live" : "mock",
      extraction,
      rag,
      abstention,
    };

    const resultsDir = path.resolve(process.cwd(), "evals/results");
    await fs.mkdir(resultsDir, { recursive: true });
    await fs.writeFile(path.join(resultsDir, "latest.json"), JSON.stringify(report, null, 2));

    console.log("\n--- EXTRACTION RESULTS ---");
    console.table({
      Provider: extraction.provider,
      Documents: extraction.totalDocuments,
      "Brand %": `${extraction.fieldAccuracy.brand}%`,
      "Model %": `${extraction.fieldAccuracy.model}%`,
      "Serial %": `${extraction.fieldAccuracy.serialNumber}%`,
      "Purchase Date %": `${extraction.fieldAccuracy.purchaseDate}%`,
      "Warranty Months %": `${extraction.fieldAccuracy.warrantyMonths}%`,
      "Overall Key Fields %": `${extraction.fieldAccuracy.overallKeyFields}%`,
      "Avg Latency (ms)": extraction.avgLatencyMs,
    });

    console.log("\n--- RAG RETRIEVAL & CITATION RESULTS ---");
    console.table({
      Provider: rag.provider,
      Questions: rag.totalQuestions,
      "Hit@1 %": `${rag.hitAt1}%`,
      "Hit@5 %": `${rag.hitAt5}%`,
      MRR: rag.mrr,
      "Citation Correctness %": `${rag.citationCorrectness}%`,
      "Faithfulness %": `${rag.faithfulness}%`,
      "Avg Latency (ms)": rag.avgLatencyMs,
    });

    console.log("\n--- ABSTENTION RESULTS ---");
    console.table({
      Provider: abstention.provider,
      "RAG_MIN_SCORE": abstention.ragMinScore,
      Unanswerable: abstention.totalUnanswerable,
      "Correctly Abstained": abstention.correctlyAbstained,
      "True Abstention %": `${abstention.trueAbstainRate}%`,
      "False Abstention %": `${abstention.falseAbstainRate}%`,
      "Max Unanswerable Score": abstention.maxUnanswerableScore,
      "Min Control Score": abstention.minControlScore,
    });

    console.log(`\nSaved JSON report to evals/results/latest.json\n`);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Eval runner failed:", err);
  process.exit(1);
});
