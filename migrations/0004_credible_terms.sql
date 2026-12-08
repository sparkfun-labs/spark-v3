-- "credible" alone matches ordinary English ("feeling credible in that space")
UPDATE projects SET search_terms = '["credible finance","crediblefin","credible.finance","CREDBHvVqREBCAxMihzr8D1nepHMr2gmQoZWpmgGmeta"]' WHERE slug = 'credible';
UPDATE items SET processed = 0 WHERE source IN ('x_search', 'x_project', 'x_team');
