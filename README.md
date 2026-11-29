# ChinChar - Chinese Character Flashcard App

A web application for learning Chinese characters through flashcards. The app shows random Chinese characters and tracks your learning progress.

## Features

- Display random Chinese characters as flashcards
- Show character details (pinyin and meaning) when flipped
- Track learning progress with "Know", "Unsure", and "Don't Know" options
- Spaced repetition system - characters you know well appear less frequently

## Setup

1. Clone the repository
2. Install dependencies:
   ```
   pip install -r requirements.txt
   ```
3. Run the application:
   ```
   python app.py
   ```

## Deployment

This application is designed to be deployed on Railway. To deploy:

1. Create a Railway account
2. Create a new project
3. Connect your GitHub repository
4. Railway will automatically detect the requirements.txt and deploy the app

## Tech Stack

- Python/Flask for backend
- SQLite for local development, PostgreSQL for production
- HTML/CSS/JavaScript for frontend

## Character ranking

`characters.txt` uses Jun Da's **Modern Chinese (MO)** character-frequency list:
https://lingua.mtsu.edu/Chinese-computing/statistics/char/list.php?Which=MO
The publisher dates the data to 2004-03-30 (193,504,018 character occurrences).
This is modern written Chinese frequency, not a conversational or HSK syllabus.
Ranking imported on 2026-11-29, replacing the previous literary-heavy order.

The existing 11,115 source characters, pronunciations, and definitions are retained.
9,007 match the MO list and use its rank, raw frequency, and cumulative percentage.
The other 2,108 follow rank 9,933 in their previous relative order, with frequency
zero (not observed in this corpus) and cumulative percentage 100. Gaps in ranks
are intentional: MO characters absent from the original file were not added.
The footer's corpus size refers to the full MO corpus, not just retained entries.

An existing database does not automatically reload the text file. For SQLite:

```sh
node scripts/apply-character-ranking.mjs instance/chinchar.db
node scripts/apply-character-ranking.mjs instance/chinchar.db --apply
```

The first command previews; the second creates a SQLite backup under
`instance/backups/`, updates only `character.rank` and `character.frequency`, and
verifies the result. Character IDs, definitions, learning progress, and personal
rank penalties are retained. For Railway PostgreSQL, `railway.json` runs
`scripts/migrate_character_ranking.py` before deployment. That one-time migration
requires `DATABASE_URL`, preserves the previous ranks in
`character_ranking_backup_mo_v1`, and records completion in
`character_ranking_migrations`. The backup, updates, verification, and completion
marker commit in one transaction; later deployments skip the completed migration.
