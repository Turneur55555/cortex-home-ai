// De quel aliment s'agit-il ? — zéro React, zéro réseau.
//
// Le journal porte des noms de base de données : « Beverages, MONSTER energy drink, low carb »,
// « Harissa (sauce au piment), préemballée ». Pour montrer un repas d'un coup d'œil, il en faut deux
// choses : la FAMILLE, qui désigne le dessin (`components/fitness/meals/FoodItem.tsx`), et un NOM COURT.
//
// Une famille inconnue n'est pas une erreur : l'aliment garde son nom, avec une assiette neutre.

import { plainFoodName } from "./habits";

export const FOOD_FAMILIES = [
  "autre",
  "algue",
  "ananas",
  "aubergine",
  "avocat",
  "baies",
  "banane",
  "barre",
  "betterave",
  "beurre",
  "beurre-cacahuete",
  "biere",
  "biscuit",
  "bonbon",
  "brocoli",
  "cacahuetes",
  "cafe",
  "canette",
  "carotte",
  "cereales",
  "cerises",
  "champignon",
  "chocolat",
  "chou-rouge",
  "citron",
  "confiture",
  "coquillage",
  "courge",
  "courgette",
  "crepe",
  "crustace",
  "dessert",
  "eau",
  "edamame",
  "epice",
  "farine",
  "foie-gras",
  "fraise",
  "framboises",
  "fromage",
  "fromage-blanc",
  "gateau",
  "graines",
  "herbes",
  "huile",
  "jus",
  "kiwi",
  "lait",
  "legumes",
  "legumineuse",
  "mais",
  "mangue",
  "mayonnaise",
  "melon",
  "oeuf",
  "oignon",
  "olive",
  "orange",
  "pain",
  "patate-douce",
  "pates",
  "peche",
  "piment",
  "pizza",
  "plat",
  "poire",
  "poisson",
  "poivron",
  "pomme",
  "pomme-de-terre",
  "poulet",
  "proteine",
  "raisin",
  "riz",
  "salade",
  "sandwich",
  "sauce",
  "saucisse",
  "saumon",
  "semoule",
  "soupe",
  "tofu",
  "tomate",
  "viande",
  "viennoiserie",
  "vin",
  "yaourt",
] as const;

export type FoodFamily = (typeof FOOD_FAMILIES)[number];

/**
 * Famille, nom court (tel qu'il s'écrit au milieu d'une phrase ; `null` : le nom de l'aliment lui-même),
 * motif sur le nom sans accents ni majuscules (`plainFoodName`).
 *
 * L'ORDRE COMPTE, la première règle qui correspond gagne : « saumon, riz et petits pois » est du
 * saumon, « yaourt à la fraise » un yaourt. `\b` devant « oeuf » n'est pas un détail : sans lui, le
 * bœuf devient un œuf.
 *
 * Couverture mesurée sur la table Ciqual (Anses), les noms anglais du catalogue et le journal de Nathan.
 */
