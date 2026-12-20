import {
  BASE_PROMPT,
  buildImagePrompt,
  CAPTURE_CATEGORIES,
  CATEGORY_PROMPTS,
} from './image-prompt.service.js';

describe('image prompt builder', () => {
  it('starts every category from the same base prompt', () => {
    for (const category of CAPTURE_CATEGORIES) {
      const prompt = buildImagePrompt(category);
      expect(prompt).toContain(CATEGORY_PROMPTS[category].base ?? BASE_PROMPT);
      expect(prompt).toContain('The uploaded photograph is the source of truth.');
      expect(prompt).toContain('Never redesign, regenerate, recolour');
      expect(prompt).toContain(`${CATEGORY_PROMPTS[category].label} instructions:`);
    }
  });

  it('gives shoes the pair arrangement and no clothing instructions', () => {
    const prompt = buildImagePrompt('shoes');
    expect(prompt).toContain('Arrange both shoes neatly side by side.');
    expect(prompt).toContain('three-quarter side view');
    expect(prompt).toContain('Never invent a matching second shoe.');
    expect(prompt).not.toContain('sleeves');
    expect(prompt).not.toContain('neckline');
  });

  it('keeps the dial facing the viewer for watches', () => {
    const prompt = buildImagePrompt('watches');
    expect(prompt).toContain('Keep the dial facing the viewer.');
    expect(prompt).not.toContain('side by side');
  });

  it('preserves each piece of jewellery', () => {
    const prompt = buildImagePrompt('jewellery');
    expect(prompt).toContain('Preserve every individual jewellery piece.');
    expect(prompt).toContain('Display earrings as a pair');
    expect(prompt).not.toContain('sleeves');
  });

  it('keeps garment details for clothing', () => {
    expect(buildImagePrompt('tops_outerwear')).toContain('Keep both sleeves and the entire hem visible.');
    expect(buildImagePrompt('dresses_sarees')).toContain('saree pallu');
    expect(buildImagePrompt('bottoms')).toContain('Keep both legs visible');
  });

  it('covers bags, belts, ties and accessories with their own rules', () => {
    expect(buildImagePrompt('bags')).toContain('straight-on, front-facing view');
    expect(buildImagePrompt('bags')).toContain('Original handles, straps, buckles, zippers and hardware.');
    expect(buildImagePrompt('belts')).toContain('Keep the buckle completely visible.');
    expect(buildImagePrompt('ties')).toContain('stripe direction');
    expect(buildImagePrompt('accessories')).toContain('natural product-display orientation');
  });

  it('changes when the category changes', () => {
    const prompts = CAPTURE_CATEGORIES.map((c) => buildImagePrompt(c));
    expect(new Set(prompts).size).toBe(CAPTURE_CATEGORIES.length);
  });

  it('adds the subcategory and a display preference without dropping the rules', () => {
    const prompt = buildImagePrompt('shoes', {
      subcategory: 'Sneakers',
      note: 'slightly angled',
    });
    expect(prompt).toContain('(Sneakers)');
    expect(prompt).toContain('slightly angled');
    expect(prompt).toContain('only where it does not change the product');
    expect(prompt).toContain(BASE_PROMPT);
  });
});
