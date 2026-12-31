// Suroviny do hrnca. Hodnoty sú na 100 g tak, ako surovina IDE DO HRNCA (surové mäso, suchá ryža),
// preto nie sú z ai/food-db.ts, kde sú hotové jedlá. Základ: USDA FoodData Central (verejná doména), zaokrúhlené.
// Mäso s kosťou má odrátanú kosť, takže sa dá písať váha z obchodu.
//
// POZOR: poradie riadkov je natrvalo. Číslo riadku je zapísané v odkazoch, ktoré si ľudia poslali.
// Nové suroviny pridávaj len na koniec, nič nemaž ani nepresúvaj (stráži to tests/pot.test.ts).

/** m mäso, ryby, vajcia · v zelenina, ovocie · s prílohy a strukoviny · d mliečne · f tuky · x sladké · w tekutiny · o dochutenie */
export type Group = 'm' | 'v' | 's' | 'd' | 'f' | 'x' | 'w' | 'o';

export interface Ingredient {
  sk: string; en: string; group: Group;
  skAlias: string; enAlias: string;
  kcal: number; protein: number; carbs: number; fats: number;
  /** Gramy: jeden kus, polievková lyžica, americká šálka (237 ml). */
  piece?: number; spoon?: number; cup?: number;
  /** Koľkokrát oťažie varením (suchá ryža vsiakne vodu). */
  swell?: number;
}

type Row = [Group, string, string, string, string, number, number, number, number, number?, number?, number?, number?];
const none = undefined;

