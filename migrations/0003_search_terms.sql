-- First collection showed "umbra" and "futarchy" alone match unrelated posts
UPDATE projects SET search_terms = '["umbraprivacy","umbra privacy","PRVT6TB7uss3FrUd2D9xs2zqDBsa3GbMJMwCQsgmeta"]' WHERE slug = 'umbra';
UPDATE projects SET search_terms = '["metadao","metaDAO","METAwkXcqyXKy1AtsSgJ8JiUHwGCafnZL38n3vYmeta"]' WHERE slug = 'metadao';
-- Items from those queries that no longer match are re-checked by the noise filter
UPDATE items SET processed = 0 WHERE source = 'x_search' AND slug IN ('umbra', 'metadao');
