-- More categories. Ties join watches and belts as the accessories the 3D closet
-- shows on the island; "slot" is where a garment is worn.
INSERT INTO "categories" ("id", "slug", "name", "slot") VALUES
  (38, 'polo', 'Polo', 'top'),
  (39, 'hoodie', 'Hoodie', 'top'),
  (40, 'chinos', 'Chinos', 'bottom'),
  (41, 'joggers', 'Joggers', 'bottom'),
  (42, 'loafers', 'Loafers', 'footwear'),
  (43, 'formal-shoes', 'Formal shoes', 'footwear'),
  (44, 'ring', 'Ring', 'jewellery'),
  (45, 'bracelet', 'Bracelet', 'jewellery'),
  (46, 'tie', 'Tie', 'accessory'),
  (47, 'cufflinks', 'Cufflinks', 'accessory'),
  (48, 'sunglasses', 'Sunglasses', 'accessory'),
  (49, 'hat', 'Hat', 'accessory'),
  (50, 'gloves', 'Gloves', 'accessory')
ON CONFLICT DO NOTHING;