const RULES: ReadonlyArray<readonly [FoodFamily, string | null, RegExp]> = [
  // Ce que le PREMIER mot dit du plat entier : une pizza au saumon est une pizza
  [
    "huile",
    null,
    /^huiles?\b|^(extra |virgin )*(olive|sunflower|vegetable|coconut|canola|sesame|avocado) oil/,
  ],
  ["mayonnaise", null, /^(sauce )?(mayonnaise|mayo|aioli)\b(?!.*\b(harissa|sriracha|piment))/],
  [
    "sauce",
    null,
    /^(sauces?|saus|ketchup|moutarde|mustard|vinaigrette|vinaigre|vinegar|pesto|tamari|wasabi|gravy|tzatziki|tapenade|coulis de tomate|concentre de tomate|(creme|glacage) (de )?balsamique)\b(?!.*\b(harissa|sriracha|piment))/,
  ],
  ["sauce", null, /^(soy|soya|tomato|hot|bbq|barbecue|pasta) sauce/],
  [
    "soupe",
    null,
    /^(soupe|veloute|potage|bouillon|gaspacho|gazpacho|minestrone|bisque|garbure|pho|(\w+ ){0,2}soup)\b|\bramen\b/,
  ],
  [
    "farine",
    null,
    /^(farine|pate (a pain|a pizza|brisee|feuilletee|sablee|phyllo)|amidon|fecule|maizena|chapelure|(\w+ )?flour)\b/,
  ],
  ["pizza", null, /^(?!pain).*\bpizza|\bcalzone|^flammenkueche|^tarte flambee/],
  [
    "sandwich",
    null,
    /^(sandwich|burger|hamburger|panini|hot[ -]?dog|croque|bagel|wrap|tacos?|fajita|burrito)|\bcheeseburger|\bbig mac/,
  ],
  [
    "plat",
    null,
    /^(cassoulet|gratin|hachis|paella|blanquette|tajine|tagine|chili (con|sin)|choucroute|quiche|tourte|moussaka|parmentier|pot[ -]au[ -]feu|bouchees? a la reine|feuillete|nems?|samoussa|rouleaux? de printemps|plat|potee|pate (de |en )?(viande|croute))\b/,
  ],
  [
    "viennoiserie",
    null,
    /^(croissant|brioche|pains? (au (chocolat|lait)|aux raisins)|chausson|viennoiserie|kouign|beignet|donut|doughnut|churros|chouquette)/,
  ],
  [
    "crepe",
    null,
    /^(crepe|gaufre\b|gaufres\b|pancake|blini|waffle|tortilla|galettes? (de sarrasin|de ble noir|bretonne))/,
  ],
  [
    "biscuit",
    null,
    /^(biscuit|cookie|sable\b|sables\b|gaufrette|madeleine|boudoir|petits?[ -]beurre|speculoos|macaron|palet|crackers?\b|gressin|oreo|digestive|gouter|meringue|pain d.epices|galettes? (de riz|de mais|souffle))/,
  ],
  ["pain", null, /^muffins? anglais/],
  [
    "plat",
    null,
    /^tartes? (salee|a la tomate|provencale|au (saumon|fromage|thon)|aux (legumes|poireaux|epinards|oignons))/,
  ],
  [
    "gateau",
    null,
    /^(gateau|brownie|muffin|cake|tartes?\b|tartelette|clafoutis|fondant|moelleux|buche|baba|eclair|cheesecake|tiramisu|crumble|mille[ -]?feuille|(\w+ )?pie\b|quatre[ -]quarts|charlotte|entremets?|canele|far\b|profiterole|paris[ -]brest|fraisier|galette des rois|foret noire|opera\b|gingerbread|gougere|chou a la creme)/,
  ],
  [
    "barre",
    null,
    /^barres?\b|\b(protein|cereal|granola|energy) bar|^(snickers|mars|twix|bounty|kinder|kit ?kat|bouchee chocolat|bouchee au chocolat|rocher)\b/,
  ],
  [
    "bonbon",
    null,
    /^(bonbon|cand(y|ies)|caramel|guimauve|chewing|nougat|sucette|reglisse|dragee|pastille|haribo|calisson|pate de fruits?)/,
  ],
  [
    "confiture",
    null,
    /^(confiture|marmelade|gelee|miel|honey|compote|jam|jelly|creme de marron|sirop d.(erable|agave)|specialite de fruits|puree de (pomme(?!s? de terre)|fruit))\b/,
  ],
  [
    "saucisse",
    null,
    /^(saucisse|saucisson|chorizo|merguez|chipolata|salami|andouill|boudin|rillettes|pate (de |en )?(campagne|foie|lapin|canard)|terrine|mortadelle|cervelas|coppa|rosette|fuet|pepperoni|diot|knack|(\w+ )?sausage)/,
  ],
  [
    "tofu",
    null,
    /^(tofu|tempeh|seitan)\b|\b(steak|galette|escalope|boulette|saucisse)s? (vegetale?|vegetarienne?|de soja|soja|au soja)/,
  ],

  // Boissons et poudres
  ["cafe", "café au lait", /\bcafe au lait|\blatte\b|\bcappuccino/],
  ["dessert", null, /^glaces? /],
  ["cafe", "café", /^(cafes?|coffee)\b|\bespresso/],
  [
    "cafe",
    "thé",
    /^the( (noir|vert|blanc|rouge|infuse|feuille|matcha|oolong|a|au|aux|sans|sucre)\b|$)/,
  ],
  ["cafe", null, /^(chicoree (poudre|soluble|et cafe)|infusion|tisane|chocolat chaud)/],
  ["canette", "Monster", /\bmonster\b/],
  ["canette", "boisson énergisante", /\benergy drink|\benergisante|\bred ?bull/],
  ["canette", "soda", /\bsoda\b|\bcoca\b/],
  [
    "canette",
    null,
    /^(colas?|tonic|limonade|panache sans|pepsi|sprite|fanta|orangina|schweppes|ice ?tea|fuze ?tea|the (glace|froid)|boissons?( rafraichissante)? (gazeuse|au (cola|the)))\b|^beverages, carbonated/,
  ],
  ["proteine", "whey", /\bwhey\b/],
  ["proteine", "caséine", /\bcasein/],
  ["proteine", "protéine en poudre", /\bproteines? en poudre|\bprotein powder/],
  ["lait", "boisson végétale", /\bboisson\b.*\b(amande|avoine|soja|riz|coco|noisette)/],
  ["lait", "lait", /^lait\b(?! de poule)/],
  [
    "lait",
    null,
    /^(kefir|lait fermente|boisson lactee|buttermilk|(almond|soy|oat|coconut|whole|skim) ?milk|soymilk|milk)\b/,
  ],
  ["eau", null, /^(eaux?|water)\b(?![ -]de[ -]vie)|^beverages, water/],
  ["biere", null, /^(biere|panache|beer|(\w+ )?beer)\b|^alcoholic beverage, beer/],
  [
    "vin",
    null,
    /^(vins?|creme de cassis|champagne|cidre|kir|porto|cocktail|whisky|rhum|vodka|gin|liqueur|pastis|wine|alcool|alcoholic|sangria|eau[ -]de[ -]vie|sake|vermouth|cognac|marsala|martini|punch)\b/,
  ],
  [
    "jus",
    null,
    /^(jus|nectar|smoothie|citronnade|boissons?|sirop|(\w+ ){0,2}juice|(\w+ )?lemonade)\b/,
  ],

  // Viandes, poissons, œufs : c'est d'eux que viennent les protéines, ils passent devant le reste
  ["poulet", "cordon bleu", /\bcordon bleu/],
  ["poulet", "kebab", /\bkebab\b.*\b(poulet|dinde|volaille)/],
  ["poulet", "poulet", /\bpoulet|\bchicken|\bvolaille/],
  ["poulet", "dinde", /\bdinde|\bturkey/],
  ["poulet", null, /\bnuggets?\b|\bpintade|\bchapon|^(coq|poule|caille|poularde|pigeon|faisan)\b/],
  ["viande", "kebab", /\bkebab/],
  ["viande", "steak", /\bsteak/],
  ["viande", "bœuf", /\bboeuf|\bbeef\b/],
  ["foie-gras", "foie gras", /\bfoie gras/],
  ["viande", "jambon", /\bjambon|\bham\b/],
  ["viande", "viande", /\bviande|\bveau\b|\bagneau|\bporc\b|\bcanard/],
  [
    "viande",
    null,
    /\b(pork|lamb|veal|bacon|bresaola|prosciutto|speck)\b|^(mouton|cheval|lardons?|entrecote|bavette|cerf|gibier|lapin|lievre|sanglier|oie|foie|rognon|tripes|langue de|autruche|ostrich|bison|escalope|filet mignon|roti|chevreuil|chevreau|ris de|abats?|pancetta)\b/,
  ],
  ["saumon", "saumon", /\bsaumon|\bsalmon/],
  ["saumon", null, /^truites?\b|\btrout\b/],
  ["dessert", null, /^riz au lait/],
  ["riz", "riz", /^riz\b(?! souffle)/],
  ["poisson", "thon", /\bthon\b|\btuna\b/],
  ["poisson", "sushi", /\bsushi|\bmaki/],
  ["poisson", "anchois", /\banchois/],
  ["crustace", "crevettes", /\bcrevette|\bgambas|\bshrimp|\bprawn/],
  ["crustace", null, /^(crabe|homard|langoust|ecrevisse|tourteau|araignee de mer|lobster|crab\b)/],
  [
    "coquillage",
    null,
    /\b(saint|st)[ -]jacques|^(moules?|huitres?|palourde|praire|coques?|bulot|bigorneau|clam|escargots?|calmars?|calamar|encornet|poulpe|seiche|ormeau|fruits de mer|oyster|mussel|squid)\b/,
  ],
  ["poisson", "poisson", /\bpoisson|\bcabillaud|\bcolin\b|\bsurimi|\bsardine|\bmaquereau/],
  [
    "poisson",
    null,
    /\bfish\b|\btilapia|\bhareng|\bmorue|\beglefin|^(soles?|bar|dorade|daurade|merlan|merlu|lieu|limande|anguille|turbot|carrelet|chinchard|fletan|lotte|baudroie|perche|raie|rouget|brochet|carpe|espadon|grondin|hoki|loup|mulet|rascasse|vivaneau|haddock|panga|cod|caviar|empereur|congre|julienne ou lingue|lingue|saint[ -]pierre|mahi|plie|sebaste|silure|esturgeon|roussette|thazard|tacaud|bonite|eperlan|sprat|sandre|tarama|carangue|barracuda|barbue|omble|grenadier|requin|marlin|bogue|breme|capelan|cardine|flet|alose|coregone|lompe|oeufs? de (lompe|lump|cabillaud|truite))\b/,
  ],
  [
    "oeuf",
    "œufs",
    /^(?!pates|nouilles|cremes? |flan|salade|bread|brick).*(\boeufs?\b|\beggs?\b(?! noodles?)|\bomelette)/,
  ],

  // Le premier mot, avant les parfums et les garnitures : « pain aux céréales », « chocolat aux noisettes »
  ["yaourt", "yaourt", /^yaourts?\b/],
  ["pain", "pain", /^pains?\b/],
  ["chocolat", "chocolat", /^chocolat/],
  ["pomme-de-terre", "pommes de terre", /^pommes? de terre/],

  // Tartinables, céréales, oléagineux
  ["beurre-cacahuete", "peanut butter", /\bpeanut butter|\bbeurre de caca/],
  ["beurre-cacahuete", "pâte à tartiner", /\bpate a tartiner|\bnutella/],
  ["beurre", null, /^(beurre|margarine|butter|ghee|matiere grasse)\b/],
  ["cereales", "crispies", /\bcrispies/],
  [
    "cereales",
    "céréales",
    /\bcereale|^cereals?\b|\bgranola|\bmuesli|\bavoine|\bporridge|\boat(meal|s)\b/,
  ],
  [
    "cereales",
    null,
    /^(corn ?flakes|petales|flocons?\b(?! de piment)|riz souffle|ble souffle|son d|germe de ble|weetabix|chocapic|cheerios)/,
  ],
  ["cacahuetes", "cacahuètes", /\bcacahuete|\bcacahouete|\bpeanut/],
  [
    "pain",
    null,
    /^(biscotte|pain grille|toast|baguette|focaccia|fougasse|ciabatta|naan|pita|croutons?|tartine|crispbread|wasa|(\w+ ){0,2}bread)\b/,
  ],
  ["cacahuetes", "amandes", /\bamande|\balmond/],
  [
    "cacahuetes",
    "noix",
    /\bnoix\b(?! de (coco|muscade))|\bpistache|\bnoisette|\b(wal|hazel)?nuts?\b/,
  ],
  ["cacahuetes", null, /^(chataigne|marrons?|pignons?|noix de coco|cashew|pecan|coco)\b/],

  // Laitages et desserts
  ["fromage-blanc", "fromage blanc", /\bfromage blanc|\bquark\b/],
  ["fromage-blanc", "petit suisse", /\bpetits?[ -]suisses?/],
  ["fromage-blanc", "cottage", /\bcottage/],
  ["fromage-blanc", "skyr", /\bskyr/],
  ["yaourt", "yaourt", /\byaourt|\byog/],
  ["yaourt", "Hipro", /\bhipro/],
  ["dessert", "fine vanille", /\bfine vanille/],
  ["dessert", "glace", /\bglaces?\b|\bsorbet|\bice cream/],
  ["dessert", "crème dessert", /\bcreme dessert|\bdanette|\bmousse\b/],
  [
    "dessert",
    null,
    /^(desserts?|cremes? (brulee|caramel|anglaise|glacee|patissiere)|flan|panna cotta|ile flottante|liegeois|custard|pudding|semoule au lait|milk[ -]?shake)\b/,
  ],
  ["fromage-blanc", null, /^(faisselle|cremes?|lait caille|sour cream)\b/],
  [
    "fromage",
    null,
    /^(raclette|roquefort|fourme|bleu (d|de)\b|chevre|crottin|chabichou|saint[ -](nectaire|marcellin|felicien|paulin|moret|agur)|sainte[ -]maure|tommes?|comte|cantal|brie|edam|feta|epoisses|chaource|langres|livarot|pont[ -]l.eveque|vacherin|morbier|laguiole|salers|abondance|ossau|brousse|cancoillotte|coulommiers|neufchatel|rocamadour|selles|valencay|picodon|pelardon|kiri|babybel|grana|provolone|manchego|asiago|fontina|appenzell|beaufort|bethmale|carre de l.est|boulette d.avesnes|specialite fromagere)\b|\b(fromage|cheese|mozzarella|emmental|gruyere|camembert|parmesan|cheddar|gouda|mimolette|reblochon|munster|maroilles|ricotta|mascarpone|burrata|halloumi|gorgonzola|boursin)\b/,
  ],
  ["pain", "pain", /\bpains?\b/],
  ["chocolat", "chocolat", /^chocolat|\bchocolat (noir|blanc|au lait)/],
  ["chocolat", null, /^(cacao|poudre cacaotee|(\w+ )?chocolate|cocoa)\b/],

  // Féculents et légumes secs
  ["riz", "feuilles de riz", /\bfeuilles? de riz/],
  [
    "pates",
    null,
    /^(pates|spaghettis?|macaroni|tagliatelle|penne|lasagnes?|ravioli|gnocchi|nouilles?|vermicelles?|linguine|fusilli|coquillettes?|tortellini|cannelloni|farfalle|rigatoni|udon|soba)\b|\bnoodles?\b|\bpasta\b/,
  ],
  ["riz", null, /^risotto|\brice\b/],
  [
    "semoule",
    null,
    /^(semoule|(\w+ )?couscous|boulgour|boulghour|bulgh?ur|quinoa|polenta|taboule|epeautre|sarrasin|orge|millet|mil|frik|ble|amarante|sorgho)\b/,
  ],
  ["edamame", "edamame", /\bedamame/],
  ["edamame", "petits pois", /\bpetits pois|\bgreen peas/],
  ["edamame", "haricots verts", /\bharicots? (verts?|beurre|mange[ -]tout|plats?)|\bgreen beans/],
  ["edamame", null, /^pois (gourmand|mange[ -]tout)/],
  [
    "legumineuse",
    null,
    /^(lentilles?|pois (chiches?|casses?)|haricots?|flageolets?|feves?|falafels?|lupin|azuki)\b|\bhoumous|\bhummus|\b(beans?|chickpeas?|lentils?)\b/,
  ],

  // Piments, légumes, accompagnements
  ["piment", "harissa", /\bharissa/],
  ["sauce", "sriracha", /\bsriracha/],
  ["piment", "piment", /\bpiment/],
  ["piment", "jalapeños", /\bjalapeno/],
  ["carotte", "carottes", /\bcarotte|\bcarrots?\b/],
  ["patate-douce", "patate douce", /\bpatates? douces?|\bsweet potato/],
  ["pomme-de-terre", "pommes de terre", /\bpommes? de terre|\bfrites\b|\bpotato/],
  [
    "pomme-de-terre",
    null,
    /^(chips|crisps|pringles|igname|manioc|taro|topinambour|rosti|aligot|pommes? (dauphine|noisette|duchesse))/,
  ],
  [
    "legumes",
    null,
    /^(legumes?(?! secs?)|macedoine|ratatouille|julienne|poelee|jardiniere|wok|crudites?|coleslaw|giardiniera|melange de legumes|mixed vegetables)\b/,
  ],
  ["chou-rouge", "chou rouge", /\bchou rouge/],
  ["brocoli", null, /\bbrocoli|\bbroccoli|\bchoux?[ -]fleurs?|\bcauliflower|\bromanesco/],
  ["tomate", null, /^tomates?\b|\btomato(es)?\b|^pico de gallo/],
  [
    "champignon",
    null,
    /^(champignon|cepes?|girolle|chanterelle|morille|pleurote|shiitake|truffes?|bolet)|\bmushrooms?/,
  ],
  ["aubergine", null, /^aubergine|\beggplant/],
  [
    "courgette",
    null,
    /^(courgettes?|concombres?|cornichons?)\b|\bcucumbers?|\bzucchini|\bpickles?\b/,
  ],
  ["poivron", null, /^poivron|\b(bell|sweet) peppers?/],
  ["oignon", null, /^(poudre d.)?(oignons?|ail|echalotes?)\b|\bonions?\b|\bgarlic\b/],
  [
    "courge",
    null,
    /^(courges?|potiron|potimarron|citrouille|patisson|butternut|giraumon)\b|\bpumpkin|\bsquash\b/,
  ],
  ["mais", null, /^(mais|pop[ -]?corn)\b|\bcorn\b/],
  ["olive", null, /^(olives?|capres?)\b/],
  [
    "betterave",
    null,
    /^(betteraves?|navets?|radis|rutabagas?|panais)\b|\b(beets?|radish(es)?|turnips?)\b/,
  ],
  // Avant la salade : une « salade d'algues » et la « laitue de mer » sont des algues
  [
    "algue",
    null,
    /^((salade|tartare|feuilles?) (d.|de ))?(algues?|wakame|nori|kombu|dulse)\b|^laitue de mer\b/,
  ],
  ["salade", "salade", /\bsalade(?! de fruits)|\blaitue|\blettuce/],
  ["salade", "roquette", /\broquette/],
  ["salade", "épinards", /\bepinard|\bspinach/],
  ["salade", "chou", /\bchou (blanc|vert|kale|chinois)/],
  [
    "salade",
    null,
    /^(choux?|endives?|mache|batavia|cresson|blettes?|bettes?|artichauts?|asperges?|celeris?|fenouil|poireaux?|chicoree|scarole|pissenlit|oseille|cardons?|kale)\b|\bcabbage\b|\basparagus\b/,
  ],
  ["avocat", "avocat", /\bavocat|\bguacamole/],
  [
    "herbes",
    null,
    /^(origan|basilic|persil|coriandre|menthe|thym|romarin|aneth|ciboulette|ciboule|estragon|laurier|sauge|cerfeuil|herbes|marjolaine|spiruline|feuilles? de vigne|basil|parsley)\b/,
  ],
  [
    "epice",
    null,
    /^(sel|poivre|epices?|assaisonnement|aromes?|curry(?! de)|cumin|curcuma|cannelle|paprika|levure|sucres?|edulcorant|stevia|gingembre|ras[ -]el[ -]hanout|noix de muscade|cardamome|vanille|bicarbonate|safran|carvi|fenugrec|clou de girofle|spices?|salt|(\w+ )?sugar|raifort)\b/,
  ],
  [
    "graines",
    null,
    /^(graines?(?! de couscous)|sesame|chia|lin|tournesol|chanvre|pavot)\b|\bseeds?\b/,
  ],

  // Fruits — « banane mûre » avant les mûres, « tomates cerises » jamais une cerise
  ["banane", "banane", /\bbanane|\bbananas?\b/],
  ["kiwi", "kiwi", /\bkiwi/],
  ["baies", "myrtilles", /\bmyrtille|\bblueberr/],
  ["raisin", "raisin", /\braisin|\bgrapes?\b/],
  ["baies", "mûres", /^mures?\b|\bblackberr/],
  ["baies", null, /^(cassis|canneberge|airelle|sureau)/],
  ["fraise", "fraises", /\bfraise|\bstrawberr/],
  ["framboises", "framboises", /\bframboise|\braspberr/],
  ["cerises", "cerises", /^cerises?\b|\bcherr(y|ies)\b/],
  ["pomme", null, /^pommes?\b(?! de terre)|\bapples?\b(?! cider)/],
  ["poire", null, /^(poires?|nashi)\b|\bpears?\b/],
  [
    "orange",
    null,
    /^(oranges?|clementines?|mandarines?|pamplemousses?|pomelos?|kumquats?)\b|\bgrapefruit|\btangerine/,
  ],
  ["citron", null, /^(citrons?|limes?|combava|yuzu)\b|\blemons?\b/],
  [
    "peche",
    null,
    /^(peches?|abricots?|nectarines?|brugnons?|prunes?|mirabelles?|quetsches?|reine[ -]claude)\b|\b(peach|apricot|plum)(es|s)?\b/,
  ],
  ["mangue", null, /^(mangues?|papayes?)\b|\b(mango(es)?|papaya)\b/],
  ["ananas", null, /^ananas\b|\bpineapples?\b/],
  ["melon", null, /^(melons?|pasteques?)\b|\b(water)?melons?\b/],

  ["riz", "riz", /\briz\b/],

  // Un mot plus loin dans le nom, quand rien de plus précis n'a parlé
  ["biscuit", null, /\bbiscuits?\b|\bcookies?\b|\bcrackers?\b|\bbrownies?\b/],
  ["gateau", null, /\bgateaux?\b|\bcakes?\b/],
  ["bonbon", null, /\bcand(y|ies)\b|\bbonbons?\b/],
  ["chocolat", null, /\bchocolat|\bcacao\b/],
];

/** « Blanc de poulet cru (origine France), barquette » → « blanc de poulet ». */
function shortFoodName(name: string): string {
  const short = name
    .replace(/\([^)]*\)/g, " ")
    .split(",")[0]
    .replace(/\s+\d+\s*%/g, " ")
    .replace(/\s+(crue?s?|cuite?s?)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return short.toLocaleLowerCase("fr-FR").replace(/oeuf/g, "œuf");
}

export const capitalizeFood = (name: string) =>
  name.charAt(0).toLocaleUpperCase("fr-FR") + name.slice(1);

/** La famille d'un aliment et son nom court, sans majuscule (sauf une marque : « Monster »). */
export function recognizeFood(name: string | null | undefined): {
  family: FoodFamily;
  label: string;
} {
  const plain = plainFoodName(name);
  const rule = RULES.find(([, , pattern]) => pattern.test(plain));
  return {
    family: rule?.[0] ?? "autre",
    label: rule?.[1] ?? (shortFoodName(name ?? "") || "aliment"),
  };
}
