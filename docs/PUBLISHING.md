# Publishing these docs to GitHub Pages

This folder (`docs/`) is a single self-contained `index.html` — no build
step, no dependencies, nothing to compile. GitHub Pages can serve it
directly.

## One-time setup

1. Push this project to a GitHub repository (if it isn't already):
   ```bash
   git init
   git add .
   git commit -m "Add RxFlow docs"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

2. On GitHub, go to your repo's **Settings → Pages**.

3. Under **Build and deployment**, set:
   - **Source**: Deploy from a branch
   - **Branch**: `main`
   - **Folder**: `/docs`

4. Click **Save**. GitHub will give you a URL that looks like:
   ```
   https://<your-username>.github.io/<your-repo>/
   ```
   It usually takes a minute or two to go live the first time.

That's the whole setup — no GitHub Actions workflow needed, since this is
a static file with no build step.

## Updating the docs later

Just edit `docs/index.html` and push to `main` again:
```bash
git add docs/index.html
git commit -m "Update docs"
git push
```
GitHub Pages redeploys automatically within a minute or two of every push.

## If you'd rather use a `gh-pages` branch instead

Some people prefer keeping docs on a separate branch rather than a folder
on `main`. If you want that instead:

```bash
git checkout --orphan gh-pages
git rm -rf .
git checkout main -- docs
mv docs/index.html index.html
rm -rf docs backend frontend
git add index.html
git commit -m "gh-pages: initial docs"
git push origin gh-pages
```

Then in **Settings → Pages**, set **Branch** to `gh-pages` and **Folder**
to `/ (root)`. Either approach works fine — the `/docs`-on-`main` route
above is simpler to maintain since it doesn't require juggling a second
branch every time you update the docs.
