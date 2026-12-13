/*
 * =============================================================================
 *  TibiaWiki Outfitter - TIBIA CLIENT IDS                  (generated data)
 * =============================================================================
 *  The Tibia client's look-type ids of the Outfitter's player outfits and mounts,
 *  used for the "Tibia" outfit code (js/outfitter-tibia-code.js). Keys are the
 *  Outfitter's names (js/outfitter-assets.js); outfits are [male id, female id].
 *
 *  Source: Tibia LookType Generator, https://sleqqus.com/tlg/ (its client 15.01
 *  lists), retrieved 2026-12-13, matched by name only; plus 59 items the page does not
 *  list, supplied by the site owner (tests/fixtures/outfitter/client-ids-added.json).
 *  Every id was checked to be an outfit / mount in the installed Tibia client.
 *  Items without an id: 0; the Outfitter shows no code for them.
 *
 *  Do not edit by hand. Regenerate with:
 *    node website/tests/make_outfitter_client_ids.mjs <saved copy of the page's HTML> \
 *      --added website/tests/fixtures/outfitter/client-ids-added.json
 * =============================================================================
 */
window.OutfiterClientIds = {
    version: '1501',
    outfits: {
        Citizen: [128, 136], Hunter: [129, 137], Mage: [130, 138], Knight: [131, 139],
        Nobleman: [132, 140], Summoner: [133, 141], Warrior: [134, 142], Barbarian: [143, 147],
        Druid: [144, 148], Wizard: [145, 149], Oriental: [146, 150], Pirate: [151, 155],
        Assassin: [152, 156], Beggar: [153, 157], Shaman: [154, 158], Norseman: [251, 252],
        Jester: [273, 270], Brotherhood: [278, 279], Nightmare: [268, 269], Demon_Hunter: [289, 288],
        Yalaharian: [325, 324], Newly_Wed: [328, 329], Warmaster: [335, 336], Wayfarer: [367, 366],
        Afflicted: [430, 431], Elementalist: [432, 433], Deepling: [463, 464], Insectoid: [465, 466],
        Entrepreneur: [472, 471], Crystal_Warlord: [512, 513], Soil_Guardian: [516, 514], Demon_Outfit: [541, 542],
        Cave_Explorer: [574, 575], Dream_Warden: [577, 578], Jersey: [619, 620], Glooth_Engineer: [610, 618],
        Beastmaster: [637, 636], Champion: [633, 632], Conjurer: [634, 635], Chaos_Acolyte: [665, 664],
        Ranger: [684, 683], Death_Herald: [667, 666], Ceremonial_Garb: [695, 694], Puppeteer: [697, 696],
        Spirit_Caller: [699, 698], Evoker: [725, 724], Seaweaver: [733, 732], Recruiter: [746, 745],
        Sea_Dog: [750, 749], Royal_Pumpkin: [760, 759], Rift_Warrior: [846, 845], Winter_Warden: [853, 852],
        Philosopher: [873, 874], Arena_Champion: [884, 885], Lupine_Warden: [899, 900], Retro_Warrior: [962, 963],
        Retro_Summoner: [964, 965], Retro_Nobleman: [966, 967], Retro_Mage: [968, 969], Retro_Knight: [970, 971],
        Retro_Hunter: [972, 973], Retro_Citizen: [974, 975], Festive_Outfit: [931, 929], Grove_Keeper: [908, 909],
        Pharaoh: [955, 956], Trophy_Hunter: [957, 958], Herbalist: [1021, 1020], Sun_Priest: [1023, 1024],
        Makeshift_Warrior: [1042, 1043], Siege_Master: [1051, 1050], Mercenary: [1056, 1057], Discoverer: [1094, 1095],
        Battle_Mage: [1069, 1070], Sinister_Archer: [1102, 1103], Pumpkin_Mummy: [1127, 1128], Dream_Warrior: [1146, 1147],
        Percht_Raider: [1161, 1162], Owl_Keeper: [1173, 1174], Guidon_Bearer: [1186, 1187], Lion_of_War: [1206, 1207],
        Veteran_Paladin: [1204, 1205], Void_Master: [1202, 1203], Golden_Outfit: [1210, 1211], Hand_of_the_Inquisition: [1243, 1244],
        Breezy_Garb: [1245, 1246], Orcsoberfest_Garb: [1251, 1252], Poltergeist: [1270, 1271], Falconer: [1282, 1283],
        Herder: [1279, 1280], Trailblazer: [1292, 1293], Dragon_Slayer: [1288, 1289], Revenant: [1322, 1323],
        Jouster: [1331, 1332], Moth_Cape: [1338, 1339], Rascoohan: [1371, 1372], Merry_Garb: [1382, 1383],
        Rune_Master: [1384, 1385], Forest_Warden: [1415, 1416], Citizen_of_Issavi: [1386, 1387], Royal_Bounacean_Advisor: [1436, 1437],
        Dragon_Knight: [1444, 1445], Arbalester: [1449, 1450], Royal_Costume: [1457, 1456], Formal_Dress: [1460, 1461],
        Ghost_Blade: [1489, 1490], Nordic_Chieftain: [1500, 1501], 'Fire-Fighter': [1568, 1569], Fencer: [1575, 1576],
        Shadowlotus_Disciple: [1581, 1582], Ancient_Aucar: [1597, 1598], Frost_Tracer: [1612, 1613], Armoured_Archer: [1618, 1619],
        Decaying_Defender: [1662, 1663], Darklight_Evoker: [1675, 1676], Flamefury_Mage: [1680, 1681], Draccoon_Herald: [1722, 1723],
        Doom_Knight: [1713, 1714], Celestial_Avenger: [1725, 1726], Blade_Dancer: [1745, 1746], Rootwalker: [1774, 1775],
        Beekeeper: [1776, 1777], Fiend_Slayer: [1809, 1808], Monk: [1824, 1825], Winged_Druid: [1831, 1832],
        Martial_Artist: [1837, 1838], Field_Surgeon: [1814, 1815], Necromancer: [1845, 1846], Illuminator: [1860, 1861],
        Bat_Knight: [1874, 1875], Feral_Trapper: [1907, 1906], Phoenix_Evoker: [1920, 1921], Aerial_Disciple: [1936, 1937],
        Vampire_Noble: [1948, 1949], Moon_Guardian: [1976, 1977], Illuminated_Warrior: [1973, 1974], Captains: [1940, 1941],
        Omega_Knight: [2026, 2027]
    },
    mounts: {
        Widow_Queen: 368, Racing_Bird: 369, War_Bear: 370, 'Black_Sheep_(Mount)': 371, 'Midnight_Panther_(Mount)': 372,
        'Draptor_(Mount)': 373, Titanica: 374, Tin_Lizzard: 375, Blazebringer: 376, Rapid_Boar: 377,
        'Stampor_(Mount)': 378, 'Undead_Cavebear_(Mount)': 379, 'Crystal_Wolf_(Mount)': 390, 'Dromedary_(Mount)': 405, Kingly_Deer: 401,
        'Donkey_(Mount)': 387, Scorpion_King: 406, Tamed_Panda: 402, Tiger_Slug: 388, Uniwheel: 389,
        Armoured_War_Horse: 426, War_Horse: 392, Lady_Bug: 447, 'Manta_Ray_(Mount)': 450, Shadow_Draptor: 427,
        'Gnarlhound_(Mount)': 515, 'Dragonling_(Mount)': 506, 'Magma_Crawler_(Mount)': 503, 'Ironblight_(Mount)': 502, Crimson_Ray: 521,
        Steelbeak: 522, 'Water_Buffalo_(Mount)': 526, Tombstinger: 546, Platesaurian: 547, Ursagrodon: 548,
        The_Hellgrip: 559, 'Noble_Lion_(Mount)': 571, Desert_King: 572, 'Shock_Head_(Mount)': 580, 'Walker_(Mount)': 606,
        Azudocus: 621, Carpacosaurus: 622, Death_Crawler: 624, Flamesteed: 626, Jade_Lion: 627,
        Jade_Pincer: 628, Nethersteed: 629, Tempest: 630, Winter_King: 631, Blackpelt: 651,
        Shadow_Hart: 685, Black_Stag: 686, Emperor_Deer: 687, Flying_Divan: 688, Magic_Carpet: 689,
        Floating_Kashmir: 690, Doombringer: 644, Tundra_Rambler: 672, Highland_Yak: 673, Glacier_Vagabond: 674,
        Golden_Dragonfly: 669, Steel_Bee: 670, Copper_Fly: 671, Hailstorm_Fury: 648, Poisonbane: 650,
        Siegebreaker: 649, Woodland_Prince: 647, Glooth_Glider: 682, Ringtail_Waccoon: 691, Night_Waccoon: 692,
        Emerald_Waccoon: 693, Flitterkatzen: 726, Venompaw: 727, Batcat: 728, Sea_Devil: 734,
        Coralripper: 735, Plumfish: 736, Gorongra: 738, Noctungra: 739, Silverneck: 740,
        Slagsnare: 761, Nightstinger: 762, Razorcreep: 763, Rift_Runner: 848, Nightdweller: 849,
        Frostflare: 850, Cinderhoof: 851, Bloodcurl: 869, Leafscuttler: 870, Mouldpincer: 868,
        'Sparkion_(Mount)': 883, Swamp_Snapper: 886, Mould_Shell: 887, Reed_Lurker: 888, Neon_Sparkid: 889,
        Vortexion: 890, Ivory_Fang: 901, Shadow_Claw: 902, Snow_Pelt: 903, 'Stone_Rhino_(Mount)': 937,
        Arctic_Unicorn: 1018, Blazing_Unicorn: 1017, Prismatic_Unicorn: 1019, Cranium_Spider: 1025, Cave_Tarantula: 1026,
        Gloom_Widow: 1027, 'Mole_(Mount)': 1049, Marsh_Toad: 1052, Sanguine_Frog: 1053, Toxic_Toad: 1054,
        Fleeting_Knowledge: 1101, Ebony_Tiger: 1091, Feral_Tiger: 1092, Jungle_Tiger: 1093, Tawny_Owl: 1104,
        Snowy_Owl: 1105, Boreal_Owl: 1106, Lacewing_Moth: 1150, Hibernal_Moth: 1151, Cold_Percht_Sleigh: 1163,
        Bright_Percht_Sleigh: 1164, Dark_Percht_Sleigh: 1165, Festive_Snowman: 1167, Muffled_Snowman: 1168, Caped_Snowman: 1169,
        Rabbit_Rickshaw: 1179, Bunny_Dray: 1180, Cony_Cart: 1181, Nightmarish_Crocovile: 1185, River_Crocovile: 1183,
        Swamp_Crocovile: 1184, Cerberus_Champion: 1209, Jousting_Eagle: 1208, 'Gryphon_(Mount)': 1191, Battle_Badger: 1247,
        Ether_Badger: 1248, Zaoan_Badger: 1249, Blue_Rolling_Barrel: 1257, Green_Rolling_Barrel: 1259, Red_Rolling_Barrel: 1258,
        Antelope: 1281, Haze: 1269, Snow_Strider: 1284, Dusk_Pryer: 1285, Dawn_Strayer: 1286,
        Cold_Percht_Sleigh_Variant: 1229, Bright_Percht_Sleigh_Variant: 1230, Dark_Percht_Sleigh_Variant: 1231, Coral_Rhea: 1325, Eventide_Nandu: 1326,
        Savanna_Ostrich: 1324, Phantasmal_Jade: 1321, White_Lion: 1336, Cunning_Hyaena: 1334, Scruffy_Hyaena: 1335,
        Voracious_Hyaena: 1333, Krakoloss: 1363, Festive_Mammoth: 1381, Holiday_Mammoth: 1380, Merry_Mammoth: 1379,
        Void_Watcher: 1389, Rune_Watcher: 1390, Rift_Watcher: 1391, Dandelion: 1441, Hyacinth: 1439,
        Peony: 1440, Singeing_Steed: 1431, Shellodon: 1430, Phant: 1417, Rustwurm: 1446,
        Bogwurm: 1447, Gloomwurm: 1448, Emerald_Raven: 1453, Mystic_Raven: 1454, Radiant_Raven: 1455,
        Gloothomotive: 1459, Dreadhare: 906, Ember_Saurian: 960, Emerald_Sphinx: 951, Floating_Augur: 1266,
        Floating_Sage: 1264, Floating_Scholar: 1265, Gold_Sphinx: 950, Jackalope: 905, Jungle_Saurian: 959,
        Lagoon_Saurian: 961, Shadow_Sphinx: 952, Wolpertinger: 907, Topaz_Shrine: 1491, Jade_Shrine: 1492,
        Obsidian_Shrine: 1493, Poppy_Ibex: 1526, Mint_Ibex: 1527, Cinnamon_Ibex: 1528, Giant_Beaver: 1536,
        Parade_Horse: 1578, Jousting_Horse: 1579, Tourney_Horse: 1580, Mutated_Abomination: 1599, Brass_Speckled_Koi: 1609,
        Ink_Spotted_Koi: 1610, Tangerine_Flecked_Koi: 1608, Frostbringer: 1615, Winterstride: 1616, Icebreacher: 1617,
        Boisterous_Bull: 1672, Obstinate_Ox: 1674, Surly_Steer: 1673, 'Foxmouse_(Mount)': 1632, Spirit_of_Purity: 1682,
        Darkfire_Devourer: 1677, Corpsefire_Skull: 1687, Magma_Skull: 1686, Doom_Skull: 1685, 'Mystic_Jaguar_(Mount)': 1721,
        Gorgon_Hydra: 1724, Dawnbringer_Pegasus: 1727, Wrathfire_Pegasus: 1728, Skybreaker_Pegasus: 1729, Glacier_Wyrm: 1742,
        Bog_Tyrant: 1743, Crimson_Fang: 1744, Pegasus: 1730, Bumblebee: 1778, Primal_Demonosaur: 1810,
        Night_Locust: 1833, Leaf_Locust: 1834, Pearl_Locust: 1835, 'Rented_Horse_(A)': 421, 'Rented_Horse_(B)': 437,
        'Rented_Horse_(C)': 438, 'Rented_Horse_(Recruiter)': 747, Finished_Cold_Percht_Sleigh: 1232, Finished_Bright_Percht_Sleigh: 1233, Finished_Dark_Percht_Sleigh: 1234,
        Benevolent_Coral_Rhea: 1310, Benevolent_Eventide_Nandu: 1311, Benevolent_Savanna_Ostrich: 1309, Ripptor: 1577, Pallbearer: 1813,
        Hell_Demonosaur: 1826, Alpha_Demonosaur: 1827, Satin_Moth: 1836, Corpse_Phoenix: 1842, Death_Phoenix: 1843,
        Soul_Phoenix: 1844, 'Gloom_Maw_(Mount)': 1866, Battle_Werewolf: 1873, Battlefrazzle: 1882, Tidal_Seawater_Predator: 1908,
        Ashen_Coast_Predator: 1909, Crimson_Bay_Predator: 1910, Flame_Bear: 1919, Guardian_Lion: 1935, Reliable_Ram: 1934,
        Vampiric_Hound: 1945, Night_Hound: 1946, Infernal_Hound: 1947, Djinntaur: 1978, 'Radiant_Nimbus_(Mount)': 1975,
        'Jaracal_(Mount)': 1962, Landsailer: 1938, Blue_Party_Hat_Horse: 2006, Blue_Party_Hat_Tarantula: 2011, Green_Party_Hat_Horse: 2007,
        Green_Party_Hat_Tarantula: 2012, Luxury_Ratmobile: 1986, Pink_Party_Hat_Horse: 2008, Pink_Party_Hat_Tarantula: 2013, Prestigious_Ratmobile: 1987,
        Red_Party_Hat_Horse: 2005, Red_Party_Hat_Tarantula: 2010, Stylish_Ratmobile: 1985, Yellow_Party_Hat_Horse: 2009, Yellow_Party_Hat_Tarantula: 2014
    }
};
