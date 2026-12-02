-- Exemplo com pessoas fictícias. Copia para scripts/seed.sql e põe as tuas.
-- Os emails também se podem pôr depois, na página Admin.
INSERT INTO people (id, name, email, lang) VALUES
 (1,'Ana','admin@example.com','pt'),
 (2,'Bruno',NULL,'pt'),
 (3,'Carla',NULL,'pt'),
 (4,'Diogo',NULL,'pt'),
 (5,'Eva',NULL,'pt'),
 (6,'Filipa',NULL,'pt'),
 (7,'Gil',NULL,'en');

-- Pessoas do mesmo grupo não se tiram entre si (nos dois sentidos)
INSERT INTO exclusion_groups (id, label) VALUES
 (1,'Ana e Bruno'),
 (2,'Carla, Diogo e Eva');

INSERT INTO exclusion_members (group_id, person_id) VALUES
 (1,1),(1,2),
 (2,3),(2,4),(2,5);

-- Revelação final às 23:59 de Lisboa (UTC no inverno)
INSERT INTO editions (year, event_date, budget, reveal_at) VALUES
 (2026,'2026-12-24',30,'2026-12-24T23:59:00Z');
