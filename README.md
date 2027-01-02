# Big Dill

Open it: https://joeybats78.github.io/bigdill/

Calorie and macro tracker, with your own cookbooks (scan a page, or import a PDF or EPUB and read it), an allergy filter, kitchen matching and a shopping list. A phone web app (made for Chrome on Android) with no build step and no login: what you log stays on the phone. The kitchen, shopping list and recipes can be shared with family.

Run: `python3 -m http.server`, then open http://localhost:8000. Camera and voice need https or localhost.

- `js/nutrition.js`: calorie goal, macros, amounts, barcodes, speech. Pure functions.
- `js/foods.worker.js`: food search and barcode lookup, over `data/*.gz`.
- `js/recipes.js`: recipe search, allergies, kitchen amounts. `js/plates.js`: recipe pictures.
- `js/kitchen.js`: what you have, what you can make with it, and the shopping list. An item is "already have" on the list exactly when it is in the Kitchen. Fridge, freezer and pantry places, and reading a spoken list (`hear`).
- `js/staples.js`: everyday things that are not in the food list (paper towels, waffles) with where they go, and brand words to ignore in a spoken list.
- `js/walmart.js`: Walmart product links and the add-to-cart link. Nothing is fetched from Walmart; the app only opens its pages.
- `js/mine.js`: My recipes. Reads a pasted caption, matches each ingredient to a USDA food and adds it up. A line with no match or amount says so and is never guessed; totals with something missing show a +.
- `js/reader.js`: reads photos, PDFs and EPUBs on the phone; nothing is uploaded. `js/amounts.js`: a small network for amounts, because Tesseract misreads fractions (made with `tools/amounts/`: `fonts.py`, `gen.py`, `train.py`, `export.py`). `js/pages.js`: turns the words on a page into title, ingredients and steps, and finds the recipes in a whole book. An amount the reader is unsure of is marked "Check this line", next to a picture of the printed line.
- `js/bookread.js`: reads an imported book in the app. PDFs show the printed page (a big file is read a piece at a time); EPUBs are laid out in screen-sized pages from cleaned text, so nothing in a book can run or load from the internet. An ebook's place is kept as the first letter on the page, so it survives another text size or screen (as in Chess Shelf). Recipes found in the book can be added from their page, and a saved recipe opens the book at its page.
- `js/pics.js`: the cover and recipe photos from an imported book, as small pictures in IndexedDB. A photo inside a recipe is that recipe's; one between two recipes follows what the rest of the book does. No photo means a drawing or a plain icon, never a guess from far away.
- `lib/`: Tesseract and PDF.js, about 9 MB, kept in their own cache so a release doesn't download them again. Change the cache name in `sw.js` and `js/app.js` if these files change.
- `js/store.js`: the log, books and recipes in localStorage; recipes found in imported books, and the book files themselves, in IndexedDB. Book files are not part of a backup. `js/app.js`: screens.
- `js/family.js` and `supabase/family.sql`: family sharing. Each phone has its own random key, kept on the phone; the server stores only hashes, and its tables can't be read except through the functions. Changes are kept per item, the last one wins, and everything keeps working offline. The food log, weight, water, goal, favorites, allergies and book files are never sent.
- `sw.js`: works offline, once the settings page says Ready: app, recipes and all food files saved. Walmart, recipe links, voice and Open Food Facts need the internet. **Bump `VERSION` on every release.**

## Food data
USDA FoodData Central (public domain): Branded Foods 2026-10-29, FNDDS 2024-10, SR Legacy 2018-04, made with `tools/build_foods.py`. Impossible entries are dropped, entries whose calories don't match their macros are flagged, and unknown nutrients stay blank. Barcodes in none of the lists are looked up in Open Food Facts online; only the barcode number is sent.

`tools/build_more.py` makes the rest, as files of their own (licenses in `data/LICENSE-DATA.md`):
- `dishes.gz`: modern dishes and drinks from `recipes/dishes.txt`, added up from USDA ingredients and marked as estimates.
- `places.gz`: restaurant menus. Newer ones from [OpenNutrition](https://www.opennutrition.app) (March 2025), older ones from (c) [Open Food Facts](https://world.openfoodfacts.org) contributors and marked as such, and Leeann Chin from its own page (January 2027). Rows whose calories don't fit their macros are dropped. Big Dill is not connected with any restaurant. Chains that bar copying or automated visits are never read; `NONE` in `js/foods.worker.js` lists well-known ones with no menu here.
- `shop-*.gz`: 260,000 packaged foods USDA lacks, from (c) [Open Food Facts](https://world.openfoodfacts.org) contributors (December 2026), store brands and often-scanned foods first. `pop.gz`: how often each packaged food is scanned, for the order of results.
- `words.gz`: other names and usual measures for USDA foods (USDA FNDDS, and `tools/staples.txt`), and the words used to fix spelling.

**Keep the credits**: every screen that shows OpenNutrition or Open Food Facts numbers must link to them (`credit()` in `js/app.js`).

## Built-in recipes
Not browsable since v9: the app shows only the ones saved before then, or on the shopping list. The rest still help rank ingredients in the Kitchen.

Written for this app in `recipes/*.txt`; `python3 tools/build_recipes.py -v` makes `data/recipes.json`. Nutrition is never typed in: it is added up from the USDA entry named for each raw ingredient in `recipes/ingredients.txt`. The build stops if an ingredient is unknown or never used in the steps, calories don't fit the macros, sodium or serving size is out of range, or meat has no USDA safe temperature. Allergens (the nine major US ones) and tags come from the ingredients too: a capital letter means always present, a small letter means some brands add it, so the app says to check the label.

Kid friendly recipes are `recipes/kids.txt` plus the `KIDS` list in the builder, which stops on whole nuts, popcorn, hot spices, over 700 mg sodium or 12.5 g added sugar a serving. The toddler tips on each one (`toddler` in `js/recipes.js`) follow USDA and CDC choking advice for under 4, and the honey (under 1) and added sugar (under 2) rules.

`recipes/more.txt` (more foods) and `recipes/names.txt` (everyday names for foods, so "soy sauce" means the regular kind) are for recipes people add and for the Kitchen. When a cookbook line turns yellow that should not, add its food or name there, and the line to `tests/fixtures/cookbook-lines.txt`.

## Calorie goal
Mifflin-St Jeor resting energy × activity (1.2, 1.375, 1.55, 1.725), 3,500 calories a pound to set the pace, and a week-by-week forecast that lets burn fall with weight. Never plans below 1,200 (women) or 1,500 (men), more than 2 lb a week, a goal under BMI 18.5, or for anyone under 18. After two weeks of logs and weigh-ins, it blends in the burn they show.

## Tests
`node --test tests/unit.mjs`, `node tests/search.mjs`, `node tests/e2e.cjs` (needs Playwright).

Fonts: Fredoka and Nunito, SIL Open Font License (`fonts/OFL.txt`).
