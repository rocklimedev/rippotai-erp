# INOS Documentation

Docusaurus reads the existing repository `../documentation/` tree directly. The app owns the theme, navigation settings, compatibility layer, resources page and deployment examples.

## Local development

Use Node.js 22 or newer. Run from the repository root.

```sh
cd documentation-site
npm ci
npm start
```

Open `http://localhost:3000`. To check the production build and its full search index locally, use the production preview.

```sh
npm run build
npm run serve
```

```sh
npx playwright install chromium
npm run test:browser
```

The build validates the generated routes, canonical URLs, metadata, assets and index coverage. See [Compatibility](COMPATIBILITY.md) for link migration details and file handling.

## Production release

1. Review the repository material for the intended audience before publishing. The generated pages, PDFs and local search index are served together. Configure access control at the docs host if the site is intended for staff.
2. Provision a docs-only Unix account and give it write access to `/srv/inos-docs`. Nginx needs read access to the released files. The release script uses Linux `flock`, GNU `mv`, `tar` and `sha256sum`.
3. After DNS approval, point `docs-inos.rippotaiarchitecture.com` at the VPS. Install [the example server block](deploy/inos-docs.nginx.conf) as its own virtual host and run `sudo nginx -t` before reloading Nginx. The server block serves Docusaurus directory indexes and HTTP 404 responses for missing URLs.
4. Set up HTTPS with the Certbot Nginx plugin once DNS and HTTP validation are ready. Follow the instructions for the VPS operating system. [Certbot for Nginx](https://certbot.eff.org/instructions?ws=nginx&os=snap)

   ```sh
   sudo certbot --nginx -d docs-inos.rippotaiarchitecture.com
   sudo certbot renew --dry-run
   ```

5. Configure the `inos-docs-production` GitHub environment with required reviewers and branch restrictions. Set environment secrets `INOS_DOCS_SSH_HOST`, `INOS_DOCS_SSH_USER`, `INOS_DOCS_SSH_KEY` and `INOS_DOCS_SSH_KNOWN_HOSTS`. Pin the host key using a trusted server fingerprint.
6. Run [INOS documentation](../.github/workflows/inos-documentation.yml) on `main` with `deploy` selected. Pushes and pull requests build and test the site. The manual job transfers a checksummed bundle and atomically switches `/srv/inos-docs/current` to the new release. Check the HTTPS homepage, one nested guide, a PDF URL and search after approval.

The existing ERP backend workflow matches changes across `.github/workflows/**`. Coordinate the initial workflow merge with the ERP release owner if its normal `main` push deploy should be deferred.

## Rollback

From this checkout, send the same release script to the docs account. The default target is the prior active release. An optional release ID selects another retained folder under `/srv/inos-docs/releases`.

```sh
ssh DOCS_USER@DOCS_HOST bash -s -- rollback < deploy/release.sh
ssh DOCS_USER@DOCS_HOST bash -s -- rollback RELEASE_ID < deploy/release.sh
```

The release script checks the target and replaces the active symlink atomically. Verify the HTTPS site after switching. Keep active and prior release folders available when removing older releases.
