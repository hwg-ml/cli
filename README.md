# HWG-ML

Install HWG ML on macOS or Linux with:

```sh
curl -LsSf https://github.com/hwg-ml/cli/releases/latest/download/hwg-ml-installer.sh | sh
```

On Windows, run:

```powershell
irm https://github.com/hwg-ml/cli/releases/latest/download/hwg-ml-installer.ps1 | iex
```

Homebrew users can run `brew install hwg-ml/tap/hwg-ml`.

Run `hwg-ml upgrade` to update, or press U when the menu offers an update.
Standalone installations use the updater from GitHub Releases. Homebrew
installations use Brew. Set `HWG_ML_NO_UPDATE_CHECK=1` to disable the daily check.

Install Git and uv for project setup and dependency operations. Developers can
install Bun 1.3.5 or newer and run `bun install --frozen-lockfile`, then
`bun link` from this checkout.

Use the arrow keys to navigate, Tab to switch columns, Enter to select and
Esc to cancel. Narrow terminals show one list.

## Workdirs and courses

The first time you open a new workdir, choose its course. Open **Settings**
or run `hwg-ml settings` to edit the course, token and submission server together.
Use Tab and Shift+Tab to move, ←/→ to change course, then select **Save changes**.
The course selection applies only to this workdir. Leave the token blank to keep
the saved one. Changing course clears unsaved credentials. Esc discards edits. The CLI stores the selection by
absolute path in `workdirs.json` under `$XDG_CONFIG_HOME/hwg-ml/`
(default `~/.config/hwg-ml/`).

Generated projects declare their initial course in `.hwg-ml.yaml`.
All subfolders use the nearest project root. A local course selection overrides
that initial choice without modifying files. It changes the course for materials
and submissions. The Python dependencies stay as defined in `pyproject.toml`.

## Projects and dependencies

Select **Create Project** or run `hwg-ml init` to open the setup wizard.

1. Choose a course. The current workdir’s course is preselected.
2. Name the project. Press Tab to change the parent folder if needed.
3. Use ↑/↓ and Space to toggle dependency installation and Git initialization.
   Both are on by default.
4. Review the destination and settings, then select **Create project**.

Enter continues. Esc goes back one step and keeps your edits. On the first
step, Esc returns to the main menu or exits if you ran `hwg-ml init` directly.
Shift+Tab also goes back.
The CLI waits for confirmation before fetching templates or creating files.

Providing a directory skips the wizard. Use `--sync` and `--git` to opt in
to these steps on the command line.

```sh
hwg-ml init my-project --course ml --sync
hwg-ml init chat --course atit
```

Initialization fetches [hwg-ml/project-template](https://github.com/hwg-ml/project-template)
from GitHub. It uses main unless you specify a branch or tag with `--ref`.
Only use trusted templates because Eta executes JavaScript. Existing directories
are never replaced. Run `uv sync` inside the project if you skipped `--sync`.

Select **Update Dependencies** or run `hwg-ml update` from the project.
The CLI runs `uv sync --upgrade-package hwg-ml-dependencies` at the project
root. This updates the environment and lockfile. Source files and notebooks
belong to the student. A pinned tag stays on that tag.

## Submission

**Settings** manages one token and server per course, shared by every
workdir using that course. Token entry is masked. The CLI stores credentials
in a plaintext file for each course with Unix mode 0600 in the same user
configuration directory. You can save a server without a token.
Changing the server keeps the existing token unless you enter a replacement.
The next submission sends the token to that server. The default server is `https://submissions.h4hn.de`.

Select **Submit Project** or run `hwg-ml submit` to choose a file or directory.
Press Enter to review the current working directory. Canceling returns you
to the main menu if you started there. The CLI uses the target
workdir's course. Review your files and course before confirming. The token
determines which group and project receive the submission.

Review shows the uncompressed size. The CLI creates a ZIP of the reviewed
files only after you select **Submit now**. Canceling skips compression.
Directory scans apply .gitignore rules unless you pass `--no-gitignore`.
Git metadata, symlinks, .env and .env.* are excluded from directory uploads.
Single files are sent as selected. For uploads over 50 MiB, the CLI sends
up to three parts in parallel and shows their combined progress.
`--yes` bypasses review and confirmation.

## Course materials

```sh
hwg-ml exercises
hwg-ml lectures --output slides --course atit
```

Existing files are kept. Both commands also accept a CMS course name or slug.

## Development

Run `bun run check` and `bun test`. Upload tests use a local HTTP server.
For a local preview use `hwg-ml init ../preview --course ml --local ../hwg-ml-project-template`.
Local previews depend on that checkout using a relative path.

## Releases

Run `bun run build` for a native executable in `dist/`.

Set the version in `dist.toml`, commit it and push a matching tag such as
`v0.2.0`. GitHub Actions builds the CLI for macOS, Linux and Windows on
ARM64 and x64, then publishes the installers and archives to GitHub Releases.
For Homebrew, give the repository secret `HOMEBREW_TAP_TOKEN` contents write
access to `hwg-ml/homebrew-tap`.

Edit `dist-workspace.toml` or `.github/setup-bun.yml` to change the release
process. Run `dist generate` with the pinned cargo-dist version and commit
the generated workflow. Run `dist plan` to preview a release.
