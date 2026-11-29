"""One-time, transactional ranking migration for Railway PostgreSQL or local SQLite."""
import os
from pathlib import Path

from sqlalchemy import create_engine, inspect, text

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'modern_chinese_mo_2026_11_29'
BACKUP = 'character_ranking_backup_mo_v1'


def migrate(database_url):
    if database_url.startswith('postgres://'):
        database_url = database_url.replace('postgres://', 'postgresql://', 1)
    entries = {}
    for line in (ROOT / 'characters.txt').read_text(encoding='utf-8').splitlines():
        parts = line.split('\t')
        if parts[0].isdigit():
            rank, hanzi, frequency = int(parts[0]), parts[1], int(parts[2])
            if hanzi in entries or rank < 1 or frequency < 0:
                raise ValueError('Invalid ranking data')
            entries[hanzi] = {'hanzi': hanzi, 'rank': rank, 'frequency': frequency}
    if len(entries) != 11115 or len({r['rank'] for r in entries.values()}) != len(entries):
        raise ValueError('Unexpected ranking data')
    engine = create_engine(database_url)
    try:
        with engine.begin() as connection:
            if engine.dialect.name == 'postgresql':
                connection.execute(text('SELECT pg_advisory_xact_lock(20261129, 1)'))
            if not inspect(connection).has_table('character'):
                print('No character table yet; first app request will import the modern ranking.')
                return
            connection.execute(text('CREATE TABLE IF NOT EXISTS character_ranking_migrations '
                                    '(version VARCHAR(100) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'))
            if connection.execute(text('SELECT version FROM character_ranking_migrations WHERE version=:v'),
                                  {'v': VERSION}).first():
                print('Modern character ranking already applied.')
                return
            before = connection.execute(text('SELECT id, hanzi, rank, frequency FROM character ORDER BY id')).mappings().all()
            if not before:
                print('No character rows yet; first app request will import the modern ranking.')
                return
            missing = {r['hanzi'] for r in before} - entries.keys()
            if missing:
                raise ValueError(f'{len(missing)} database characters are missing from the ranking file; no changes applied')
            # The snapshot and updates commit together. Existing progress and IDs are untouched.
            connection.execute(text(f'CREATE TABLE {BACKUP} AS SELECT id, hanzi, rank, frequency FROM character'))
            updates = [dict(entries[r['hanzi']], character_id=r['id']) for r in before]
            connection.execute(text('UPDATE character SET rank=:rank, frequency=:frequency WHERE id=:character_id'), updates)
            after = connection.execute(text('SELECT id, hanzi, rank, frequency FROM character ORDER BY id')).mappings().all()
            expected = [dict(r, rank=entries[r['hanzi']]['rank'], frequency=entries[r['hanzi']]['frequency']) for r in before]
            if [dict(r) for r in after] != expected:
                raise RuntimeError('Ranking verification failed; transaction rolled back')
            connection.execute(text('INSERT INTO character_ranking_migrations(version) VALUES (:v)'), {'v': VERSION})
            print(f'Modern ranking applied and verified for {len(before)} characters; previous ranks saved in {BACKUP}.')
    finally:
        engine.dispose()


if __name__ == '__main__':
    url = os.environ.get('DATABASE_URL')
    if not url:
        raise SystemExit('DATABASE_URL is required; refusing to migrate an unspecified database.')
    migrate(url)
