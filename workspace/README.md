# Portable learning workspace

The app and the learner’s folder have different lifetimes. Update the app in place. Copy the folder to take your lessons, notes and evidence to another installation.

## One app, three views

Use Node 24 or newer. From the repository root, install the YAML reader and start the local server. Substitute the path to your Symposium content folder or leave off the entire `--symposium` option.

```sh
npm ci --prefix workspace
node workspace/app.mjs --symposium /path/to/symposium/content
```

Open [Learn](http://127.0.0.1:4317/). The server runs until you stop it with Ctrl+C. It creates or reopens `~/Learn Workspace`. Choose a different new, empty or existing workspace with `--folder "/path/to/my learning"`. Use `--port 4320` to change the loopback port. Keep this experimental server on a trusted personal machine. Other local processes running on the host may be able to access it.

- **Lessons** starts from a goal. Entering the same goal resumes the last matching lesson. Write locally or select an agent button. Probe asks for a prediction. Suggest plan proposes prerequisites for your approval. Teach explains a step. Quiz me checks your answer with the existing harness grader. Select any step in the side plan.
- **Explore** searches by title, field and author. Follow a work, a link or a backlink. Learn from this page saves the first 5,000 characters and the references. An existing linked lesson can be resumed. From a lesson, open Find a reading and add a page. Check the matching box only if that page and the current step mean the same thing. This shares evidence for that concept across lessons.
- **Atlas** shows one goal at a time. Arrows trace prerequisites. Reading, teaching and a learner's own answer remain distinct. Select a node to resume. A wiki backlink creates no prerequisite by itself.

[Memory](memory.mjs) uses saved answers to recommend the next action. A new concept starts with an optional probe. A free response carries forward as an ungraded explanation. After two weeks, a quick check may help. Mistakes prompt a teaching step. A fading, uncertain or assisted success can prompt one fresh question. These are adjustable heuristics. You can always pick another action. Different names for related concepts are never matched by guesswork.

### Independent connections

- **Without an agent**, use `--agent none`. Reading, taking notes, resuming and grading existing quizzes work locally.
- **Without Symposium**, leave the option and `SYMPOSIUM_VAULT` unset. Lessons still work. The [reader](adapters/symposium.mjs) loads the sections at startup, skips unresolved source records and ignores private folders. Restart to pick up wiki changes. It never modifies the wiki. Source attribution is checked structurally. Review the original work for accuracy.
- **Claude** is the default. A signed-in Claude Code CLI on PATH is required for agent buttons. Check `claude auth status` and use `claude auth login` as needed. Each request uses a fresh print-mode process with built-in tools disabled. The app reconstructs context from disk. It does not capture separate Claude Code or Obsidian sessions.
- **Another agent** can be a trusted local executable selected at startup with `--agent /absolute/path/to/adapter`. Restart with the same folder to switch teachers. The executable reads one JSON request from stdin and prints one JSON action to stdout. It runs with your user permissions. Configure credentials outside the workspace.

The [agent adapter](adapters/agent.mjs) supplies `{version: 1, instructions, lesson}`. The lesson includes the requested kind, selected node, goal, plan, last two readings, up to 16 recent non-reading events and up to three prior probe responses and three quiz attempts for this concept. This may include your own words and other lessons linked to the same concept. Saving a note alone makes no agent call. A later agent action can include that note. Providers may charge for requests.

Return only the requested kind. Examples of the four possible replies follow.

```jsonl
{"kind":"probe","text":"How would you divide one whole into two equal shares?"}
{"kind":"proposal","plan":"graph TD\nunit[Unit] --> goal[Fractions]"}
{"kind":"taught","text":"The denominator counts how many equal parts make one whole."}
{"kind":"quiz","question":"Which value represents one half?","options":[{"label":"0.5","value":"a"},{"label":"2","value":"b"}],"correctAnswer":"a","explanation":"Two copies of 0.5 make one whole.","uses":[]}
```

The plan must retain all current node IDs. A quiz may identify direct prerequisites it tests with `uses`. The host checks the action and current lesson head, keeps the answer key out of the pending view and records learner decisions separately. See [adapter tests](test/app.test.mjs) for executable examples.

## Run a lesson from the command line

Use Node 24 or newer for the built-in TypeScript support. No dependency installation or API key is needed. Run from the repository root. The example requires a new or empty directory.

```sh
node workspace/example.mjs "$HOME/Study example"
node workspace/cli.mjs list "$HOME/Study example"
node workspace/cli.mjs atlas "$HOME/Study example"
```

The example pauses at a real pending quiz. Copy the folder if you like. On the other installation, run `list` against the new path. Use the printed lesson and head IDs below. In this example the latest event is the quiz, so its ID equals the head. If you have added a note in the meantime, use the current head for the append and the pending question ID from resume in the JSON.

```sh
folder="$HOME/Study example"
lesson="replace-with-lesson-id"
head="replace-with-head-id"
node workspace/cli.mjs resume "$folder" "$lesson"
printf '{"kind":"answer","questionId":"%s","picked":[2],"confidence":80}' "$head" |
  node workspace/cli.mjs append "$folder" "$lesson" "$head"
node workspace/cli.mjs atlas "$folder"
```

## Interfaces

The CLI is a thin adapter over [store.mjs](store.mjs). A desktop process or agent adapter can use the same functions. The job of a provider is to propose lesson actions. The learner submits their own answers. The local web host enforces that separation. This CLI is for one trusted local user.

| Command after `node workspace/cli.mjs` | Result |
| --- | --- |
| `init FOLDER` | Create a workspace in a new or empty folder |
| `start FOLDER` | Read a goal, plan and optional concept keys from JSON on stdin |
| `list FOLDER` | Return resume points, outstanding questions and any divergent histories |
| `resume FOLDER LESSON [HEAD]` | Rebuild the lesson and return the pending question without revealing the answer |
| `append FOLDER LESSON HEAD` | Validate one action from JSON on stdin and return the updated lesson |
| `atlas FOLDER` | Build the prerequisite paths, activity references, coverage and estimated recall |

See [example.mjs](example.mjs) for a complete lesson. The plan uses the existing Mermaid subset. `read` records a work and author, `taught` records an explanation, `note` preserves typed or dictated text, `quiz` commits a question and `answer` grades it. Display order follows the supplied options. Pass a one-based array of choices, or an empty array without confidence for “I don’t know”. Recording a URL preserves the reference. Verifying the claim is a separate step.

To record help while a question is open, append `{"kind":"hint","questionId":"<pending ID>","text":"Consider the earlier tokens."}`. Use the new head for the next write. The original question stays pending. A correct answer after a hint contributes less to estimated recall and gives no indirect credit to prerequisites.

### Data and recovery

- `workspace.json` identifies the library and its format. Each `lessons/<lesson UUID>/<event UUID>.json` holds one action, its parent, time and IDs. The first event holds the plan. The other folders in [the layout](../ATLAS.md) reserve space for future features. Empty folders are rebuilt when opened.
- Events are the durable record. [lesson.mjs](lesson.mjs) reconstructs the user-facing view, checks the supplied plan, applies the plugin’s grading rules and builds the graph. The stored records are readable plaintext, including committed answers. Never serve the workspace directory to a browser. Use the projected lesson view. Keep credentials and device-specific settings outside this folder.
- Reuse a concept across goals by assigning an explicit canonical key such as a Symposium page slug. Unmapped node IDs remain local to one plan. The graph returns a trail of event and lesson IDs and goal-specific prerequisite links. Present reading, teaching and recall separately. [recall.js](recall.js) contains the illustrative weights used by both this engine and the design study. The engine uses confidence of 75% or higher as the provisional high-confidence threshold. It treats missing confidence as unspecified.
- Finish local writes before copying or syncing. A filesystem supporting hard links is required for publishing complete files. A failed process may leave a hidden temporary file, including a per-head write lock. Inspect an interrupted workspace with all writers closed before removing an abandoned lock. Avoid syncing temporary files.
- Private Git or another transfer tool is optional. There is no automatic remote or background sync. Review what will travel, including your own words and any imported materials. Each offline writer creates uniquely named events. Divergent copies appear separately in `list`. Resume with an explicit head to inspect each. Atlas refuses to combine conflicting histories until reconciled. Automatic branch resolution and migration from older plugin logs are future work.

### Integration order

1. Connect the plugin’s quiz and explanation handlers to the engine, maintaining the terminal and Markdown fallbacks. Persist the mapping from host session and tool IDs to lesson events. Reconcile rewinds before building active evidence.
2. Add broader cross-field navigation and support for choosing specific passages. Keep ingestion and publication separate from reading.
3. Add provider adapters for chat, practice, free recall and guide generation. A pending answer completes one tool invocation. A hint request or independent follow-up belongs to a new interaction. Changing providers should restore the learner’s record without depending on the old provider’s private session state.

Run `npm test --prefix workspace` after installing dependencies for storage, recall, HTTP and adapter tests. Run `claude plugin test .` for the existing plugin tests.
