# Rota

Start with the [implementation plan](BUILD.md) for product phases, team ownership, architecture, interaction contracts, acceptance tests and release gates.

The React/Vite application has been archived at [`legacy/vite-app`](legacy/vite-app/README.md) for reference. Its Vite, Netlify, and Node project files are no longer at the repository root, and the repository no longer builds or deploys that app from the root.

The replacement product requirements and target architecture are in [PRD.md](PRD.md) and [TRD.md](TRD.md). The [architecture probe](docs/architecture/probe.md) exercises a small private write and read before building the product. It includes a [Worker](apps/worker/), [Flutter source](apps/client/), [mobile API contract](packages/api-contract/probe.yaml) and [operator access check](apps/worker/public/admin/).

## Instant local development (macOS, Linux, and Windows)

From the repository root (no root `npm install` required; Node 26.13.1 from [`.node-version`](.node-version)):

```sh
npm run dev:doctor    # Verify Node, env files, Worker deps, env guard, and Flutter SDK
npm run dev           # Bootstrap local product D1 + start Worker (:8787) + launch Flutter product app
npm run dev:worker    # Run only the local product Worker with D1 migrations applied
npm run dev:client    # Run only the Flutter product app against http://localhost:8787
npm run dev:prototype # Launch the Flutter navigation prototype (no Clerk/Worker setup needed)
npm test              # Run Worker tests, product dry-run, and Flutter tests (when Flutter is installed)
```

For Android emulators targeting the local Worker, pass `-- --android-emulator` (rewrites `localhost` to `10.0.2.2`):

```sh
npm run dev:client -- --android-emulator
```

For credential-free Worker checks directly inside `apps/worker/`, run `npm ci` followed by `npm test`. Run `npm run test:runtime` separately on a host that permits Cloudflare's `workerd` binary.

On the configured Windows machine, run `wsl.exe -d Ubuntu -u rota --exec bash scripts/validate-wsl.sh` from the project root to run the Worker and Android checks in Linux. See the [WSL setup and individual commands](docs/architecture/probe.md#windows-and-ubuntu).

The legacy Supabase backend files remain in [`supabase/`](supabase/) for reference; they are not the target backend. The legacy Vite app can be run from its archived directory with `npm install` and `npm run dev`.
