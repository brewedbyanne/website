/*
 * The beer styles in Guess the Pour (the game on /beer; see beer.js).
 *
 * srm is the color range on the brewers' Standard Reference Method scale (2 is pale straw,
 * 40 is black), abv the alcohol by volume in percent and ibu the bitterness in International
 * Bitterness Units. Each day's pour picks a value inside each range. glass is one of the shapes
 * in beer.js (pint, pilsner, weizen, tulip, snifter, mug, stange) and haze runs from 0 (clear)
 * to 1 (opaque). The notes and facts are written for this page.
 *
 * Adding, removing or reordering styles reshuffles every flight, today's included, so do it
 * between days. Saved games of a reshuffled day simply start over.
 */
window.POUR_STYLES = [
    {
        name: "Light Lager", srm: [2, 3], abv: [3.2, 4.2], ibu: [8, 12], glass: "pilsner", haze: 0,
        notes: "Pale straw and very fizzy. A light body, a faint whiff of grain and almost no bitterness. Best served ice cold.",
        fact: "The best-selling kind of beer in America. Rice or corn in the recipe keeps it light.",
    },
    {
        name: "Pilsner", srm: [2, 5], abv: [4.4, 5.3], ibu: [25, 40], glass: "pilsner", haze: 0,
        notes: "Bright gold under a tall white head. Crackery malt, then a crisp, spicy, flowery hop bite that finishes dry.",
        fact: "The first golden lager was brewed in Plzeň (Pilsen), in what's now the Czech Republic, in 1842.",
    },
    {
        name: "Helles", srm: [3, 5], abv: [4.7, 5.4], ibu: [16, 22], glass: "mug", haze: 0,
        notes: "Golden and soft. Fresh bread up front with just enough hops to keep it from tasting sweet.",
        fact: "Munich's everyday lager, first brewed there in the 1890s to win drinkers back from pilsner.",
    },
    {
        name: "Kölsch", srm: [3, 5], abv: [4.4, 5.2], ibu: [18, 28], glass: "stange", haze: 0,
        notes: "Pale gold and delicate. A hint of white wine fruit, a whisper of hops and a very clean finish.",
        fact: "Cologne's own. It's brewed with ale yeast but aged cold like a lager.",
    },
    {
        name: "Märzen", srm: [8, 17], abv: [5.6, 6.3], ibu: [18, 24], glass: "mug", haze: 0,
        notes: "Copper orange and toasty. Bready, lightly caramel malt that stays smooth and dry for its color.",
        fact: "Named for March, when it was brewed to last through the summer. It's the beer most Americans call Oktoberfest.",
    },
    {
        name: "Vienna Lager", srm: [9, 15], abv: [4.7, 5.5], ibu: [18, 30], glass: "pint", haze: 0,
        notes: "Amber with an orange glow. Lightly toasted malt and a touch of sweetness, then a clean, dry finish.",
        fact: "Born in Vienna in 1841. These days it lives on mostly through Mexican lagers.",
    },
    {
        name: "Doppelbock", srm: [16, 25], abv: [7, 9.5], ibu: [16, 26], glass: "tulip", haze: 0,
        notes: "Deep mahogany and strong. Dark bread crust, raisins and caramel, smooth and warming.",
        fact: "Monks in Munich brewed it as liquid bread for Lent, and lots of them still have names ending in -ator.",
    },
    {
        name: "Schwarzbier", srm: [19, 30], abv: [4.4, 5.4], ibu: [20, 35], glass: "pilsner", haze: 0,
        notes: "Black with ruby edges. A little roast and chocolate, yet light, crisp and dry.",
        fact: "German for black beer: a dark lager that drinks far lighter than it looks.",
    },
    {
        name: "Hefeweizen", srm: [2, 6], abv: [4.3, 5.6], ibu: [8, 15], glass: "weizen", haze: .8,
        notes: "Cloudy gold under a fluffy head. Banana and clove up front, soft and bready, with hardly any bitterness.",
        fact: "The banana and clove come from the yeast. There's no fruit or spice in it.",
    },
    {
        name: "Witbier", srm: [2, 4], abv: [4.5, 5.5], ibu: [8, 20], glass: "pint", haze: .9,
        notes: "Very pale and milky. Orange peel and coriander, light and a little tart.",
        fact: "This Belgian style died out in the 1950s until a milkman in Hoegaarden brought it back.",
    },
    {
        name: "Saison", srm: [5, 14], abv: [5, 7], ibu: [20, 35], glass: "tulip", haze: .35,
        notes: "Golden orange and very bubbly. Peppery, fruity yeast and a bone-dry finish.",
        fact: "It started as a farmhouse beer for seasonal farm workers in Wallonia, Belgium.",
    },
    {
        name: "Tripel", srm: [4.5, 7], abv: [7.5, 9.5], ibu: [20, 40], glass: "tulip", haze: .1,
        notes: "Bright gold and sneakily strong. Pear, pepper and honey with a dry, warming finish.",
        fact: "Trappist monks at Westmalle set the template in the 1930s. It's much stronger than it tastes.",
    },
    {
        name: "Dubbel", srm: [10, 17], abv: [6, 7.6], ibu: [15, 25], glass: "tulip", haze: 0,
        notes: "Reddish brown. Dark fruit, raisin and caramel with a soft, spicy yeast note.",
        fact: "Another Trappist style. Dark candi sugar and the yeast do most of the work.",
    },
    {
        name: "Cream Ale", srm: [2.5, 5], abv: [4.2, 5.6], ibu: [8, 20], glass: "pint", haze: 0,
        notes: "Pale gold and smooth. A little corn sweetness, a hint of fruit and very easy drinking.",
        fact: "An American ale made to compete with light lagers.",
    },
    {
        name: "Blonde Ale", srm: [3, 6], abv: [3.8, 5.5], ibu: [15, 28], glass: "pint", haze: 0,
        notes: "Light gold and friendly. Soft malt, a little fruit and gentle bitterness.",
        fact: "Often a brewery's go-to pour for people who say they don't like beer.",
    },
    {
        name: "Pale Ale", srm: [5, 10], abv: [4.5, 6.2], ibu: [30, 50], glass: "pint", haze: 0,
        notes: "Golden to light amber. Citrus and pine hops on a biscuity base, bitter but balanced.",
        fact: "Sierra Nevada Pale Ale, first brewed in 1980, made Cascade hops famous and helped kick off American craft beer.",
    },
    {
        name: "West Coast IPA", srm: [5, 10], abv: [5.5, 7.5], ibu: [50, 75], glass: "pint", haze: 0,
        notes: "Crystal clear gold. Big pine, grapefruit and resin, then a firm, dry bitterness.",
        fact: "IPA stands for India pale ale, after hoppy English ales shipped to India. California turned the hops way up.",
    },
    {
        name: "Hazy IPA", srm: [3, 7], abv: [6, 8], ibu: [25, 50], glass: "tulip", haze: 1,
        notes: "Looks like orange juice. Mango, passionfruit and citrus, soft and pillowy with low bitterness.",
        fact: "New England breweries made it famous in the 2010s. The haze is on purpose.",
    },
    {
        name: "Double IPA", srm: [6, 14], abv: [7.5, 10], ibu: [60, 100], glass: "tulip", haze: 0,
        notes: "Deep gold and big. Loads of resin and tropical fruit, with enough sweet malt to hold up a heavy bitterness.",
        fact: "Also called an imperial IPA: more malt so it can carry even more hops.",
    },
    {
        name: "Amber Ale", srm: [10, 17], abv: [4.5, 6.2], ibu: [25, 40], glass: "pint", haze: 0,
        notes: "Amber red. Caramel malt and citrusy hops in balance, with a medium body.",
        fact: "A staple of the 1980s and '90s brewpub boom.",
    },
    {
        name: "Irish Red Ale", srm: [9, 14], abv: [3.8, 5], ibu: [18, 28], glass: "pint", haze: 0,
        notes: "Ruby red. Light caramel and toffee with a dry, slightly roasty finish.",
        fact: "The red comes from a small amount of roasted barley.",
    },
    {
        name: "Brown Ale", srm: [18, 28], abv: [4.3, 6.2], ibu: [20, 30], glass: "pint", haze: 0,
        notes: "Chestnut brown. Nutty and toffee-like, with a bit of chocolate. Easygoing.",
        fact: "English brown ales came first. American ones tend to bring more hops.",
    },
    {
        name: "Porter", srm: [22, 40], abv: [4.8, 6.5], ibu: [25, 50], glass: "pint", haze: 0,
        notes: "Dark brown to black. Chocolate and caramel with a little roast, smooth all the way down.",
        fact: "Named for the London street and river porters who drank it in the 1700s.",
    },
    {
        name: "Dry Irish Stout", srm: [25, 40], abv: [4, 4.5], ibu: [25, 45], glass: "pint", haze: 0,
        notes: "Black under a creamy tan head. Coffee-like roast, dry and lighter in body than it looks.",
        fact: "That creamy head usually comes from nitrogen, which makes much smaller bubbles than carbon dioxide.",
    },
    {
        name: "Milk Stout", srm: [30, 40], abv: [4, 6], ibu: [20, 40], glass: "pint", haze: 0,
        notes: "Black and creamy. Sweet coffee and milk chocolate, full and smooth.",
        fact: "The milk is lactose, a sugar yeast can't eat, so the sweetness stays in the glass.",
    },
    {
        name: "Imperial Stout", srm: [30, 40], abv: [8, 12], ibu: [50, 90], glass: "snifter", haze: 0,
        notes: "Pitch black and thick. Dark chocolate, espresso and dark fruit, strong and warming.",
        fact: "English brewers made it extra strong for export to the Russian imperial court.",
    },
    {
        name: "Barleywine", srm: [10, 20], abv: [8, 12], ibu: [35, 90], glass: "snifter", haze: 0,
        notes: "Amber to deep copper. Toffee, dried fruit and caramel, rich and warming. Made for sipping.",
        fact: "As strong as wine but made from barley, and it can age for years.",
    },
    {
        name: "Scotch Ale", srm: [14, 25], abv: [6.5, 10], ibu: [17, 35], glass: "tulip", haze: 0,
        notes: "Deep copper to brown. Rich caramel and toffee, malty and sweet, with very little hop.",
        fact: "Also called a wee heavy. The malt does the talking here, not the hops.",
    },
    {
        name: "Gose", srm: [3, 4], abv: [4.2, 4.8], ibu: [5, 12], glass: "stange", haze: .5,
        notes: "Pale and a little hazy. Tart and a touch salty, with a hint of coriander.",
        fact: "It comes from Goslar and Leipzig in Germany, and the salt is part of the recipe.",
    },
    {
        name: "Berliner Weisse", srm: [2, 3], abv: [2.8, 3.8], ibu: [3, 8], glass: "weizen", haze: .6,
        notes: "Very pale and hazy. Sharp, lemony sourness, low strength and super fizzy.",
        fact: "In Berlin it's often served with a shot of raspberry or woodruff syrup.",
    },
];
