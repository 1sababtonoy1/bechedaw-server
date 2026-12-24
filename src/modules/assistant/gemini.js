import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

const MAIN_TIMEOUT_MS = 8000;
const FALLBACK_TIMEOUT_MS = 12000;
// After the main model fails, go straight to the fallback for a while, so
// every message does not wait for the same timeout.
const COOLDOWN_MS = 2 * 60 * 1000;
let skipMainUntil = 0;

const ai = env.geminiApiKey ? new GoogleGenAI({ apiKey: env.geminiApiKey }) : null;
const unavailable = () =>
  new ApiError(503, 'The assistant is busy right now. Please try again in a moment.');

// Asks Gemini for JSON in the given shape, on the main model or the fallback.
export async function generateJson({ system, messages, schema }) {
  if (!ai || !env.geminiModel) throw unavailable();

  // The fallback gets a second try, because short overloads are common.
  const models = [env.geminiModel, env.geminiFallbackModel, env.geminiFallbackModel].slice(
    Date.now() < skipMainUntil ? 1 : 0,
  );
  for (const [index, model] of models.entries()) {
    try {
      if (model === models[index - 1]) await new Promise((resolve) => setTimeout(resolve, 1000));
      const response = await ai.models.generateContent({
        model,
        contents: messages.map(({ role, content }) => ({
          role: role === 'assistant' ? 'model' : 'user',
          parts: [{ text: content }],
        })),
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
          thinkingConfig: { thinkingLevel: 'LOW' },
          abortSignal: AbortSignal.timeout(
            model === env.geminiModel ? MAIN_TIMEOUT_MS : FALLBACK_TIMEOUT_MS,
          ),
          httpOptions: { retryOptions: { attempts: 1 } },
        },
      });
      return JSON.parse(response.text);
    } catch (error) {
      console.error(`Gemini model ${model} failed:`, error.status ?? error.name);
      if (model === env.geminiModel) skipMainUntil = Date.now() + COOLDOWN_MS;
    }
  }
  throw unavailable();
}
