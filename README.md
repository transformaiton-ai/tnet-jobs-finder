# TNet Jobs Finder

**Tell ALO what you’re looking for. Let him find the openings and keep track of what happens next.**

A free, local-first job-search workspace from [Transformaiton.net](https://www.transformaiton.net/tools). Scan employer boards, save roles by asking ALO, and keep every application’s documents, notes and next follow-up together.

![TNet Jobs Finder with ALO and a sample QA shortlist](docs/radar.png)

## Install

Paste this single line into **Claude Code** or **ChatGPT with Codex** on the computer where you want the app. Your assistant needs local terminal access.

```text
Setup github.com/transformaiton-ai/tnet-jobs-finder
```

Your assistant follows [AGENTS.md](AGENTS.md), installs the app, creates a **TNet Jobs Finder** desktop shortcut and opens it. Future versions arrive through **UPDATE TO LATEST** in the footer.

<details><summary>Manual installation commands</summary>

**Windows PowerShell**

```powershell
irm https://raw.githubusercontent.com/transformaiton-ai/tnet-jobs-finder/main/setup.ps1 | iex
```

**macOS or Linux terminal**

```sh
curl -fsSL https://raw.githubusercontent.com/transformaiton-ai/tnet-jobs-finder/main/setup.sh | bash
```

The app requires Node.js 22.13 or newer. Windows setup can install Node LTS through Windows Package Manager. On macOS and Linux, install a supported Node.js version first.

</details>

## How it works

![ALO finds remote roles, saves a result and checks its fit](docs/demo.gif)

### Your first five minutes

1. Click **Try sample board** to explore with fictional roles and a sample QA profile. On a narrow screen use **Connect AI → Explore the sample workspace**. Return to your live workspace when you are ready.
2. In **Career profile**, import a text-based PDF, DOCX, Markdown or plain text résumé. Review the extracted facts and enter your skills and location.
3. Choose your employers in **Job sources**. Under **Job radar**, enter a keyword and location, then click **Scan jobs**. Leave a field blank to broaden your search. A scan checks selected public boards, displays partial failures and keeps previous results when all sources fail. Paste a direct Greenhouse, Ashby or Lever posting link into ALO to save it. Manual capture also accepts postings from other boards.
4. Ask ALO “find remote QA jobs”, then “save the first result”. Open a saved role, add a date or note, and change its stage. ALO also understands “move [full title] to Interview”. Dictate with the microphone in supporting browsers, or use Windows dictation in the chat box.
5. Under **Connect AI**, choose ChatGPT to use the signed-in official Codex CLI. Install it from the linked instructions and sign in with ChatGPT. Click an application’s **Interview prep**, **Fit report**, **Tailored résumé**, **Cover letter**, **Application email**, **ATS review**, **Follow-up** or **Offer discussion**. ALO can also respond to free-form requests. Review drafts under Documents, download Markdown, or print to PDF.
6. **Open Claude** launches the customer's official Claude Code session with ALO’s instructions. The bridge lets it search and update this app and save documents. Return to the app to see changes. Use the official client for Claude sign-in. In-app ChatGPT requests include the profile, selected posting, role list and recent chat in the prompt. The local guide works without AI sign-in.

## Screenshots

![Application pipeline with a follow-up](docs/pipeline.png)

![Keyword report for a saved role](docs/report.png)

## Full Career-Ops

Open **Connect AI → Full Career-Ops workspace → Install Career-Ops**. Setup uses Git, a recent Node.js LTS and npm to download a pinned upstream revision and its dependencies. It creates a dedicated checkout for the current workspace. Open Codex or Claude there for upstream portal scans, batch evaluation, company research, application assistance, interview practice, and offer analysis. Complete the upstream profile setup with ALO. Chromium is an additional download for browser-based workflows. The upstream tracker and TNet pipeline have separate formats. Ask ALO to use the supplied bridge for entries you want on the TNet board. Upstream reports and exported files appear automatically in Documents.

## Update from GitHub

Click **UPDATE TO LATEST** beside Help in the footer. The current version appears next to the button. Jobs Finder checks the release on `main`, downloads the new program files from one commit, and verifies each file before opening the updated app. A current installation shows its version. A failed download leaves the running version available. The desktop shortcut follows the activated version on the next launch.

## Local files

The live and sample workspaces are separate records in `~/.transformaiton/data/tnet-jobs-finder/workspace.sqlite`. The optional full engines and client handoff files live beside that database under live/ or sample/. Back up the whole data folder with the app closed. Reinstalling the program preserves these files. The graphical app serves only on this computer's loopback interface.

Transformaiton.net · https://www.transformaiton.net/tools
