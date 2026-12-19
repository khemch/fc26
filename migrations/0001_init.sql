-- One row per stored thing: clubs/<club>, draft/pNN, matches/mdNN-sK, transfers/wNN-<player>-K.
CREATE TABLE docs (path TEXT PRIMARY KEY, data TEXT NOT NULL);
-- rev goes up by one with every save. A save names the rev it was based on; NOT NULL is what refuses an outdated one.
CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
INSERT INTO meta (k, v) VALUES ('rev', 1);
-- Who changed what, with the value before and after.
CREATE TABLE log (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, rev INTEGER NOT NULL, path TEXT NOT NULL, before TEXT, after TEXT);
-- Wrong passcodes of the last hour.
CREATE TABLE tries (at INTEGER NOT NULL, ip TEXT NOT NULL);
