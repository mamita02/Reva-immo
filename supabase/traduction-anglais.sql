-- =====================================================================
-- REVA — Version anglaise des biens (à exécuter UNE fois dans Supabase :
-- SQL Editor → New query → coller → Run). Sans risque si relancé.
--
-- 1. Ajoute deux colonnes facultatives à la table biens :
--      titre_en    : titre du bien en anglais
--      extrait_en  : description du bien en anglais
--    Si elles sont vides, le site anglais traduit automatiquement le titre
--    et affiche la description française.
-- 2. Remplit ces colonnes pour les 117 biens actuels. Un bien dont le
--    titre ou la description a été modifié depuis n'est pas touché (sa
--    traduction se fait ensuite dans l'admin, rubrique « Version anglaise »).
-- Aucune autre table, règle de sécurité ou automatisation n'est modifiée.
-- =====================================================================

alter table public.biens add column if not exists titre_en text;
alter table public.biens add column if not exists extrait_en text;

comment on column public.biens.titre_en is 'Titre en anglais (site /en/). Vide = traduction automatique.';
comment on column public.biens.extrait_en is 'Description en anglais (site /en/). Vide = description française.';

update public.biens b set
  titre_en   = case when b.titre = v.titre_fr and b.titre_en is null then v.titre_en else b.titre_en end,
  extrait_en = case when coalesce(b.extrait, '') = v.extrait_fr and b.extrait_en is null then nullif(v.extrait_en, '') else b.extrait_en end
