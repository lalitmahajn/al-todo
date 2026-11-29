# A & L — Our Shared To-Do

A warm, static, 100% GitHub-hosted to-do list built for two (**A & L**).

- **Frontend:** Static HTML/CSS/JS hosted free on **GitHub Pages**.
- **Storage:** Plain, human-readable `todos.json` stored in a **private GitHub repository** (you can also view or edit `todos.json` directly on GitHub!).
- **Single Shared Passphrase:** Your GitHub token is encrypted locally using Web Crypto (`PBKDF2` + `AES-GCM`). On any phone or laptop, you only enter your shared passphrase and pick **A** or **L**.

---

## Features

- **Couple Identity (`A & L`):** Assign tasks to **A**, **L**, or **A & L (Together)** with color-coded cards and a live couple progress bar.
- **Flat List + Tags:** Filter by person, due/overdue status, tags, or search; sort by Smart Sort, Due Date, Priority, or Newest.
- **Full Task Details:** Due dates with overdue/today highlights, priority levels (`High`, `Normal`, `Low`), recurring tasks (`Daily`, `Weekly`, `Monthly`), notes & auto-detected links, and subtasks.
- **Completed Together:** Collapsible completed section at the bottom with one-click clear.
- **System / Light / Dark Theme:** Follows your device theme automatically, with an override in **Preferences (⚙)**.
- **Installable PWA:** Add to your phone's Home Screen for an app-like experience.

---

## One-Time Setup (5 Minutes)

### 1. Create a private repository for your data
1. On GitHub, create a **Private** repository (for example, `al-todo-data`).
2. Initialize it with a README or an empty `todos.json` file (optional — the app creates `todos.json` automatically on your first task).

### 2. Create a Fine-Grained Personal Access Token
1. Go to **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Click **Generate new token**:
   - **Repository access:** *Only select repositories* → pick your private data repo (`al-todo-data`).
   - **Permissions → Repository permissions → Contents:** **Read and write**.
3. Copy the generated token.

### 3. Generate your encrypted `config.js`
1. Open `setup.html` in your browser (locally or once deployed to GitHub Pages).
2. Enter your GitHub username, private repo name, token, and a **strong shared passphrase** (e.g., 3–4 words like `sunlit-amalfi-coffee-2026`).
3. Click **Verify Connection & Generate config.js**, then **Download `config.js`**.
4. Replace the `config.js` file in this repository with your downloaded one.

### 4. Host on GitHub Pages
1. Push this folder (`index.html`, `styles.css`, `app.js`, `crypto.js`, `github-sync.js`, `config.js`, `manifest.webmanifest`) to a GitHub repository.
2. Go to **Settings → Pages → Source: Deploy from a branch** (`main`, `/ (root)`).
3. Open your `https://<username>.github.io/<repo>/` URL on any phone or laptop, enter your shared passphrase, and you're in!