const ROWS: Row[] = [
  ['m', 'Hovädzie', 'Beef', 'hovadzie|hovadzina|gulasove maso|klizka|telacie|zverina|divina|srncie', 'beef|stew meat|chuck|chuck roast|sirloin|steak|brisket|venison|veal', 130, 21.6, 0, 4.8, 200],
  ['m', 'Hovädzie s kosťou', 'Beef on the bone', 'hovadzie s kostou|hovadzie rebra|spicky|speciky|hovadzie kosti', 'beef shank|short rib|beef bone|oxtail|beef on the bone', 150, 15.5, 0, 9.5, 300],
  ['m', 'Mleté mäso', 'Ground beef', 'mlete maso|mlete|mlete bravcove|mlete hovadzie|mlete bravcove maso|mlete hovadzie maso', 'ground beef|ground meat|ground chuck|hamburger|hamburger meat|minced beef|mince|ground pork', 215, 18.6, 0, 15],
  ['m', 'Mleté kuracie alebo morčacie', 'Ground turkey', 'mlete kuracie|mlete morcacie|mlete kuracie maso|mlete morcacie maso', 'ground turkey|ground chicken', 150, 19, 0, 8],
  ['m', 'Bravčové pliecko', 'Pork shoulder', 'bravcove|bravcovina|bravcove maso|bravcove pliecko|pliecko|bravcove stehno', 'pork|pork shoulder|pork butt|pork roast|pulled pork', 236, 17, 0, 18],
  ['m', 'Krkovička', 'Pork neck', 'krkovicka|bravcova krkovicka|krkovica', 'pork neck', 240, 17, 0, 19, 150],
  ['m', 'Bravčové karé alebo panenka', 'Pork loin', 'panenka|kare|bravcove kare|bravcova panenka', 'pork loin|pork tenderloin|pork chop', 143, 21, 0, 6, 150],
  ['m', 'Bôčik', 'Pork belly', 'bocik|bravcovy bocik', 'pork belly', 518, 9.3, 0, 53],
  ['m', 'Kuracie prsia', 'Chicken breast', 'kuracie prsia|kuracie prsicka|kuracie|kuracie maso|kuracie rezne|prsicka', 'chicken breast|chicken|chicken tender|shredded chicken|cooked chicken|rotisserie chicken', 120, 22.5, 0, 2.6, 180, none, 140],
  ['m', 'Kuracie stehná', 'Chicken thighs', 'kuracie stehno|stehno|kuracie horne stehno|kuracie dolne stehno|kuracie stehienko|stehienko|kuracie kridlo|kridlo', 'chicken thigh|chicken leg|chicken drumstick|drumstick|chicken wing|bone in chicken', 170, 13, 0, 12.8, 170],
  ['m', 'Celé kura', 'Whole chicken', 'cele kura|kura|kurca|sliepka|cela sliepka', 'whole chicken', 146, 12.6, 0, 10.2, 1500],
  ['m', 'Morčacie prsia', 'Turkey breast', 'morcacie prsia|morcacie|morcacie maso|morka', 'turkey breast|turkey', 114, 23.7, 0, 1.5],
  ['m', 'Kačica alebo hus', 'Duck', 'kacica|kacacie|kacka|hus|husacie|kacacie stehno|kacacie prsia|husacie stehno', 'duck|goose', 290, 8.3, 0, 28, 2000],
  ['m', 'Údené mäso', 'Ham or smoked pork', 'udene maso|udene|udene koleno|udene rebro|udenina|sunka', 'ham|smoked ham|ham hock|ham bone|smoked pork|smoked turkey', 210, 19, 0.5, 14.5, 400, none, 135],
  ['m', 'Klobása', 'Sausage', 'klobasa|klobaska|cabajka|saláma|chorizo', 'sausage|smoked sausage|kielbasa|italian sausage|andouille|chorizo|sausage link', 330, 15, 1.5, 29, 100],
  ['m', 'Slanina', 'Bacon', 'slanina|slaninka|spek|anglicka slanina|pancetta', 'bacon|pancetta', 417, 12.6, 1.3, 39.7, 28],
  ['m', 'Párky', 'Hot dogs', 'parok|spekacka|spekacik', 'hot dog|frankfurter|wiener', 290, 11, 3, 26, 50],
  ['m', 'Pečeň', 'Liver', 'pecen|kuracia pecen|pecienka', 'liver|chicken liver', 125, 18, 2.5, 4.5],
  ['m', 'Losos', 'Salmon', 'losos', 'salmon', 208, 20, 0, 13, 150],
  ['m', 'Biela ryba', 'White fish', 'ryba|treska|rybie file|kapor|pstruh|file', 'cod|tilapia|white fish|fish|haddock|catfish', 95, 18.5, 0, 2, 150],
  ['m', 'Krevety', 'Shrimp', 'kreveta', 'shrimp|prawn', 85, 20, 0, 0.5, 12, none, 145],
  ['m', 'Tuniak v konzerve', 'Canned tuna', 'tuniak', 'tuna', 116, 25.5, 0, 0.8, 120],
  ['m', 'Vajcia', 'Eggs', 'vajce|vajicko', 'egg', 143, 12.6, 0.7, 9.5, 55, none, 243],
  ['m', 'Tofu', 'Tofu', 'tofu', 'tofu', 120, 13, 2, 7, 200, none, 250],
  ['d', 'Mlieko', 'Milk', 'mlieko', 'milk|whole milk', 61, 3.2, 4.8, 3.3, none, 15, 244],
  ['d', 'Smotana na varenie', 'Half and half', 'smotana na varenie|smotana|sladka smotana', 'half and half|cream|light cream|evaporated milk', 130, 2.9, 4.2, 11.7, 200, 15, 242],
  ['d', 'Smotana na šľahanie', 'Heavy cream', 'slahacka|slahackova smotana|smotana na slahanie', 'heavy cream|whipping cream|heavy whipping cream', 340, 2.8, 2.8, 36, 200, 15, 238],
  ['d', 'Kyslá smotana', 'Sour cream', 'kysla smotana|pochutkova smotana|zakysana smotana', 'sour cream|creme fraiche', 185, 2.6, 4.2, 18, 200, 15, 230],
  ['d', 'Biely jogurt', 'Yogurt', 'jogurt|biely jogurt|grecky jogurt', 'yogurt|greek yogurt|plain yogurt', 80, 6, 5, 4, 150, 15, 245],
  ['d', 'Bryndza', 'Feta or sheep cheese', 'bryndza|feta|balkansky syr|ovci syr', 'feta|feta cheese|sheep cheese|goat cheese', 275, 16, 2.5, 22, 125, none, 150],
  ['d', 'Tvrdý syr', 'Gouda or Swiss', 'syr|eidam|tvrdy syr|gouda|strúhany syr|ementál|udeny syr', 'gouda|swiss cheese|provolone', 350, 25.5, 1.8, 26.8, 20, 7, 113],
  ['d', 'Čedar', 'Cheddar', 'cedar|cheddar', 'cheese|cheddar|cheddar cheese|shredded cheese|monterey jack|colby|colby jack|velveeta|american cheese|mexican cheese|pepper jack', 395, 23, 3.4, 32.5, 21, 7, 113],
  ['d', 'Mozzarella', 'Mozzarella', 'mozzarella|mozarella|mozarela', 'mozzarella|mozzarella cheese', 280, 21, 3, 21, 125, 7, 113],
  ['d', 'Parmezán', 'Parmesan', 'parmezan|parmezanu', 'parmesan|parmesan cheese', 420, 35, 6, 28, none, 5, 100],
  ['d', 'Tvaroh', 'Cottage cheese', 'tvaroh|cottage', 'cottage cheese', 110, 13, 3.6, 4.7, 250, 15, 226],
  ['d', 'Ricotta', 'Ricotta', 'ricotta|mascarpone', 'ricotta|ricotta cheese', 174, 11.3, 3, 13, 250, 15, 246],
  ['d', 'Krémový syr', 'Cream cheese', 'kremovy syr|taveny syr|lucina|zervé|philadelphia', 'cream cheese', 330, 6.5, 5, 32, 226, 15, 232],
  ['f', 'Maslo', 'Butter', 'maslo|maslicko|ghi', 'butter|ghee|margarine', 717, 0.9, 0.1, 81, none, 14, 227],
  ['f', 'Olej', 'Oil', 'olej|slnecnicovy olej|repkovy olej|rastlinny olej', 'oil|vegetable oil|canola oil|cooking oil', 884, 0, 0, 100, none, 14, 218],
  ['f', 'Olivový olej', 'Olive oil', 'olivovy olej', 'olive oil', 884, 0, 0, 100, none, 14, 216],
  ['f', 'Masť', 'Lard', 'mast|bravcova mast|sadlo|husacia mast', 'lard|shortening|bacon grease|bacon fat', 902, 0, 0, 100, none, 13, 205],
  ['s', 'Múka', 'Flour', 'muka|hladka muka|polohruba muka|hruba muka|psenicna muka', 'flour|all purpose flour', 364, 10.3, 76, 1, none, 10, 125, 1.6],
  ['s', 'Škrob', 'Cornstarch', 'skrob|solamyl|maizena|kukuricny skrob', 'cornstarch|corn starch', 381, 0.3, 91, 0, none, 9, 128, 1.6],
  ['s', 'Krupica alebo kukuričná múka', 'Cornmeal', 'krupica|kukuricna muka|polenta|kukuricna krupica', 'cornmeal|polenta|grits|semolina|cornbread mix', 365, 9, 77, 1.5, none, 10, 155, 3],
  ['s', 'Strúhanka', 'Breadcrumbs', 'struhanka', 'breadcrumb|bread crumb|panko|cracker', 395, 13, 72, 5, none, 7, 108],
  ['s', 'Ryža (suchá)', 'Rice (dry)', 'ryza|basmati|jazminova ryza|gulatozrnna ryza', 'rice|white rice|brown rice|arborio rice|jasmine rice|uncooked rice|basmati', 365, 7.1, 80, 0.7, none, 13, 185, 2.8],
  ['s', 'Cestoviny (suché)', 'Pasta (dry)', 'cestovina|spageta|rezanec|penne|makarony|fusilli|kolienko|lasagne|platy lasagni|tarhona|niťovky|slovenske rezance|halusky', 'pasta|spaghetti|macaroni|elbow macaroni|noodle|egg noodle|penne|rotini|lasagna noodle|fettuccine|ziti|lasagna sheet|pasta shell|linguine|orzo', 371, 13, 74.7, 1.5, 20, none, 100, 2.3],
  ['s', 'Šošovica (suchá)', 'Lentils (dry)', 'sosovica|cervena sosovica', 'lentil|red lentil|dry lentil', 352, 24.6, 63.4, 1.1, none, 12, 192, 2.5],
  ['s', 'Fazuľa (suchá)', 'Beans (dry)', 'fazula|sucha fazula', 'dry bean|dried bean|dried black bean|dried pinto bean|dried kidney bean', 337, 22, 61, 1.3, none, 12, 190, 2.4],
  ['s', 'Fazuľa (konzerva)', 'Beans (canned)', 'fazula v konzerve|konzervovana fazula|sterilizovana fazula', 'kidney bean|black bean|pinto bean|white bean|cannellini bean|bean|chili bean|navy bean|baked bean|refried bean', 95, 6, 17, 0.5, 400, none, 256],
  ['s', 'Cícer', 'Chickpeas', 'cicer', 'chickpea|garbanzo bean|garbanzo', 120, 6, 18, 2, 400, none, 240],
  ['s', 'Hrach (suchý)', 'Split peas (dry)', 'hrach|suchy hrach|zlty hrach', 'split pea|dry pea', 352, 23, 63, 1.2, none, 12, 197, 2.4],
  ['s', 'Krúpy', 'Pearl barley', 'krupy|jacmenne krupy|jacmen', 'barley|pearl barley', 352, 10, 78, 1.2, none, 12, 200, 3],
  ['s', 'Kuskus, bulgur alebo pohánka', 'Couscous, bulgur or quinoa', 'pohanka|kuskus|bulgur|quinoa', 'couscous|bulgur|quinoa|buckwheat', 360, 12.5, 72, 2.5, none, 11, 175, 2.6],
  ['s', 'Ovsené vločky', 'Oats', 'ovsene vlocky|vlocky', 'oat|rolled oat|oatmeal', 379, 13, 68, 6.5, none, 6, 85, 3],
  ['s', 'Chlieb alebo rožky', 'Bread', 'chlieb|rozok|zemla|toastovy chlieb', 'bread|roll|bun', 260, 8.5, 49, 3, 45],
  ['s', 'Tortilla', 'Tortillas', 'tortilla', 'tortilla|flour tortilla|corn tortilla', 290, 7.5, 48, 7, 45],
  ['s', 'Zemiaky', 'Potatoes', 'zemiak|brambory|krumple', 'potato|russet potato|yukon gold potato|red potato|baby potato|hash brown|tater tot', 77, 2, 17.5, 0.1, 150, none, 150],
  ['s', 'Sladké zemiaky', 'Sweet potatoes', 'batat|sladky zemiak', 'sweet potato|yam', 86, 1.6, 20, 0.1, 150, none, 133],
  ['v', 'Cibuľa', 'Onion', 'cibula|cibulka|cervena cibula', 'onion|yellow onion|red onion|white onion|shallot', 40, 1.1, 9.3, 0.1, 100, 10, 160],
  ['v', 'Pór alebo jarná cibuľka', 'Leek or green onion', 'jarna cibulka|por|porik|porek|pazitka', 'leek|green onion|scallion|chive', 45, 1.6, 10, 0.3, 60, 6, 90],
  ['v', 'Cesnak', 'Garlic', 'cesnak', 'garlic|garlic clove', 149, 6.4, 33, 0.5, 4, 9, 136],
  ['v', 'Mrkva', 'Carrots', 'mrkva|mrkvicka|karotka', 'carrot|baby carrot', 41, 0.9, 9.6, 0.2, 75, 8, 128],
  ['v', 'Petržlen (koreň)', 'Parsnip', 'petrzlen|petrzlen koren|koren petrzlenu|pastrnak', 'parsnip|turnip|rutabaga', 65, 1.2, 15, 0.3, 80, none, 133],
  ['v', 'Zeler', 'Celery', 'zeler|stopkovy zeler', 'celery', 28, 1.1, 5.5, 0.3, 60, 8, 101],
  ['v', 'Paprika', 'Bell pepper', 'paprika|cervena paprika|zelena paprika|zlta paprika|kapia', 'bell pepper|pepper|green pepper|red bell pepper|green bell pepper|poblano|jalapeno', 28, 1, 6, 0.3, 130, 9, 149],
  ['v', 'Paradajky', 'Tomatoes', 'paradajka|rajcina|cherry paradajka', 'tomato|cherry tomato|roma tomato|fresh tomato', 18, 0.9, 3.9, 0.2, 120, none, 180],
  ['v', 'Paradajky z konzervy', 'Canned tomatoes', 'konzervovana paradajka|drvena paradajka|krajana paradajka|lupana paradajka|sekana paradajka|passata|paradajkova passata|paradajkova omacka|paradajkova stava', 'canned tomato|diced tomato|crushed tomato|stewed tomato|tomato puree|tomato sauce|marinara|marinara sauce|spaghetti sauce|pasta sauce|rotel|salsa|enchilada sauce', 32, 1.5, 6.8, 0.3, 400, 15, 245],
  ['v', 'Paradajkový pretlak', 'Tomato paste', 'paradajkovy pretlak|pretlak|rajcinovy pretlak', 'tomato paste', 82, 4.3, 19, 0.5, 140, 16, 262],
  ['v', 'Kapusta', 'Cabbage', 'kapusta|biela kapusta|cervena kapusta|kel|cinska kapusta', 'cabbage|coleslaw mix|kale|bok choy|brussels sprout', 25, 1.3, 5.8, 0.1, 1000, none, 89],
  ['v', 'Kyslá kapusta', 'Sauerkraut', 'kysla kapusta|kysela kapusta|kvasena kapusta', 'sauerkraut', 19, 0.9, 4.3, 0.1, 500, none, 142],
  ['v', 'Cuketa alebo baklažán', 'Zucchini', 'cuketa|baklazan|uhorka', 'zucchini|eggplant|squash|yellow squash|cucumber', 17, 1.2, 3.1, 0.3, 250, none, 124],
  ['v', 'Tekvica', 'Pumpkin', 'tekvica|hokkaido|hokaido|dyna', 'pumpkin|butternut squash|pumpkin puree', 38, 1, 9, 0.1, 1000, none, 140],
  ['v', 'Šampiňóny a huby', 'Mushrooms', 'huba|sampinon|hrib|dubak|hliva', 'mushroom|baby bella', 22, 3.1, 3.3, 0.3, 18, none, 70],
  ['v', 'Sušené huby', 'Dried mushrooms', 'susena huba|suseny hrib|suseny dubak', 'dried mushroom', 300, 20, 60, 3, none, 3],
  ['v', 'Brokolica alebo karfiol', 'Broccoli', 'brokolica|karfiol', 'broccoli|cauliflower', 32, 2.6, 6, 0.4, 500, none, 91],
  ['v', 'Špenát', 'Spinach', 'spenat|mangold', 'spinach|collard green|chard', 23, 2.9, 3.6, 0.4, 450, none, 30],
  ['v', 'Hrášok', 'Green peas', 'hrasok|mrazeny hrasok|zeleny hrasok', 'pea|green pea|frozen pea|snap pea', 81, 5.4, 14.4, 0.4, none, 10, 140],
  ['v', 'Kukurica', 'Corn', 'kukurica', 'corn|sweet corn|frozen corn|creamed corn|hominy', 88, 3.2, 19, 1.3, 285, 11, 160],
  ['v', 'Zelené fazuľky', 'Green beans', 'fazulka|fazulovy struk|zelena fazulka|zelena fazulova', 'green bean|okra|string bean', 31, 1.8, 7, 0.2, none, none, 125],
  ['v', 'Cvikla alebo kaleráb', 'Beets', 'cvikla|cervena repa|kalerab|redkovka', 'beet|kohlrabi|radish', 38, 1.6, 8.6, 0.2, 150, none, 136],
  ['v', 'Miešaná zelenina', 'Mixed vegetables', 'zelenina|korenova zelenina|mrazena zelenina|polievkova zelenina', 'vegetable|veggie|mixed vegetable|frozen vegetable|stir fry vegetable', 45, 1.9, 9.5, 0.3, 100, 10, 140],
  ['v', 'Olivy', 'Olives', 'oliva', 'olive|black olive', 145, 1, 4, 15, 4, 8, 135],
  ['v', 'Avokádo', 'Avocado', 'avokado|guacamole', 'avocado|guacamole', 160, 2, 8.5, 14.7, 150, 15, 150],
  ['f', 'Kokosové mlieko', 'Coconut milk', 'kokosove mlieko|kokosova smotana', 'coconut milk|coconut cream', 197, 2, 2.8, 21.3, 400, 15, 240],
  ['o', 'Kari pasta', 'Curry paste', 'kari pasta', 'curry paste', 150, 3, 15, 8, none, 16],
  ['x', 'Cukor', 'Sugar', 'cukor|krystalovy cukor|praskovy cukor|hnedy cukor|vanilkovy cukor', 'sugar|brown sugar|white sugar|powdered sugar', 387, 0, 100, 0, 5, 12.5, 200],
  ['x', 'Med alebo sirup', 'Honey or syrup', 'med|sirup|javorovy sirup|dzem|lekvar', 'honey|maple syrup|molasses|corn syrup|jam', 300, 0.3, 79, 0, none, 20, 335],
  ['x', 'Čokoláda', 'Chocolate', 'cokolada', 'chocolate|chocolate chip', 540, 6, 58, 31, 100, 11, 170],
  ['x', 'Kakao', 'Cocoa', 'kakao', 'cocoa|cocoa powder', 230, 20, 58, 14, none, 6, 86],
  ['f', 'Orechy', 'Nuts', 'orech|vlassky orech|mandla|kesu|arasid|lieskovec|mlete orechy|slnecnicove semiacka|tekvicove semiacka|sezam', 'nut|walnut|pecan|almond|cashew|peanut|sunflower seed|sesame seed|pumpkin seed|pine nut', 620, 18, 18, 55, 5, 8, 115],
  ['f', 'Mak', 'Poppy seeds', 'mak|mlety mak', 'poppy seed', 525, 18, 28, 42, none, 9, 140],
  ['f', 'Arašidové maslo', 'Peanut butter', 'arasidove maslo|orechove maslo', 'peanut butter|almond butter|tahini', 600, 23, 20, 50, none, 16, 258],
  ['f', 'Majonéza', 'Mayonnaise', 'majoneza|tatarska omacka', 'mayonnaise|mayo|ranch dressing|ranch', 640, 1, 2, 70, none, 14, 220],
  ['v', 'Jablká a hrušky', 'Apples', 'jablko|hruska', 'apple|pear|applesauce', 53, 0.3, 14, 0.2, 170, 15, 125],
  ['v', 'Bobuľové ovocie', 'Berries', 'jahoda|malina|cucoriedka|ceresna|visna|ribezla|ovocie', 'strawberry|blueberry|berry|raspberry|cherry|cranberry|fruit', 45, 0.8, 11, 0.4, 12, none, 145],
  ['v', 'Slivky, marhule, broskyne', 'Plums or peaches', 'slivka|marhula|broskyna', 'plum|peach|apricot|pineapple|mango', 48, 0.8, 12, 0.3, 60, none, 165],
  ['v', 'Banány', 'Bananas', 'banan', 'banana', 89, 1.1, 23, 0.3, 118, none, 225],
  ['x', 'Hrozienka a sušené ovocie', 'Raisins', 'hrozienko|susene ovocie|susena slivka|datla|brusnica', 'raisin|dried fruit|prune|date|dried cranberry', 295, 2.8, 78, 0.5, 8, 10, 150],
  ['o', 'Kečup alebo BBQ omáčka', 'Ketchup or BBQ sauce', 'kecup|bbq omacka|barbecue omacka', 'ketchup|bbq sauce|barbecue sauce|sweet chili sauce', 125, 1.1, 30, 0.2, none, 17, 275],
  ['o', 'Horčica', 'Mustard', 'horcica', 'mustard|dijon mustard', 80, 4.5, 6, 4.5, none, 15],
  ['o', 'Sójová omáčka', 'Soy sauce', 'sojova omacka|worcester|worcesterska omacka|rybacia omacka', 'soy sauce|worcestershire sauce|worcestershire|fish sauce|teriyaki sauce', 60, 7, 6, 0.4, none, 16, 255],
  ['w', 'Víno alebo pivo', 'Wine or beer', 'vino|cervene vino|biele vino|pivo', 'wine|red wine|white wine|beer', 65, 0.2, 3, 0, none, 15, 240],
  ['f', 'Hubová polievka z konzervy', 'Condensed cream soup', 'kremova polievka z konzervy', 'cream of mushroom soup|cream of mushroom|cream of chicken soup|cream of chicken|cream soup|condensed soup|cream of celery', 85, 1.8, 7.5, 5.3, 300, 15, 245],
  ['f', 'Zápražka', 'Roux', 'zaprazka|zasmazka', 'roux', 560, 5, 38, 43, none, 14],
  ['w', 'Vývar', 'Broth', 'vyvar|zeleninovy vyvar|kuraci vyvar|hovadzi vyvar|bujon', 'broth|stock|chicken broth|beef broth|chicken stock|vegetable broth|beef stock|bone broth', 6, 0.6, 0.4, 0.2, 500, 15, 240],
  ['w', 'Voda', 'Water', 'voda', 'water', 0, 0, 0, 0, 250, 15, 237],
  ['o', 'Mletá paprika a suché korenie', 'Dry spices', 'mleta paprika|sladka paprika|stiplava paprika|cervena mleta paprika|mleta cervena paprika|udena paprika|korenie|rasca|kmin|majoran|majoranka|kari korenie|kari|kurkuma|oregano|skorica|grilovacie korenie', 'paprika|chili powder|cumin|oregano|spice|taco seasoning|curry powder|italian seasoning|cinnamon|garlic powder|onion powder|thyme|cayenne|seasoning|chili seasoning', 290, 13, 54, 9, 3, 7, 110],
  ['o', 'Soľ, bylinky, ocot', 'Salt, herbs, vinegar', 'sol|bobkovy list|petrzlenova vnat|vnat|cierne korenie|nove korenie|ocot|bazalka|tymian|kopor|vegeta|drozdie|prasok do peciva|jedla soda|citron|citronova stava|kocka bujonu|bujonova kocka|chilli', 'salt|black pepper|bay leaf|parsley|cilantro|vinegar|baking powder|baking soda|hot sauce|lemon juice|lime juice|lemon|lime|vanilla|yeast|herb|dill|rosemary|sage|basil|ginger|bouillon|bouillon cube', 0, 0, 0, 0, 3, 5, 60],
  ['m', 'Jahňacie', 'Lamb', 'jahnacie|jahnacina|baranina|baranie|jahnacie maso', 'lamb|ground lamb|leg of lamb|lamb shoulder|mutton', 250, 17.5, 0, 20],
  ['m', 'Držky', 'Tripe', 'drzka|drstka', 'tripe', 85, 12, 0, 3.7],
  ['m', 'Mušle', 'Clams or seafood', 'musla|morske plody|kalamare|chobotnica', 'clam|mussel|scallop|seafood|crab|lobster|squid', 80, 14, 3, 1.2, 15, none, 200],
  ['m', 'Sójové kocky', 'Textured soy', 'sojova kocka|sojove maso|sojovy granulat|sojovy rezok', 'tvp|textured vegetable protein|soy curl|textured soy', 330, 50, 30, 1, none, none, 95, 2.8],
  ['d', 'Cmar alebo kefír', 'Buttermilk', 'cmar|kefir|acidko|podmaslie', 'buttermilk|kefir', 45, 3.3, 4.8, 1.2, none, 15, 245],
  ['s', 'Lístkové alebo krehké cesto', 'Pie crust or puff pastry', 'listkove cesto|krehke cesto|filo cesto|cesto', 'pie crust|pie shell|pie dough|puff pastry|crescent roll|biscuit dough|phyllo|phyllo dough', 440, 6, 43, 27, 230],
  ['s', 'Gnocchi', 'Gnocchi', 'gnocchi|noky', 'gnocchi', 160, 4, 33, 1, none, none, 150],
  ['f', 'Pesto', 'Pesto', 'pesto', 'pesto', 450, 5, 6, 45, none, 16, 230],
  ['f', 'Strúhaný kokos', 'Shredded coconut', 'kokos|struhany kokos', 'coconut|shredded coconut|coconut flake', 660, 6.9, 23.7, 64.5, none, 5, 85],
  ['v', 'Listový šalát', 'Lettuce', 'salat|hlavkovy salat|ladovy salat|rukola', 'lettuce|romaine|salad green|arugula', 16, 1.2, 3, 0.2, 400, none, 50],
  ['v', 'Zázvor', 'Ginger', 'zazvor|cerstvy zazvor', 'ginger|fresh ginger|ginger root', 80, 1.8, 17.8, 0.8, 15, 6, 96],
  ['d', 'Rastlinné mlieko', 'Plant milk', 'mandlove mlieko|ovsene mlieko|sojove mlieko|ryzove mlieko|rastlinne mlieko', 'almond milk|oat milk|soy milk|rice milk|plant milk|cashew milk', 35, 1.5, 3.5, 1.7, none, 15, 240],
  ['s', 'Plnené cestoviny', 'Ravioli or tortellini', 'tortellini|ravioli|plnena cestovina|pirohy', 'tortellini|ravioli|cheese ravioli|cheese tortellini|pierogi', 280, 11, 42, 7.5, 15, none, 105, 1.7],
];

