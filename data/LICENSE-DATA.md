# Licenses of the food files

| Files | From | License |
|---|---|---|
| `generic.gz`, `branded-*.gz`, `dishes.gz`, `recipes.json` | USDA FoodData Central | USDA data is public domain |
| `places.gz` | [OpenNutrition](https://www.opennutrition.app), (c) [Open Food Facts](https://world.openfoodfacts.org) contributors, and Leeann Chin's nutrition page | [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/), contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/) |
| `shop-*.gz`, `pop.gz`, `words.gz` | `words.gz`: USDA, and names and usual measures from Fareloch (MIT, see `tools/NOTICE-fareloch.txt`), with a spelling list that also counts words in the files here. All three: (c) [Open Food Facts](https://world.openfoodfacts.org) contributors | [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/), contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/) |

The files are gzip. Columns are separated by a form feed and rows by a line break; `tools/build_foods.py` and `tools/build_more.py` name the columns and make the files. Anyone may use, change and share the ODbL files under the same license, with the same credit.

Restaurant and product names belong to their owners, and Big Dill is not connected with them.
