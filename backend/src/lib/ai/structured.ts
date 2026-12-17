import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { logger } from '../logger.js';

let geminiClient: GoogleGenAI | null = null;
let openaiClient: OpenAI | null = null;

// In-memory daily token budget counter (resets on UTC date change)
let budgetDate = new Date().toISOString().slice(0, 10);
let tokensUsedToday = 0;

function resetBudgetIfNeeded(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== budgetDate) {
    budgetDate = today;
    tokensUsedToday = 0;
  }
}

export function getAiQuotaStatus(): {
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  tokensUsedToday: number;
  dailyBudget: number;
  budgetRemaining: number;
} {
  resetBudgetIfNeeded();
  return {
    geminiConfigured: Boolean(env.GEMINI_API_KEY),
    openaiConfigured: Boolean(env.OPENAI_API_KEY),
    tokensUsedToday,
    dailyBudget: env.GEMINI_DAILY_TOKEN_BUDGET,
    budgetRemaining: Math.max(0, env.GEMINI_DAILY_TOKEN_BUDGET - tokensUsedToday),
  };
}

function getGemini(): GoogleGenAI | null {
  if (!env.GEMINI_API_KEY) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return geminiClient;
}

function getOpenAI(): OpenAI | null {
  if (!env.OPENAI_API_KEY) return null;
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }
  return openaiClient;
}

export interface StructuredCallOptions<T> {
  model?: string;
  systemInstruction: string;
  contents: string;
  responseJsonSchema?: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  maxRetries?: number;
  temperature?: number;
}

export class AiQuotaExceededError extends Error {
  constructor() {
    super('Daily AI token budget exceeded');
    this.name = 'AiQuotaExceededError';
  }
}

export class AiUnavailableError extends Error {
  constructor(message = 'No AI provider API key configured (GEMINI_API_KEY / OPENAI_API_KEY)') {
    super(message);
    this.name = 'AiUnavailableError';
  }
}

export async function generateStructured<T>(opts: StructuredCallOptions<T>): Promise<T> {
  resetBudgetIfNeeded();
  if (tokensUsedToday >= env.GEMINI_DAILY_TOKEN_BUDGET) {
    throw new AiQuotaExceededError();
  }

  const gemini = getGemini();
  const openai = getOpenAI();

  if (!gemini && !openai) {
    throw new AiUnavailableError();
  }

  const {
    model = env.GEMINI_PRIMARY_MODEL,
    systemInstruction,
    contents,
    responseJsonSchema,
    zodSchema,
    maxRetries = 2,
    temperature = 0.2,
  } = opts;

  let lastError: unknown;

  // Primary: Google Gemini
  if (gemini) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await gemini.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            ...(responseJsonSchema ? { responseJsonSchema } : {}),
            temperature,
          },
        });

        const usage = response.usageMetadata?.totalTokenCount ?? 0;
        tokensUsedToday += usage;

        const rawText = response.text?.trim();
        if (!rawText) {
          throw new Error('Empty response.text from Gemini');
        }
        const parsed = JSON.parse(rawText);
        return zodSchema.parse(parsed);
      } catch (err) {
        lastError = err;
        logger.warn({ err, attempt, model }, 'Gemini structured call attempt failed');
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
        }
      }
    }
  }

  // Secondary fallback: OpenAI
  if (openai) {
    try {
      const completion = await openai.chat.completions.create({
        model: env.OPENAI_FALLBACK_MODEL,
        temperature,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${systemInstruction}\nReturn valid JSON matching the requested schema.`,
          },
          { role: 'user', content: contents },
        ],
      });
      tokensUsedToday += completion.usage?.total_tokens ?? 0;
      const rawText = completion.choices[0]?.message?.content?.trim();
      if (!rawText) {
        throw new Error('Empty response from OpenAI fallback');
      }
      const parsed = JSON.parse(rawText);
      return zodSchema.parse(parsed);
    } catch (err) {
      lastError = err;
      logger.error({ err }, 'OpenAI fallback structured call failed');
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