export const INGREDIENTS: readonly Ingredient[] = ROWS.map(([group, sk, en, skAlias, enAlias, kcal, protein, carbs, fats, piece, spoon, cup, swell]) =>
  ({ group, sk, en, skAlias, enAlias, kcal, protein, carbs, fats, piece, spoon, cup, swell }));

const find = (en: string) => INGREDIENTS.findIndex(i => i.en === en);
export const OIL = find('Oil');
export const EGGS = find('Eggs');
export const MILK = find('Milk');
export const CORNMEAL = find('Cornmeal');
export const TOMATO_PASTE = find('Tomato paste');
export const GINGER = find('Ginger');
export const PEPPER = find('Bell pepper');
export const SPICES = find('Dry spices');
export const GARLIC = find('Garlic');
export const DRY_BEANS = find('Beans (dry)');
export const CANNED_BEANS = find('Beans (canned)');
/** Fazule, pri ktorých slovo „suchá“ znamená suchú váhu. */
export const BEANS = [CANNED_BEANS, find('Chickpeas')];
export const BREAD = find('Bread');
export const TOMATOES = find('Tomatoes');
export const CANNED_TOMATOES = find('Canned tomatoes');
export const PASTA = find('Pasta (dry)');
export const SALT = find('Salt, herbs, vinegar');
