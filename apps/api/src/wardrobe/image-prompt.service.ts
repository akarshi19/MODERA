import { Injectable } from '@nestjs/common';

// The wording for the ChatGPT hand-off lives here and only here. The page asks
// for a prompt by category and shows what it gets back, so the instructions
// can change without touching any screen.

export const CAPTURE_CATEGORIES = [
  'tops_outerwear',
  'dresses_sarees',
  'bottoms',
  'shoes',
  'bags',
  'jewellery',
  'watches',
  'belts',
  'ties',
  'accessories',
] as const;
export type CaptureCategory = (typeof CAPTURE_CATEGORIES)[number];

export const BASE_PROMPT = `Edit the uploaded product photograph for a premium personal wardrobe catalogue and 3D wardrobe display.

The uploaded photograph is the source of truth.

Remove the complete background and distracting surrounding objects. Isolate the actual product with clean, accurate edges and a genuinely transparent background.

CRITICAL: Preserve the original product exactly.

Never redesign, regenerate, recolour, restyle, reshape or invent product details.

Preserve:
- Exact original colours.
- Material and texture.
- Shape and proportions.
- Stitching and construction.
- Logos and branding.
- All distinctive product details.

Keep the entire product visible.

Correct only minor lighting inconsistencies without changing the actual product colour.

Centre the product within a square canvas with balanced transparent margins.

Maintain natural proportions without stretching or distortion.

The product should occupy approximately 75–85% of the canvas where appropriate.

The result must look clean and visually balanced when displayed as a small product representation inside a premium 3D wardrobe.

Do not add text, watermarks, decorative backgrounds or unrelated props.

Do not sacrifice product accuracy for aesthetics.`;

const BAG_BASE = BASE_PROMPT.replace(
  `- Material and texture.
- Shape and proportions.
- Stitching and construction.
- Logos and branding.
- All distinctive product details.

Keep the entire product visible.`,
  `- Exact original colours.
- Material, finish and texture.
- Shape, structure and proportions.
- Stitching, seams and construction.
- Logos, branding and patterns.
- Original handles, straps, buckles, zippers and hardware.
- All distinctive product details.

Keep the entire bag visible, including handles and detachable straps where present.`,
).replace(
  'displayed as a small product representation inside a premium 3D wardrobe',
  'displayed on a shelf inside a premium 3D wardrobe',
);

interface Category {
  // Replaces the shared opening for items that need a fuller brief.
  base?: string;
  label: string;
  // What the item is called in the opening line of the prompt.
  noun: string;
  instructions: string[];
}

