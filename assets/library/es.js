window.TF_LIBRARY = {"lang":"es","api":"https://api.tibiadata.com/v5/","site":{"page":"library","api":{"base":"https://api.tibiadata.com/v5/","version":"v5","expireAtServerSave":["creatures","boostablebosses"],"cacheSeconds":{"_comment":"Our client-side cache per endpoint, never shorter than TibiaData's own cache (https://tibiadata.com/faq/).","worlds":120,"world":120,"character":300,"guild":180,"guilds":180,"highscores":900,"killstatistics":900,"houses":300,"house":300,"news":1200,"newsticker":1200,"newsarchive":1800,"newsarticle":1800,"boostablebosses":1200,"creatures":86400,"creature":86400,"spells":86400,"spell":86400,"fansites":86400},"highscoreCategories":["experience","magiclevel","fistfighting","clubfighting","swordfighting","axefighting","distancefighting","shielding","fishing","achievements","loyaltypoints","charmpoints","bosspoints","dromescore","goshnarstaint","bountypoints","weeklytasks","phosphorusrecord"],"highscoreVocations":["all","knights","paladins","sorcerers","druids","monks"],"towns":["Ab'Dendriel","Ankrahmun","Carlin","Darashia","Edron","Farmine","Gray Beach","Issavi","Kazordoon","Liberty Bay","Moonfall","Port Hope","Rathleton","Silvertides","Svargrond","Thais","Venore","Yalahar"]},"search":[{"type":"all","route":""},{"type":"character","route":"character/{q}","exact":true},{"type":"guild","route":"guild/{q}","exact":true},{"type":"world","route":"world/{q}","list":"worlds","browse":"worlds"},{"type":"creature","route":"creature/{race}","list":"index","browse":"creatures"},{"type":"boss","route":"bosses","list":"index","browse":"bosses"},{"type":"item","route":"creatures","list":"index","browse":"creatures"},{"type":"spell","route":"spell/{id}","list":"index","browse":"spells"},{"type":"house","route":"houses/{world}/{town}","list":"index"},{"type":"place","route":"","list":"index"}],"defaultWorld":"Antica","defaultTown":"Thais","paths":{"tibia":"{HOME}tibia/","tibiaHash":"{HOME}tibia/"},"find":{"index":"{ROOT}assets/search.json","players":"{ROOT}assets/players.json","images":"{ROOT}img/game/","icons":"{ROOT}assets/library/icons.svg","api":"https://api.tibiafoundry.com/v1/","paths":{"kills":"{HOME}tracker/kills/","bosses":"{HOME}tracker/bosses/","directory":"{HOME}tracker/directory/","guilds":"{HOME}tracker/guilds/"},"map":"{HOME}map/"}},"header":{"nav":"        <li class=\"nav-item\"><a class=\"nav-link\" href=\"{HOME}my/\" data-menu-dest=\"page:my\" data-page-link=\"my\">Mi Tibia</a></li><li class=\"nav-group\" data-nav-group=\"characters\"><button type=\"button\" class=\"nav-button\" aria-expanded=\"false\" aria-controls=\"nav-panel-characters\"><span>Personajes</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></button><div class=\"nav-panel\" id=\"nav-panel-characters\" hidden><ul class=\"nav-panel-list\"><li><a href=\"{HOME}tracker/\" data-menu-dest=\"page:tracker\" data-page-link=\"tracker\" data-route-link=\"character-search character\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-search\"/></svg><span>Buscar personajes</span></a></li><li><a href=\"{HOME}tibia/#/highscores/all/experience/all/1\" data-menu-dest=\"route:highscores/all/experience/all/1\" data-route-link=\"highscores\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trophy\"/></svg><span>Highscores</span></a></li><li><a href=\"{HOME}tracker/rankings/\" data-menu-dest=\"page:tracker-rankings\" data-page-link=\"tracker-rankings\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trending-up\"/></svg><span>Clasificaciones de XP y actividad</span></a></li><li><a href=\"{HOME}tracker/compare/\" data-menu-dest=\"page:tracker-compare\" data-page-link=\"tracker-compare\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-arrow-up-down\"/></svg><span>Comparar</span></a></li><li><a href=\"{HOME}tracker/deaths/\" data-menu-dest=\"page:tracker-deaths\" data-page-link=\"tracker-deaths\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-heart-pulse\"/></svg><span>Muertes de personajes</span></a></li><li><a href=\"{HOME}tracker/directory/\" data-menu-dest=\"page:tracker-directory\" data-page-link=\"tracker-directory\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-users\"/></svg><span>Directorio de personajes</span></a></li></ul></div></li><li class=\"nav-group\" data-nav-group=\"worlds\"><button type=\"button\" class=\"nav-button\" aria-expanded=\"false\" aria-controls=\"nav-panel-worlds\"><span>Mundos</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></button><div class=\"nav-panel\" id=\"nav-panel-worlds\" hidden><ul class=\"nav-panel-list\"><li><a href=\"{HOME}tibia/#/worlds\" data-menu-dest=\"route:worlds\" data-route-link=\"worlds world\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-globe\"/></svg><span>Mundos</span></a></li><li><a href=\"{HOME}world-finder/\" data-menu-dest=\"page:world-finder\" data-page-link=\"world-finder\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-globe\"/></svg><span>Buscador de mundos</span></a></li><li><a href=\"{HOME}tracker/worlds/\" data-menu-dest=\"page:tracker-worlds\" data-page-link=\"tracker-worlds\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trending-up\"/></svg><span>Historial de población</span></a></li><li><a href=\"{HOME}tibia/#/guilds/Antica\" data-menu-dest=\"route:guilds\" data-route-link=\"guilds guild\" data-world-route=\"guilds/{world}\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-flag\"/></svg><span>Guilds</span></a></li><li><a href=\"{HOME}tibia/#/houses/Antica/Thais\" data-menu-dest=\"route:houses\" data-route-link=\"houses house\" data-world-route=\"houses/{world}/Thais\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-house\"/></svg><span>Casas</span></a></li></ul></div></li><li class=\"nav-group\" data-nav-group=\"creatures\"><button type=\"button\" class=\"nav-button\" aria-expanded=\"false\" aria-controls=\"nav-panel-creatures\"><span>Criaturas</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></button><div class=\"nav-panel\" id=\"nav-panel-creatures\" hidden><ul class=\"nav-panel-list\"><li><a href=\"{HOME}tibia/#/creatures\" data-menu-dest=\"route:creatures\" data-route-link=\"creatures creature\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-paw-print\"/></svg><span>Criaturas</span></a></li><li><a href=\"{HOME}tracker/bosses/\" data-menu-dest=\"page:tracker-bosses\" data-page-link=\"tracker-bosses\" data-route-link=\"bosses\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-crown\"/></svg><span>Rastreador de bosses</span></a></li><li><a href=\"{HOME}tracker/boosted/\" data-menu-dest=\"page:tracker-boosted\" data-page-link=\"tracker-boosted\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-sparkles\"/></svg><span>Historial de potenciados</span></a></li><li><a href=\"{HOME}tibia/#/killstatistics/Antica\" data-menu-dest=\"route:killstatistics\" data-route-link=\"killstatistics\" data-world-route=\"killstatistics/{world}\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-skull\"/></svg><span>Estadísticas de criaturas eliminadas</span></a></li><li><a href=\"{HOME}tibia/#/spells\" data-menu-dest=\"route:spells\" data-route-link=\"spells spell\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-wand-sparkles\"/></svg><span>Hechizos</span></a></li></ul></div></li><li class=\"nav-group\" data-nav-group=\"tools\"><button type=\"button\" class=\"nav-button\" aria-expanded=\"false\" aria-controls=\"nav-panel-tools\"><span>Calculadoras</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></button><div class=\"nav-panel\" id=\"nav-panel-tools\" hidden><ul class=\"nav-panel-list\"><li><a href=\"{HOME}calculators/\" data-menu-dest=\"page:calculators\" data-page-link=\"calculators\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-calculator\"/></svg><span>Todas las calculadoras</span></a></li><li><a href=\"{HOME}calculators/loot-split/\" data-menu-dest=\"page:calc-loot\" data-page-link=\"calc-loot\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-coins\"/></svg><span>Reparto de botín</span></a></li><li><a href=\"{HOME}calculators/experience/\" data-menu-dest=\"page:calc-experience\" data-page-link=\"calc-experience\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trending-up\"/></svg><span>Experiencia y nivel</span></a></li><li><a href=\"{HOME}calculators/stamina/\" data-menu-dest=\"page:calc-stamina\" data-page-link=\"calc-stamina\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-battery-medium\"/></svg><span>Regeneración de stamina</span></a></li><li><a href=\"{HOME}calculators/death-loss/\" data-menu-dest=\"page:calc-death\" data-page-link=\"calc-death\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-skull\"/></svg><span>Pérdida por muerte</span></a></li><li><a href=\"{HOME}calculators/blessings/\" data-menu-dest=\"page:calc-blessings\" data-page-link=\"calc-blessings\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-sparkles\"/></svg><span>Blessings</span></a></li><li><a href=\"{HOME}calculators/character-stats/\" data-menu-dest=\"page:calc-stats\" data-page-link=\"calc-stats\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-heart-pulse\"/></svg><span>Stats del personaje</span></a></li><li><a href=\"{HOME}calculators/featherweight/\" data-menu-dest=\"page:calc-featherweight\" data-page-link=\"calc-featherweight\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-package\"/></svg><span>Capacidad con Featherweight</span></a></li></ul></div></li><li class=\"nav-item\"><a class=\"nav-link\" href=\"{HOME}map/\" data-menu-dest=\"page:map\" data-page-link=\"map\">Mapa</a></li><li class=\"nav-item\"><a class=\"nav-link\" href=\"{HOME}outfitter/\" data-menu-dest=\"page:outfitter\" data-page-link=\"outfitter\">Outfitter</a></li><li class=\"nav-group\" data-nav-group=\"news\"><button type=\"button\" class=\"nav-button\" aria-expanded=\"false\" aria-controls=\"nav-panel-news\"><span>Noticias</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></button><div class=\"nav-panel\" id=\"nav-panel-news\" hidden><ul class=\"nav-panel-list\"><li><a href=\"{HOME}tibia/#/news\" data-menu-dest=\"route:news\" data-route-link=\"news news-article\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-newspaper\"/></svg><span>Noticias de Tibia</span></a></li><li><a href=\"{HOME}tibia/#/news/archive/90\" data-menu-dest=\"route:news/archive/90\" data-route-link=\"news-archive\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-archive\"/></svg><span>Archivo de noticias</span></a></li><li><a href=\"{HOME}tibia/#/fansites\" data-menu-dest=\"route:fansites\" data-route-link=\"fansites\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-link\"/></svg><span>Fansites</span></a></li><li><a href=\"{HOME}tibia/\" data-menu-dest=\"page:tibia\" data-page-link=\"tibia\" data-route-link=\"hub\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-info\"/></svg><span>Todos los datos</span></a></li><li><a href=\"{HOME}tracker/health/\" data-menu-dest=\"page:tracker-health\" data-page-link=\"tracker-health\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-circle-check\"/></svg><span>Estado de los datos</span></a></li></ul></div></li><li class=\"nav-group\" data-nav-group=\"application\"><button type=\"button\" class=\"nav-button\" aria-expanded=\"false\" aria-controls=\"nav-panel-application\"><span>App para PC</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></button><div class=\"nav-panel\" id=\"nav-panel-application\" hidden><ul class=\"nav-panel-list\"><li><a href=\"{HOME}downloads/\" data-menu-dest=\"page:downloads\" data-page-link=\"downloads\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-download\"/></svg><span>Descargas</span></a></li><li><a href=\"{HOME}features/\" data-menu-dest=\"page:features\" data-page-link=\"features\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-monitor\"/></svg><span>Funciones</span></a></li><li><a href=\"{HOME}guides/\" data-menu-dest=\"page:guides\" data-page-link=\"guides\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-book-open\"/></svg><span>Guías</span></a></li><li><a href=\"{HOME}about/\" data-menu-dest=\"page:about\" data-page-link=\"about\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-user-round\"/></svg><span>Acerca de</span></a></li></ul></div></li><li class=\"nav-item\"><a class=\"nav-link\" href=\"https://github.com/RockyJLaRo/TibiaFoundry\" data-menu-dest=\"href:https://github.com/RockyJLaRo/TibiaFoundry\" target=\"_blank\" rel=\"noopener noreferrer\" data-track=\"repository\" data-place=\"header\"><span>Código en GitHub</span><span class=\"sr-only\"> (se abre en una pestaña nueva)</span></a></li><li class=\"nav-item\"><a class=\"nav-link\" href=\"{HOME}contact/\" data-menu-dest=\"page:contact\" data-page-link=\"contact\">Contacto</a></li>","drawer":"<div class=\"drawer\" id=\"site-menu\" hidden><div class=\"drawer-backdrop\" data-drawer-close></div><div class=\"drawer-panel\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"drawer-title\"><div class=\"drawer-head\"><h2 class=\"drawer-title\" id=\"drawer-title\">Menú del sitio</h2><button type=\"button\" class=\"icon-btn drawer-close\" data-drawer-close aria-label=\"Cerrar menú\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-x\"/></svg></button></div><nav class=\"drawer-nav\" aria-label=\"Principal\"><a class=\"drawer-link\" href=\"{HOME}my/\" data-menu-dest=\"page:my\" data-page-link=\"my\" data-find=\"My Tibia, favorites, favourites, following\">Mi Tibia</a><details class=\"drawer-group\" data-nav-group=\"characters\"><summary class=\"drawer-summary\"><span>Personajes</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></summary><ul class=\"drawer-links\"><li><a href=\"{HOME}tracker/\" data-menu-dest=\"page:tracker\" data-page-link=\"tracker\" data-route-link=\"character-search character\" data-find=\"Search Characters, player search\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-search\"/></svg><span>Buscar personajes</span></a></li><li><a href=\"{HOME}tibia/#/highscores/all/experience/all/1\" data-menu-dest=\"route:highscores/all/experience/all/1\" data-route-link=\"highscores\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trophy\"/></svg><span>Highscores</span></a></li><li><a href=\"{HOME}tracker/rankings/\" data-menu-dest=\"page:tracker-rankings\" data-page-link=\"tracker-rankings\" data-find=\"XP &amp; Activity Rankings, top gainers, online time\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trending-up\"/></svg><span>Clasificaciones de XP y actividad</span></a></li><li><a href=\"{HOME}tracker/compare/\" data-menu-dest=\"page:tracker-compare\" data-page-link=\"tracker-compare\" data-find=\"Compare\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-arrow-up-down\"/></svg><span>Comparar</span></a></li><li><a href=\"{HOME}tracker/deaths/\" data-menu-dest=\"page:tracker-deaths\" data-page-link=\"tracker-deaths\" data-find=\"Deaths, death list\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-heart-pulse\"/></svg><span>Muertes de personajes</span></a></li><li><a href=\"{HOME}tracker/directory/\" data-menu-dest=\"page:tracker-directory\" data-page-link=\"tracker-directory\" data-find=\"Character Directory\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-users\"/></svg><span>Directorio de personajes</span></a></li></ul></details><details class=\"drawer-group\" data-nav-group=\"worlds\"><summary class=\"drawer-summary\"><span>Mundos y guilds</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></summary><ul class=\"drawer-links\"><li><a href=\"{HOME}tibia/#/worlds\" data-menu-dest=\"route:worlds\" data-route-link=\"worlds world\" data-find=\"Worlds, servers, players online\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-globe\"/></svg><span>Mundos</span></a></li><li><a href=\"{HOME}world-finder/\" data-menu-dest=\"page:world-finder\" data-page-link=\"world-finder\" data-find=\"World Finder, server finder\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-globe\"/></svg><span>Buscador de mundos</span></a></li><li><a href=\"{HOME}tracker/worlds/\" data-menu-dest=\"page:tracker-worlds\" data-page-link=\"tracker-worlds\" data-find=\"Population History\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trending-up\"/></svg><span>Historial de población</span></a></li><li><a href=\"{HOME}tibia/#/guilds/Antica\" data-menu-dest=\"route:guilds\" data-route-link=\"guilds guild\" data-world-route=\"guilds/{world}\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-flag\"/></svg><span>Guilds</span></a></li><li><a href=\"{HOME}tibia/#/houses/Antica/Thais\" data-menu-dest=\"route:houses\" data-route-link=\"houses house\" data-world-route=\"houses/{world}/Thais\" data-find=\"Houses, house auctions, auctions\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-house\"/></svg><span>Casas</span></a></li></ul></details><details class=\"drawer-group\" data-nav-group=\"creatures\"><summary class=\"drawer-summary\"><span>Criaturas y hechizos</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></summary><ul class=\"drawer-links\"><li><a href=\"{HOME}tibia/#/creatures\" data-menu-dest=\"route:creatures\" data-route-link=\"creatures creature\" data-find=\"Creatures, monsters, bestiary, creature finder\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-paw-print\"/></svg><span>Criaturas</span></a></li><li><a href=\"{HOME}tracker/bosses/\" data-menu-dest=\"page:tracker-bosses\" data-page-link=\"tracker-bosses\" data-route-link=\"bosses\" data-find=\"Boss Tracker, bosses, boss watch, boss chances, bosses today, boss spawns, boss timer, raids, great raids, world changes, the hive\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-crown\"/></svg><span>Rastreador de bosses</span></a></li><li><a href=\"{HOME}tracker/boosted/\" data-menu-dest=\"page:tracker-boosted\" data-page-link=\"tracker-boosted\" data-find=\"Boosted History, boosted creature, boosted boss\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-sparkles\"/></svg><span>Historial de potenciados</span></a></li><li><a href=\"{HOME}tibia/#/killstatistics/Antica\" data-menu-dest=\"route:killstatistics\" data-route-link=\"killstatistics\" data-world-route=\"killstatistics/{world}\" data-find=\"Kill Statistics, kill stats\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-skull\"/></svg><span>Estadísticas de criaturas eliminadas</span></a></li><li><a href=\"{HOME}tibia/#/spells\" data-menu-dest=\"route:spells\" data-route-link=\"spells spell\" data-find=\"Spells, runes, formulas\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-wand-sparkles\"/></svg><span>Hechizos</span></a></li></ul></details><details class=\"drawer-group\" data-nav-group=\"tools\"><summary class=\"drawer-summary\"><span>Calculadoras</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></summary><ul class=\"drawer-links\"><li><a href=\"{HOME}calculators/\" data-menu-dest=\"page:calculators\" data-page-link=\"calculators\" data-find=\"All Calculators, calculators, tools, rashid, where is rashid, server save\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-calculator\"/></svg><span>Todas las calculadoras</span></a></li><li><a href=\"{HOME}calculators/loot-split/\" data-menu-dest=\"page:calc-loot\" data-page-link=\"calc-loot\" data-find=\"Loot Splitter, loot split, split loot, party hunt, hunt analyser, hunt analyzer\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-coins\"/></svg><span>Reparto de botín</span></a></li><li><a href=\"{HOME}calculators/experience/\" data-menu-dest=\"page:calc-experience\" data-page-link=\"calc-experience\" data-find=\"Experience and Level, exp calculator, xp calculator, level calculator, shared experience, party share\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-trending-up\"/></svg><span>Experiencia y nivel</span></a></li><li><a href=\"{HOME}calculators/stamina/\" data-menu-dest=\"page:calc-stamina\" data-page-link=\"calc-stamina\" data-find=\"Stamina Regeneration, stamina calculator\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-battery-medium\"/></svg><span>Regeneración de stamina</span></a></li><li><a href=\"{HOME}calculators/death-loss/\" data-menu-dest=\"page:calc-death\" data-page-link=\"calc-death\" data-find=\"Death Loss, death calculator, exp loss, xp loss\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-skull\"/></svg><span>Pérdida por muerte</span></a></li><li><a href=\"{HOME}calculators/blessings/\" data-menu-dest=\"page:calc-blessings\" data-page-link=\"calc-blessings\" data-find=\"blessing cost, blessings calculator\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-sparkles\"/></svg><span>Blessings</span></a></li><li><a href=\"{HOME}calculators/character-stats/\" data-menu-dest=\"page:calc-stats\" data-page-link=\"calc-stats\" data-find=\"Character Stats, stats calculator, health and mana\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-heart-pulse\"/></svg><span>Stats del personaje</span></a></li><li><a href=\"{HOME}calculators/featherweight/\" data-menu-dest=\"page:calc-featherweight\" data-page-link=\"calc-featherweight\" data-find=\"Featherweight Capacity, capacity calculator, cap calculator\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-package\"/></svg><span>Capacidad con Featherweight</span></a></li></ul></details><a class=\"drawer-link\" href=\"{HOME}map/\" data-menu-dest=\"page:map\" data-page-link=\"map\" data-find=\"Map, mapper, tibia map, minimap, map viewer, coordinates, npc locations, house locations, exiva\">Mapa</a><a class=\"drawer-link\" href=\"{HOME}outfitter/\" data-menu-dest=\"page:outfitter\" data-page-link=\"outfitter\" data-find=\"outfits, addons, mounts\">Outfitter</a><details class=\"drawer-group\" data-nav-group=\"news\"><summary class=\"drawer-summary\"><span>Noticias y más</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></summary><ul class=\"drawer-links\"><li><a href=\"{HOME}tibia/#/news\" data-menu-dest=\"route:news\" data-route-link=\"news news-article\" data-find=\"Tibia News\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-newspaper\"/></svg><span>Noticias de Tibia</span></a></li><li><a href=\"{HOME}tibia/#/news/archive/90\" data-menu-dest=\"route:news/archive/90\" data-route-link=\"news-archive\" data-find=\"News Archive\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-archive\"/></svg><span>Archivo de noticias</span></a></li><li><a href=\"{HOME}tibia/#/fansites\" data-menu-dest=\"route:fansites\" data-route-link=\"fansites\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-link\"/></svg><span>Fansites</span></a></li><li><a href=\"{HOME}tibia/\" data-menu-dest=\"page:tibia\" data-page-link=\"tibia\" data-route-link=\"hub\" data-find=\"All Tibia Data\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-info\"/></svg><span>Todos los datos</span></a></li><li><a href=\"{HOME}tracker/health/\" data-menu-dest=\"page:tracker-health\" data-page-link=\"tracker-health\" data-find=\"Data Status\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-circle-check\"/></svg><span>Estado de los datos</span></a></li></ul></details><details class=\"drawer-group\" data-nav-group=\"application\"><summary class=\"drawer-summary\"><span>App para PC</span><svg class=\"ic nav-chevron\" aria-hidden=\"true\"><use href=\"#i-chevron-down\"/></svg></summary><ul class=\"drawer-links\"><li><a href=\"{HOME}downloads/\" data-menu-dest=\"page:downloads\" data-page-link=\"downloads\" data-find=\"Downloads, download\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-download\"/></svg><span>Descargas</span></a></li><li><a href=\"{HOME}features/\" data-menu-dest=\"page:features\" data-page-link=\"features\" data-find=\"Features\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-monitor\"/></svg><span>Funciones</span></a></li><li><a href=\"{HOME}guides/\" data-menu-dest=\"page:guides\" data-page-link=\"guides\" data-find=\"Guides\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-book-open\"/></svg><span>Guías</span></a></li><li><a href=\"{HOME}about/\" data-menu-dest=\"page:about\" data-page-link=\"about\" data-find=\"About\"><svg class=\"ic\" aria-hidden=\"true\"><use href=\"#i-user-round\"/></svg><span>Acerca de</span></a></li></ul></details><a class=\"drawer-link\" href=\"https://github.com/RockyJLaRo/TibiaFoundry\" data-menu-dest=\"href:https://github.com/RockyJLaRo/TibiaFoundry\" target=\"_blank\" rel=\"noopener noreferrer\" data-track=\"repository\" data-place=\"drawer\"><span>Código en GitHub</span><span class=\"sr-only\"> (se abre en una pestaña nueva)</span></a><a class=\"drawer-link\" href=\"{HOME}contact/\" data-menu-dest=\"page:contact\" data-page-link=\"contact\" data-find=\"Contact\">Contacto</a></nav><div class=\"menu-group\"><h3>Idioma</h3><ul class=\"menu-langs\"></ul><button type=\"button\" class=\"btn theme-btn\" data-theme-toggle aria-label=\"Cambiar entre modo claro y oscuro\"><svg class=\"ic theme-moon\" aria-hidden=\"true\"><use href=\"#i-moon\"/></svg><svg class=\"ic theme-sun\" aria-hidden=\"true\"><use href=\"#i-sun\"/></svg><span class=\"theme-label\">Claro / oscuro</span></button></div></div></div>","popup":"<div class=\"search-popup\" data-search-popup hidden><p class=\"search-popup-title\" data-search-title hidden>Búsquedas recientes</p><ul class=\"search-options\" id=\"tf-search-listbox\" role=\"listbox\" aria-label=\"Sugerencias\" hidden></ul><p class=\"search-status\" data-search-status hidden></p><button type=\"button\" class=\"btn search-clear\" data-search-clear hidden>Borrar búsquedas recientes</button></div>"},"texts":{"js.copied":"Copiado","js.copyFailed":"No se pudo copiar: selecciona el texto y cópialo tú","js.errInvalid":"La solicitud no es válida. Revisa el nombre o las opciones elegidas.","js.errMalformed":"TibiaData envió una respuesta que esta página no puede leer. Inténtalo más tarde.","js.errNetwork":"No se pudo conectar con TibiaData. Revisa tu conexión e inténtalo de nuevo.","js.errNotFound":"TibiaData no tiene ninguna entrada con ese nombre. Revisa la ortografía: los nombres de personajes, guilds y mundos deben ser exactos.","js.errRateLimit":"Demasiadas solicitudes en poco tiempo. Espera un momento e inténtalo de nuevo.","js.errServer":"TibiaData no responde en este momento. Inténtalo de nuevo en unos minutos.","js.finder.hpXp":"{hp} PV · {xp} XP","js.follow.add":"Seguir {name}","js.follow.added":"{name} ya está en Mi Tibia.","js.follow.full":"Ya sigues {n} entradas. Quita una antes en Mi Tibia.","js.follow.notKept":"Sigues {name} solo en esta página: tu navegador no permite que este sitio guarde nada.","js.follow.on":"Siguiendo","js.follow.onNamed":"Siguiendo {name}","js.follow.removed":"{name} ya no está en Mi Tibia.","js.follow.stop":"Dejar de seguir {name}","js.levelVocation":"{vocation} de nivel {level}","js.loading":"Cargando…","js.noMatches":"Ninguna entrada coincide con el filtro.","js.retry":"Reintentar","js.searchBox.asking":"Buscando personajes y guilds…","js.searchBox.choose":"Hay varios nombres que encajan. Elige uno; Intro abre el marcado.","js.searchBox.cleared":"Búsquedas recientes borradas.","js.searchBox.count":"Sugerencias: {n}","js.searchBox.drops.few":"lo sueltan {n} criaturas","js.searchBox.drops.many":"lo sueltan {n} criaturas","js.searchBox.drops.one":"lo suelta {n} criatura","js.searchBox.drops.other":"lo sueltan {n} criaturas","js.searchBox.group.boss":"Jefes","js.searchBox.group.character":"Personajes","js.searchBox.group.creature":"Criaturas","js.searchBox.group.direct":"Por nombre exacto","js.searchBox.group.guild":"Guilds","js.searchBox.group.house":"Casas","js.searchBox.group.item":"Objetos","js.searchBox.group.near":"Quizá quisiste decir","js.searchBox.group.page":"Páginas","js.searchBox.group.place":"En el mapa","js.searchBox.group.spell":"Hechizos","js.searchBox.group.wiki":"En TibiaWiki","js.searchBox.group.world":"Mundos","js.searchBox.killsOnly":"Historial de muertes","js.searchBox.listFailed":"No se pudieron cargar los nombres.","js.searchBox.members.few":"{n} miembros","js.searchBox.members.many":"{n} miembros","js.searchBox.members.one":"{n} miembro","js.searchBox.members.other":"{n} miembros","js.searchBox.noMatches":"Sin resultados","js.searchBox.noNames":"Ahora no se pueden sugerir nombres. El nombre exacto de un personaje o una guild sigue abriendo su página.","js.searchBox.noPlayers":"No se encontró ningún jugador que coincida.","js.searchBox.open.character":"Abrir el personaje “{name}”","js.searchBox.open.guild":"Abrir la guild “{name}”","js.searchBox.open.wiki":"Buscar “{name}” en TibiaWiki","js.searchBox.placeholder.all":"Nombre, criatura, objeto …","js.searchBox.placeholder.boss":"Nombre del jefe","js.searchBox.placeholder.character":"Nombre del personaje","js.searchBox.placeholder.creature":"Nombre de la criatura","js.searchBox.placeholder.guild":"Nombre de la guild","js.searchBox.placeholder.house":"Casa o mundo","js.searchBox.placeholder.item":"Nombre del objeto","js.searchBox.placeholder.place":"NPC, ciudad o zona","js.searchBox.placeholder.spell":"Nombre o fórmula del hechizo","js.searchBox.placeholder.world":"Nombre del mundo","js.searchBox.recent":"Búsquedas recientes","js.searchBox.showAll":"Ver todos: {n}","js.searchBox.suggestions":"Sugerencias","js.searchBox.threeLetters":"Las sugerencias empiezan con tres letras.","js.searchBox.type.all":"Todo","js.searchBox.type.boss":"Jefe","js.searchBox.type.character":"Personaje","js.searchBox.type.creature":"Criatura","js.searchBox.type.guild":"Guild","js.searchBox.type.house":"Casa","js.searchBox.type.item":"Objeto","js.searchBox.type.place":"Lugar o NPC","js.searchBox.type.spell":"Hechizo","js.searchBox.type.world":"Mundo","js.searchBox.wikiNote":"Aquí solo hay objetos que Tibia.com nombra como botín.","js.showing":"Se muestran {shown} de {total}","js.themeToDark":"Cambiar al modo oscuro","js.themeToLight":"Cambiar al modo claro","js.toolHouses":"Casas","lib.run.failed":"No se pudo cargar el número. La página en vivo lo intenta de nuevo.","lib.run.now":"ahora","lib.run.offline":"desconectado","lib.run.online":"{n} en línea","nav.menuClose":"Cerrar menú","nav.menuOpen":"Abrir menú"}};
/*
 * Following without an account: a star on the page of a character, a guild, a world or a creature keeps it in this browser
 * (localStorage "tf-follow", at most 30 entries); the My Tibia page (my.js) and the home page show what is new about them.
 * Nothing is sent anywhere.
 *
 *   TFFollow.button({kind, name, world, id}, {compact})   a star button; every copy on the page shows the same state
 *       kind: "character", "guild", "world" or "creature"; id: the tracker's id of a character or guild, a creature's race key
 *       ("demon"); world: of a character or guild. id and world are optional and are filled in later when they become known.
 *   TFFollow.list(kind?), has(x), add(x) -> "added" | "known" | "full" | "invalid", remove(x), replace(list), clear()
 *   TFFollow.update(x, {name, world, id})   what became known about an entry (a new name, its id)
 *   TFFollow.onChange(fn) -> stop           after every change, also one made in another tab
 *   TFFollow.myWorld(), setMyWorld(name)    the world remembered by the whole site (tf-world)
 *   TFFollow.saved()                        false when this browser keeps nothing (the list then lasts as long as the page)
 *
 * The rules (what is a valid entry, when two entries are the same) are pure functions: tests/unit/follow.test.mjs.
 */
