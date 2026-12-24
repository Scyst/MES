# Home / New Workstation Agent Setup Checklist

1. **Pull Repo (gets all MES Rules, Memory, Handoff, Archive, and Skills):**
   ```powershell
   git pull origin main
   ```
2. **Install Global Rules:**
   - Copy `.agents/templates/AGENTS.global.example.md` to `%USERPROFILE%\.gemini\config\AGENTS.md`.
3. **Install MCP Config (Never commit real credentials):**
   - Copy `.agents/templates/mcp_config.example.json` to `%USERPROFILE%\.gemini\config\mcp_config.json`.
   - Replace `<YOUR_...>` placeholders with real DB credentials and your local `<YOUR_MES_REPO_PATH>/mcp_server/index.mjs` path.
   - Ensure `MES/.env` is configured locally (from `.env.example`) for `mes-custom-mcp`.
   - Note: `mssql` MCP requires VPN access to the factory network when working from home.
4. **Configure Antigravity Plugins (in MES Project Settings):**
   - Keep ON: `context7` (and `gdrive` if needed).
   - Keep OFF for MES coding: `gemini-api`, `canva`, `chrome-devtools`, `modern-web-guidance`, `firebase`, `gsheets`, `gmail` (toggle ON only when needed, e.g., Canva for weekly/monthly reports).
