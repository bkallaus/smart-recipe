import { describe, expect, test } from 'vitest';
import { parsePlainTextRecipe } from '../plain-text-recipe';

const step = (text: string, section?: string) => ({
  label: text,
  text,
  ...(section ? { section } : {}),
});

describe('parsePlainTextRecipe', () => {
  test('should split a recipe by its headings', () => {
    expect(
      parsePlainTextRecipe(`Pancakes
Serves 4

Ingredients:
• 1.5 cups flour
- 2 eggs
1/2 cup milk

Directions
1. Mix everything.
2) Fry for 1.5 minutes.

Notes
Best served warm.`),
    ).toEqual({
      name: 'Pancakes',
      description: 'Serves 4',
      category: '',
      cuisine: '',
      keywords: '',
      url: '',
      ingredients: ['1.5 cups flour', '2 eggs', '1/2 cup milk'],
      steps: [step('Mix everything.'), step('Fry for 1.5 minutes.')],
    });
  });

  test('should keep ingredient and step sections', () => {
    const recipe = parsePlainTextRecipe(`# Apple Pie
## Ingredients (serves 8)
For the crust
2 cups flour
Filling:
6 apples
## Method
**Crust:**
Roll out the dough.
Chill it.
**Filling:**
Slice the apples.`);

    expect(recipe?.name).toBe('Apple Pie');
    expect(recipe?.ingredients).toEqual([
      '[Crust] 2 cups flour',
      '[Filling] 6 apples',
    ]);
    expect(recipe?.steps).toEqual([
      step('Roll out the dough.', 'Crust'),
      step('Chill it.', 'Crust'),
      step('Slice the apples.', 'Filling'),
    ]);
  });

  test('should join wrapped lines and numbers on their own line', () => {
    const recipe = parsePlainTextRecipe(`Soup
Ingredients
1 onion
Instructions
Step 1
Chop the onion
very finely.
Step 2: Simmer for
20 minutes.
3
Serve.`);

    expect(recipe?.steps).toEqual([
      step('Chop the onion very finely.'),
      step('Simmer for 20 minutes.'),
      step('Serve.'),
    ]);
  });

  test('should use the recipe card when a post mentions ingredients first', () => {
    const recipe = parsePlainTextRecipe(`Best Toast
Ingredients
Good bread really matters here.
Ingredients
2 slices bread
Instructions
Toast the bread.`);

    expect(recipe?.ingredients).toEqual(['2 slices bread']);
  });

  test('should name a recipe that has no title', () => {
    expect(
      parsePlainTextRecipe('Ingredients\n1 egg\nMethod\nBoil the egg.')?.name,
    ).toBe('Untitled recipe');
  });

  test.each([
    ['no headings', 'Toast\n2 slices bread\nToast the bread.'],
    ['no steps heading', 'Toast\nIngredients\n2 slices bread'],
    ['no ingredients', 'Toast\nIngredients\nMethod\nToast the bread.'],
    ['no steps', 'Toast\nIngredients\n2 slices bread\nMethod'],
  ])('should return null for %s', (_label, text) => {
    expect(parsePlainTextRecipe(text)).toBeNull();
  });
});