(function (root, factory) {
  var rules = factory();
  if (typeof module === "object" && module.exports) { module.exports = rules; return; }
  root.TFFollow = rules.create(root);
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var KEY = "tf-follow", WORLD_KEY = "tf-world", VERSION = 1, MAX = 30, KINDS = ["character", "guild", "world", "creature"];

  function text(v, max) { return typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001f\u007f\u00a0\s]+/g, " ").trim().slice(0, max) : ""; }

  /** Creature lists use the plural ("Demons", "Wolves"), the boosted creature the singular: one entry for both. */
  function singular(name) {
    return name.replace(/ies$/, "y").replace(/(l|ar|ie|ea)ves$/, "$1f").replace(/(ch|sh|ss|x)es$/, "$1").replace(/men$/, "man").replace(/([^s])s$/, "$1");
  }
  /** Two entries with the same key are the same thing: "character:herox". */
  function keyOf(x) {
    var n = text(x && x.name, 60).toLowerCase();
    return (x && x.kind) + ":" + (x && x.kind === "creature" ? singular(n) : n);
  }
  function same(a, b) { return a.kind === b.kind && ((!!a.id && a.id === b.id) || keyOf(a) === keyOf(b)); }

  /** A valid entry with only the known fields, or null. */
  function clean(x) {
    if (!x || typeof x !== "object" || KINDS.indexOf(x.kind) < 0) return null;
    var name = text(x.name, 60);
    if (!name || /[<>]/.test(name)) return null;
    var out = { kind: x.kind, name: name };
    if (/^[A-Za-z]{2,30}$/.test(x.world || "")) out.world = x.world;
    if (/^[\w-]{1,64}$/.test(x.id || "")) out.id = x.id;
    if (typeof x.added === "number" && isFinite(x.added) && x.added > 0) out.added = Math.floor(x.added);
    return out;
  }
  /** The valid entries of a list, each once, at most MAX. */
  function cleanList(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (x) {
      var c = clean(x);
      if (c && out.length < MAX && !out.some(function (y) { return same(c, y); })) out.push(c);
    });
    return out;
  }
  /** The stored text as entries; anything damaged counts as nothing stored. */
  function parse(raw) {
    try { var j = JSON.parse(raw || "null"); return j && typeof j === "object" ? cleanList(j.items) : []; } catch (e) { return []; }
  }
  function format(items) { return JSON.stringify({ v: VERSION, items: items }); }

  /** The exported file, and what an import adds to the entries there are: {items, added, known, left (no room), bad}. */
  function exportText(items, world, iso) { return JSON.stringify({ app: "tibiafoundry.com", type: "my-tibia", v: VERSION, exported: iso, world: world || null, items: items }, null, 2); }
  function importText(raw, items) {
    var j;
    try { j = JSON.parse(raw); } catch (e) { return null; }
    if (!j || j.type !== "my-tibia" || !Array.isArray(j.items)) return null;
    var out = { items: items.slice(), added: 0, known: 0, left: 0, bad: 0, world: /^[A-Za-z]{2,30}$/.test(j.world || "") ? j.world : null };
    j.items.slice(0, 500).forEach(function (x) {
      var c = clean(x);
      if (!c) out.bad++;
      else if (out.items.some(function (y) { return same(c, y); })) out.known++;
      else if (out.items.length >= MAX) out.left++;
      else { out.items.push(c); out.added++; }
    });
    return out;
  }

  /** The browser part: the list kept in w.localStorage, the buttons and the other tabs. */
  function create(w) {
    var doc = w.document, items = null, kept = true, listeners = [];
    function read(key) { try { return w.localStorage.getItem(key); } catch (e) { kept = false; return null; } }
    function write(key, v) {
      try { if (v == null) w.localStorage.removeItem(key); else w.localStorage.setItem(key, v); kept = true; } catch (e) { kept = false; }
    }
    function all() { if (!items) items = parse(read(KEY)); return items; }
    function find(x) { return all().filter(function (y) { return same(x, y); })[0] || null; }
    function changed() {
      Array.prototype.forEach.call(doc.querySelectorAll("[data-follow]"), paint);
      listeners.slice().forEach(function (fn) { fn(); });
    }
    /** Another tab may have changed the list since it was read: every change starts from what is stored now. */
    function change(fn) {
      var stored = read(KEY);
      if (stored != null) items = parse(stored); else all();
      var result = fn();
      write(KEY, items.length ? format(items) : null);
      changed();
      return result;
    }
    function add(x) {
      var c = clean(x);
      if (!c) return "invalid";
      return change(function () {
        if (find(c)) return "known";
        if (items.length >= MAX) return "full";
        if (!c.added) c.added = Date.now();
        items = items.concat([c]);
        return "added";
      });
    }
    function remove(x) { change(function () { items = items.filter(function (y) { return !same(x, y); }); }); }
    function update(x, facts) {
      var old = find(x), next = old && clean({ kind: old.kind, name: facts.name || old.name, world: facts.world || old.world, id: facts.id || old.id, added: old.added });
      if (!next || JSON.stringify(next) === JSON.stringify(old)) return;
      change(function () { items = cleanList(items.map(function (y) { return same(old, y) ? next : y; })); });
    }

    // ---------------------------------------------------------------- the star button
    function t(key, vars) { return w.TF ? w.TF.t(key, vars) : key; }
    function star() {
      var ns = "http://www.w3.org/2000/svg", s = doc.createElementNS(ns, "svg"), u = doc.createElementNS(ns, "use");
      s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-star"); s.appendChild(u);
      return s;
    }
    function paint(b) {
      var x = b.tfFollow;
      if (!x) return;
      var on = !!find(x), label = t(on ? "js.follow.onNamed" : "js.follow.add", { name: x.name });
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", label);
      b.title = on ? t("js.follow.stop", { name: x.name }) : label;
      b.querySelector(".follow-label").textContent = on ? t("js.follow.on") : label;
    }
    function button(x, opts) {
      var c = clean(x);
      if (!c) return doc.createDocumentFragment();
      var b = doc.createElement("button"), label = doc.createElement("span");
      b.type = "button";
      b.className = "btn btn-small follow-btn" + (opts && opts.compact ? " follow-compact" : "");
      b.setAttribute("data-follow", c.kind);
      b.tfFollow = c;
      label.className = "follow-label";
      b.appendChild(star()); b.appendChild(label);
      b.addEventListener("click", function () {
        if (find(c)) { remove(c); if (w.TF) w.TF.announce(t("js.follow.removed", { name: c.name })); return; }
        var r = add(c), note = r === "full" ? t("js.follow.full", { n: MAX }) : t(kept ? "js.follow.added" : "js.follow.notKept", { name: c.name });
        if (w.TF) w.TF.announce(note);
        if (r === "full" || !kept) say(b, note);
      });
      paint(b);
      return b;
    }
    /** What a click could not do, as text beside the button (for a few seconds). */
    function say(b, note) {
      var old = b.parentNode && b.parentNode.querySelector(".follow-note");
      if (old) old.remove();
      var p = doc.createElement("span");
      p.className = "follow-note"; p.setAttribute("aria-hidden", "true"); p.textContent = note;   // announced already
      b.insertAdjacentElement("afterend", p);
      setTimeout(function () { p.remove(); }, 8000);
    }

    if (w.addEventListener) w.addEventListener("storage", function (e) {
      if (e.key !== KEY && e.key !== null) return;
      items = parse(e.key === null ? null : e.newValue);
      changed();
    });

    return {
      KINDS: KINDS, MAX: MAX, rules: rules, keyOf: keyOf, same: same, button: button,
      list: function (kind) { return all().filter(function (x) { return !kind || x.kind === kind; }); },
      has: function (x) { return !!find(x); }, add: add, remove: remove, update: update,
      replace: function (list) { change(function () { items = cleanList(list); }); },
      clear: function () { change(function () { items = []; }); },
      onChange: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },
      saved: function () { try { w.localStorage.setItem("tf-test", "1"); w.localStorage.removeItem("tf-test"); return true; } catch (e) { return false; } },
      myWorld: function () { var v = read(WORLD_KEY); return /^[A-Za-z]{2,30}$/.test(v || "") ? v : ""; },
      setMyWorld: function (v) { write(WORLD_KEY, v || null); if (w.TF && w.TF.worldLinks) w.TF.worldLinks(); }
    };
  }

  var rules = { KEY: KEY, MAX: MAX, KINDS: KINDS, singular: singular, keyOf: keyOf, same: same, clean: clean, cleanList: cleanList, parse: parse, format: format,
    exportText: exportText, importText: importText, create: create };
  return rules;
});

