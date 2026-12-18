BEGIN;
CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, config TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS samples(source TEXT,line INTEGER,zone TEXT,ts TEXT,
 metric TEXT,raw TEXT,value REAL,unit TEXT,quality TEXT,PRIMARY KEY(zone,metric,ts));
CREATE TABLE IF NOT EXISTS commands(id TEXT PRIMARY KEY,event TEXT,zone TEXT,
 action TEXT,sent_at TEXT,ack_at TEXT,status TEXT);
CREATE TABLE IF NOT EXISTS water(event TEXT PRIMARY KEY,zone TEXT,
 start TEXT,end TEXT,volume_l REAL);
-- Only the local demo snapshot is replaced.
DELETE FROM samples;
DELETE FROM commands;
DELETE FROM water;
DELETE FROM runs;
