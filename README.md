1. Upload this folder to a new GitHub repo.
2. Download the verification file from Monetag and put it inside the public/ folder (site root). Commit.
3. Cloudflare > Workers & Pages > Create > Import a repository > Deploy.
4. In Monetag add your new site URL, click Verify.
5. After approval, paste Monetag's tag into SITE_HEAD in wrangler.toml (keep the single quotes), commit.