/*
 * The static library pages (creatures/demon/ ..., written by library_pages.py): everything on them works without this script.
 * It adds the header of the other pages (panels, drawer, search), their theme and language memory, the filter of the A-Z lists, the
 * players online of the worlds, the spell's own icon, the numbers of a creature's hunting history, "Copy link" and the follow star. The build puts it between its texts
 * (window.TF_LIBRARY), follow.js and nav.js in assets/library/<lang>.js.
 */
(function () {
  "use strict";
  var C = window.TF_LIBRARY, doc = document, root = doc.documentElement, live = doc.getElementById("live-status");
  var ICONS = doc.querySelector(".lib-header use").getAttribute("href").replace(/#.*$/, "");
  function all(selector) { return Array.prototype.slice.call(doc.querySelectorAll(selector)); }
  function num(n) { try { return new Intl.NumberFormat(C.lang).format(n); } catch (e) { return String(n); } }
  function t(key, vars) {
    return String(C.texts[key] == null ? key : C.texts[key]).replace(/\{(\w+)\}/g, function (m, k) { return !vars || vars[k] == null ? m : typeof vars[k] === "number" ? num(vars[k]) : vars[k]; });
  }
  function store(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* storage blocked */ } }
  function announce(text) { live.textContent = ""; setTimeout(function () { live.textContent = text; }, 30); }
  window.TF = { t: t, announce: announce, intl: C.lang, closeLang: function () { langs.open = false; } };   // what follow.js, nav.js and search.js use

  // ---------------------------------------------------------------- the header of the other pages: panels, the drawer of phones, the search
  var header = doc.querySelector(".lib-header"), langs = header.querySelector(".lang"), HOME = header.querySelector(".brand").getAttribute("href"), ROOT = ICONS.replace(/assets\/library\/icons\.svg$/, "");
  function put(text) { return text.replace(/\{HOME\}/g, HOME).replace(/\{ROOT\}/g, ROOT); }
  (function () {
    var list = header.querySelector(".nav-list"), here = list.querySelector("a[aria-current]");
    function html(name) { return put(C.header[name]).replace(/href="#i-/g, 'href="' + ICONS + "#i-"); }
    list.innerHTML = html("nav");
    header.insertAdjacentHTML("beforeend", html("drawer"));
    header.querySelector(".menu-langs").innerHTML = header.querySelector(".lang-menu").innerHTML;
    if (here) all('[data-nav-group="' + here.getAttribute("data-group") + '"]').forEach(function (g) {
      g.querySelector(".nav-button, .drawer-summary").setAttribute("data-current", "");
      if (g.tagName === "DETAILS") g.open = true;
    });
  })();

  // The search over everything: search.js and what it needs are loaded when the field is first used. Until then, and when they cannot
  // be loaded, the form works as without a script (the character of that name).
  (function () {
    var form = header.querySelector("[data-global-search]"), field = form.querySelector("[data-search-input]"), select = form.querySelector("[data-search-type]"), loading = null, ready = false;
    C.site.search.slice(1).forEach(function (e) { select.add(new Option(t("js.searchBox.type." + e.type), e.type)); });
    field.placeholder = t("js.searchBox.placeholder.all");
    field.spellcheck = false;
    field.enterKeyHint = "search";
    field.setAttribute("aria-label", field.placeholder);
    field.insertAdjacentHTML("afterend", C.header.popup);
    function load() {
      if (loading) return loading;
      window.TF_SITE = JSON.parse(put(JSON.stringify(C.site)));
      loading = ["formulas.js", "tibiadata.js", "search.js"].reduce(function (before, file) {
        return before.then(function () {
          return new Promise(function (done, failed) {
            var s = doc.createElement("script");
            s.src = ROOT + "assets/" + file; s.onload = done; s.onerror = failed;
            doc.head.appendChild(s);
          });
        });
      }, Promise.resolve()).then(function () {
        ready = true;
        if (doc.activeElement === field) field.dispatchEvent(new Event("input"));   // what was typed meanwhile
      });
      loading.catch(function () { loading = null; });
      return loading;
    }
    form.addEventListener("focusin", function () { load().catch(function () { /* tried again at the next use */ }); });
    form.addEventListener("submit", function (e) {
      if (ready) return;
      e.preventDefault();
      load().then(function () { form.dispatchEvent(new Event("submit", { cancelable: true })); }, function () { form.submit(); });
    });
  })();

  // ---------------------------------------------------------------- theme and language, as site.js keeps them
  var toggles = all("[data-theme-toggle]");
  function dark() { return (root.getAttribute("data-theme") || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark"; }
  function label() {
    toggles.forEach(function (b) {
      var text = t(dark() ? "js.themeToLight" : "js.themeToDark"), shown = b.querySelector(".theme-label");
      b.setAttribute("aria-label", text);
      if (shown) shown.textContent = text;
    });
  }
  toggles.forEach(function (b) { b.addEventListener("click", function () { var next = dark() ? "light" : "dark"; root.setAttribute("data-theme", next); store("tf-theme", next); label(); }); });
  label();
  if (/[?&]lang=en\b/.test(location.search)) store("tf-lang", "en");
  doc.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-lang]");
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) store("tf-lang", a.getAttribute("data-lang"));
    if (!langs.contains(e.target)) langs.open = false;   // a click beside an open menu closes it
  });
  langs.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && langs.open) { langs.open = false; langs.querySelector("summary").focus(); }
  });

  // ---------------------------------------------------------------- the filter of an A-Z list
  var box = doc.querySelector("[data-lib-filter]");
  if (box) {
    var field = box.querySelector("input"), count = box.querySelector("[data-lib-count]"), rows = all(".lib-groups li"), letters = doc.querySelector(".lib-letters");
    var texts = rows.map(function (li) { return li.textContent.toLowerCase(); });
    var apply = function () {
      var q = field.value.trim().toLowerCase(), shown = 0;
      rows.forEach(function (li, i) { li.hidden = !!q && texts[i].indexOf(q) < 0; if (!li.hidden) shown++; });
      all("[data-group]").forEach(function (g) { g.hidden = !g.querySelector("li:not([hidden])"); });
      letters.hidden = !!q;
      count.textContent = !q ? "" : shown ? t("js.showing", { shown: shown, total: rows.length }) : t("js.noMatches");
    };
    field.addEventListener("input", apply);
    box.hidden = false;
    if (field.value) apply();   // the browser put the text back (Back button)
  }

  // ---------------------------------------------------------------- the address of this page
  all("[data-copy-address]").forEach(function (b) {
    var text = b.textContent, timer;
    if (!navigator.clipboard) return;
    b.hidden = false;
    b.addEventListener("click", function () {
      function done(key) { b.textContent = t(key); announce(t(key)); clearTimeout(timer); timer = setTimeout(function () { b.textContent = text; }, 1800); }
      navigator.clipboard.writeText(doc.querySelector('link[rel="canonical"]').href).then(function () { done("js.copied"); }, function () { done("js.copyFailed"); });
    });
  });

  // ---------------------------------------------------------------- follow star (My Tibia)
  var star = doc.querySelector("[data-follow-name]");
  if (star && window.TFFollow && C.texts["js.follow.add"]) {
    var button = window.TFFollow.button({ kind: "creature", name: star.getAttribute("data-follow-name"), id: star.getAttribute("data-follow-id") });
    var use = button.querySelector && button.querySelector("use");
    if (use) use.setAttribute("href", ICONS + use.getAttribute("href"));
    star.replaceWith(button);
  }

  // ---------------------------------------------------------------- the spell's icon from Tibia.com in place of the spellbook, once it is there
  var spell = doc.querySelector("[data-spell-icon]");
  if (spell) {
    var icon = new Image();
    icon.alt = "";
    icon.referrerPolicy = "no-referrer";
    icon.onload = function () {
      var old = spell.querySelector("img"), k = Math.max(1, Math.floor(64 / Math.max(icon.naturalWidth, icon.naturalHeight)));
      icon.width = icon.naturalWidth * k; icon.height = icon.naturalHeight * k;
      old.replaceWith(icon);
    };
    icon.src = "https://static.tibia.com/images/library/" + encodeURIComponent(spell.getAttribute("data-spell-icon")) + ".png";
  }

  // ---------------------------------------------------------------- hunting history: the month and its number under the pointer, or with the arrow keys
  all(".lib-months svg").forEach(function (svg) {
    var v = svg.getAttribute("data-v").split(" ").map(Number), from = svg.getAttribute("data-from").split("-"), plot = svg.parentNode, out = plot.appendChild(doc.createElement("output")), mark = plot.appendChild(doc.createElement("span")), at = -1;
    var month = new Intl.DateTimeFormat(C.lang, { month: "long", year: "numeric", timeZone: "UTC" });
    mark.className = "lib-months-mark";
    function show(i) {
      at = i;
      mark.hidden = i < 0;
      out.textContent = i < 0 ? "" : month.format(Date.UTC(+from[0], +from[1] - 1 + i, 1)) + ": " + num(v[i]);
      if (i >= 0) { mark.style.left = 100 * i / v.length + "%"; mark.style.width = 100 / v.length + "%"; }
    }
    function pick(e) { var b = svg.getBoundingClientRect(); show(Math.max(0, Math.min(v.length - 1, Math.floor((e.clientX - b.left) / b.width * v.length)))); }
    svg.setAttribute("tabindex", "0");
    svg.addEventListener("pointermove", pick);
    svg.addEventListener("pointerdown", pick);
    svg.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") show(-1); });
    svg.addEventListener("keydown", function (e) {
      var step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      show(at < 0 ? v.length - 1 : Math.max(0, Math.min(v.length - 1, at + step)));
    });
    svg.addEventListener("blur", function () { show(-1); });
    show(-1);
  });

  // ---------------------------------------------------------------- players online: one request for all worlds, kept for two minutes
  var worlds = all("[data-live-world]");
  if (worlds.length) {
    var KEY = "tf-library-worlds", kept = null;
    var show = function (list) {
      var by = {};
      list.forEach(function (w) { by[w.name] = w; });
      worlds.forEach(function (el) {
        var w = by[el.getAttribute("data-live-world")], on = w && w.status === "online" && typeof w.players_online === "number", dd = el.querySelector("dd");
        var text = !w ? "–" : on ? num(w.players_online) : t("lib.run.offline");
        if (dd) { dd.textContent = text; note(el, w ? t("lib.run.now") : t("lib.run.failed")); }
        else el.textContent = !w ? "" : on ? t("lib.run.online", { n: w.players_online }) : t("lib.run.offline");
      });
    };
    var note = function (el, text) {
      var p = el.querySelector(".stat-tile-note") || el.appendChild(doc.createElement("dd"));
      p.className = "stat-tile-note"; p.textContent = text;
    };
    try { kept = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { /* storage blocked */ }
    if (kept && Date.now() - kept.at < 120000) show(kept.list);
    else fetch(C.api + "worlds").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function (j) {
      var list = (j.worlds.regular_worlds || []).concat(j.worlds.tournament_worlds || []).map(function (w) { return { name: w.name, status: w.status, players_online: w.players_online }; });
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), list: list })); } catch (e) { /* full or blocked */ }
      show(list);
    }).catch(function () { show([]); });
  }
})();