export const CATEGORY_PROMPTS: Record<CaptureCategory, Category> = {
  tops_outerwear: {
    label: 'Tops & Outerwear',
    noun: 'a top or piece of outerwear',
    instructions: [
      'Preserve the complete garment.',
      'Maintain the original neckline, sleeves, cuffs, hem and silhouette.',
      'Preserve knit patterns, fabric texture, seams and buttons.',
      'Remove hangers and mannequin elements where possible.',
      'Display the garment in a natural front-facing product view.',
      'Keep both sleeves and the entire hem visible.',
    ],
  },
  dresses_sarees: {
    label: 'Dresses & Sarees',
    noun: 'a dress or saree',
    instructions: [
      'Preserve the complete garment and its original silhouette.',
      'Maintain embroidery, prints, borders, pleats and draping.',
      'Preserve the original length and proportions.',
      'Do not simplify intricate designs.',
      'Ensure the entire garment is visible.',
      'Avoid cutting off saree pallu, borders or decorative elements.',
    ],
  },
  bottoms: {
    label: 'Bottoms',
    noun: 'trousers, jeans, a skirt or another bottom garment',
    instructions: [
      'Preserve the complete trousers, jeans, skirts or other bottom garment.',
      'Maintain the original waistline, waistband, pockets, seams and leg shape.',
      'Keep both legs visible where applicable.',
      'Use a natural front-facing product view.',
      'Do not alter length, fit or proportions.',
    ],
  },
  shoes: {
    label: 'Shoes',
    noun: 'footwear',
    instructions: [
      'If the uploaded photograph contains a pair, preserve both shoes.',
      'Arrange both shoes neatly side by side.',
      'Use a consistent three-quarter side view.',
      'Point both toes in the same general direction.',
      'Keep both soles naturally aligned.',
      'Make both shoes clearly distinguishable.',
      'Preserve laces, stitching, soles, buckles and other details.',
      'Avoid excessive perspective distortion.',
      'Do not make one shoe disproportionately larger.',
      'If only one shoe is uploaded, preserve only that shoe. Never invent a matching second shoe.',
      'The result should look like a professional pair of shoes ready to be displayed on a wardrobe shelf.',
    ],
  },
  bags: {
    label: 'Bags',
    noun: 'a bag',
    base: BAG_BASE,
    instructions: [
      'Display the bag in a straight-on, front-facing view, with its main front panel facing directly towards the camera/viewer.',
      'Keep the bag upright, centred and naturally positioned.',
      'Show the complete front silhouette clearly.',
      'Keep handles raised and naturally arranged where possible.',
      'Arrange long shoulder straps or crossbody straps neatly beside or behind the bag without hiding its front panel.',
      'Preserve the original handle length, strap length, attachment points and hardware.',
      'Keep buckles, zippers, clasps, pockets and decorative details visible.',
      'Preserve the original bag structure, including its natural folds and construction.',
      'Do not artificially inflate, flatten or reshape the bag.',
      'Avoid excessive perspective distortion.',
      'Do not create a side view or rear view as the primary presentation.',
      'If the original image shows details that are not visible from the front, do not invent them.',
      'Do not invent additional handles, straps, pockets or accessories.',
      "Final presentation: A premium, front-facing product photograph of the exact original bag, isolated on a transparent background, ready to be displayed neatly on a shelf inside MODÉRA's 3D wardrobe.",
    ],
  },
  jewellery: {
    label: 'Jewellery',
    noun: 'jewellery',
    instructions: [
      'Preserve every individual jewellery piece.',
      'Maintain original metal colour, gemstones, stones and detailing.',
      'Avoid tangling necklaces or overlapping pieces unnecessarily.',
      'Display earrings as a pair if both are present.',
      'Keep rings, bracelets and necklaces recognisable.',
      'If multiple pieces are uploaded together, preserve them without inventing missing pieces.',
    ],
  },
  watches: {
    label: 'Watches',
    noun: 'a watch',
    instructions: [
      'Display the complete watch.',
      'Keep the dial facing the viewer.',
      'Arrange the strap naturally.',
      'Preserve dial markings, hands, case, strap and original finish.',
      'Do not invent branding or markings.',
      'Avoid extreme angles that hide the dial.',
    ],
  },
  belts: {
    label: 'Belts',
    noun: 'a belt',
    instructions: [
      'Arrange the belt in a natural curve or neat coil.',
      'Keep the buckle completely visible.',
      'Preserve stitching, holes, texture and buckle design.',
      'Do not shorten or redesign the belt.',
    ],
  },
  ties: {
    label: 'Ties',
    noun: 'a tie',
    instructions: [
      'Show the complete tie.',
      'Use a neat folded or gently hanging arrangement.',
      'Preserve the original pattern and stripe direction.',
      'Avoid hiding the tip or other important details.',
    ],
  },
  accessories: {
    label: 'Accessories',
    noun: 'an accessory such as sunglasses, a scarf or a hat',
    instructions: [
      'Preserve the complete item.',
      'Use a natural product-display orientation.',
      'Keep important structural details visible.',
      'Maintain the original material, colour and proportions.',
      'Avoid unnecessary overlapping or distortion.',
    ],
  },
};

export interface PromptOptions {
  // What the owner calls it: "Sneakers", "Kurta".
  subcategory?: string;
  // How the owner would like it shown. Never allowed to override accuracy.
  note?: string;
}

export function buildImagePrompt(
  category: CaptureCategory,
  options: PromptOptions = {},
) {
  const entry = CATEGORY_PROMPTS[category];
  const subcategory = options.subcategory?.trim();
  const note = options.note?.trim();
  const parts = [
    `The product in this photograph is ${entry.noun}${subcategory ? ` (${subcategory})` : ''}.`,
    entry.base ?? BASE_PROMPT,
    `${entry.label} instructions:\n${entry.instructions.map((line) => `- ${line}`).join('\n')}`,
  ];
  if (note) {
    parts.push(
      `Display preference from the owner: ${note}\nFollow it only where it does not change the product itself.`,
    );
  }
  return parts.join('\n\n');
}

@Injectable()
export class ImagePromptService {
  build(category: CaptureCategory, options: PromptOptions = {}) {
    return {
      category,
      label: CATEGORY_PROMPTS[category].label,
      prompt: buildImagePrompt(category, options),
    };
  }
}
