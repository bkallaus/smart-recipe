import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  ingestRecipe: vi.fn(),
  ingestRecipeFromText: vi.fn(),
  push: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/app/query', () => ({
  ingestRecipe: mocks.ingestRecipe,
  ingestRecipeFromText: mocks.ingestRecipeFromText,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('./ui/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));

import PasteRecipe from './paste-recipe';

const RECIPE = 'Toast\nIngredients\n2 slices bread\nMethod\nToast the bread.';

const paste = (value: string) => {
  render(<PasteRecipe />);
  fireEvent.change(screen.getByLabelText('Recipe text'), { target: { value } });
  fireEvent.click(screen.getByRole('button'));
};

describe('PasteRecipe', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(cleanup);

  it('parses pasted text and opens the recipe', async () => {
    mocks.ingestRecipeFromText.mockResolvedValue({ uuid: 'a', usedAi: true });
    paste(RECIPE);

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/recipe/a'));
    expect(mocks.ingestRecipeFromText).toHaveBeenCalledWith(RECIPE);
  });

  it('asks the user to check a recipe parsed without AI', async () => {
    mocks.ingestRecipeFromText.mockResolvedValue({ uuid: 'a', usedAi: false });
    paste(RECIPE);

    await waitFor(() => expect(mocks.push).toHaveBeenCalled());
    expect(mocks.toast.mock.calls[0][0].description).toContain('check it over');
  });

  it('imports a pasted link as a URL', async () => {
    mocks.ingestRecipe.mockResolvedValue('b');
    paste(' https://a.co/pie ');

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/recipe/b'));
    expect(mocks.ingestRecipe).toHaveBeenCalledWith('https://a.co/pie');
    expect(mocks.ingestRecipeFromText).not.toHaveBeenCalled();
  });

  it('keeps the text and explains what to do on failure', async () => {
    mocks.ingestRecipeFromText.mockRejectedValue(new Error('nope'));
    paste(RECIPE);

    await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
    expect(mocks.toast.mock.calls[0][0].description).toContain('"Ingredients"');
    expect(
      screen.getByLabelText<HTMLTextAreaElement>('Recipe text').value,
    ).toBe(RECIPE);
  });
});