/*
 * Tibia Foundry header menu (every page, after site.js; on the static library pages in assets/library/<lang>.js, after
 * library-page.js). The links come from registry.json "menu" (build_site.py writes them into the header, the drawer and the footer,
 * so every destination works without JavaScript).
 *
 * * Desktop (1024 px and wider): each group is a disclosure button (aria-expanded) controlling a hidden panel - not an ARIA
 *   menu. Escape, a click outside or focus leaving the group closes it; only one panel is open at a time.
 * * Below 1024 px, and on a wider window whose header does not fit on one line (long labels; the class nav-collapsed), the
 *   menu button opens the drawer: a modal dialog with collapsible groups, the languages and the theme toggle. Tab stays
 *   inside it, Escape and the backdrop close it, and focus returns to the menu button.
 * * "/" focuses the header search, and links to a world's data open the world the visitor looked at last.
 */
(function () {
  "use strict";
  var root = document.documentElement;
  var t = window.TF && window.TF.t ? window.TF.t : function (key) { return key; };
  var bar = document.querySelector(".header-bar");
  var mainNav = document.querySelector(".main-nav");
  if (!bar || !mainNav) return;
  var wide = window.matchMedia ? window.matchMedia("(min-width: 1024px)") : { matches: window.innerWidth >= 1024 };

  // ---------------------------------------------------------------- desktop: disclosure panels
  var groups = Array.prototype.slice.call(mainNav.querySelectorAll(".nav-group"));
  var openGroup = null;
  function button(group) { return group.querySelector(".nav-button"); }
  function panel(group) { return group.querySelector(".nav-panel"); }
  function closePanel(group, focusButton) {
    if (!group) return;
    button(group).setAttribute("aria-expanded", "false");
    panel(group).hidden = true;
    panel(group).style.left = "";
    if (openGroup === group) openGroup = null;
    if (focusButton) button(group).focus();
  }
  function keepInView(p) {
    // A panel opens under its button; near the right edge it moves left so it stays inside the window.
    var margin = 8, r = p.getBoundingClientRect(), shift = 0;
    if (r.right > window.innerWidth - margin) shift = window.innerWidth - margin - r.right;
    if (r.left + shift < margin) shift = margin - r.left;
    if (shift) p.style.left = shift + "px";
  }
  function openPanel(group) {
    if (openGroup && openGroup !== group) closePanel(openGroup);
    if (window.TF && window.TF.closeLang) window.TF.closeLang();
    button(group).setAttribute("aria-expanded", "true");
    panel(group).hidden = false;
    keepInView(panel(group));
    openGroup = group;
  }
  groups.forEach(function (group) {
    button(group).addEventListener("click", function () { if (openGroup === group) closePanel(group); else openPanel(group); });
    group.addEventListener("focusout", function (e) {
      // Focus moving to something outside the group closes it (a click on nothing focusable is handled below).
      if (openGroup === group && e.relatedTarget && !group.contains(e.relatedTarget)) closePanel(group);
    });
    panel(group).addEventListener("click", function (e) { if (e.target.closest("a")) closePanel(group); });
  });
  document.addEventListener("click", function (e) { if (openGroup && !openGroup.contains(e.target)) closePanel(openGroup); });

  // ---------------------------------------------------------------- drawer (phones, tablets and a header that does not fit)
  var menuBtn = document.getElementById("menu-btn");
  var drawer = document.getElementById("site-menu");
  var drawerPanel = drawer && drawer.querySelector(".drawer-panel");
  var FOCUSABLE = "a[href], button:not([disabled]), summary, input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";
  function drawerOpen() { return !!drawer && !drawer.hidden; }
  function focusables() {
    return Array.prototype.slice.call(drawerPanel.querySelectorAll(FOCUSABLE)).filter(function (el) { return el.getClientRects().length > 0; });
  }
  function openDrawer() {
    if (!drawer || drawerOpen()) return;
    if (window.TF && window.TF.closeLang) window.TF.closeLang();
    closePanel(openGroup);
    drawer.hidden = false;
    menuBtn.setAttribute("aria-expanded", "true");
    menuBtn.setAttribute("aria-label", t("nav.menuClose"));
    root.classList.add("menu-lock");
    var first = focusables()[0];
    if (first) first.focus();
  }
  function closeDrawer(focusButton) {
    if (!drawerOpen()) return;
    drawer.hidden = true;
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-label", t("nav.menuOpen"));
    root.classList.remove("menu-lock");
    if (focusButton) menuBtn.focus();
  }
  if (menuBtn && drawer && drawerPanel) {
    menuBtn.addEventListener("click", function () { if (drawerOpen()) closeDrawer(true); else openDrawer(); });
    drawer.addEventListener("click", function (e) {
      if (e.target.closest("[data-drawer-close]")) closeDrawer(true);
      else if (e.target.closest("a[href]") && !e.target.closest("a[data-lang]")) closeDrawer(false);
    });
  }

  document.addEventListener("keydown", function (e) {
    if (drawerOpen()) {
      if (e.key === "Escape") { e.preventDefault(); closeDrawer(true); return; }
      if (e.key !== "Tab") return;
      var items = focusables();
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1], active = document.activeElement;
      if (!drawerPanel.contains(active)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
      return;
    }
    if (e.key === "Escape" && openGroup) { e.preventDefault(); closePanel(openGroup, true); }
  });

  // ---------------------------------------------------------------- the desktop header must fit on one line, else the drawer
  function fit() {
    root.classList.remove("nav-collapsed");
    if (wide.matches && bar.scrollWidth > bar.clientWidth) {
      root.classList.add("nav-collapsed");
      closePanel(openGroup);
    } else if (wide.matches) {
      closeDrawer(false);
    }
  }
  var pending = false;
  window.addEventListener("resize", function () {
    if (pending) return;
    pending = true;
    window.requestAnimationFrame(function () { pending = false; fit(); });
  });
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  // ---------------------------------------------------------------- the group that holds the current page. The build marks the links of
  // its own page; on the Tibia page data-app.js marks the link of the data view in the address and calls this.
  function markGroups() {
    document.querySelectorAll(".nav-group, .drawer-group").forEach(function (g) {
      var head = g.querySelector(".nav-button, .drawer-summary");
      if (g.querySelector("a[aria-current='page']")) head.setAttribute("data-current", ""); else head.removeAttribute("data-current");
    });
  }

  // ---------------------------------------------------------------- "/" focuses the header search field (src/js/search.js), not while
  // typing and not while the menu drawer (a modal dialog) is open. The header shows its search row while the field has focus.
  document.addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (document.activeElement && document.activeElement.isContentEditable)) return;
    if (drawerOpen()) return;
    var field = document.querySelector("form[data-global-search] [data-search-input]");
    if (field && field.getClientRects().length) { e.preventDefault(); field.focus({ preventScroll: true }); }
  });

  // ---------------------------------------------------------------- menu links to a world's data view
  // A link with data-world-route="guilds/{world}" (menus, section strip, home shortcuts) opens the world the visitor looked at
  // last (tf-world, kept by the data views and the tracker); the build wrote the default world into its address.
  function worldLinks() {
    var w = null;
    try { w = localStorage.getItem("tf-world"); } catch (e) { /* storage blocked */ }
    if (!w) return;
    document.querySelectorAll("a[data-world-route]").forEach(function (a) {
      var href = a.getAttribute("href") || "", i = href.indexOf("#/");
      if (i < 0) return;
      a.setAttribute("href", href.slice(0, i) + "#/" + a.getAttribute("data-world-route").split("/").map(function (s) {
        return encodeURIComponent(s === "{world}" ? w : s);
      }).join("/"));
    });
  }
  worldLinks();
  if (window.TF) window.TF.worldLinks = worldLinks;

  window.TFNav = { openDrawer: openDrawer, closeDrawer: closeDrawer, isOpen: drawerOpen, fit: fit, markGroups: markGroups };
})();
