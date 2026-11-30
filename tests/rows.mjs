// name | house | audience (m/f/u) | year | concentration | top | heart | base
// The app and the scripts both read this file. Keep one fragrance per line.
const RAW = `
Sauvage|Dior|m|2015|EDT|bergamot, pepper|lavender, sichuan pepper, geranium, patchouli|ambroxan, cedar, labdanum
Sauvage Elixir|Dior|m|2021|Parfum|cinnamon, nutmeg, cardamom, grapefruit|lavender|licorice, sandalwood, amber, patchouli, vetiver
Fahrenheit|Dior|m|1988|EDT|lavender, mandarin, hawthorn, bergamot|violet leaf, nutmeg, cedar|leather, vetiver, musk, amber
Dior Homme Intense|Dior|m|2011|EDP|lavender|iris, ambrette, pear|cedar, vetiver
Bleu de Chanel|Chanel|m|2014|EDP|lemon, mint, bergamot, grapefruit|ginger, nutmeg, jasmine|incense, cedar, sandalwood, amber
Allure Homme Sport|Chanel|m|2004|EDT|orange, sea notes, aldehydes, mandarin|pepper, neroli, cedar|tonka bean, vanilla, white musk, amber
Acqua di Giò|Giorgio Armani|m|1996|EDT|lime, lemon, bergamot, mandarin|sea notes, jasmine, rosemary, peach|white musk, cedar, oakmoss, patchouli
Acqua di Giò Profumo|Giorgio Armani|m|2015|Parfum|bergamot, sea notes|rosemary, sage, geranium|incense, patchouli
Code|Giorgio Armani|m|2004|EDT|lemon, bergamot|star anise, olive blossom, guaiac wood|leather, tonka bean, tobacco
Stronger With You Intensely|Emporio Armani|m|2019|EDP|pink pepper, juniper, violet|toffee, cinnamon, lavender, sage|vanilla, tonka bean, amber, suede
Eros|Versace|m|2012|EDT|mint, green apple, lemon|tonka bean, ambroxan, geranium|vanilla, vetiver, oakmoss, cedar
Dylan Blue|Versace|m|2016|EDT|bergamot, grapefruit, sea notes, fig leaf|violet leaf, pepper, patchouli, ambroxan|musk, tonka bean, saffron, incense
1 Million|Rabanne|m|2008|EDT|blood mandarin, grapefruit, mint|cinnamon, rose, spices|amber, leather, patchouli
Invictus|Rabanne|m|2013|EDT|grapefruit, sea notes, mandarin|bay leaf, jasmine|ambergris, guaiac wood, oakmoss, patchouli
Phantom|Rabanne|m|2021|EDT|lemon|lavender, apple|vanilla, vetiver
Le Male|Jean Paul Gaultier|m|1995|EDT|mint, lavender, cardamom, bergamot, artemisia|cinnamon, orange blossom, cumin|vanilla, tonka bean, amber, sandalwood
Le Male Le Parfum|Jean Paul Gaultier|m|2020|EDP|cardamom|lavender, iris|vanilla, amber, woods
Ultra Male|Jean Paul Gaultier|m|2015|EDT|pear, lavender, mint, bergamot|cinnamon, sage, caraway|vanilla, amber, patchouli, cedar
Y Eau de Parfum|Yves Saint Laurent|m|2018|EDP|apple, ginger, bergamot|sage, juniper, geranium|amberwood, tonka bean, cedar, vetiver
La Nuit de L'Homme|Yves Saint Laurent|m|2009|EDT|cardamom|lavender, cedar, bergamot|caraway, vetiver
Cool Water|Davidoff|m|1988|EDT|sea notes, mint, lavender, rosemary|geranium, neroli, jasmine, sandalwood|musk, oakmoss, cedar, tobacco, amber
Light Blue Pour Homme|Dolce & Gabbana|m|2007|EDT|grapefruit, bergamot, mandarin, juniper|rosemary, rosewood, pepper|musk, incense, oakmoss
The One for Men|Dolce & Gabbana|m|2015|EDP|grapefruit, coriander, basil|ginger, cardamom, orange blossom|amber, tobacco, cedar
K|Dolce & Gabbana|m|2019|EDT|blood orange, juniper, lemon|pimento, lavender, sage, geranium|vetiver, cedar, patchouli
Terre d'Hermès|Hermès|m|2006|EDT|orange, grapefruit|pepper, pelargonium, flint|vetiver, cedar, patchouli, benzoin
Explorer|Montblanc|m|2019|EDP|bergamot, pink pepper, clary sage|vetiver, leather|ambroxan, akigalawood, patchouli
Legend|Montblanc|m|2011|EDT|lavender, pineapple, bergamot, lemon verbena|apple, oakmoss, geranium, rose|tonka bean, sandalwood
Spicebomb|Viktor & Rolf|m|2012|EDT|pink pepper, elemi, bergamot, grapefruit|cinnamon, saffron, paprika|tobacco, leather, vetiver
Spicebomb Extreme|Viktor & Rolf|m|2015|EDP|black pepper, grapefruit|cumin, cinnamon, saffron|tobacco, vanilla, bourbon
Boss Bottled|Hugo Boss|m|1998|EDT|apple, plum, lemon, bergamot|cinnamon, geranium, clove|vanilla, sandalwood, cedar, vetiver
Eternity for Men|Calvin Klein|m|1989|EDT|lavender, mandarin, lemon|geranium, sage, basil, juniper|sandalwood, vetiver, musk, amber
Luna Rossa Carbon|Prada|m|2017|EDT|bergamot, pepper|lavender, coal|ambroxan, patchouli
L'Homme|Prada|m|2016|EDT|neroli, pepper, cardamom|iris, violet, geranium|amber, cedar, patchouli
L'Eau d'Issey Pour Homme|Issey Miyake|m|1994|EDT|yuzu, lemon, bergamot, lemon verbena|blue lotus, nutmeg, geranium|vetiver, cedar, sandalwood, musk
Bad Boy|Carolina Herrera|m|2019|EDT|pepper, bergamot|sage, cedar|tonka bean, cocoa, amberwood
Gentleman Réserve Privée|Givenchy|m|2022|EDP|bergamot|iris, chestnut|whisky, amber, woods
Aventus|Creed|m|2010|EDP|pineapple, bergamot, blackcurrant, apple|birch, patchouli, jasmine, rose|musk, oakmoss, ambergris, vanilla
Green Irish Tweed|Creed|m|1985|EDP|lemon verbena, iris|violet leaf|ambergris, sandalwood
Layton|Parfums de Marly|m|2016|EDP|apple, bergamot, cardamom|lavender, violet, geranium|patchouli, vanilla, guaiac wood, praline
Club de Nuit Intense Man|Armaf|m|2015|EDT|lemon, pineapple, bergamot, blackcurrant|birch, jasmine, rose|musk, ambergris, patchouli, vanilla
Asad|Lattafa|m|2021|EDP|black pepper, pineapple, tobacco|coffee, iris, patchouli|vanilla, amber, benzoin, labdanum
Voyage|Nautica|m|2006|EDT|apple, green leaves|lotus, mimosa|musk, cedar, oakmoss, amber
Polo Blue|Ralph Lauren|m|2002|EDT|melon, cucumber, mandarin|basil, sage, geranium|suede, musk, amberwood
N°5|Chanel|f|1921|EDP|aldehydes, ylang-ylang, neroli, bergamot|rose, jasmine, iris|sandalwood, vanilla, vetiver
Coco Mademoiselle|Chanel|f|2001|EDP|orange, mandarin, bergamot|rose, jasmine, ylang-ylang|patchouli, white musk, vanilla, vetiver
Chance Eau Tendre|Chanel|f|2010|EDT|grapefruit, quince|jasmine, hyacinth|white musk, iris, cedar, amber
J'adore|Dior|f|1999|EDP|pear, melon, magnolia, peach, mandarin|jasmine, lily of the valley, tuberose, rose|musk, vanilla, blackberry, cedar
Miss Dior Blooming Bouquet|Dior|f|2014|EDT|mandarin|peony, rose, apricot|white musk
Hypnotic Poison|Dior|f|1998|EDT|coconut, plum, apricot|tuberose, jasmine, caraway, rose|vanilla, almond, sandalwood, musk
Black Opium|Yves Saint Laurent|f|2014|EDP|pear, pink pepper, orange blossom|coffee, jasmine, bitter almond|vanilla, patchouli, cashmere wood
Libre|Yves Saint Laurent|f|2019|EDP|lavender, mandarin, blackcurrant, petitgrain|orange blossom, jasmine|vanilla, musk, cedar, ambergris
Mon Paris|Yves Saint Laurent|f|2016|EDP|strawberry, raspberry, pear|peony, jasmine, datura|patchouli, white musk, vanilla
La Vie Est Belle|Lancôme|f|2012|EDP|blackcurrant, pear|iris, jasmine, orange blossom|praline, vanilla, patchouli, tonka bean
Idôle|Lancôme|f|2019|EDP|bergamot, pear, pink pepper|rose, jasmine|white musk, vanilla, patchouli
Trésor Midnight Rose|Lancôme|f|2011|EDP|raspberry, rose|peony, jasmine, blackcurrant|vanilla, cedar, musk
Good Girl|Carolina Herrera|f|2016|EDP|almond, coffee, bergamot|tuberose, jasmine, orange blossom|tonka bean, cocoa, vanilla, praline
Sì|Giorgio Armani|f|2013|EDP|blackcurrant|rose, freesia|vanilla, patchouli, ambroxan
My Way|Giorgio Armani|f|2020|EDP|orange blossom, bergamot|tuberose, jasmine|white musk, vanilla, cedar
Acqua di Gioia|Giorgio Armani|f|2010|EDP|mint, lemon|jasmine, peony, pink pepper, sea notes|cedar, brown sugar, labdanum
Flowerbomb|Viktor & Rolf|f|2005|EDP|tea, bergamot, osmanthus|jasmine, rose, freesia, orange blossom|patchouli, musk, vanilla
Light Blue|Dolce & Gabbana|f|2001|EDT|lemon, apple, cedar, bluebell|bamboo, jasmine, white rose|cedar, musk, amber
Bright Crystal|Versace|f|2006|EDT|yuzu, pomegranate, water notes|peony, lotus, magnolia|musk, mahogany, amber
Eros Pour Femme|Versace|f|2014|EDP|lemon, bergamot, pomegranate|jasmine, peony|sandalwood, ambroxan, musk, woods
Daisy|Marc Jacobs|f|2007|EDT|strawberry, violet leaf, grapefruit|gardenia, violet, jasmine|musk, white woods, vanilla
Alien|Mugler|f|2005|EDP|jasmine|cashmere wood|amber
Angel|Mugler|f|1992|EDP|melon, coconut, mandarin, cotton candy, bergamot|honey, apricot, blackberry, plum, jasmine|patchouli, chocolate, caramel, vanilla
Bloom|Gucci|f|2017|EDP|rangoon creeper|jasmine, tuberose|iris, sandalwood
Flora Gorgeous Gardenia|Gucci|f|2021|EDP|pear, red berries|gardenia, jasmine, frangipani|brown sugar, patchouli
Candy|Prada|f|2011|EDP|caramel|musk, powder|benzoin, vanilla
Paradoxe|Prada|f|2022|EDP|neroli, pear, bergamot|orange blossom, jasmine|amber, white musk, vanilla
For Her|Narciso Rodriguez|f|2003|EDT|orange blossom, osmanthus, bergamot|musk, amber|vetiver, vanilla, patchouli
Chloé Eau de Parfum|Chloé|f|2008|EDP|peony, freesia, litchi|rose, magnolia, lily of the valley|cedar, amber
L'Interdit|Givenchy|f|2018|EDP|pear, bergamot|tuberose, orange blossom, jasmine|patchouli, vanilla, ambroxan, vetiver
Cloud|Ariana Grande|f|2018|EDP|lavender, pear, bergamot|whipped cream, praline, coconut, vanilla orchid|musk, woods
Olympéa|Rabanne|f|2015|EDP|mandarin, water jasmine, ginger flower|vanilla, salt|ambergris, cashmere wood, sandalwood
Lady Million|Rabanne|f|2010|EDP|raspberry, neroli, lemon|orange blossom, gardenia, jasmine|honey, patchouli, amber
Shalimar|Guerlain|f|1925|EDP|bergamot, lemon|iris, jasmine, rose, patchouli|vanilla, incense, opoponax, tonka bean, leather
Scandal|Jean Paul Gaultier|f|2017|EDP|blood orange, mandarin|honey, gardenia, orange blossom, peach|caramel, patchouli, beeswax
Euphoria|Calvin Klein|f|2005|EDP|pomegranate, persimmon, green leaves|black orchid, lotus|amber, mahogany, musk, cream
Delina|Parfums de Marly|f|2017|EDP|litchi, rhubarb, bergamot, nutmeg|rose, peony, vanilla|cashmere wood, cedar, vetiver, incense
Yara|Lattafa|f|2020|EDP|orchid, heliotrope, tangerine|gourmand notes, tropical fruits|vanilla, musk, sandalwood
Her|Burberry|f|2018|EDP|strawberry, raspberry, blackberry, blackcurrant|violet, jasmine|musk, cashmere wood, amber
CK One|Calvin Klein|u|1994|EDT|lemon, pineapple, bergamot, mandarin, green notes|lily of the valley, jasmine, violet, rose|musk, cedar, sandalwood, amber
Baccarat Rouge 540|Maison Francis Kurkdjian|u|2015|EDP|saffron, jasmine|amberwood, ambergris|fir resin, cedar
Santal 33|Le Labo|u|2011|EDP|cardamom, violet|iris, papyrus|sandalwood, cedar, leather, ambroxan
Another 13|Le Labo|u|2010|EDP|pear, apple|ambrette, jasmine, moss|ambroxan, musk
Oud Wood|Tom Ford|u|2007|EDP|rosewood, cardamom, sichuan pepper|oud, sandalwood, vetiver|tonka bean, vanilla, amber
Tobacco Vanille|Tom Ford|u|2007|EDP|tobacco, spices|vanilla, cocoa, tonka bean, tobacco blossom|dried fruits, woods
Lost Cherry|Tom Ford|u|2018|EDP|black cherry, liqueur, bitter almond|rose, jasmine|tonka bean, vanilla, peru balsam, sandalwood
Neroli Portofino|Tom Ford|u|2011|EDP|bergamot, mandarin, lemon, lavender|neroli, orange blossom, jasmine|amber, ambrette, angelica
Black Orchid|Tom Ford|u|2006|EDP|black truffle, ylang-ylang, blackcurrant, bergamot|black orchid, lotus, fruits|patchouli, chocolate, incense, vanilla, sandalwood
By the Fireplace|Maison Margiela|u|2015|EDT|clove, pink pepper, orange blossom|chestnut, guaiac wood, juniper|vanilla, peru balsam, cashmere wood
Jazz Club|Maison Margiela|u|2013|EDT|pink pepper, lemon, neroli|rum, vetiver, clary sage|tobacco, vanilla, styrax
Lazy Sunday Morning|Maison Margiela|u|2013|EDT|aldehydes, pear, lily of the valley|iris, rose, orange blossom|white musk, ambrette, patchouli
Wood Sage & Sea Salt|Jo Malone London|u|2014|Cologne|ambrette|sea salt|sage
English Pear & Freesia|Jo Malone London|u|2010|Cologne|pear, melon|freesia, rose|musk, patchouli, rhubarb, amber
Gypsy Water|Byredo|u|2008|EDP|juniper, lemon, pepper, bergamot|pine needle, incense, iris|vanilla, sandalwood, amber
Philosykos|Diptyque|u|1996|EDT|fig leaf, fig|green notes, coconut|fig tree, cedar, woods
Khamrah|Lattafa|u|2022|EDP|cinnamon, nutmeg, bergamot|dates, praline, tuberose|vanilla, tonka bean, amberwood, myrrh, benzoin
Angels' Share|Kilian|u|2020|EDP|cognac|cinnamon, tonka bean, oak|praline, vanilla, sandalwood
Un Jardin sur le Nil|Hermès|u|2005|EDT|green mango, tomato leaf, grapefruit|lotus, bulrush, orange, hyacinth|sycamore, incense, musk
Molecule 01|Escentric Molecules|u|2006|EDT|||iso e super
`;

const list = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);

export const ROWS = RAW.trim().split(/\r?\n/).map((line) => {
  const [name, house, audience, year, concentration, top, heart, base] = line.split("|");
  return { name, house, audience, year: Number(year), concentration, notes: { top: list(top), heart: list(heart), base: list(base) } };
});

/** Lowercase, accent-free, punctuation-free. Shared so matching behaves the same everywhere. */
export const normalize = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/°/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