from (values
  ('25619', 'Appartement F4 – Mermoz', 'F4 Apartment – Mermoz', 'Situé dans le quartier de Mermoz, à proximité du China…', 'Located in the Mermoz neighbourhood, close to the China…'),
  ('25608', 'Appartement F4 – Liberté 6', 'F4 Apartment – Liberté 6', 'Découvrez ce bel appartement F4 de 274 m², situé au…', 'Discover this beautiful 274 m² F4 apartment, located on the…'),
  ('25588', 'Villa Basse en Angle à SICAP Karack', 'Single-Storey Corner Villa in SICAP Karack', 'Saisissez cette belle opportunité d’investissement avec cette villa basse en…', 'Seize this great investment opportunity with this single-storey villa on a…'),
  ('25576', 'Appartement F3 au Point E', 'F3 Apartment in Point E', 'Offrez-vous un cadre de vie confortable avec ce bel appartement…', 'Treat yourself to a comfortable living environment with this beautiful apartment…'),
  ('25562', 'Appartement F3 au Point E', 'F3 Apartment in Point E', 'Découvrez ce bel appartement F3 de 98 m², situé au…', 'Discover this beautiful 98 m² F3 apartment, located on the…'),
  ('25548', 'Appartement F4 Meublé – Ngor Almadies', 'Furnished F4 Apartment – Ngor Almadies', 'Découvrez ce bel appartement F4 meublé de 139 m², situé…', 'Discover this beautiful 139 m² furnished F4 apartment, located…'),
  ('25527', 'Appartements F3 F5 aux Almadies', 'F3 and F5 Apartments in Almadies', 'Découvrez la Résidence D-Square, un programme immobilier de standing idéalement…', 'Discover Résidence D-Square, a high-end development ideally…'),
  ('25506', 'Appartements F5 à la Cité Africa', 'F5 Apartments in Cité Africa', 'Découvrez la Résidence Jura, une résidence de standing idéalement située…', 'Discover Résidence Jura, a high-end residence ideally located…'),
  ('25491', 'Villa R+4 à Ouest Foire', 'R+4 Villa in Ouest Foire', 'Située dans le quartier prisé de Ouest-Foire, cette spacieuse villa…', 'Located in the sought-after Ouest-Foire neighbourhood, this spacious villa…'),
  ('25475', 'Appartements F4 aux Almadies', 'F4 Apartments in Almadies', 'Offrez-vous un cadre de vie privilégié dans l’un des quartiers…', 'Treat yourself to an exceptional living environment in one of the…'),
  ('25457', 'Appartement F4 à Mermoz', 'F4 Apartment in Mermoz', 'Découvrez ce magnifique appartement de 177 m² situé au 7e…', 'Discover this magnificent 177 m² apartment on the 7th…'),
  ('25445', 'Appartement F4 à Fann Mermoz', 'F4 Apartment in Fann Mermoz', 'REF070626GT Découvrez ce très bel appartement de 167 m² idéalement…', 'REF070626GT Discover this very beautiful 167 m² apartment, ideally…'),
  ('25419', 'Appartement F2 à Amitié 1', 'F2 Apartment in Amitié 1', 'Découvrez ce magnifique F2 de 54 m² situé au 9e…', 'Discover this magnificent 54 m² F2 on the 9th…'),
  ('25406', 'Appartements F4 à Liberté 1', 'F4 Apartments in Liberté 1', 'Découvrez ce spacieux appartement F4 de 177 m² situé aux…', 'Discover this spacious 177 m² F4 apartment located in…'),
  ('25393', 'Appartement F4 à Mermoz', 'F4 Apartment in Mermoz', 'Découvrez ce superbe appartement F4 situé au cœur du très…', 'Discover this superb F4 apartment in the heart of the very…'),
  ('25379', 'Résidence Belle Vie', 'Résidence Belle Vie', 'Découvrez la Résidence Belle Vie, une adresse moderne et raffinée…', 'Discover Résidence Belle Vie, a modern and refined address…'),
  ('25329', 'Appartement F3 aux Almadies', 'F3 Apartment in Almadies', 'Situé aux Almadies, dans la zone de recasement, cet appartement…', 'Located in Almadies, in the resettlement area, this apartment…'),
  ('25308', 'Appartements F4 à Nord Foire', 'F4 Apartments in Nord Foire', 'Situé à Nord Foire, ces appartements de type F4 d’une…', 'Located in Nord Foire, these F4 apartments with a…'),
  ('25304', 'Appartement F4 à Sacré-Cœur 1', 'F4 Apartment in Sacré-Cœur 1', 'Situé à Sacré-Cœur 1, cet appartement de type F4 d’une…', 'Located in Sacré-Cœur 1, this F4 apartment with a…'),
  ('25288', 'Villa R+1 à la Cité Hacienda', 'R+1 Villa in Cité Hacienda', 'Située dans le quartier résidentiel de la Cité Hacienda, non…', 'Located in the residential area of Cité Hacienda, not…'),
  ('25279', 'Appartement F4 à Sacré-Cœur 1', 'F4 Apartment in Sacré-Cœur 1', 'Situé au rez-de-chaussée, cet appartement F4 de 150m2 bénéficie d’une…', 'Located on the ground floor, this 150 m² F4 apartment enjoys a…'),
  ('25186', 'Appartement F3 de 140 m² au Point-E', '140 m² F3 Apartment in Point E', 'Situé au Point E, dans un immeuble moderne et sécurisé,…', 'Located in Point E, in a modern and secure building,…'),
  ('25170', 'Appartement F4 de 196 m² au Sacré-Cœur', '196 m² F4 Apartment in Sacré-Cœur', 'Situé au Sacré-Cœur VDN, derrière la Résidence Mamounes, cet appartement…', 'Located in Sacré-Cœur VDN, behind Résidence Mamounes, this apartment…'),
  ('25153', 'Appartement F4 de 197 m² au Point E', '197 m² F4 Apartment in Point E', 'Situé au Point E, cet appartement F4 spacieux de 197…', 'Located in Point E, this spacious 197 m² F4 apartment…'),
  ('25134', '2 Appartements F4 à Diamniadio', '2 F4 Apartments in Diamniadio', 'Situés à Diamniadio, ces deux appartements F4 entièrement meublés, au…', 'Located in Diamniadio, these two fully furnished F4 apartments, on the…'),
  ('25122', 'Studio Moderne de 45 m² à Ngor Almadies', 'Modern 45 m² Studio in Ngor Almadies', 'Découvrez ce superbe studio de 45 m² au 5ème étage,…', 'Discover this superb 45 m² studio on the 5th floor,…'),
  ('25110', 'Villa R+1 à la Sipres', 'R+1 Villa in Sipres', 'Une belle villa R+1 de 359m2 à vendre. Située à…', 'A beautiful 359 m² R+1 villa for sale. Located in…'),
  ('25100', 'Restaurant à la Lagune de Somone', 'Restaurant on the Somone Lagoon', 'Ce restaurant, idéalement situé près de la lagune de Somone,…', 'This restaurant, ideally located near the Somone lagoon,…'),
  ('25085', 'Appartement F3 et F4 à la Résidence Nancy', 'F3 and F4 Apartments at Résidence Nancy', 'L’Immeuble Nancy, situé à Bourguiba, propose des appartements comprenant des…', 'Immeuble Nancy, located in Bourguiba, offers apartments with…'),
  ('25001', 'Appartement F4 aux Mamelles', 'F4 Apartment in Mamelles', 'Découvrez ce magnifique appartement de type F4, 140m2 situé au…', 'Discover this magnificent 140 m² F4 apartment located on the…'),
  ('24955', 'Studio F2 à Sacré-Cœur', 'F2 Studio in Sacré-Cœur', 'Studio de 75m2 à vendre à la Résidence Maryse, Sacré-Cœur…', '75 m² studio for sale at Résidence Maryse, Sacré-Cœur…'),
  ('24942', 'Appartement au Virage', 'Apartment in Virage', 'Appartement F4 à vendre au Virage, avec vue sur Mer…', 'F4 apartment for sale in Virage, with a sea view…'),
  ('24925', 'Appartement F4 de 500 m²', '500 m² F4 Apartment', 'Splendide et spacieux appartement de 500m2 à vendre. Situé aux…', 'Splendid and spacious 500 m² apartment for sale. Located in…'),
  ('24905', 'Villa R+3 à Yoff Hangar Pélerin', 'R+3 Villa in Yoff Hangar Pèlerin', 'Une villa R+3 de 170m2 à vendre à YOFF HANGAR…', 'A 170 m² R+3 villa for sale in Yoff Hangar…'),
  ('24890', 'Appartement F3 à la Cité Mixta', 'F3 Apartment in Cité Mixta', 'Appartement F3 de 79m2 à vendre à la Cité mixta.Il…', '79 m² F3 apartment for sale in Cité Mixta. It…'),
  ('24876', 'Appartement F4 à Ngor', 'F4 Apartment in Ngor', 'Appartement F4 de 180 m² à vendre à la résidence…', '180 m² F4 apartment for sale in the residence…'),
  ('24863', 'Appartements F3 F4 aux Mamelles', 'F3 and F4 Apartments in Mamelles', 'Appartement de type F3 (148m² et 155m²) et f4 de…', 'F3 apartments (148 m² and 155 m²) and F4 of…'),
  ('24837', 'Villa R+2 aux Almadies', 'R+2 Villa in Almadies', 'Villa R+2 à vendre aux Almadies derrière Philip Morris, après…', 'R+2 villa for sale in Almadies behind Philip Morris, after…'),
  ('24821', 'Appartement F4 au Point E', 'F4 Apartment in Point E', 'Un spacieux appartement F4 de 191 m² à vendre au…', 'A spacious 191 m² F4 apartment for sale in…'),
  ('24792', 'Résidence Makarim à Ngor Virage', 'Résidence Makarim in Ngor Virage', 'Située à Ngor Virage, la Résidence Makarim bénéficie d’un emplacement…', 'Located in Ngor Virage, Résidence Makarim enjoys a location…'),
  ('24777', 'Résidence Magic Santrek', 'Résidence Magic Santrek', 'MAGIC SANTREK une résidence haut de gamme en première ligne…', 'MAGIC SANTREK, a high-end residence on the seafront…'),
  ('24765', 'Résidence Hoenems', 'Résidence Hoenems', 'REVA Immobilier vous présente, LA RESIDENCE HOENEMS, située au cœur…', 'REVA Immobilier presents RÉSIDENCE HOENEMS, located in the heart…'),
  ('24749', 'Résidence Firdaws', 'Résidence Firdaws', 'Avec une magnifique vue sur mer, la résidence FIRDAWS est…', 'With a magnificent sea view, Résidence FIRDAWS is…'),
  ('24731', 'Appartements F2 F3 au Virage', 'F2 and F3 Apartments in Virage', 'Des appartements de type F2 de 66m2 et F3 de…', '66 m² F2 and F3 apartments of…'),
  ('24723', 'Immeuble R+3 aux Parcelles Assainies', 'R+3 Building in Parcelles Assainies', 'Un Immeuble R+3 (construction initialement prévue en R+5) situé aux…', 'An R+3 building (originally planned as R+5) located in…'),
  ('24701', 'Appartement F3 aux Mamelles', 'F3 Apartment in Mamelles', 'Un appartement de 100m² à vendre dans la résidence Espace…', 'A 100 m² apartment for sale in the Espace residence…'),
  ('24684', 'Appartements F3 Meublés à Ouest Foire', 'Furnished F3 Apartments in Ouest Foire', 'Des appartements F3, spacieux à vendre à la Résidence MAKATI…', 'Spacious F3 apartments for sale at Résidence MAKATI…'),
  ('24681', 'Villa R+2 à Ouest Foire', 'R+2 Villa in Ouest Foire', 'Villa R+2 à vendre à Ouest Foire. Avec une Superficie…', 'R+2 villa for sale in Ouest Foire. With a surface area…'),
  ('24662', 'Appartement F3 à Liberté 6 Extension', 'F3 Apartment in Liberté 6 Extension', 'Appartement F3 à vendre à liberté 6 Extension. Un immeuble…', 'F3 apartment for sale in Liberté 6 Extension. A building…'),
  ('24644', 'Résidence Raas Building', 'Résidence Raas Building', 'Venez découvrir la résidence RAAS située aux almadies dernière Philippe…', 'Come and discover the RAAS residence located in Almadies behind Philippe…'),
  ('24631', 'Appartement F2 au Point E', 'F2 Apartment in Point E', 'Appartement de type F2 de 100m2 à vendre. Situé au…', '100 m² F2 apartment for sale. Located in…'),
  ('24616', '214 Parcelles à Sindia', '214 Plots in Sindia', '214 parcelles à vendre située à Sindia, à côté du…', '214 plots for sale in Sindia, next to the…'),
  ('24612', 'Terrain de 400 m² à Nguering', '400 m² Plot in Nguering', 'Un terrain de 400m² à vendre à Nguerine Nature du…', 'A 400 m² plot for sale in Nguérine. Type of…'),
  ('24574', 'Terrain de 600 m² à la Somone', '600 m² Plot in Somone', 'Un terrain de 600 m² à vendre à la Somone…', 'A 600 m² plot for sale in Somone…'),
  ('24570', '15 Parcelles de 300 m² à Kaniambougou', '15 Plots of 300 m² in Kaniambougou', '15 parcelles de 300m2 à vendre kaniambougou ( commune de…', '15 plots of 300 m² for sale in Kaniambougou (municipality of…'),
  ('24564', 'Terrains au Virage', 'Plots in Virage', 'Deux terrains à vendre au virage pieds dans l’eau pour…', 'Two waterfront plots for sale in Virage for…'),
  ('24561', 'Terrain à la Zone de Captage', 'Plot in the Zone de Captage', 'Un terrain à vendre à la zone de captage avec…', 'A plot for sale in the Zone de Captage with…'),
  ('24549', 'Appartements F4 aux Almadies', 'F4 Apartments in Almadies', 'Des appartements F4 de 300m2 à vendre. Un immeuble R+5,…', '300 m² F4 apartments for sale. An R+5 building,…'),
  ('24528', 'Villa à Somone', 'Villa in Somone', 'Découvrez cette magnifique villa R+1, bâtie sur une surface de…', 'Discover this magnificent R+1 villa, built on an area of…'),
  ('24512', 'Appartements F4 Neufs', 'New F4 Apartments', '2 magnifiques appartements F4 neufs à vendre. Situés à LIBERTE…', '2 magnificent new F4 apartments for sale. Located in Liberté…'),
  ('25429', 'Résidence Golden', 'Résidence Golden', 'Située à Mermoz, la Résidence Golden est une résidence moderne…', 'Located in Mermoz, Résidence Golden is a modern residence…'),
  ('25371', 'Appartement F2 F3 F4 à Mermoz', 'F2, F3 and F4 Apartments in Mermoz', 'Découvrez la Résidence Octavia, un programme immobilier moderne composé d’un…', 'Discover Résidence Octavia, a modern development made up of a…'),
  ('25362', 'Appartements F2 F3 F4 à Mermoz', 'F2, F3 and F4 Apartments in Mermoz', 'Située à Mermoz, à proximité de IAM, cette résidence moderne…', 'Located in Mermoz, close to IAM, this modern residence…'),
  ('25356', 'Appartements F3 et F4 à la Zone B', 'F3 and F4 Apartments in Zone B', 'Située à Zone B, à deux pas du Point E,…', 'Located in Zone B, a stone''s throw from Point E,…'),
  ('25349', 'Appartements F2 F3 F4 F5 sur la VDN – Teranga Tower', 'F2 to F5 Apartments on the VDN – Teranga Tower', 'Idéalement située sur la VDN, Téranga Tower s’impose comme une…', 'Ideally located on the VDN, Teranga Tower stands out as a…'),
  ('25345', 'Appartements F4 à Liberté 1 – Résidence Monespace', 'F4 Apartments in Liberté 1 – Résidence Monespace', 'située à Liberté 1, la Résidence MONESPACE propose des appartements…', 'Located in Liberté 1, Résidence MONESPACE offers apartments…'),
  ('25232', 'Appartement F4 à la Zone B', 'F4 Apartment in Zone B', 'Situé à la Résidence BARRY en Zone B, cet appartement…', 'Located at Résidence BARRY in Zone B, this apartment…'),
  ('25078', 'Immeuble Sokhna Bousso Dieng', 'Immeuble Sokhna Bousso Dieng', 'La Résidence Sokhna Bousso DIENG vous accueille dans un environnement…', 'Résidence Sokhna Bousso DIENG welcomes you in a setting…'),
  ('25066', 'Résidence Nala', 'Résidence Nala', 'Situé au cœur de Mermoz, le projet immobilier NALA vous…', 'In the heart of Mermoz, the NALA development offers you…'),
  ('25057', 'Résidence Nadanael', 'Résidence Nadanael', 'Située au cœur du prestigieux quartier des Mamelles, la Résidence…', 'In the heart of the prestigious Mamelles neighbourhood, the Résidence…'),
  ('25033', 'Résidence Seven', 'Résidence Seven', 'La Résidence SEVEN est un immeuble moderne situé à Liberté…', 'Résidence SEVEN is a modern building located in Liberté…'),
  ('25027', 'Appartement F2 à Dakar-Plateau', 'F2 Apartment in Dakar-Plateau', 'À la Résidence Ponty, un studio de type F2 est…', 'At Résidence Ponty, an F2-type studio is…'),
  ('25017', 'Résidence Mayomba', 'Résidence Mayomba', 'Offrant un mélange parfait de luxe et de sophistication, REVA…', 'Offering a perfect blend of luxury and sophistication, REVA…'),
  ('24991', 'Appartements à Liberté 6', 'Apartments in Liberté 6', 'Située au cœur de Liberté 6, en face du camp…', 'In the heart of Liberté 6, opposite the camp…'),
  ('24815', 'Résidence Pierre de Lune', 'Résidence Pierre de Lune', 'PIERRE DE LUNE est une résidence de Haut Standing située…', 'PIERRE DE LUNE is a high-end residence located…'),
  ('24450', 'Appartement F2 à Amitié 2', 'F2 Apartment in Amitié 2', 'Un F2 à vendre à la Résidence CYANITE, situé à…', 'An F2 for sale at Résidence CYANITE, located in…'),
  ('24397', 'Appartements et Studios à la Corniche Est', 'Apartments and Studios on the Corniche Est', 'DAKTOWER – L’élégance au sommet Nichée au cœur d’un emplacement…', 'DAKTOWER – Elegance at the top. Nestled in the heart of a location…'),
  ('24379', 'Appartements aux Almadies', 'Apartments in Almadies', 'ESPOIR BUILDING, un projet de 12 étages situé aux Almadies,…', 'ESPOIR BUILDING, a 12-storey development located in Almadies,…'),
  ('24348', 'Belel Building', 'Belel Building', 'Situé en plein cœur du quartier résidentiel et dynamique du…', 'Located in the heart of the lively residential neighbourhood of…'),
  ('24325', 'Appartements et Duplex', 'Apartments and Duplexes', 'Découvrez l’Immeuble Horizon, un R+6 composés d’appartement de type f2,…', 'Discover Immeuble Horizon, an R+6 building with F2 apartments,…'),
  ('24098', 'Résidence Elysée', 'Résidence Elysée', 'Nichée à seulement 5 minutes de la plage, non loin…', 'Nestled just 5 minutes from the beach, not far…'),
  ('24081', 'Résidence le Sommet', 'Résidence le Sommet', 'Située dans le charmant quartier de Ngor Almadies, la résidence…', 'Located in the charming Ngor Almadies neighbourhood, the residence…'),
  ('24027', 'Immeuble SCI Awa', 'Immeuble SCI Awa', 'Vivez l’expérience unique d’une résidence située à quelques pas de…', 'Enjoy the unique experience of a residence just a few steps from…'),
  ('24018', 'Résidence Toumaï', 'Résidence Toumaï', 'Désireux d’acquérir un appartement moderne et épuré, REVA IMMOBILIER vous…', 'Looking for a modern, clean-lined apartment? REVA IMMOBILIER offers you…'),
  ('24002', 'Résidence Bolly Taysiir', 'Résidence Bolly Taysiir', 'BOLLY TAYSIIR est une résidence R+14 qui associe luxe et…', 'BOLLY TAYSIIR is an R+14 residence combining luxury and…'),
  ('23890', 'F4 et F5 dans une Résidence Unique Nelly', 'F4 and F5 in the Unique Résidence Nelly', 'Cherchez-vous un nouveau chez-vous ? Vous allez adorer la Résidence…', 'Looking for a new home? You will love Résidence…'),
  ('23819', 'Programme Natoma Résidence', 'Natoma Résidence Development', 'L’Élégance à Votre Portée : Devenez propriétaire d’un appartement haut de…', 'Elegance within your reach: become the owner of a high-end apartment…'),
  ('23796', 'Trois Appartements Haut Standing à Mermoz', 'Three High-End Apartments in Mermoz', 'Saisissez l’opportunité rare il ne reste plus que trois appartements…', 'Seize this rare opportunity: only three apartments remain…'),
  ('23503', 'Résidence Alya', 'Résidence Alya', 'Avec des finitions haut de gamme, des équipements modernes et…', 'With high-end finishes, modern equipment and…'),
  ('23487', 'Résidence Sogi Tower Virage', 'Résidence Sogi Tower Virage', 'Située au virage dans un emplacement proche de toutes les…', 'Located in Virage, close to all…'),
  ('23477', 'Résidence Zeyka Almadies', 'Résidence Zeyka Almadies', 'Située à proximité de la route de l’aéroport, la Résidence…', 'Located close to the airport road, the Résidence…'),
  ('23466', 'Résidence Zeyka Mamelles', 'Résidence Zeyka Mamelles', 'Située à proximité de la route de l’aéroport, la Résidence…', 'Located close to the airport road, the Résidence…'),
  ('23412', 'Tika Résidence', 'Tika Résidence', 'La Résidence TIKA est un projet immobilier R+6situé en plein…', 'Résidence TIKA is an R+6 development located right in…'),
  ('23398', 'La Concorde', 'La Concorde', 'La concorde propose de superbes appartements à l’architecture moderneet raffinée…', 'La Concorde offers superb apartments with modern and refined architecture…'),
  ('23390', 'Résidence Adja Maty Sow', 'Résidence Adja Maty Sow', 'Résidence Adja Maty SowBienvenue dans l’immeuble le plus moderne et…', 'Résidence Adja Maty Sow: welcome to the most modern building and…'),
  ('23381', 'Résidence Adja Dieyna', 'Résidence Adja Dieyna', 'Bienvenue à la résidence «ADJA DIEYNA» localisé dans le quartierrésidentiel…', 'Welcome to Résidence "ADJA DIEYNA", located in the residential neighbourhood…'),
  ('23366', 'Résidence Bilolo', 'Résidence Bilolo', 'Ces appartements sont nichés dans une zone sécurisée et paisible,…', 'These apartments are nestled in a safe and peaceful area,…'),
  ('23337', 'Résidence DN Fall', 'Résidence DN Fall', 'Résidence de 7 étages constitués de deux blocs. Bloc A…', 'A 7-storey residence made up of two blocks. Block A…'),
  ('23123', 'Résidence Nelly', 'Résidence Nelly', 'Nelly, une résidence élégante et sophistiquée, où le luxe et…', 'Nelly, an elegant and sophisticated residence where luxury and…'),
  ('23112', 'Résidence Méridien', 'Résidence Méridien', 'Résidence Méridien Almadies   Situé au plein coeur des Almadies, la…', 'Résidence Méridien Almadies. Located in the very heart of Almadies, the…'),
  ('23110', 'Résidence Yendou', 'Résidence Yendou', 'Résidence Yendou dans le quartier résidentiel de Point E Situé…', 'Résidence Yendou in the residential neighbourhood of Point E. Located…'),
  ('23088', 'Résidence Exquise', 'Résidence Exquise', 'Exquise est une résidence de standing située à Dakar, sur…', 'Exquise is a high-end residence located in Dakar, on…'),
  ('25602', 'Villa Angle R+1 – Cité Aliou Sow – Golf', 'R+1 Corner Villa – Cité Aliou Sow – Golf', 'Découvrez cette belle villa angle R+1 de 196 m², située…', 'Discover this beautiful 196 m² R+1 corner villa, located…'),
  ('25599', 'Terrain – Mamelles – Cité Makiou Faye', 'Plot – Mamelles – Cité Makiou Faye', ' Superficie : 241 m²Nature : Bail Prix : 185 millions FCFA…', 'Area: 241 m². Title: lease. Price: 185 million FCFA…'),
  ('25594', 'Terrain d’Angle face à la Mer à Yoff Diamalaye', 'Seafront Corner Plot in Yoff Diamalaye', 'Belle opportunité à saisir à Yoff Diamalaye, avec ce terrain…', 'A great opportunity in Yoff Diamalaye, with this plot…'),
  ('25591', 'Terrain d’Angle à la Cité Keur Gorgui', 'Corner Plot in Cité Keur Gorgui', 'Profitez d’une excellente opportunité d’investissement avec ce terrain d’angle, idéalement…', 'Take advantage of an excellent investment opportunity with this corner plot, ideally…'),
  ('25545', 'Terrain de 769 m² à Fenêtre Mermoz', '769 m² Plot in Fenêtre Mermoz', 'situé à Fenêtre Mermoz, ce magnifique terrain double façade bénéficie…', 'Located in Fenêtre Mermoz, this magnificent plot with a double frontage enjoys…'),
  ('25472', 'Terrain 150 m² à Keur Ndiaye Lô', '150 m² Plot in Keur Ndiaye Lô', 'Un terrain de 150m2 à vendre à Keur Ndiaye Lo…', 'A 150 m² plot for sale in Keur Ndiaye Lô…'),
  ('25246', '200 Parcelles à Diamniadio', '200 Plots in Diamniadio', 'Un lotissement de 200 parcelles idéalement situé à Diamniadio, à…', 'A subdivision of 200 plots ideally located in Diamniadio, …'),
  ('25212', 'Terrain de 150 m² aux Almadies 2', '150 m² Plot in Almadies 2', 'Des terrains de 150m2 à vendre aux Almadies 2, derrière…', '150 m² plots for sale in Almadies 2, behind…'),
  ('25205', 'Terrain de 217 m² aux Almadies', '217 m² Plot in Almadies', 'Situé aux Almadies, juste derrière la banque BOA, ce terrain…', 'Located in Almadies, just behind the BOA bank, this plot…'),
  ('25165', '600 Parcelles de 185 et 225 m² à Thiès', '600 Plots of 185 and 225 m² in Thiès', '600 parcelles de 225m² situées à Thiès (Montrolland), à proximité…', '600 plots of 225 m² located in Thiès (Montrolland), close to…'),
  ('25074', 'Terrain à l’Île de Carabane', 'Plot on Carabane Island', 'Terrain sur l’île de Carabane à Ziguinchor pour une superficie…', 'Plot on Carabane Island in Ziguinchor, with an area…'),
  ('25071', 'Villa aux Maristes : à Rénover ou Démolir', 'Villa in Maristes: to Renovate or Demolish', 'Maison R+1 à rénover ou démolir de 161 mètre carré…', '161 m² R+1 house to renovate or demolish…'),
  ('24998', 'Terrain de 40 Hectares à Bambilor', '40-Hectare Plot in Bambilor', 'Superbe opportunité d’acquérir plus de 40 hectares de terrain à…', 'A superb opportunity to acquire more than 40 hectares of land in…'),
  ('24994', 'Terrain de 250 m² aux Almadies', '250 m² Plot in Almadies', 'Un terrain de 250m2 à vendre aux Almadies. Nature du…', 'A 250 m² plot for sale in Almadies. Type of…'),
  ('24988', 'Terrain de 981 m²', '981 m² Plot', 'Terrain de 981m2 à vendre à Niaga Peulh Village, non…', '981 m² plot for sale in Niaga Peulh Village, not…')
) as v(ref, titre_fr, titre_en, extrait_fr, extrait_en)
where b.ref = v.ref;

-- Contrôle : nombre de biens traduits / total
select count(*) filter (where titre_en is not null)   as titres_traduits,
       count(*) filter (where extrait_en is not null) as descriptions_traduites,
       count(*)                                        as total_biens
from public.biens;
