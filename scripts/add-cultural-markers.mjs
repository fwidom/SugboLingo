#!/usr/bin/env node
/**
 * Idempotently adds 62 geographically authentic, Wolff-diacritic-verified cultural
 * markers to public/archipelago-data.js so every subregion meets the required density:
 *   - Bohol (Units 1-5):     >= 4 markers per subregion
 *   - Leyte (Units 6-13):    >= 3 markers per subregion
 *   - Negros (Units 14-21):  >= 3 markers per subregion
 *   - Cebu (Units 22-33):    >= 2 markers per subregion
 *   - Mindanao (Units 34-50): >= 2 markers per subregion
 *
 * Placement uses exact point-in-polygon + interior clearance + collision avoidance
 * against lesson pathway nodes, unit badges, and existing landmarks.
 */

import fs from "node:fs";

const ARCH_PATH = "public/archipelago-data.js";

const NEW_LANDMARKS = [
  // =========================================================================
  // BOHOL (Units 1-5) — target >= 4 per subregion (+10 markers)
  // =========================================================================
  {
    islandId: "bohol",
    unitId: 1,
    dir: "S",
    id: "candijay_cadapdapan",
    name: "Can-umantad Falls & Cadapdapan Terraces",
    icon: "waterfall",
    region: "Candijay, East Bohol",
    summary:
      "Bohol's tallest waterfall plunges 60 feet above emerald hillside rice terraces carved into Candijay's fertile eastern valley.",
    phraseCeb: "Lunhaw kaáyo ang mga humayan sa Candijay.",
    phraseEn: "The rice terraces in Candijay are very lush green.",
    phraseTl: "Napakaluntian ng mga palayan sa Candijay.",
  },
  {
    islandId: "bohol",
    unitId: 1,
    dir: "NW",
    id: "ubay_stock_farm",
    name: "Ubay Stock Farm & Rolling Pastures",
    icon: "hills",
    region: "Ubay, Northeast Bohol",
    summary:
      "Wide sunlit grasslands in Bohol's northernmost cattle-raising hub stretch toward the Camotes Sea and peaceful coastal fishponds.",
    phraseCeb: "Lapad ang mga sibsibánan sa lungsod sa Ubay.",
    phraseEn: "The pasturelands in the town of Ubay are wide.",
    phraseTl: "Malawak ang mga pastulan sa bayan ng Ubay.",
  },
  {
    islandId: "bohol",
    unitId: 2,
    dir: "NE",
    id: "danajon_reef",
    name: "Danajon Double Barrier Reef",
    icon: "fish",
    region: "Talibon & Getafe, North Bohol",
    summary:
      "One of only six double barrier reefs on Earth, Danajon Bank nurtures rich coral gardens, seagrass beds, and generations of North Bohol fishers.",
    phraseCeb: "Daghan ang isdà sa dakong kagasángan sa Talibon.",
    phraseEn: "There are many fish in the great coral reef of Talibon.",
    phraseTl: "Maraming isda sa malaking bahura ng Talibon.",
  },
  {
    islandId: "bohol",
    unitId: 2,
    dir: "SE",
    id: "dagohoy_highlands",
    name: "Francisco Dagohoy & Danao Highlands",
    icon: "monument",
    region: "Danao, North-Central Bohol",
    summary:
      "These rugged limestone hills sheltered Francisco Dagohoy's 85-year Boholano uprising (1744–1829), the longest revolt in Philippine history.",
    phraseCeb: "Maísog ang mga Bol-anon sáma ni Dagohoy.",
    phraseEn: "Boholanos are brave like Dagohoy.",
    phraseTl: "Matapang ang mga Bol-anon tulad ni Dagohoy.",
  },
  {
    islandId: "bohol",
    unitId: 2,
    dir: "SW",
    id: "sagbayan_peak",
    name: "Sagbayan Peak & Butterfly Dome",
    icon: "hills",
    region: "Sagbayan, North Bohol",
    summary:
      "A breezy hilltop lookout in northern Bohol offering sweeping views of conical karst hills and gardens fluttering with native butterflies.",
    phraseCeb: "Nindot ang talan-áwon gíkan sa bungtod sa Sagbayan.",
    phraseEn: "The view from the hill of Sagbayan is lovely.",
    phraseTl: "Maganda ang tanawin mula sa burol ng Sagbayan.",
  },
  {
    islandId: "bohol",
    unitId: 3,
    dir: "SW",
    id: "bilar_forest",
    name: "Bilar Man-Made Mahogany Forest",
    icon: "palm",
    region: "Bilar, Central Bohol",
    summary:
      "A cool two-kilometer canopy of towering mahogany trees hand-planted by Boholano residents in the 1960s to reforest the interior watershed.",
    phraseCeb: "Bugnaw ang dálan iláwom sa kakahóyan sa Bilar.",
    phraseEn: "The road beneath the trees of Bilar is cool.",
    phraseTl: "Malamig ang daan sa ilalim ng kakahuyan sa Bilar.",
  },
  {
    islandId: "bohol",
    unitId: 3,
    dir: "SE",
    id: "dimiao_pahangog",
    name: "Pahangog Twin Falls & Dimiao Church",
    icon: "waterfall",
    region: "Dimiao, South Bohol",
    summary:
      "Twin turquoise cascades tumble over mossy karst boulders near Dimiao's 19th-century coral-stone parish church along Bohol's southern coast.",
    phraseCeb: "Tin-aw ug bugnaw ang túbig sa busay sa Dimiao.",
    phraseEn: "The water at Dimiao's waterfall is clear and cool.",
    phraseTl: "Malinaw at malamig ang tubig sa talon ng Dimiao.",
  },
  {
    islandId: "bohol",
    unitId: 4,
    dir: "SW",
    id: "punta_cruz",
    name: "Punta Cruz Heritage Watchtower",
    icon: "monument",
    region: "Maribojoc, West Bohol",
    summary:
      "Built in 1796 from cut coral stone on a limestone headland overlooking Cebu Strait, this rare triangular watchtower guarded West Bohol's coast.",
    phraseCeb: "Makítà ang Sugbo gíkan sa lantáwan sa Punta Cruz.",
    phraseEn: "Cebu can be seen from the Punta Cruz watchtower.",
    phraseTl: "Makikita ang Cebu mula sa bantayan ng Punta Cruz.",
  },
  {
    islandId: "bohol",
    unitId: 4,
    dir: "W",
    id: "loon_inangangan",
    name: "Loon Inang-angan Coral Steps",
    icon: "church",
    region: "Loon, West Bohol",
    summary:
      "Carved in the 19th century, the historic Inang-angan coral-block stairway climbs 174 steps from Napo's shore up to Loon's hill-crest parish plaza.",
    phraseCeb: "Gisaka námò ang bato nga hagdanan sa Loon.",
    phraseEn: "We climbed the stone stairway of Loon.",
    phraseTl: "Inakyat namin ang batong hagdanan ng Loon.",
  },
  {
    islandId: "bohol",
    unitId: 4,
    dir: "N",
    id: "calape_pangangan",
    name: "Pangangan Mangrove Causeway",
    icon: "palm",
    region: "Calape, West Bohol",
    summary:
      "A scenic coastal causeway connects mainland Calape to Pangangan Island across tidal flats, lush mangroves, and glowing Visayan sunsets.",
    phraseCeb: "Nindot kaáyo ang pagsálop sa adlaw sa Calape.",
    phraseEn: "The sunset in Calape is very beautiful.",
    phraseTl: "Napakaganda ng paglubog ng araw sa Calape.",
  },

  // =========================================================================
  // LEYTE (Units 6-13) — target >= 3 per subregion (+14 markers)
  // =========================================================================
  {
    islandId: "leyte",
    unitId: 6,
    dir: "SE",
    id: "padre_burgos_reefs",
    name: "Padre Burgos Coral Walls & Tangkaan",
    icon: "turtle",
    region: "Padre Burgos, Southern Leyte",
    summary:
      "Sheer coral walls along Sogod Bay's western headland shelter hawksbill sea turtles, vibrant sea fans, and traditional fishing boats near Tangkaan.",
    phraseCeb: "Mabulokon ang kagasángan sa daplin sa Padre Burgos.",
    phraseEn: "The coral reefs along Padre Burgos are colorful.",
    phraseTl: "Makulay ang mga bahura sa baybayin ng Padre Burgos.",
  },
  {
    islandId: "leyte",
    unitId: 7,
    dir: "NW",
    id: "agas_agas_bridge",
    name: "Agas-Agas Bridge & Sogod Gorge",
    icon: "bridge",
    region: "Sogod, Southern Leyte",
    summary:
      "Soaring 89 meters above a rainforest gorge, Agas-Agas is the Philippines' tallest highway bridge, connecting northern and southern Leyte across mountain ridges.",
    phraseCeb: "Hábog kaáyo ang tulay sa Agas-Agas sa Sogod.",
    phraseEn: "The Agas-Agas Bridge in Sogod is very high.",
    phraseTl: "Napakataas ng tulay ng Agas-Agas sa Sogod.",
  },
  {
    islandId: "leyte",
    unitId: 7,
    dir: "NE",
    id: "hinunangan_twin_isles",
    name: "San Pedro & San Pablo Twin Isles",
    icon: "beach",
    region: "Hinunangan, Southern Leyte",
    summary:
      "Twin emerald limestone islets facing the Pacific off Hinunangan are treasured for white-sand coves, abaca farms, and calm morning seas.",
    phraseCeb: "Malináwon ang baybáyon sa lungsod sa Hinunangan.",
    phraseEn: "The shoreline in the town of Hinunangan is peaceful.",
    phraseTl: "Payapa ang baybayin sa bayan ng Hinunangan.",
  },
  {
    islandId: "leyte",
    unitId: 8,
    dir: "N",
    id: "vsu_baybay",
    name: "Visayas State University & Mt. Pangasugan",
    icon: "university",
    region: "Baybay City, West Leyte",
    summary:
      "Cradled between lush Mt. Pangasugan and the Camotes Sea, VSU's scenic botanical campus is a premier center for Visayan agriculture and ecology.",
    phraseCeb: "Daghan ang mga estudyante nga nagtuon sa Baybay.",
    phraseEn: "Many students are studying in Baybay.",
    phraseTl: "Maraming estudyante ang nag-aaral sa Baybay.",
  },
  {
    islandId: "leyte",
    unitId: 8,
    dir: "SE",
    id: "hindang_caves",
    name: "Hindang Limestone Caves & Bato Coast",
    icon: "cave",
    region: "Hindang & Hilongos, West Leyte",
    summary:
      "Cathedral-like limestone caverns with hanging stalactites overlook the bustling Cebuano-speaking coastal towns of Hindang, Hilongos, and Bato.",
    phraseCeb: "Bugnaw sa sulod sa dakong lángub sa Hindang.",
    phraseEn: "It is cool inside the large cave of Hindang.",
    phraseTl: "Malamig sa loob ng malaking kuweba sa Hindang.",
  },
  {
    islandId: "leyte",
    unitId: 9,
    dir: "SE",
    id: "abuyog_buyogan",
    name: "Buyogan Festival & Abuyog Honey",
    icon: "crown",
    region: "Abuyog, Southeast Leyte",
    summary:
      "Named after the 'buyog' (honeybee), Abuyog's joyful August festival celebrates sweet mountain honey, golden harvests, and rhythmic street dancing.",
    phraseCeb: "Tam-is ang dugos nga gíkan sa kabukíran sa Abuyog.",
    phraseEn: "The honey from the mountains of Abuyog is sweet.",
    phraseTl: "Matamis ang pulot na galing sa kabundukan ng Abuyog.",
  },
  {
    islandId: "leyte",
    unitId: 9,
    dir: "W",
    id: "burauen_springs",
    name: "Burauen Mountain Springs & Rivers",
    icon: "river",
    region: "Burauen, Central Leyte",
    summary:
      "Celebrated as Leyte's spring capital, Burauen's cool mineral waters and terraced foothills flow directly from the island's central volcanic spine.",
    phraseCeb: "Bugnaw ug tin-aw ang mga tubod sa Burauen.",
    phraseEn: "The natural springs in Burauen are cool and clear.",
    phraseTl: "Malamig at malinaw ang mga bukal sa Burauen.",
  },
  {
    islandId: "leyte",
    unitId: 10,
    dir: "W",
    id: "palo_cathedral",
    name: "Palo Cathedral & Binagol Delicacies",
    icon: "church",
    region: "Palo, Eastern Leyte",
    summary:
      "Founded in 1596 beneath Guinhangdan Hill, Palo's twin-spired cathedral stands beside Leyte's famous chocolate-rich 'moron' and coconut-shell 'binagol' stalls.",
    phraseCeb: "Lamì kaáyo ang binágol ug moron sa Palo.",
    phraseEn: "The binagol and moron delicacies of Palo are very delicious.",
    phraseTl: "Napakasarap ng binagol at moron sa Palo.",
  },
  {
    islandId: "leyte",
    unitId: 10,
    dir: "S",
    id: "tanauan_pasaka",
    name: "Tanauan Pasaka & Leyte Gulf Coast",
    icon: "wave",
    region: "Tanauan & Tolosa, Eastern Leyte",
    summary:
      "Historic towns along Leyte Gulf celebrate the Pasaka Festival—an annual dance of gratitude for bountiful sea catches and rich coastal harvests.",
    phraseCeb: "Gisaúlog sa mga táwo ang daghang abot sa dágat.",
    phraseEn: "The people celebrate the abundant harvest of the sea.",
    phraseTl: "Ipinagdiriwang ng mga tao ang masaganang ani ng dagat.",
  },
  {
    islandId: "leyte",
    unitId: 11,
    dir: "W",
    id: "carigara_bay",
    name: "Carigara Bay & Historic Port",
    icon: "ship",
    region: "Carigara & Barugo, North Leyte",
    summary:
      "One of the oldest coastal settlements in Eastern Visayas, Carigara Bay has sheltered Visayan trading vessels and fishing fleets since before the 16th century.",
    phraseCeb: "Daghan ang mga sakayan sa pantalan sa Carigara.",
    phraseEn: "There are many boats at the port of Carigara.",
    phraseTl: "Maraming bangka sa daungan ng Carigara.",
  },
  {
    islandId: "leyte",
    unitId: 11,
    dir: "S",
    id: "tacloban_cancabato",
    name: "Cancabato Bay & Tacloban Heritage",
    icon: "monument",
    region: "Tacloban City, Leyte",
    summary:
      "Anchored along Cancabato Bay, Tacloban's heritage plazas and lively seaside markets bridge Waray and Cebuano coastal communities across the strait.",
    phraseCeb: "Bíbo kaáyo ang merkádo duol sa baybáyon sa Tacloban.",
    phraseEn: "The market near Tacloban's shoreline is very lively.",
    phraseTl: "Napakasigla ng palengke malapit sa baybayin ng Tacloban.",
  },
  {
    islandId: "leyte",
    unitId: 12,
    dir: "E",
    id: "tabango_mangroves",
    name: "Tabango & Calubian Mangrove Bays",
    icon: "fish",
    region: "Tabango & Calubian, NW Leyte",
    summary:
      "Quiet Cebuano-speaking fishing coves along Leyte's northwestern peninsula are lined with thriving mangrove sanctuaries and hand-carved outrigger boats.",
    phraseCeb: "Moadto ang mga mangingisdà sa dágat sayo sa buntag.",
    phraseEn: "The fishers head out to sea early in the morning.",
    phraseTl: "Pumupunta ang mga mangingisda sa dagat nang maaga sa umaga.",
  },
  {
    islandId: "leyte",
    unitId: 13,
    dir: "W",
    id: "ormoc_pineapples",
    name: "Ormoc Queen Pineapple Plantations",
    icon: "pineapple",
    region: "Ormoc City, West Leyte",
    summary:
      "Renowned across the Visayas for its golden, honey-sweet Queen pineapples, Ormoc celebrates its signature harvest each June with the vibrant Piña Festival.",
    phraseCeb: "Tam-is ug humot kaáyo ang pinya sa Ormoc.",
    phraseEn: "Ormoc's pineapples are very sweet and fragrant.",
    phraseTl: "Napakatamis at mabango ang pinya ng Ormoc.",
  },
  {
    islandId: "leyte",
    unitId: 13,
    dir: "N",
    id: "tongonan_geothermal",
    name: "Tongonan Geothermal Highlands",
    icon: "volcano",
    region: "Kananga & Ormoc, West Leyte",
    summary:
      "Set in steaming volcanic valleys north of Ormoc, Tongonan's geothermal fields generate clean renewable electricity powering islands across the Visayas.",
    phraseCeb: "Naghátag og kusog ang ínit nga yútà sa Tongonan.",
    phraseEn: "The geothermal earth of Tongonan provides energy.",
    phraseTl: "Nagbibigay ng enerhiya ang mainit na lupa ng Tongonan.",
  },

  // =========================================================================
  // NEGROS (Units 14-21) — target >= 3 per subregion (+13 markers)
  // =========================================================================
  {
    islandId: "negros",
    unitId: 14,
    dir: "C",
    id: "victorias_mural",
    name: "Church of the Angry Christ (Victorias)",
    icon: "church",
    region: "Victorias City, North Negros",
    summary:
      "Inside St. Joseph the Worker Chapel glows Alfonso Ossorio's iconic 1950 modern mosaic mural blending bold Visayan folk colors with sacred art.",
    phraseCeb: "Mabulokon ug talagsaon ang simbahan sa Victorias.",
    phraseEn: "The church in Victorias is colorful and extraordinary.",
    phraseTl: "Makulay at pambihira ang simbahan sa Victorias.",
  },
  {
    islandId: "negros",
    unitId: 15,
    dir: "E",
    id: "mambukal_springs",
    name: "Mambukal Hot Springs & Seven Falls",
    icon: "waterfall",
    region: "Murcia, Negros Occidental",
    summary:
      "Tucked on Mt. Kanlaon's western flank, Mambukal's sulfur hot springs, fruit-bat canopy, and seven forest waterfalls offer cool mountain respite.",
    phraseCeb: "Nindot mopahúlay sa mga ínit nga tubod sa Mambukal.",
    phraseEn: "It is relaxing to rest at the hot springs of Mambukal.",
    phraseTl: "Masarap magpahinga sa mga mainit na bukal ng Mambukal.",
  },
  {
    islandId: "negros",
    unitId: 15,
    dir: "S",
    id: "bago_ancestral",
    name: "Bago Heritage & Balay ni Tana Dicang",
    icon: "monument",
    region: "Bago City, Negros Occidental",
    summary:
      "Home to the 1898 Cinco de Noviembre historic bluff and stately 19th-century ancestral houses crafted during Negros's golden era of sugar artistry.",
    phraseCeb: "Daghan ang karáan nga balay nga giatiman sa Bago.",
    phraseEn: "Many ancestral houses are cared for in Bago.",
    phraseTl: "Maraming lumang bahay ang inaalagaan sa Bago.",
  },
  {
    islandId: "negros",
    unitId: 16,
    dir: "N",
    id: "dsb_pine_ridge",
    name: "Don Salvador Benedicto Pine Highlands",
    icon: "hills",
    region: "Don Salvador Benedicto, Negros",
    summary:
      "Known as the 'Little Baguio of Negros', this cool mountain pass winds past pine-lined roads, misty waterfalls, and vibrant highland flower farms.",
    phraseCeb: "Tugnaw ang hángin sa kabukíran sa Salvador Benedicto.",
    phraseEn: "The breeze in the highlands of Salvador Benedicto is chilly.",
    phraseTl: "Malamig ang hangin sa kabundukan ng Salvador Benedicto.",
  },
  {
    islandId: "negros",
    unitId: 16,
    dir: "SE",
    id: "canlaon_balete",
    name: "Canlaon Century Balete Tree",
    icon: "palm",
    region: "Canlaon City, Negros Oriental",
    summary:
      "Standing over 1,300 years old in Barangay Lumapao, this colossal ancient balete tree shelters a hollow trunk large enough to walk inside.",
    phraseCeb: "Karáan ug dakò kaáyo ang káhoy nga balíte sa Canlaon.",
    phraseEn: "The balete tree in Canlaon is very ancient and huge.",
    phraseTl: "Napakaluma at napakalaki ng punong balete sa Canlaon.",
  },
  {
    islandId: "negros",
    unitId: 17,
    dir: "NE",
    id: "sipaway_island",
    name: "Sipaway Island & Century Mangrove",
    icon: "beach",
    region: "San Carlos City, East Negros",
    summary:
      "A calm coral-fringed island just across from San Carlos Port, sheltering peaceful fishing villages and one of Negros's oldest mangrove stands.",
    phraseCeb: "Malináwon ang baybáyon sa Isla sa Sipaway.",
    phraseEn: "The beach on Sipaway Island is peaceful.",
    phraseTl: "Payapa ang dalampasigan sa Isla ng Sipaway.",
  },
  {
    islandId: "negros",
    unitId: 17,
    dir: "SW",
    id: "guihulngan_coast",
    name: "Guihulngan & Tañon Strait Coast",
    icon: "fish",
    region: "Guihulngan & La Libertad, Negros Oriental",
    summary:
      "A proud Cebuano-speaking coastal corridor facing Cebu across Tañon Strait, where early-morning markets overflow with fresh reef catch and native craft.",
    phraseCeb: "Lab-as ang isdà sa merkádo sa Guihulngan.",
    phraseEn: "The fish in the Guihulngan market is fresh.",
    phraseTl: "Sariwa ang isda sa palengke ng Guihulngan.",
  },
  {
    islandId: "negros",
    unitId: 18,
    dir: "SE",
    id: "mag_aso_kabankalan",
    name: "Mag-Aso Falls & Misty Turquoise Pool",
    icon: "waterfall",
    region: "Kabankalan City, Negros Occidental",
    summary:
      "Named after the Visayan word 'aso' (smoke) for the delicate mist rising from its turquoise basin, framed by towering karst limestone walls.",
    phraseCeb: "Punò sa gábon ang bugnaw nga busay sa Mag-Aso.",
    phraseEn: "The cool waterfall of Mag-Aso is filled with mist.",
    phraseTl: "Puno ng hamog ang malamig na talon ng Mag-Aso.",
  },
  {
    islandId: "negros",
    unitId: 18,
    dir: "W",
    id: "ilog_river_heritage",
    name: "Ilog River & First Negros Capital",
    icon: "river",
    region: "Ilog, Negros Occidental",
    summary:
      "Negros's first Spanish-era capital (1734), where the wide Ilog River winds through fertile sugarcane plains, nipa groves, and coastal fishponds.",
    phraseCeb: "Lapad ang subà nga nag-agas sa lungsod sa Ilog.",
    phraseEn: "The river flowing through the town of Ilog is wide.",
    phraseTl: "Malapad ang ilog na dumadaloy sa bayan ng Ilog.",
  },
  {
    islandId: "negros",
    unitId: 19,
    dir: "N",
    id: "danjugan_sanctuary",
    name: "Danjugan Island Wildlife Sanctuary",
    icon: "turtle",
    region: "Cauayan, Southwest Negros",
    summary:
      "A protected 43-hectare limestone island of five turquoise lagoons, coral reefs, sea turtles, and thriving native birdlife off Cauayan.",
    phraseCeb: "Giampíngan ang mga pawíkan ug langgam sa Danjugan.",
    phraseEn: "Sea turtles and birds are protected on Danjugan.",
    phraseTl: "Iniingatan ang mga pawikan at ibon sa Danjugan.",
  },
  {
    islandId: "negros",
    unitId: 19,
    dir: "SE",
    id: "hinobaan_waves",
    name: "Hinoba-an Sulu Sea Coves",
    icon: "wave",
    region: "Hinoba-an, Southwest Negros",
    summary:
      "Sweeping Sulu Sea headlands and quiet fishing coves at the southwestern curve of Negros where gentle swells roll onto golden sands.",
    phraseCeb: "Nindot pamináwon ang mga balod sa Hinoba-an.",
    phraseEn: "The waves of Hinoba-an are lovely to listen to.",
    phraseTl: "Magandang pakinggan ang mga alon sa Hinoba-an.",
  },
  {
    islandId: "negros",
    unitId: 20,
    dir: "E",
    id: "manjuyod_sandbar",
    name: "Manjuyod White Sandbar",
    icon: "beach",
    region: "Bais & Manjuyod, Negros Oriental",
    summary:
      "At low tide, a seven-kilometer ribbon of snowy white sand emerges from crystal-clear Bais Bay, dotted with wooden stilt cottages over turquoise shoals.",
    phraseCeb: "Putì kaáyo ang balas sa baybáyon sa Manjuyod.",
    phraseEn: "The sand at the Manjuyod sandbar is very white.",
    phraseTl: "Napakaputi ng buhangin sa dalampasigan ng Manjuyod.",
  },
  {
    islandId: "negros",
    unitId: 20,
    dir: "NW",
    id: "mabinay_caves",
    name: "Mabinay Cave Town of Negros",
    icon: "cave",
    region: "Mabinay, Negros Oriental",
    summary:
      "Known as the 'Cave Capital of Negros', Mabinay hides over 400 limestone caverns—including Crystal Cave and Odloman Cave—beneath rolling inland hills.",
    phraseCeb: "Daghan ang mga lángub sa kabukíran sa Mabinay.",
    phraseEn: "There are many caves in the hills of Mabinay.",
    phraseTl: "Maraming kuweba sa kabundukan ng Mabinay.",
  },

  // =========================================================================
  // CEBU (Units 22-33) — target >= 2 per subregion (+10 markers)
  // =========================================================================
  {
    islandId: "cebu",
    unitId: 22,
    dir: "N",
    id: "malapascua_sharks",
    name: "Malapascua Island & Thresher Sharks",
    icon: "fish",
    region: "Daanbantayan, Far North Cebu",
    summary:
      "Off Cebu's northernmost tip lies Malapascua Island, the only place on Earth where pelagic thresher sharks appear daily at Monad Shoal at dawn.",
    phraseCeb: "Mosálom ang mga bisíta sa tin-aw nga dágat sa Malapascua.",
    phraseEn: "Visitors dive in the crystal-clear sea of Malapascua.",
    phraseTl: "Sumisisid ang mga bisita sa malinaw na dagat ng Malapascua.",
  },
  {
    islandId: "cebu",
    unitId: 23,
    dir: "SW",
    id: "san_remigio_coast",
    name: "San Remigio Shoreline & Marine Park",
    icon: "beach",
    region: "San Remigio, North Cebu",
    summary:
      "Boasting the longest coastline in Cebu province, San Remigio pairs peaceful white-sand bays with protected coral sanctuaries facing Tañon Strait.",
    phraseCeb: "Taas ug tin-aw ang baybáyon sa San Remigio.",
    phraseEn: "The shoreline of San Remigio is long and crystal clear.",
    phraseTl: "Mahaba at malinaw ang baybayin ng San Remigio.",
  },
  {
    islandId: "cebu",
    unitId: 24,
    dir: "NE",
    id: "tuburan_coffee",
    name: "Tuburan Highland Coffee Farms",
    icon: "hills",
    region: "Tuburan, Northwest Cebu",
    summary:
      "Cool upland slopes above Tuburan grow Cebu's prized homegrown organic coffee beans, roasted fresh by local mountain farming cooperatives.",
    phraseCeb: "Humot ug lamì ang kape gíkan sa búkid sa Tuburan.",
    phraseEn: "The coffee from the mountains of Tuburan is fragrant and delicious.",
    phraseTl: "Mabango at masarap ang kape mula sa bundok ng Tuburan.",
  },
  {
    islandId: "cebu",
    unitId: 25,
    dir: "S",
    id: "catmon_bibingka",
    name: "Catmon Bibingka & Liloan Rosquillos",
    icon: "crown",
    region: "Catmon & Liloan, North Cebu",
    summary:
      "Travelers along Cebu's northern highway always pause for warm clay-oven 'bibingka' rice cakes in Catmon and buttery 'rosquillos' in Liloan.",
    phraseCeb: "Palit ta og ínit nga bibingka sa lungsod sa Catmon.",
    phraseEn: "Let's buy warm bibingka rice cake in the town of Catmon.",
    phraseTl: "Bumili tayo ng mainit na bibingka sa bayan ng Catmon.",
  },
  {
    islandId: "cebu",
    unitId: 26,
    dir: "NE",
    id: "mt_manunggal",
    name: "Mount Manunggal & Transcentral Ridge",
    icon: "hills",
    region: "Balamban, Mid-West Cebu",
    summary:
      "Rising over 1,000 meters in misty central Cebu, Mount Manunggal is famed for cool pine air, cloud-wrapped trails, and a historic highland memorial.",
    phraseCeb: "Tugnaw ug mapangánod ang tumoy sa Búkid Manunggal.",
    phraseEn: "The peak of Mount Manunggal is cool and misty.",
    phraseTl: "Malamig at maulap ang tuktok ng Bundok Manunggal.",
  },
  {
    islandId: "cebu",
    unitId: 27,
    dir: "NE",
    id: "bojo_river",
    name: "Bojo River Mangrove Eco-Cruise",
    icon: "river",
    region: "Aloguinsan, Mid-West Cebu",
    summary:
      "Community guides paddle silent wooden boats along the emerald Bojo River through towering mangroves and limestone walls out to Tañon Strait.",
    phraseCeb: "Mosakay ta og bangkà sa lunhaw nga Subà sa Bojo.",
    phraseEn: "Let's ride a boat along the emerald Bojo River.",
    phraseTl: "Sumakay tayo ng bangka sa luntiang Ilog ng Bojo.",
  },
  {
    islandId: "cebu",
    unitId: 28,
    dir: "W",
    id: "simala_sibonga",
    name: "Sibonga Heritage & Simala Hills",
    icon: "church",
    region: "Sibonga, South Cebu",
    summary:
      "Nestled among peaceful coastal hills south of Carcar, Sibonga is famed for its grand hilltop pilgrimage shrine in Simala and century-old belfry.",
    phraseCeb: "Daghan ang mobisíta sa dakong simbahan sa Simala.",
    phraseEn: "Many people visit the grand shrine in Simala.",
    phraseTl: "Maraming bumibisita sa malaking simbahan sa Simala.",
  },
  {
    islandId: "cebu",
    unitId: 29,
    dir: "S",
    id: "argao_church",
    name: "San Miguel Arcángel Coral Church",
    icon: "church",
    region: "Argao, Southeast Cebu",
    summary:
      "Completed in 1788 from carved sea-coral blocks, Argao's fortress-like baroque church and stone plaza preserve centuries of southern Cebuano heritage.",
    phraseCeb: "Karáan ug lig-on ang batong simbahan sa Argao.",
    phraseEn: "The stone church of Argao is ancient and sturdy.",
    phraseTl: "Luma at matibay ang batong simbahan ng Argao.",
  },
  {
    islandId: "cebu",
    unitId: 31,
    dir: "NW",
    id: "alcoy_siloy",
    name: "Nug-as Forest & Black Shama (Siloy)",
    icon: "eagle",
    region: "Alcoy, South Cebu",
    summary:
      "Cebu's largest remaining native cloud forest in Nug-as shelters the endangered Cebu Black Shama ('siloy'), whose sweet song inspires Alcoy's Siloy Festival.",
    phraseCeb: "Nindot ang áwit sa langgam nga síloy sa Alcoy.",
    phraseEn: "The song of the siloy bird in Alcoy is lovely.",
    phraseTl: "Maganda ang awit ng ibong siloy sa Alcoy.",
  },
  {
    islandId: "cebu",
    unitId: 32,
    dir: "N",
    id: "tumalog_falls",
    name: "Tumalog Curtain Falls & Samboan Springs",
    icon: "waterfall",
    region: "Oslob & Samboan, Far South Cebu",
    summary:
      "Delicate veil-like streams cascade down mossy limestone cliffs into a milky-blue pool, surrounded by southern Cebu's tranquil canyon springs.",
    phraseCeb: "Sáma sa kurtína ang ágas sa Busay sa Tumalog.",
    phraseEn: "The flow of Tumalog Falls is like a curtain.",
    phraseTl: "Parang kurtina ang agos ng Talon ng Tumalog.",
  },

  // =========================================================================
  // MINDANAO / DAVAO (Units 34-50) — target >= 2 per subregion (+15 markers)
  // =========================================================================
  {
    islandId: "mindanao",
    unitId: 35,
    dir: "NE",
    id: "pagadian_tricycles",
    name: "Pagadian Inclined Tricycles & Dao Bay",
    icon: "monument",
    region: "Pagadian City, Zamboanga del Sur",
    summary:
      "Built on steep amphitheater hills sloping toward Illana Bay, Pagadian is uniquely famous across the Philippines for its custom-angled tricycles engineered for hillside streets.",
    phraseCeb: "Talagsaon ang mga traysikol nga mosáka sa bungtod sa Pagadian.",
    phraseEn: "The tricycles climbing the hills of Pagadian are unique.",
    phraseTl: "Pambihira ang mga traysikel na umaakyat sa burol ng Pagadian.",
  },
  {
    islandId: "mindanao",
    unitId: 36,
    dir: "SE",
    id: "dipolog_sardines",
    name: "Dipolog Boulevard & Bottled Sardines",
    icon: "fish",
    region: "Dipolog City, Zamboanga del Norte",
    summary:
      "Known as the 'Bottled Sardines Capital of the Philippines', Dipolog pairs rich Sulu Sea harvests with breezy evening strolls along its golden sunset boulevard.",
    phraseCeb: "Lamì ug sikat ang sardínas nga gihímò sa Dipolog.",
    phraseEn: "The sardines made in Dipolog are delicious and famous.",
    phraseTl: "Masarap at sikat ang sardinas na gawa sa Dipolog.",
  },
  {
    islandId: "mindanao",
    unitId: 37,
    dir: "SW",
    id: "tinago_falls",
    name: "Tinago Hidden Canyon Falls",
    icon: "cave",
    region: "Iligan City, Lanao del Norte",
    summary:
      "Descending 500 winding steps into a verdant ravine reveals Tinago ('hidden') Falls, whose cool waters plunge 73 meters into a glowing emerald lagoon.",
    phraseCeb: "Tin-aw ug lalom ang línaw sa Busay sa Tinago.",
    phraseEn: "The lagoon of Tinago Falls is clear and deep.",
    phraseTl: "Malinaw at malalim ang lawa ng Talon ng Tinago.",
  },
  {
    islandId: "mindanao",
    unitId: 38,
    dir: "NE",
    id: "rio_grande_inaul",
    name: "Inaul Silk Weaving & Rio Grande Craft",
    icon: "weave",
    region: "Cotabato & Maguindanao",
    summary:
      "Master Maguindanaon weavers craft luminous 'inaul' handwoven tubular fabrics in royal gold, crimson, and emerald along the fertile banks of the Rio Grande de Mindanao.",
    phraseCeb: "Nindot ang pagkahabol sa mabulokong inaul sa Cotabato.",
    phraseEn: "The weaving of the colorful inaul cloth in Cotabato is exquisite.",
    phraseTl: "Maganda ang pagkakahabi ng makulay na inaul sa Cotabato.",
  },
  {
    islandId: "mindanao",
    unitId: 39,
    dir: "NE",
    id: "sultan_kudarat_coffee",
    name: "Kulaman Highlands & Sultan Kudarat Coffee",
    icon: "hills",
    region: "Senator Ninoy Aquino, Sultan Kudarat",
    summary:
      "Misty mountain plateaus in Sultan Kudarat grow the Philippines' largest harvest of rich Robusta coffee beans, celebrated in annual highland harvest gatherings.",
    phraseCeb: "Daghan ang tanom nga kape sa búkid sa Sultan Kudarat.",
    phraseEn: "There are many coffee farms in the highlands of Sultan Kudarat.",
    phraseTl: "Maraming tanim na kape sa kabundukan ng Sultan Kudarat.",
  },
  {
    islandId: "mindanao",
    unitId: 40,
    dir: "N",
    id: "seven_falls_sebu",
    name: "Hikong Alu & Lake Sebu Seven Falls",
    icon: "waterfall",
    region: "Lake Sebu, South Cotabato",
    summary:
      "Seven thunderous waterfalls linked by forest trails cascade out of misty Lake Sebu, flowing through the ancestral T'boli highlands of South Cotabato.",
    phraseCeb: "Pito ka nindot nga busay ang nag-agas sa Lake Sebu.",
    phraseEn: "Seven beautiful waterfalls flow at Lake Sebu.",
    phraseTl: "Pitong magagandang talon ang dumadaloy sa Lake Sebu.",
  },
  {
    islandId: "mindanao",
    unitId: 41,
    dir: "N",
    id: "glan_gumasa",
    name: "Gumasa White Beach & Maitum Jars",
    icon: "beach",
    region: "Glan & Sarangani Bay",
    summary:
      "Known as the 'Small Boracay of the South', Glan's powdery Gumasa cove lies along Sarangani's ancient coast, where 2,000-year-old Maitum anthropomorphic pottery jars were found.",
    phraseCeb: "Putì ug húmok ang balas sa Gumasa sa Sarangani.",
    phraseEn: "The sand at Gumasa in Sarangani is white and soft.",
    phraseTl: "Maputi at malambot ang buhangin sa Gumasa sa Sarangani.",
  },
  {
    islandId: "mindanao",
    unitId: 42,
    dir: "NW",
    id: "lake_venado_apo",
    name: "Lake Venado & Kidapawan Orchards",
    icon: "lake",
    region: "Kidapawan & Digos Foothills",
    summary:
      "Perched 2,194 meters high beneath Mt. Apo's summit, serene Lake Venado sits above lush Kidapawan and Digos orchards brimming with mangosteen, lanzones, and rambutan.",
    phraseCeb: "Tugnaw ug malináwon ang Dánaw sa Venado sa Búkid Apo.",
    phraseEn: "Lake Venado on Mount Apo is chilly and serene.",
    phraseTl: "Malamig at payapa ang Lawa ng Venado sa Bundok Apo.",
  },
  {
    islandId: "mindanao",
    unitId: 43,
    dir: "SW",
    id: "kaamulan_malaybalay",
    name: "Kaamulan Festival & Seven Tribes",
    icon: "drum",
    region: "Malaybalay City, Bukidnon",
    summary:
      "From the Binukid word 'amul' (to gather), Kaamulan brings together Bukidnon's seven indigenous hill tribes in radiant beaded attire, gong rhythms, and highland dances.",
    phraseCeb: "Magtígom ang pito ka tríbo sa kasaulógan sa Kaamulan.",
    phraseEn: "The seven tribes gather for the Kaamulan celebration.",
    phraseTl: "Nagtitipon ang pitong tribo sa pagdiriwang ng Kaamulan.",
  },
  {
    islandId: "mindanao",
    unitId: 45,
    dir: "SW",
    id: "agusan_river_butuan",
    name: "Agusan River & Golden Tara Heritage",
    icon: "crown",
    region: "Butuan City, Agusan del Norte",
    summary:
      "Mindanao's grandest navigable river carried ancient Butuan goldsmiths and maritime traders, leaving intricate gold regalia and the famed Golden Tara artifact.",
    phraseCeb: "Dátò sa kasaysáyan ang dakong Subà sa Agusan.",
    phraseEn: "The great Agusan River is rich in history.",
    phraseTl: "Mayaman sa kasaysayan ang malaking Ilog Agusan.",
  },
  {
    islandId: "mindanao",
    unitId: 46,
    dir: "SE",
    id: "sohoton_cove",
    name: "Sohoton Cove & Bucas Grande Lagoons",
    icon: "cave",
    region: "Socorro, Surigao del Norte",
    summary:
      "A labyrinth of emerald limestone caves, glowing blue-water tunnels, and hidden lagoons where stingless golden jellyfish drift through calm sunlit waters.",
    phraseCeb: "Sáma sa paraíso ang mga línaw sa Sohoton sa Surigao.",
    phraseEn: "The lagoons of Sohoton in Surigao are like paradise.",
    phraseTl: "Parang paraiso ang mga lawa ng Sohoton sa Surigao.",
  },
  {
    islandId: "mindanao",
    unitId: 47,
    dir: "NW",
    id: "britania_islets",
    name: "Britania 24 Emerald Islets",
    icon: "palm",
    region: "San Agustin, Surigao del Sur",
    summary:
      "Twenty-four white-sand coral islets scattered across Lianga Bay's calm turquoise water offer breezy island-hopping along Surigao del Sur's Pacific coast.",
    phraseCeb: "Nindot suróyon ang mga gagmay nga isla sa Britania.",
    phraseEn: "The small islands of Britania are wonderful to explore.",
    phraseTl: "Magandang pasyalan ang maliliit na isla ng Britania.",
  },
  {
    islandId: "mindanao",
    unitId: 48,
    dir: "E",
    id: "agusan_marsh",
    name: "Agusan Marsh Floating Villages",
    icon: "river",
    region: "Bunawan & Talacogon, Agusan del Sur",
    summary:
      "One of Asia's most biodiverse freshwater wetlands, where indigenous Manobo families live in buoyant bamboo houses that rise and fall with seasonal waters.",
    phraseCeb: "Naglutaw ang mga balay sa malináwon nga katunggan sa Agusan.",
    phraseEn: "The houses float on the peaceful wetlands of Agusan.",
    phraseTl: "Lumulutang ang mga bahay sa payapang latian ng Agusan.",
  },
  {
    islandId: "mindanao",
    unitId: 49,
    dir: "NW",
    id: "mt_hamiguitan",
    name: "Mt. Hamiguitan UNESCO Bonsai Forest",
    icon: "hills",
    region: "San Isidro & Mati, Davao Oriental",
    summary:
      "Mindanao's only UNESCO World Heritage site is famed for its ancient pygmy 'bonsai' cloud forest, rare pitcher plants, and nesting Philippine Eagles.",
    phraseCeb: "Talagsaon ang mga gagmay nga káhoy sa Búkid Hamiguitan.",
    phraseEn: "The pygmy trees on Mount Hamiguitan are extraordinary.",
    phraseTl: "Pambihira ang maliliit na puno sa Bundok Hamiguitan.",
  },
  {
    islandId: "mindanao",
    unitId: 50,
    dir: "NE",
    id: "samal_island",
    name: "Island Garden City of Samal",
    icon: "beach",
    region: "Samal Island, Davao Gulf",
    summary:
      "Just minutes by ferry across Davao Gulf, Samal Island enchants travelers with turquoise coves, Hagimit Falls, Monfort's fruit-bat sanctuary, and coral reefs.",
    phraseCeb: "Duol ra ang nindot nga isla sa Samal gíkan sa Davao.",
    phraseEn: "The beautiful island of Samal is just close to Davao.",
    phraseTl: "Malapit lang ang magandang isla ng Samal mula sa Davao.",
  },
];

