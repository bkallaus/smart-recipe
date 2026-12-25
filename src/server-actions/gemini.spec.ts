import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('openai', () => ({
  default: class {
    chat = { completions: { create: createMock } };
  },
}));

import { askAI } from './gemini';

const reply = (content: string | null, finish_reason = 'stop') => ({
  choices: [{ message: { content }, finish_reason }],
});

describe('askAI', () => {
  beforeEach(() => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    createMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  test('should return the first model response', async () => {
    createMock.mockResolvedValue(reply('{"name":"Pie"}'));

    expect(await askAI('prompt')).toBe('{"name":"Pie"}');
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['is unavailable', () => Promise.reject(new Error('404'))],
    ['returns nothing', () => Promise.resolve(reply(null))],
    ['is cut off', () => Promise.resolve(reply('{"name":', 'length'))],
  ])('should try the next model when the first %s', async (_label, first) => {
    createMock.mockImplementationOnce(first);
    createMock.mockResolvedValueOnce(reply('{}'));

    expect(await askAI('prompt')).toBe('{}');

    const models = createMock.mock.calls.map(([body]) => body.model);
    expect(new Set(models).size).toBe(2);
  });

  test('should throw the last error when every model fails', async () => {
    createMock.mockRejectedValue(new Error('rate limited'));

    await expect(askAI('prompt')).rejects.toThrow('rate limited');
  });

  test('should fail without trying any model when the key is missing', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', '');

    await expect(askAI('prompt')).rejects.toThrow('OPENROUTER_API_KEY');
    expect(createMock).not.toHaveBeenCalled();
  });
});
