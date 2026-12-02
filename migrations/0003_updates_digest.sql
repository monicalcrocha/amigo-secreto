-- Resumo diário: saber o que mudou na lista/ficha de cada pessoa
ALTER TABLE wishes ADD COLUMN updated_at TEXT;
ALTER TABLE people ADD COLUMN profile_updated_at TEXT;
ALTER TABLE assignments ADD COLUMN notified_at TEXT;
