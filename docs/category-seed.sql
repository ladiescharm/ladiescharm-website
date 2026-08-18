-- 1. INSERT MAIN CATEGORIES (Parent Level)
INSERT INTO public.categories (id, name, slug, description, parent_id) VALUES
(100, 'Beads', 'beads', 'All kinds of crafting and jewelry-making beads', NULL),
(200, 'Shells', 'shells', 'Natural and synthetic shells for decoration and crafts', NULL),
(300, 'Jewelry Making & Findings', 'jewelry-making-findings', 'Essential tools, locks, chains, and connectors for making jewelry', NULL),
(400, 'Jewelry', 'jewelry', 'Ready-to-wear jewelry including earrings, necklaces, and bangles', NULL),
(500, 'Hair Accessories', 'hair-accessories', 'Hair pins, catchers, and other accessories for hair styling', NULL),
(600, 'Accessories', 'accessories', 'Fashion and crafting accessories including laces, tools, and belts', NULL),
(700, 'Real Stone', 'real-stone', 'Authentic stone beads, pendants, and raw cuts', NULL),
(800, 'Handmade', 'handmade', 'Hand crafted jewelry and accessories', NULL),
(900, 'Mix pack assortments', 'mix-pack-assortments', 'Mix pack assortments', NULL);

-- 2. INSERT BEAD SUBCATEGORIES (Level 2)
INSERT INTO public.categories (id, name, slug, description, parent_id) VALUES
(101, 'Marble Beads', 'marble-beads', 'Smooth, polished beads featuring marble-like patterns', 100),
(102, 'Acrylic Beads', 'acrylic-beads', 'Lightweight and durable acrylic crafting beads', 100),
(103, 'Plastic Beads', 'plastic-beads', 'Versatile plastic beads including faux pearls and fun shapes', 100),
(104, 'Glass Beads', 'glass-beads', 'Elegant glass beads in crackle, transparent, and seed varieties', 100),
(105, 'Golden & Silver Beads', 'golden-silver-beads', 'Metallic finish golden and silver tone beads', 100),
(106, 'Shell Beads', 'shell-beads', 'Beads crafted from various types of natural and synthetic shells', 100);

-- 4. INSERT JEWELRY MAKING & FINDINGS SUBCATEGORIES (Level 2)
INSERT INTO public.categories (id, name, slug, description, parent_id) VALUES
(301, 'Pins', 'jewelry-making-pins', 'Head pins, eye pins, ball pins', 300),
(302, 'Jumpers', 'jewelry-making-jumpers', 'Jump rings', 300),
(303, 'Locks & Clasps', 'jewelry-making-locks-clasps', 'Lobster locks, bag locks, toggle clasps, and stoppers', 300),
(304, 'Chains', 'jewelry-making-chains', 'Metal chains, Delicate Chains', 300),
(305, 'Wires', 'jewelry-making-wires', 'Elastic wires, Fish wires', 300),
(306, 'Charms & Pendants', 'jewelry-making-charms-pendants', 'Decorative charms including butterflies, magnets, and fancy shapes', 300),
(307, 'Mala Connectors', 'jewelry-making-mala-connectors', 'Mala connectors for malas', 300),
(308, 'Dori', 'jewelry-making-dori', 'Dori for malas', 300),
(309, 'Spacer beads', 'jewelry-making-spacer-beads', 'Spacer beads, rhinestone connectors', 300),
(310, 'Tools', 'jewelry-making-tools', 'Jewelry making tools including pliers and loopers', 300);

-- 5. INSERT JEWELRY SUBCATEGORIES (Level 2)
INSERT INTO public.categories (id, name, slug, description, parent_id) VALUES
(401, 'Earrings', 'jewelry-earrings', 'Jhumkis, tops, fancy layers, and traditional earrings', 400),
(402, 'Bangles', 'jewelry-bangles', 'Charm bangles, traditional karas', 400),
(403, 'Bracelets', 'jewelry-bracelets', 'Charm bangles, and crystal bracelets', 400),
(404, 'Necklaces', 'jewelry-necklaces', 'Fancy necklace sets', 400),
(405, 'Malas', 'jewelry-malas', 'Traditional malas', 400),
(406, 'Matha Pattis', 'jewelry-matha-pattis', 'Matha pattis', 400),
(407, 'Pins', 'jewelry-pins', 'Decorative pins', 400),
(408, 'Brooches', 'jewelry-brooches', 'Decorative brooches', 400);

-- 6. INSERT HAIR ACCESSORIES SUBCATEGORIES (Level 2)
INSERT INTO public.categories (id, name, slug, description, parent_id) VALUES
(501, 'Hair Pins', 'hair-pins', 'Decorative butterfly, star, and fancy small hair pins', 500),
(502, 'Hair Catchers', 'hair-catchers', 'Tiny catchers, baby flower catchers, and large clips', 500);

-- 8. INSERT REAL STONE SUBCATEGORIES (Level 2)
INSERT INTO public.categories (id, name, slug, description, parent_id) VALUES
(701, 'Stone Beads & Pearls', 'stone-beads-pearls', 'Round stone pearls and quartz beads in multiple sizes', 700),
(702, 'Stone Pendants', 'stone-pendants', 'Drop, moon, and irregular large stone pendants', 700),
(703, 'Stone Jewelry Sets', 'stone-jewelry-sets', 'Ready-to-wear stone necklaces, jhumkas, and matching sets', 700);

-- 9. INSERT HANDMADE SUBCATEGORIES (Level 2)
INSERT INTO public.categories (id, name, slug, description, parent_id) VALUES
(801, 'Malas', 'handmade-malas', 'Handcrafted malas', 800),
(802, 'Necklaces', 'handmade-necklaces', 'Handcrafted necklaces', 800),
(803, 'Phone Charms', 'handmade-phone-charms', 'Handcrafted phone charms', 800),
(804, 'Bracelets', 'handmade-bracelets', 'Handcrafted bracelets', 800),
(805, 'Earrings', 'handmade-earrings', 'Handcrafted earrings', 800),
(806, 'Side Chains', 'handmade-side-chains', 'Handcrafted side chains', 800),
(807, 'Keychains', 'handmade-keychains', 'Handcrafted keychains', 800),
(808, 'Belts', 'handmade-belts', 'Handcrafted belts', 800);
