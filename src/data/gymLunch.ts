import type { Dish } from '../lib/gymFood';

// Lunch near the office (Geneo, One@Kent Ridge, Best Bites). Every dish has meat or fish, and the picks
// lean healthy: grilled, steamed, soup, lean protein with veg. Under S$12 where a price was found.
// Menus and prices: each place's own site where it worked (Stuff'd, WOK HEY, Dabba Street, Idaten,
// Kaffe & Toast, Poke Theory), otherwise Google results and reviews, 27 Dec 2026. Prices are dine-in
// where known, so they can be a bit off.
// kcal: NEW DISHES GET THEIR KCAL FROM HPB's SgFoodID, https://pphtpc.hpb.gov.sg/web/sgfoodid/tools/food-search
// (steps in CLAUDE.md, "Gym sub app"). All rows were checked there on 30 Dec 2026: the same or closest HPB dish
// where there is one, otherwise built from HPB parts (the built ones are estimates: portions are guessed).
// Brand figures are kept for Stuff'd (its nutrition table), Subway (FatSecret and Subway's Singapore figures,
// some my estimates) and the WOK HEY fried rice rows (published rice bases and add-ons).
// Small dishes (under MIN_LUNCH_KCAL in lib/gymFood) stay here but are never rolled for lunch,
// because lunch has to last from 12pm to 7pm.
// row: [dish, place, kcal, sgd (leave out when no price was found, or undefined before a detail), detail]
const rows: [string, string, number, number?, string?][] = [
  // Idaten Udon, Geneo (its menu board, from the user's photo, dine-in prices, regular M portion). Left out:
  // the meat-free bowls (kitsune, kake, zaru, ontama, classic curry, mapo tofu), curry (rich fond de veau),
  // maze udon (oily), katsu and mentai (fried, mayo), and anything S$12 or more (pork kimchi udon S$12.90,
  // niku curry beef, XM and L portions). kcal: udon bowls use HPB beef udon soup (461 for a 632g bowl), dons are
  // built from HPB parts (beef rice bowl + egg; rice, pork, egg, kimchi).
  ['Niku udon: chicken steak', 'Idaten Udon', 460, 10.9, 'sliced chicken steak in dashi broth'],
  ['Niku udon: beef', 'Idaten Udon', 460, 10.9, 'sliced beef in dashi broth'],
  ['Niku udon: pork', 'Idaten Udon', 460, 10.9, 'sliced pork in dashi broth'],
  ['Beef sukiyaki don', 'Idaten Udon', 750, 11.5, 'sliced beef, onsen egg, rice'],
  ['Pork kimchi don', 'Idaten Udon', 750, 11.5, 'pork, kimchi, onsen egg, rice'],
  // Yang Guo Fu, Geneo: S$2.88 per 100g for toppings, so these bowls are about 350 to 400g. Healthy picks
  // only: light soup bases (tomato, herbal mushroom, collagen chicken, tom yum), lean beef, tofu, mushrooms,
  // greens and sweet potato noodles. No mala broth, fried tofu, processed balls or handmade noodles.
  // kcal: estimates from HPB parts (HPB has no malatang): beef 100g 233, noodles about 200g 242, veg and
  // mushrooms about 90, tofu 60, potato 115, about 500g broth 135 (170 for collagen). HPB's mala xiang guo soup
  // is 1445 for 1350g and its tomato hotpot set 1135 for 1733g. The real bowl depends on what you pick.
  ['Malatang: tomato soup', 'Yang Guo Fu', 670, 10.9, 'sliced beef, sweet potato noodles, king oyster, greens'],
  ['Malatang: herbal mushroom soup', 'Yang Guo Fu', 720, 10.9, 'sliced beef, tofu, sweet potato noodles, shimeiji, broccoli'],
  ['Malatang: collagen chicken soup', 'Yang Guo Fu', 810, 10.9, 'sliced beef, glass noodles, potato slices, king oyster, greens'],
  ['Malatang: tom yum soup', 'Yang Guo Fu', 720, 10.9, 'sliced beef, tofu, sweet potato noodles, king oyster, greens'],
  ['Malatang: tomato soup, double beef', 'Yang Guo Fu', 770, 11.5, 'double sliced beef, mushrooms, potato slices, broccoli'],
  // Korean: Ha-Jun at Geneo (its menu board, from the user's photo, prices are dine-in), Sunny Korean at
  // One@Kent Ridge. Left out of the Ha-Jun board: the 2-person steamboat (S$29.90), kimchi soup and kimchi
  // fried rice (no clear meat), instant kimchi ramen, fried sides and desserts (gyoza, pancake, spring roll,
  // sesame ball, rice cake), and the fried bentos (karaage, fried ebi). kcal: HPB saba fish rice set (991), bibimbap, salmon don, unagi don,
  // chicken bulgogi with rice, beef rice bowl, ginseng chicken soup; the rest are built from HPB parts.
  ['Hot plate saba fish', 'Ha-Jun Korean', 990, 7.5, 'grilled saba, rice, vegetables'],
  ['Hot plate chicken', 'Ha-Jun Korean', 650, 7.5, 'chicken, onion, rice'],
  ['Hot plate beef', 'Ha-Jun Korean', 660, 8.5, 'beef, onion, rice'],
  ['Hot plate saba fish and chicken', 'Ha-Jun Korean', 990, 8.5, 'saba, chicken, rice'],
  ['Dolsot bibimbap', 'Ha-Jun Korean', 630, 7.5, 'beef, egg, vegetables, rice in a hot stone bowl'],
  ['Bibimbap', 'Ha-Jun Korean', 630, 6.5, 'beef, egg, vegetables, rice'],
  ['Ginseng chicken soup with rice', 'Ha-Jun Korean', 700, 9, 'whole small chicken, ginseng, rice'],
  ['Soybean paste soup with rice', 'Ha-Jun Korean', 450, 7.5, 'clams, tofu, rice'],
  ['Salmon don', 'Ha-Jun Korean', 610, 8.5, 'grilled salmon, rice'],
  ['Unagi don', 'Ha-Jun Korean', 630, 9.9, 'grilled eel, rice'],
  ['Salmon and teriyaki chicken bento', 'Ha-Jun Korean', 720, 7.5, 'salmon, teriyaki chicken, rice, miso soup'],
  ['Salmon and beef bento', 'Ha-Jun Korean', 730, 8.5, 'salmon, beef, rice, miso soup'],
  ['Salmon and chicken bento', 'Ha-Jun Korean', 700, 8.5, 'salmon, chicken, rice, miso soup'],
  ['Beef bibimbap', 'Sunny Korean Cuisine', 630, 7],
  ['Beef bulgogi porridge', 'Sunny Korean Cuisine', 370, 5.5],
  // Stuff'd, One@Kent Ridge (calories from its nutrition table, price only known for the daily bowl)
  ['Chicken kebab', "Stuff'd", 535],
  ['Chicken burrito', "Stuff'd", 725],
  ['Beef birria burrito', "Stuff'd", 690],
  ['Beef kebab, wholemeal', "Stuff'd", 485],
  ['Chicken daily bowl', "Stuff'd", 510, 8.9],
  ['Beef daily bowl', "Stuff'd", 480, 8.9],
  ['Salmon daily bowl', "Stuff'd", 370, 8.9],
  // Salad Crunch, One@Kent Ridge. Build your own: romaine base S$7.80 with 5 toppings and 1 dressing. The
  // protein add-on price is not published, so these have no price (the bowl may land near S$12). Toppings
  // and dressings are from its Build Your Own page, healthy combos only (light dressings, lean protein,
  // veg and a grain so they are big enough). kcal: HPB "Salad (5 toppings, with sauce)", 665.
  ['Salad: grilled chicken + balsamic', 'Salad Crunch', 665, undefined, 'charred broccoli, cherry tomato, edamame, chickpeas, brown rice'],
  ['Salad: herb poached chicken + Greek lemon', 'Salad Crunch', 665, undefined, 'zucchini, shimeiji, cherry tomato, chickpeas, brown rice'],
  ['Salad: smoked salmon + soy yuzu', 'Salad Crunch', 665, undefined, 'cucumber, chuka wakame, edamame, avocado, brown rice'],
  ['Salad: smoked duck + pomegranate vinaigrette', 'Salad Crunch', 665, undefined, 'sweet potato, charred broccoli, cherry tomato, edamame, brown rice'],
  // Poke Theory, One@Kent Ridge. Its official menu is S$14.50 (light BYO) to S$18.50 (signature), above
  // the S$12 limit, so these have no price listed here. Mayo sauces left out, shoyu and sesame sauces only.
  // kcal: estimates from HPB parts (HPB salmon poke bowl 604, plus crunches and extras).
  ['Poke: sesame ginger chicken', 'Poke Theory', 790, undefined, '150g chicken, rice base, 6 toppings, 2 crunches'],
  ['Poke: O.G. shoyu salmon', 'Poke Theory', 750, undefined, '100g shoyu salmon, rice base, 6 toppings, 2 crunches'],
  ['Poke: build your own, chicken', 'Poke Theory', 600, undefined, 'light bowl, shoyu sauce, 5 toppings'],
  // Pasta Express+, Geneo: build your own pasta from S$6.60, add-ons are meat or egg (add-on price not
  // listed). Tomato and aglio olio only, no cream sauces. kcal: HPB chicken chop spaghetti 802, aglio olio 506,
  // plus roasted thigh and egg.
  ['Pasta: tomato sauce + chicken thigh', 'Pasta Express', 800, undefined, 'spaghetti, tomato sauce, chicken thigh'],
  ['Pasta: tomato sauce + chicken thigh + egg', 'Pasta Express', 890, undefined, 'spaghetti, tomato sauce, chicken thigh, sous vide egg'],
  ['Pasta: aglio olio + chicken thigh + egg', 'Pasta Express', 830, undefined, 'spaghetti, aglio olio, chicken thigh, sous vide egg'],
  // Dabba Street, One@Kent Ridge (menu and prices from its site: dabba bowl S$11.50, biryani S$10.60,
  // biryarito S$8.90, made without ghee or heavy oils). kcal: estimates from HPB parts (rice, chicken, veg, wrap).
  // HPB's own chicken briyani is 1065, but it is cooked with ghee.
  ['Grilled chicken dabba bowl', 'Dabba Street', 610, 11.5, 'grilled chicken, rice, vegetables'],
  ['Baked chicken tikka dabba bowl', 'Dabba Street', 670, 11.5, 'baked chicken tikka, rice, vegetables'],
  ['Butter chicken dabba bowl', 'Dabba Street', 620, 11.5, 'butter chicken, rice, vegetables'],
  ['Grilled chicken biryani', 'Dabba Street', 740, 10.6],
  ['Baked chicken tikka biryani', 'Dabba Street', 800, 10.6],
  ['Butter chicken biryani', 'Dabba Street', 760, 10.6],
  ['Grilled chicken biryarito', 'Dabba Street', 590, 8.9, 'grilled chicken, rice, vegetables in a wrap'],
  ['Baked chicken tikka biryarito', 'Dabba Street', 640, 8.9, 'baked chicken tikka, rice, vegetables in a wrap'],
  // WOK HEY, One@Kent Ridge. Menu and prices from sgfoodmenu.com. kcal: fried rice rows use the published
  // add-ons (grilled chicken 112, braised beef 75, sous vide egg 88, edamame 65) and rice bases; udon uses HPB
  // chicken yaki udon (516), ramen is built from HPB parts. The "HE" (Healthier Edition) items are lighter.
  // Add-on prices are not included in the price shown.
  ['Egg fried rice with grilled chicken', 'WOK HEY', 620, 8.8, 'grilled chicken, egg, rice'],
  ['Egg fried rice with grilled chicken, egg and edamame', 'WOK HEY', 770, 8.8, 'plus sous vide egg and edamame add-ons'],
  ['Egg fried rice HE with grilled chicken', 'WOK HEY', 520, 8.35, 'healthier edition'],
  ['Shanghai fried rice HE with grilled chicken', 'WOK HEY', 540, 9.3, 'healthier edition'],
  ['Egg fried rice HE with braised beef + egg', 'WOK HEY', 575, 9.65, 'healthier edition, plus sous vide egg add-on'],
  ['Fresh udon with grilled chicken', 'WOK HEY', 520, 9.2, 'grilled chicken, udon'],
  ['Fresh udon with braised beef + egg', 'WOK HEY', 610, 10.5, 'braised beef, udon, plus sous vide egg add-on'],
  ['Fresh udon with grilled chicken + veg', 'WOK HEY', 560, 9.2, 'plus broccoli and shiitake add-ons'],
  ['Fresh ramen with grilled chicken', 'WOK HEY', 560, 9.85, 'grilled chicken, ramen'],
  ['Fresh ramen with braised beef', 'WOK HEY', 550, 10.35, 'braised beef, ramen'],
  // Hugabo, One@Kent Ridge: small fish soup S$9.50, rice price not found, so no price on the set
  ['Batang fish soup (small) with rice', 'Hugabo', 410, undefined, 'fish soup, rice'],
  ['Toman fish soup (small) with rice', 'Hugabo', 410, undefined, 'fish soup, rice'],
  // Kaffe & Toast, One@Kent Ridge (menu from its site, prices only for the beef boat noodles)
  ['Mee rebus with grilled chicken', 'Kaffe & Toast', 850, undefined, 'grilled chicken, noodles in gravy'],
  ['Thai grilled chicken with rice', 'Kaffe & Toast', 610],
  ['Beef brisket and tendon with rice', 'Kaffe & Toast', 650],
  ['Beef deluxe with rice', 'Kaffe & Toast', 700],
  ['Beef boat noodle', 'Kaffe & Toast', 500, 8.8],
  ['Beef boat noodle deluxe', 'Kaffe & Toast', 610, 10.8],
  // Crave Nasi Lemak, One@Kent Ridge. Menu and online prices from https://cravenasilemak.oddle.me/en_SG,
  // 30 Dec 2026. Left out: party pack, wing buckets, otah, sides and drinks (not one person's meal). kcal: HPB
  // nasi lemak fish set 693, wing set 815, cutlet set 906. The others are built from HPB parts: plate without
  // the meat 633 (coconut rice 360, egg 91, ikan bilis and peanuts 113, sambal 68), plus fried selar about 220,
  // fried chicken leg 365, curry chicken leg 360, bergedil 113. Mostly fried food.
  ['Nasi lemak with fish fillet', 'Crave Nasi Lemak', 690, 7, 'fried fish fillet, coconut rice, egg, sambal'],
  ['Nasi lemak with chicken wing', 'Crave Nasi Lemak', 815, 8.7, 'fried wing, coconut rice, egg, sambal'],
  ['Nasi lemak with selar fish', 'Crave Nasi Lemak', 850, 8.7, 'fried selar fish, coconut rice, egg, sambal'],
  ['Nasi lemak with chicken cutlet', 'Crave Nasi Lemak', 905, 8.7, 'fried cutlet (original or spicy), coconut rice, egg'],
  ['Nasi lemak with ayam berempah chicken leg', 'Crave Nasi Lemak', 1000, 11.5, 'spiced fried chicken leg, coconut rice, egg'],
  ['Nasi lemak with curry chicken', 'Crave Nasi Lemak', 990, 10, 'curry chicken whole leg, coconut rice, egg'],
  ['Nasi lemak royale', 'Crave Nasi Lemak', 990, 10.9, 'chicken wing, fish fillet, bergedil, rice, egg'],
  ['Nasi lemak jewel', 'Crave Nasi Lemak', 1080, 10.9, 'chicken cutlet, fish fillet, bergedil, rice, egg'],
  // Subway, 6-inch, price from menussingapore.com. Calories: chicken teriyaki 370, B.M.T. 410 and beef
  // brisket 500 are from Subway's Singapore figures, the rest are my estimates. HPB has no Subway. Only the 500 kcal ones can
  // be rolled for lunch, a 6-inch sub is small. Which outlet is not chosen yet.
  ['Subway chicken delite (6 inch)', 'Subway', 383, 7.6, 'chicken, salad'],
  ['Subway roasted chicken breast (6 inch)', 'Subway', 320, 9.5, 'chicken breast, salad'],
  ['Subway chicken teriyaki (6 inch)', 'Subway', 370, 9.5, 'chicken, salad'],
  ['Subway cold cut trio (6 inch)', 'Subway', 388, 8.6, 'ham, salami, turkey ham, salad'],
  ['Subway Italian B.M.T. (6 inch)', 'Subway', 410, 9.9, 'salami, pepperoni, ham, salad'],
  ['Subway roasted chicken thigh (6 inch)', 'Subway', 400, 10.1, 'chicken thigh, salad'],
  ['Subway rotisserie chicken (6 inch)', 'Subway', 380, 10.4, 'rotisserie chicken, salad'],
  ['Subway spicy Italian (6 inch)', 'Subway', 480, 9.9, 'pepperoni, salami, salad'],
  ['Subway chicken bacon ranch (6 inch)', 'Subway', 530, 10.1, 'chicken, bacon, salad'],
  ['Subway smoky BBQ beef brisket (6 inch)', 'Subway', 500, 11.9, 'beef brisket, salad'],
  // Best Bites, Cintech I. kcal: HPB nasi padang beef set, chicken rice, economic rice (1 veg 1 meat), ban mian
  // soup, yong tau foo soup with noodles. The mutton set is built from HPB parts.
  ['Indian mutton lunch set', 'Best Bites', 900, 8, 'mutton curry, naan, rice, vegetables'],
  ['Nasi padang with beef rendang', 'Best Bites', 1030],
  ['Chicken rice', 'Best Bites', 640],
  ['Economy rice: steamed chicken + veg', 'Best Bites', 680],
  ['Cai fan with meat and veg', 'Best Bites', 680],
  ['Ban mian with minced pork', 'Best Bites', 600],
  ['Yong tau foo soup, fish paste', 'Best Bites', 835],
  // Makan Street, Geneo: a food court, the stalls and prices are from Little Day Out's write-up (Oct 2025)
  // and its menu board. Left out: fried mini wok dishes (fried beef hor fun, fried rice), ayam penyet,
  // curry noodles, drinks and desserts, to keep it healthy, and the teppan stall (may have closed).
  ['Economy rice: chicken + veg', 'Makan Street', 680, undefined, 'mixed rice stall, brown rice option'],
  ['Salted duck rice', 'Makan Street', 680],
  ['Fish soup', 'Makan Street', 150, 8],
  ['Sliced fish rice noodles', 'Makan Street', 450, 8.3, 'Cu Liang Yu Fen: sliced fish, rice noodle soup'],
  ['Golden soup sliced fish rice noodles', 'Makan Street', 470, 8.3, 'Cu Liang Yu Fen: sliced fish, golden broth'],
  ['Tomato beef rice noodles', 'Makan Street', 580, 8.8, 'Cu Liang Yu Fen: beef slices, tomato broth, rice noodles'],
  ['Sauerkraut sliced fish with rice', 'Makan Street', 420, 10.3, 'Cu Liang Yu Fen: sliced fish, sauerkraut soup, rice'],
  ['Sliced fish soup with rice', 'Makan Street', 410, undefined, "Chai's sliced fish soup stall"],
  ['Hotplate saba fish set', 'Makan Street', 990, 6.8, 'Japanese and Korean stall: saba fish, rice'],
  ['Teriyaki chicken and yakitori bento', 'Makan Street', 700, 7.3, 'Japanese and Korean stall: chicken, rice'],
  ['Teriyaki chicken and salmon bento', 'Makan Street', 720, 7.3, 'Japanese and Korean stall: chicken, salmon, rice'],
  ['Mie ayam', 'Makan Street', 440, 8, 'Sindo: chicken noodles'],
  ['Bakso', 'Makan Street', 390, 8, 'Sindo: beef meatball noodle soup'],
  ['Pork slices with Sichuan pickles and rice', 'Makan Street', 770, 7.8, 'Yi Pin Tang: boiled pork slices, pickled vegetables, rice'],
  ['Beef slices with Sichuan pickles and rice', 'Makan Street', 720, 8.8, 'Yi Pin Tang: boiled beef slices, pickled vegetables, rice'],
  // Hawkerlab, Geneo
  ['Beef dry bee hoon', 'Hawkerlab', 460],
  ['Chicken chop', 'Hawkerlab', 930, 5.5, 'western food stall'],
  // Hawkerlab, Pho Lotus stall (menu and prices from its listing: mains S$7.50 to S$9.50, add-on chicken S$2)
  ['Pho: sliced beef', 'Hawkerlab (Pho Lotus)', 770, 8.5, 'beef pho, rice noodles'],
  ['Pho: beef and brisket', 'Hawkerlab (Pho Lotus)', 880, 9.5, 'beef, brisket, beef balls, rice noodles'],
  ['Pho: chicken + extra chicken', 'Hawkerlab (Pho Lotus)', 960, 9.5, 'chicken pho with S$2 extra chicken'],
  ['Pho: chicken', 'Hawkerlab (Pho Lotus)', 830, 7.5, 'chicken pho, rice noodles'],
  ['Grilled pork rice (Cơm thịt nướng)', 'Hawkerlab (Pho Lotus)', 680, 7.5],
  ['Grilled pork vermicelli (Bún thịt nướng)', 'Hawkerlab (Pho Lotus)', 540, 7.5, 'grilled pork, rice vermicelli, herbs'],
  ['Beef dry vermicelli (Bún bò xào)', 'Hawkerlab (Pho Lotus)', 550, 8.5],
  ['Grilled chicken baguette (Bánh mì gà nướng)', 'Hawkerlab (Pho Lotus)', 390, 7.5],
  ['Chicken porridge (Cháo gà)', 'Hawkerlab (Pho Lotus)', 310, 7.5],
  ['Chicken salad (Gỏi gà xé)', 'Hawkerlab (Pho Lotus)', 250, 7.5],
  ['Smoked duck salad (Gỏi vịt xông khói)', 'Hawkerlab (Pho Lotus)', 300, 7.5],
];

export const MAX_SGD = 12;

export const LUNCH: Dish[] = rows
  .filter(([, , , sgd]) => sgd === undefined || sgd < MAX_SGD)
  .map(([en, place, kcal, , detail]) => ({ en, vi: en, place, kcal, detail }));
