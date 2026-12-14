import { colorScore, Garment, generateOutfits } from './engine.js';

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
});
