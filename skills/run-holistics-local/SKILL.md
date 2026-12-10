---
name: run-holistics-local
description: Start, stop, restart or check the local Holistics app (~/holistics) with one command. Use when the user says "run Holistics locally", "start Holistics", "start the dev servers", "restart Rails/Sidekiq/Vite", "Holistics local is broken", or asks for the status or logs of local services. Do not set up the environment from scratch; this skill already handles gems, node packages, migrations and all 7 services.
---

# Run Holistics locally

One script does everything: `~/holistics/bin/local-dev`. It is a git-excluded symlink to `local-dev` in this skill folder. Use it. Do not start services by hand, and do not "set up" the environment again.

## Start

```sh
cd ~/holistics && bin/local-dev up
```

The script exits by itself (about 20 s; a few minutes after a long gap). Services keep running in the background. It does these steps, and each one is skipped when nothing changed:

1. Starts Homebrew `postgresql@15` (5432) and `redis` (6379) if they are not running.
2. Stops with a clear message if `ruby` or `node` inside `flox activate` does not come from flox.
3. `bundle install` (main app and `gems/source_control`) only when gems are missing, with an IPv4 fix.
4. `pnpm install --frozen-lockfile` only when `pnpm-lock.yaml` changed.
5. Installs `@holistics/leveldb@2.0.0` into `tmp/local-dev/leveldb` if it is missing.
6. `rails db:migrate` only when migrations are pending.
7. Starts the services and waits for their ports.

| Service | Port | Command |
|---|---|---|
| leveldb | 7005 | npm `@holistics/leveldb` server |
| rails | 3000 | `bundle exec ./u` |
| sidekiq | none | `bundle exec sidekiq` |
| vite | 3036 | `./ywp` |
| aml | 7004 | `packages/aml-server`: `pnpm start` |
| sc | 7800 | `gems/source_control`: puma |
| nutils | 3555 | `packages/node_utils`: `pnpm start` |

Then open http://localhost:3000. Log in with the seed admin from `db/seeds.rb` (do not repeat the password in chat). The first page load can take 30 s or more while Vite compiles; reload once if Studio stays on "Loading page...".

## Other commands

- `bin/local-dev status`: running or stopped, and whether each port listens.
- `bin/local-dev down`: stops all 7 services (whole process trees).
- `bin/local-dev logs <leveldb|rails|sidekiq|vite|aml|sc|nutils>`: follows a log. Logs are in `~/holistics/tmp/local-dev/<svc>.log`.
- Restart: `bin/local-dev down && bin/local-dev up`.

## Rules

- Run every Ruby or Node command inside flox: `cd ~/holistics && flox activate -- bash -c '<cmd>'`. Outside flox you get the wrong Ruby and Homebrew node 26, which `package.json` rejects (`>=22.12.0 <25`).
- Never add `ruby` to `~/holistics/mise.toml` and never run `mise use ruby` there. `~/.zshrc` activates mise, and a mise Ruby goes ahead of the flox Ruby even inside flox. That broke this setup once (Oct 2026). mise must keep only `node` and `pnpm`.
- Never install gems into a non-flox Ruby, and never run `brew install` for Ruby, Node or Postgres to "fix" a start.
- Do not use `flox services start` or `just run` for leveldb or Postgres/Redis: Postgres and Redis come from Homebrew, and the script owns the other services.
- Before you run `bin/local-dev up`, check `bin/local-dev status`. If a port is busy with a process the script did not start, the script skips that service and prints the `lsof` command. Ask the user before you kill a process you did not start.
- Never run `git clean -fdx` in `~/holistics`: it removes the `bin/local-dev` symlink and `tmp/local-dev`.

## If the start fails

- `ruby resolves to ... not flox`: there is a `ruby` entry in `~/holistics/mise.toml`. Remove that line (the committed file has only `node` and `pnpm`), then run `up` again.
- `bin/local-dev` is missing: `ln -s ~/home/skills/run-holistics-local/local-dev ~/holistics/bin/local-dev`, and make sure `/bin/local-dev` is in `~/holistics/.git/info/exclude`.
- `bundle install` hangs: the network has no IPv6. The script already forces IPv4 for Ruby; use the same patch (`tmp/local-dev/force_ipv4.rb` via `RUBYOPT=-r...`) for any manual bundle command.
- A service is not listening: read its log with `bin/local-dev logs <svc>` and fix the cause. Do not reinstall everything.
- Tests fail with pending migrations or `PG::DuplicateTable`: run `bundle exec rails db:test:prepare` inside flox. It rebuilds only the test database. Keep `db/schema.rb` unchanged (back it up and compare).

## Known harmless log lines

- Vite: Sass `@import` deprecation warnings and the AG Grid "License Key Not Found" banner.
- flox: "You are not logged in to FloxHub".
