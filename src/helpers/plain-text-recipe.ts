import type { IngestRecipe, Instruction } from '@/types/ingest';

const INGREDIENTS_HEADING_REGEX = /^(?:the )?ingredients?(?: list)?$/i;
const STEPS_HEADING_REGEX =
  /^(?:(?:cooking |baking )?(?:instructions?|directions?|steps|method)|preparation|how to make(?: it| this)?)$/i;
const END_HEADING_REGEX =
  /^(?:(?:recipe |cook'?s )?(?:notes?|tips?)|nutrition(?:al)?(?: facts| information| info)?|equipment|storage|video|comments|reviews|did you make this(?: recipe)?\??)$/i;

const BULLET_REGEX = /^(?:[-*+•·▪◦▢☐□–—]|\[ ?\])\s*/;
// "1.", "2)", "Step 3:", or a number alone on its line; not "1.5 cups"
const STEP_NUMBER_REGEX =
  /^(?:step\s+\d+\s*[.):–—-]?|\d+\s*[.)](?!\d)|\d+$)\s*/i;

const MAX_SECTION_LENGTH = 60;
const DEFAULT_NAME = 'Untitled recipe';

// Removes markdown emphasis and a trailing colon or "(serves 4)"
const toHeading = (line: string) =>
  line
    .replace(/^[#*_\s]+|[*_\s]+$/g, '')
    .replace(/\s*\([^)]*\)\s*:?$/, '')
    .replace(/[*_:\s]+$/, '');

// Sub-headings such as "For the crust" or "Filling:"
const getSectionName = (line: string): string | null => {
  const isSection =
    line.length <= MAX_SECTION_LENGTH &&
    !/\d/.test(line) &&
    (/:[*_]*$/.test(line) || /^for the [^,.]+$/i.test(line));

  if (!isSection) {
    return null;
  }

  const name = toHeading(line).replace(/^for (?:the )?/i, '');

  return name ? name[0].toUpperCase() + name.slice(1) : null;
};

const parseIngredients = (lines: string[]): string[] => {
  const ingredients: string[] = [];
  let section: string | null = null;

  for (const line of lines) {
    const sectionName = getSectionName(line);

    if (sectionName) {
      section = sectionName;
      continue;
    }

    const ingredient = line.replace(BULLET_REGEX, '').trim();

    if (ingredient) {
      ingredients.push(section ? `[${section}] ${ingredient}` : ingredient);
    }
  }

  return ingredients;
};

const parseSteps = (lines: string[]): Instruction[] => {
  const isNumbered = lines.some((line) => STEP_NUMBER_REGEX.test(line));
  const steps: { text: string; section?: string }[] = [];
  let section: string | undefined;
  let startsNewStep = true;

  for (const line of lines) {
    const hasNumber = STEP_NUMBER_REGEX.test(line);
    const sectionName = hasNumber ? null : getSectionName(line);

    if (sectionName) {
      section = sectionName;
      startsNewStep = true;
      continue;
    }

    const text = line
      .replace(STEP_NUMBER_REGEX, '')
      .replace(BULLET_REGEX, '')
      .trim();
    const previous = steps.at(-1);

    // In a numbered list, a line without a number continues the step above
    if (previous && isNumbered && !hasNumber && !startsNewStep) {
      previous.text = `${previous.text} ${text}`.trim();
    } else {
      steps.push({ text, section });
    }

    startsNewStep = false;
  }

  return steps
    .filter((step) => step.text)
    .map(({ text, section: stepSection }) => ({
      label: text,
      text,
      ...(stepSection ? { section: stepSection } : {}),
    }));
};

/**
 * Splits pasted text by its "Ingredients" and "Instructions" headings, for
 * when the AI is unavailable. Returns null when the text lacks either one.
 */
export const parsePlainTextRecipe = (
  recipeText: string,
): IngestRecipe | null => {
  const lines = recipeText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const headings = lines.map(toHeading);

  const firstIngredients = headings.findIndex((heading) =>
    INGREDIENTS_HEADING_REGEX.test(heading),
  );

  if (firstIngredients === -1) {
    return null;
  }

  const stepsStart = headings.findIndex(
    (heading, index) =>
      index > firstIngredients && STEPS_HEADING_REGEX.test(heading),
  );

  if (stepsStart === -1) {
    return null;
  }

  // Blog posts often discuss the ingredients before the actual recipe
  const ingredientsStart = headings
    .slice(0, stepsStart)
    .reduce(
      (last, heading, index) =>
        INGREDIENTS_HEADING_REGEX.test(heading) ? index : last,
      firstIngredients,
    );

  const linesAfter = (start: number, limit: number) => {
    const end = headings.findIndex(
      (heading, index) =>
        index > start && index < limit && END_HEADING_REGEX.test(heading),
    );
    return lines.slice(start + 1, end === -1 ? limit : end);
  };

  const ingredients = parseIngredients(
    linesAfter(ingredientsStart, stepsStart),
  );
  const steps = parseSteps(linesAfter(stepsStart, lines.length));

  if (!ingredients.length || !steps.length) {
    return null;
  }

  const [title, ...intro] = lines.slice(0, firstIngredients);

  return {
    name: (title && toHeading(title)) || DEFAULT_NAME,
    description: intro.join('\n'),
    category: '',
    cuisine: '',
    keywords: '',
    url: '',
    ingredients,
    steps,
  };
};
