import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  askAI: vi.fn(),
  insertRecipe: vi.fn(),
  insertIntoFailedIngest: vi.fn(),
}));

vi.mock('@/server-actions/gemini', () => ({ askAI: mocks.askAI }));
vi.mock('@/server-actions/recipes', () => ({
  insertRecipe: mocks.insertRecipe,
  insertIntoFailedIngest: mocks.insertIntoFailedIngest,
}));
vi.mock('@/server-actions/favorite-recipes', () => ({
  toggleFavoriteRecipe: vi.fn(),
}));
vi.mock('@/server-actions/verify-credentials', () => ({
  getUser: async () => ({ email: 'cook@example.com' }),
}));
vi.mock('@/lib/recipe-rescan', () => ({}));

import { ingestRecipeFromText } from './query';

const TEXT = 'Toast\nIngredients\n2 slices bread\nMethod\nToast the bread.';

describe('ingestRecipeFromText', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.insertRecipe.mockResolvedValue({ uuid: 'new-uuid' });
  });

  test('should save the recipe the AI read', async () => {
    mocks.askAI.mockResolvedValue(
      JSON.stringify({ name: 'AI Toast', ingredients: ['bread'], steps: [] }),
    );

    expect(await ingestRecipeFromText(TEXT)).toEqual({
      uuid: 'new-uuid',
      usedAi: true,
    });
    expect(mocks.insertRecipe.mock.calls[0][0].name).toBe('AI Toast');
  });

  test.each([
    'Error',
    'AiConfigurationError',
  ])('should use the headings when the AI fails with %s', async (name) => {
    mocks.askAI.mockRejectedValue(Object.assign(new Error('boom'), { name }));

    expect(await ingestRecipeFromText(TEXT)).toEqual({
      uuid: 'new-uuid',
      usedAi: false,
    });
    expect(mocks.insertRecipe.mock.calls[0][0].name).toBe('Toast');
  });

  test('should log text that nothing could read', async () => {
    mocks.askAI.mockRejectedValue(new Error('boom'));

    await expect(ingestRecipeFromText('just some words')).rejects.toThrow();
    expect(mocks.insertIntoFailedIngest).toHaveBeenCalledTimes(1);
    expect(mocks.insertRecipe).not.toHaveBeenCalled();
  });
});
