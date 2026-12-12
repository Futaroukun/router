# Optional provider bridges

Solana and FreePi are optional. Their setup is separate from `npm install`; a
running RouterMod server does not mean these providers are ready. Other providers
do not need either bridge. The custom server supervises local bridges unless a
`DISABLE_SOLANA_BRIDGE` or `DISABLE_FREEPI_BRIDGE` environment variable is nonempty.
For clarity, use `=1` to disable and **unset** the variable to enable (even `=0`
currently disables supervision). Provider registration and explicitly managed
external bridges are not removed by these switches.

Set variables in the environment of the process running `custom-server.js` (or
its service/container configuration); do not assume Next's `.env.local` loader
configures custom-server startup. `next dev` alone does not run these supervisors.

## Solana (`sol/`)

The custom server checks `/health` first and reuses an existing bridge. Otherwise,
it checks Python imports asynchronously and starts `scripts/solana2api.py` only
when prerequisites are present. If unavailable, it emits one concise setup
warning, does not retry missing imports, and does not claim the provider is ready.
After installing prerequisites, restart RouterMod.

Example isolated setup on Linux (network downloads and OS browser libraries are
required; these commands do not come with the Node installation):

```sh
python3 -m venv "$HOME/.solana2api-venv"
"$HOME/.solana2api-venv/bin/python" -m pip install fastapi uvicorn camoufox
"$HOME/.solana2api-venv/bin/python" -m camoufox fetch
"$HOME/.solana2api-venv/bin/python" -c 'import fastapi, uvicorn; from camoufox.async_api import AsyncCamoufox'
```

The default interpreter is `$HOME/.solana2api-venv/bin/python`, then
`/usr/bin/python3`. Override with `SOLANA2API_PYTHON=/absolute/path/to/python`.
Keep the virtual environment outside the repository (Turbopack scans the tree).
If `xvfb-run` is installed, the supervisor uses it for the browser; otherwise it
sets `SOLANA2API_HEADLESS=1`. A successful import check does **not** prove that
browser binaries, OS libraries, display, or solana.ai access work. Runtime stderr
remains visible for those failures.

Default bridge address: `http://127.0.0.1:18620/v1/chat/completions`.
For an externally managed bridge, set `SOLANA2API_BASE_URL` and
`DISABLE_SOLANA_BRIDGE=1`. To change a local port, set both `SOLANA2API_PORT` and
`SOLANA2API_BASE_URL` consistently. Verify `/health` on the selected host/port and
then make a real provider request before treating the integration as operational.

## FreePi

Install the optional bridge if npm's postinstall download was skipped or failed:

```sh
node scripts/install-freepi-bridge.mjs
```

Use the FreePi connection flow on the Providers page, or provide `FREEPI_TOKEN`
securely in the service environment. The supervisor also recognizes
`$HOME/.free-pi/agent/credentials.json`. Never commit tokens. A credentials file's
existence is only a startup prerequisite, not proof that its token is valid.

Without credentials the supervisor reports idle/sign-in status once, then polls
quietly every 10 seconds. Signing in later still starts the bridge without a
RouterMod restart. Missing-binary status is also reported once; installation can
be detected by a later poll. Healthy status is logged only on a state transition,
not every minute. An owned child warming up is not spawned again on each poll.

Default bridge address: `http://127.0.0.1:8787/v1/chat/completions`.
Override the binary with `FREEPI_BRIDGE_BIN=/absolute/path/to/freepi-bridge`.
When changing the local port, set both `FREEPI_BRIDGE_PORT` and
`FREEPI_BRIDGE_BASE_URL` consistently. For an external bridge, set
`FREEPI_BRIDGE_BASE_URL` and `DISABLE_FREEPI_BRIDGE=1`. The disable switch controls
the custom-server supervisor only, not the Providers page's explicit start action.
Verify the bridge's `/health` and an authenticated provider request; a spawned PID
alone is not a successful sign-in or usable provider.