// Parse SVG path ("M x,y L x,y ... Z") into rings of [x, y] points
function parsePathRings(d) {
  const rings = [];
  let cur = [];
  const tokens = String(d || "").match(/[MLZmlz]|-?\d+(?:\.\d+)?/g) || [];
  let i = 0;
  let cmd = "";
  while (i < tokens.length) {
    const t = tokens[i];
    if (/^[MLZmlz]$/.test(t)) {
      cmd = t;
      i++;
      if (cmd === "Z" || cmd === "z") {
        if (cur.length >= 3) rings.push(cur);
        cur = [];
      }
      continue;
    }
    if (cmd === "M" || cmd === "L") {
      if (cmd === "M" && cur.length >= 3) {
        rings.push(cur);
        cur = [];
      }
      const x = Number(tokens[i]);
      const y = Number(tokens[i + 1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        cur.push([x, y]);
      }
      i += 2;
      if (cmd === "M") cmd = "L";
    } else {
      i++;
    }
  }
  if (cur.length >= 3) rings.push(cur);
  return rings;
}

function pointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInRings(px, py, rings) {
  let inside = false;
  for (const r of rings) {
    if (pointInRing(px, py, r)) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function minEdgeDist(px, py, rings) {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      const d = distToSegment(px, py, x1, y1, x2, y2);
      if (d < best) best = d;
    }
  }
  return best;
}

function dirVector(dir) {
  const map = {
    N: [0, -1],
    S: [0, 1],
    E: [1, 0],
    W: [-1, 0],
    NE: [0.707, -0.707],
    NW: [-0.707, -0.707],
    SE: [0.707, 0.707],
    SW: [-0.707, 0.707],
    C: [0, 0],
  };
  return map[dir] || [0, 0];
}

function placeInSubregion(sr, island, dir) {
  const rings = parsePathRings(sr.path);
  const allPts = rings.flat();
  const xs = allPts.map((p) => p[0]);
  const ys = allPts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(1, Math.hypot(maxX - minX, maxY - minY));

  const isDense = island.id === "cebu" || island.id === "mindanao";
  const step = isDense ? 2.5 : 3.5;
  const targetEdgeClear = isDense ? 6 : 9;
  const targetNodeClear = isDense ? 10 : 14;
  const targetMarkClear = isDense ? 22 : 28;
  const targetUnitClear = isDense ? 19 : 24;

  const lessonNodes = sr.mapLessonNodes || [];
  const allMarks = island.landmarks || [];
  const allSubregions = island.subregions || [];
  const [vx, vy] = dirVector(dir);

  let best = null;
  let bestScore = -Infinity;

  for (let x = minX + 3; x <= maxX - 3; x += step) {
    for (let y = minY + 3; y <= maxY - 3; y += step) {
      if (!pointInRings(x, y, rings)) continue;

      const edgeD = minEdgeDist(x, y, rings);
      if (edgeD < 2.5) continue;

      let minLessonD = Infinity;
      for (const n of lessonNodes) {
        const d = Math.hypot(x - n.x, y - n.y);
        if (d < minLessonD) minLessonD = d;
      }

      let minMarkD = Infinity;
      for (const m of allMarks) {
        const d = Math.hypot(x - m.x, y - m.y);
        if (d < minMarkD) minMarkD = d;
      }

      let minUnitD = Infinity;
      for (const u of allSubregions) {
        const d = Math.hypot(x - u.cx, y - u.cy);
        if (d < minUnitD) minUnitD = d;
      }

      // Soft preference for real-world quadrant inside the subregion
      let dirBonus = 0;
      if (vx !== 0 || vy !== 0) {
        const nx = (x - sr.cx) / (span * 0.5);
        const ny = (y - sr.cy) / (span * 0.5);
        dirBonus = (nx * vx + ny * vy) * 8;
      }

      // Weighted clearances (capped once generous so we don't hug extreme corners)
      const sEdge = Math.min(edgeD, targetEdgeClear) * 2.4;
      const sLesson = Math.min(minLessonD, targetNodeClear) * 3.0;
      const sMark = Math.min(minMarkD, targetMarkClear) * 3.6;
      const sUnit = Math.min(minUnitD, targetUnitClear) * 2.2;

      // Hard penalties if too close to any lesson node or landmark
      let penalty = 0;
      if (minLessonD < (isDense ? 6.5 : 9)) penalty += (9 - minLessonD) * 12;
      if (minMarkD < (isDense ? 15 : 20)) penalty += (20 - minMarkD) * 16;
      if (minUnitD < (isDense ? 14 : 18)) penalty += (18 - minUnitD) * 8;

      const score = sEdge + sLesson + sMark + sUnit + dirBonus - penalty;
      if (score > bestScore) {
        bestScore = score;
        best = {
          x: Number(x.toFixed(1)),
          y: Number(y.toFixed(1)),
          edgeD: Number(edgeD.toFixed(1)),
          minLessonD: Number(minLessonD.toFixed(1)),
          minMarkD: Number(minMarkD.toFixed(1)),
          minUnitD: Number(minUnitD.toFixed(1)),
        };
      }
    }
  }

  if (!best) {
    throw new Error(`Could not find interior placement for unit ${sr.unitId} (${island.id})`);
  }
  return best;
}

// Load current archipelago-data.js
const rawJs = fs.readFileSync(ARCH_PATH, "utf8");
const sandbox = {};
new Function("window", rawJs)(sandbox);
const { ISLANDS, UNITS_50 } = sandbox.SUGBO_ARCHIPELAGO_DATA;

const newIds = new Set(NEW_LANDMARKS.map((m) => m.id));
if (newIds.size !== NEW_LANDMARKS.length) {
  throw new Error("Duplicate ID in NEW_LANDMARKS!");
}

// Patch legacy cultural marker phrases for Wolff diacritics, proper nouns, and grammar
const LEGACY_PHRASE_FIXES = {
  tarsier: "Ayaw pagsábà kay natúlog ang mawmag.",
  inabanga_loom: "Maáyo kaáyo mohabol ang mga taga-amihánang Bohol.",
  sogod_bay: "Malumo ug dakò kaáyo ang tuki sa Sogod Bay.",
  bantayan_beach: "Lamì kaáyo ang buwad ug presko ang hángin sa Bantayan.",
  moalboal_sardines: "Naglangoy-langoy ang libóan ka isdà sa Moalboal!",
  osmena_peak: "Kítà ang duha ka dágat gíkan sa kinatás-ang búkid!",
  bogo_kuyayang: "Matahom ang tradisyonal nga sáyaw nga Kuyayang sa Bogo.",
  barili_mantayupan: "Taas ug kusog ang busay sa Mantayupan sa Barili.",
  alcoy_tingko: "Asul ug tin-aw kaáyo ang baybáyon sa Tingko sa Alcoy.",
  kadayawan: "Madayaw! Malipáyong Kadayawan sa Davao!",
  cdo_rafting: "Maabi-abíhon kaáyo ang mga táwo sa Cagayan de Oro!",
  lake_sebu_tnalak: "Matahom ang hinabol nga T'nalak sa katawhang T'boli.",
  gensan_tuna: "Presko kaáyo ang túna sa pantalan sa General Santos.",
  mati_dahican: "Hapsay ug lapad ang baybáyon sa Dahican sa Mati.",
  dapitan_rizal: "Malináwon ug punò sa kasaysáyan ang baybáyon sa Dapitan.",
  sultan_kudarat_baras: "Daghang puting langgam ang naglupad sa kakahóyan sa Baras.",
  camiguin_lanzones: "Tam-is kaáyo ang lansónes sa matahom nga isla sa Camiguin!",
};

// Remove any prior run's entries for idempotency and apply legacy phrase fixes
for (const isl of ISLANDS) {
  isl.landmarks = (isl.landmarks || []).filter((m) => !newIds.has(m.id));
  for (const lm of isl.landmarks) {
    if (LEGACY_PHRASE_FIXES[lm.id]) {
      lm.phraseCeb = LEGACY_PHRASE_FIXES[lm.id];
    }
  }
}

// Place and append each new landmark
const stats = [];
for (const spec of NEW_LANDMARKS) {
  const isl = ISLANDS.find((i) => i.id === spec.islandId);
  if (!isl) throw new Error(`Unknown islandId: ${spec.islandId}`);
  const sr = isl.subregions.find((s) => s.unitId === spec.unitId);
  if (!sr) throw new Error(`Unknown unitId ${spec.unitId} on ${spec.islandId}`);

  const pos = placeInSubregion(sr, isl, spec.dir);
  const entry = {
    id: spec.id,
    name: spec.name,
    icon: spec.icon,
    x: pos.x,
    y: pos.y,
    region: spec.region,
    summary: spec.summary,
    phraseCeb: spec.phraseCeb,
    phraseEn: spec.phraseEn,
    phraseTl: spec.phraseTl,
    unitId: spec.unitId,
  };
  isl.landmarks.push(entry);
  stats.push({
    island: isl.id,
    unitId: spec.unitId,
    id: spec.id,
    x: pos.x,
    y: pos.y,
    edgeD: pos.edgeD,
    minLessonD: pos.minLessonD,
    minMarkD: pos.minMarkD,
    minUnitD: pos.minUnitD,
  });
}

// Verify minimum counts per island subregion
const REQUIRED_MIN = {
  bohol: 4,
  leyte: 3,
  negros: 3,
  cebu: 2,
  mindanao: 2,
};

let totalMarkers = 0;
for (const isl of ISLANDS) {
  const minReq = REQUIRED_MIN[isl.id];
  const counts = [];
  for (const sr of isl.subregions) {
    const cnt = isl.landmarks.filter((m) => m.unitId === sr.unitId).length;
    counts.push(`U${sr.unitId}:${cnt}`);
    if (cnt < minReq) {
      throw new Error(
        `Island ${isl.id} unit ${sr.unitId} has ${cnt} markers, expected >= ${minReq}`
      );
    }
  }
  totalMarkers += isl.landmarks.length;
  console.log(
    `OK ${isl.name.padEnd(9)} (min ${minReq}/subregion): ${isl.landmarks.length} total -> ${counts.join(" ")}`
  );
}

// Verify zero circumflexes in all landmarks
const allText = JSON.stringify(ISLANDS.map((i) => i.landmarks));
if (/[âêîôûÂÊÎÔÛ]/.test(allText)) {
  throw new Error("Non-Wolff circumflex diacritic found in landmarks!");
}

// Preserve original comment header
const headerEnd = rawJs.indexOf("(function () {");
const header = rawJs.slice(0, headerEnd);
const out =
  header +
  "(function () {\n" +
  "  const ISLANDS = " +
  JSON.stringify(ISLANDS) +
  ";\n" +
  "  const UNITS_50 = " +
  JSON.stringify(UNITS_50) +
  ";\n" +
  "  window.SUGBO_ARCHIPELAGO_DATA = { ISLANDS, UNITS_50 };\n" +
  "})();\n";

fs.writeFileSync(ARCH_PATH, out, "utf8");

const tight = stats.filter((s) => s.minMarkD < 16 || s.minLessonD < 7);
console.log(`\nAdded ${NEW_LANDMARKS.length} new landmarks -> ${totalMarkers} total landmarks written to ${ARCH_PATH}.`);
if (tight.length) {
  console.log("Tightest placements (inspect visually):");
  for (const t of tight) console.log(" ", JSON.stringify(t));
} else {
  console.log("All 62 placements achieved generous spacing from lesson nodes and neighbor markers!");
}
