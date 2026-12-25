import OpenAI from 'openai';
import 'server-only';

export class AiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigurationError';
  }
}

let client: OpenAI | null = null;

// Created on first use so a missing key fails with a clear message instead of
// the SDK's generic authentication error
const getClient = () => {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new AiConfigurationError(
      'OPENROUTER_API_KEY is not set, so recipes cannot be parsed with AI',
    );
  }

  client ??= new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey,
  });

  return client;
};

const recipeSchema = {
  type: 'object',
  properties: {
    category: { type: 'string' },
    cuisine: { type: 'string' },
    keywords: { type: 'string' },
    name: { type: 'string' },
    description: { type: 'string' },
    ingredients: {
      type: 'array',
      items: { type: 'string' },
    },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          text: { type: 'string' },
          section: { type: 'string' },
        },
        required: ['label', 'text'],
        additionalProperties: false,
      },
    },
    url: { type: 'string' },
  },
  required: [
    'category',
    'cuisine',
    'keywords',
    'name',
    'description',
    'ingredients',
    'steps',
    'url',
  ],
  additionalProperties: false,
};

type ModelConfig = {
  model: string;
  // OpenRouter-specific, so not part of the OpenAI SDK's types
  reasoning?: { effort: 'low' };
};

// Tried in order. OpenRouter retires and rate limits free models without
// notice, so keep at least two from different providers. Current list:
// https://openrouter.ai/models?q=free
const MODELS: ModelConfig[] = [
  { model: 'google/gemma-4-31b-it:free' },
  // Always reasons, at maximum effort unless told otherwise
  { model: 'z-ai/glm-5.3:free', reasoning: { effort: 'low' } },
];

const REQUEST_TIMEOUT_MS = 60_000;

const askModel = async (config: ModelConfig, prompt: string) => {
  const response = await getClient().chat.completions.create(
    {
      ...config,
      temperature: 0,
      // Not json_schema: free models often lack support for it and OpenRouter
      // then rejects the request. The schema is part of the prompt instead.
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
    },
    // The next model is a better retry than the same one
    { timeout: REQUEST_TIMEOUT_MS, maxRetries: 0 },
  );

  const choice = response.choices?.[0];

  if (!choice?.message?.content) {
    throw new Error('The AI returned an empty response');
  }

  if (choice.finish_reason === 'length') {
    throw new Error('The AI response was cut off');
  }

  return choice.message.content;
};

export const askAI = async (prompt: string) => {
  const withSchemaPrompt = `
  ${prompt}
  ### JSON Response Schema:
  Respond with only a JSON object matching this schema:
  ${JSON.stringify(recipeSchema, null, 2)}
`;

  let lastError: unknown;

  for (const config of MODELS) {
    try {
      return await askModel(config, withSchemaPrompt);
    } catch (error) {
      if (error instanceof AiConfigurationError) {
        throw error;
      }

      console.error(`AI model ${config.model} failed:`, error);
      lastError = error;
    }
  }

  throw lastError;
};
