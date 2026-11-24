import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.data/**",
      "**/coverage/**",
    ],
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
    },
    rules: {
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { "argsIgnorePattern": "^_" }],
      // Mandatory Rule E1: Provider SDKs must not be imported anywhere outside server/src/ai/gateway
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@google/generative-ai",
              message: "LLM Provider SDKs can only be imported in server/src/ai/gateway.",
            },
            {
              name: "@google/genai",
              message: "LLM Provider SDKs can only be imported in server/src/ai/gateway.",
            },
            {
              name: "@anthropic-ai/sdk",
              message: "LLM Provider SDKs can only be imported in server/src/ai/gateway.",
            },
            {
              name: "openai",
              message: "LLM Provider SDKs can only be imported in server/src/ai/gateway.",
            },
          ],
        },
      ],
    },
  },
  // Allow gateway files to import provider SDKs
  {
    files: ["server/src/ai/gateway/**"],
    rules: {
      "no-restricted-imports": "off",
    },
  },
];
