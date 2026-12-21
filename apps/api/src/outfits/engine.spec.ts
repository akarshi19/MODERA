import {
  colorScore,
  describeTaste,
  Garment,
  generateOutfits,
  learnTaste,
  rateOutfit,
} from './engine.js';

const garment = (
  id: string,
  slot: string,
  extra: Partial<Garment> = {},
): Garment => ({
  id,
  name: id,
  slot,
  category: id,
  colors: ['black'],
  seasons: [],
  occasions: [],
  formality: 2,
  warmth: 2,
  isFavorite: false,
  lastWornOn: null,
  ...extra,
});

const request = { occasion: 'casual', today: '2026-12-14', limit: 5 };
const wardrobe = [
  garment('tee', 'top'),
  garment('shirt', 'top', { formality: 4 }),
  garment('jeans', 'bottom'),
  garment('shoes', 'footwear'),
];
const ids = (result: ReturnType<typeof generateOutfits>) =>
  result.outfits.map((o) => o.items.map((i) => i.itemId).join('+'));

describe('outfit engine', () => {
  it('prefers one strong colour over two that clash', () => {
    const red = garment('a', 'top', { colors: ['red'] });
    const black = garment('b', 'bottom');
    const green = garment('c', 'bottom', { colors: ['green'] });
    expect(colorScore([red, black])).toBeGreaterThan(colorScore([red, green]));
  });

  it('ranks the right formality first and is repeatable', () => {
    const first = generateOutfits(wardrobe, [], request);
    expect(ids(first)).toEqual(['tee+jeans+shoes', 'shirt+jeans+shoes']);
    expect(generateOutfits(wardrobe, [], request)).toEqual(first);
  });

  it('never offers a combination that was disliked', () => {
    const ratings = [{ itemIds: ['shoes', 'tee', 'jeans'], reaction: -1 }];
    expect(ids(generateOutfits(wardrobe, ratings, request))).toEqual([
      'shirt+jeans+shoes',
    ]);
  });

  it('ranks avoided colours lower', () => {
    const colored = [
      garment('a-red', 'top', { colors: ['red'] }),
      garment('b-blue', 'top', { colors: ['blue'] }),
      garment('jeans', 'bottom'),
    ];
    const result = generateOutfits(colored, [], {
      ...request,
      avoidedColors: ['red'],
    });
    expect(ids(result)).toEqual(['b-blue+jeans', 'a-red+jeans']);
  });

  it('leaves out items that are wrong for the season', () => {
    const summerOnly = [
      garment('tee', 'top', { seasons: ['summer'] }),
      garment('jeans', 'bottom'),
    ];
    const result = generateOutfits(summerOnly, [], {
      ...request,
      season: 'winter',
    });
    expect(result.outfits).toEqual([]);
    expect(result.warnings).toHaveLength(1);
  });

  it('works without shoes but says so', () => {
    const result = generateOutfits(
      [garment('dress', 'one_piece')],
      [],
      request,
    );
    expect(ids(result)).toEqual(['dress']);
    expect(result.warnings).toEqual(['No footwear is available']);
  });

  it('adds a dupatta only to a garment that takes one', () => {
    const dupatta = garment('dupatta', 'accessory');
    const withDress = [garment('dress', 'one_piece'), dupatta];
    const withAnarkali = [garment('anarkali', 'one_piece'), dupatta];
    expect(ids(generateOutfits(withDress, [], request))).toEqual(['dress']);
    expect(ids(generateOutfits(withAnarkali, [], request))).toEqual([
      'anarkali+dupatta',
    ]);
  });

  it('keeps homewear and never-wear items out of outfits', () => {
    const result = generateOutfits(
      [
        garment('lounge', 'top', { wearContext: 'homewear' }),
        garment('banned', 'top', { wearPreference: 'avoid', avoidStyle: 'never' }),
        garment('shirt', 'top'),
        garment('jeans', 'bottom'),
        garment('shoes', 'footwear'),
      ],
      [],
      request,
    );
    const used = ids(result).join('|');
    expect(used).toContain('shirt');
    expect(used).not.toContain('lounge');
    expect(used).not.toContain('banned');
  });

  it('prefers loved items over avoided ones', () => {
    const result = generateOutfits(
      [
        garment('loved', 'top', { wearPreference: 'love' }),
        garment('avoided', 'top', { wearPreference: 'avoid', avoidStyle: 'open' }),
        garment('jeans', 'bottom'),
        garment('shoes', 'footwear'),
      ],
      [],
      { ...request, limit: 1 },
    );
    expect(ids(result)[0]).toContain('loved');
  });

  it('wears an inner-only item only with a layer over it, and says so', () => {
    const inner = garment('camisole', 'top', { wearPreference: 'avoid', avoidStyle: 'inner' });
    const base = [inner, garment('jeans', 'bottom'), garment('shoes', 'footwear')];
    expect(generateOutfits(base, [], request).outfits).toHaveLength(0);
    const withJacket = generateOutfits([...base, garment('jacket', 'outerwear')], [], request);
    expect(ids(withJacket)[0]).toContain('jacket');
    expect(withJacket.outfits[0]!.reasons.join(' ')).toContain('inner layer');
  });

  it('rates an outfit the person made, with what to change', () => {
    const complete = rateOutfit(wardrobe.filter((g) => g.id !== 'shirt'), [], request);
    expect(complete.score).toBeGreaterThan(0.5);
    expect(complete.tips).toEqual([]);
    const partial = rateOutfit(
      [garment('tee', 'top'), garment('shirt', 'top')],
      [],
      request,
    );
    expect(partial.tips.join(' ')).toContain('Add a top and a bottom');
    expect(partial.tips.join(' ')).toContain('Add shoes');
    expect(partial.tips.join(' ')).toContain('Two tops');
  });

  it('warns about homewear and things the person would rather not wear', () => {
    const rated = rateOutfit(
      [
        garment('lounge', 'top', { wearContext: 'homewear' }),
        garment('banned', 'bottom', { wearPreference: 'avoid', avoidStyle: 'never' }),
        garment('shoes', 'footwear'),
      ],
      [],
      request,
    );
    expect(rated.tips.join(' ')).toContain('homewear');
    expect(rated.tips.join(' ')).toContain('rather not wear');
  });

  it('learns colours and kinds of garment from liked and disliked outfits', () => {
    const closet = [
      garment('red-top', 'top', { colors: ['red'] }),
      garment('navy-top', 'top', { colors: ['navy'] }),
      garment('jeans', 'bottom', { colors: ['blue'] }),
    ];
    const ratings = [
      { itemIds: ['navy-top', 'jeans'], reaction: 1 },
      { itemIds: ['navy-top', 'jeans'], reaction: 1 },
      { itemIds: ['red-top', 'jeans'], reaction: -1 },
      { itemIds: ['red-top', 'jeans'], reaction: -1 },
    ];
    const { taste, rated } = learnTaste(closet, ratings);
    expect(rated).toBe(4);
    expect(taste.colors.navy).toBeGreaterThan(0);
    expect(taste.colors.red).toBeLessThan(0);
    const said = describeTaste(taste);
    expect(said.likedColors).toContain('navy');
    expect(said.dislikedColors).toContain('red');
  });

  it('puts liked colours ahead once it has learned them', () => {
    const closet = [
      garment('red-top', 'top', { colors: ['red'] }),
      garment('navy-top', 'top', { colors: ['navy'] }),
      garment('jeans', 'bottom', { colors: ['blue'] }),
      garment('shoes', 'footwear', { colors: ['white'] }),
    ];
    const ratings = [
      { itemIds: ['navy-top', 'jeans'], reaction: 1 },
      { itemIds: ['navy-top', 'jeans'], reaction: 1 },
      { itemIds: ['red-top', 'jeans'], reaction: -1 },
      { itemIds: ['red-top', 'jeans'], reaction: -1 },
    ];
    const taste = learnTaste(closet, ratings).taste;
    const result = generateOutfits(closet, [], { ...request, limit: 2, taste });
    expect(ids(result)[0]).toContain('navy-top');
  });
});
