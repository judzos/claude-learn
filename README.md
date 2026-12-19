<h1 align="center">learn</h1>

<p align="center"><b>Learn anything, one checked step.</b><br>A Claude Code plugin that teaches from where your understanding ends.</p>

<p align="center">
  <a href="https://judzos.github.io/claude-learn/"><img alt="Site and demos" src="https://img.shields.io/badge/site-judzos.github.io%2Fclaude--learn-2f6fde"></a>
  <img alt="Version 0.3.0" src="https://img.shields.io/badge/version-0.3.0-2f6fde">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-555"></a>
  <img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-555">
</p>

<p align="center">
  <a href="https://judzos.github.io/claude-learn/"><img alt="The learn site: a knowledge tree drawn in dots beside the install command" src="docs/media/site-hero.jpg" width="880"></a>
</p>

```
/plugin install learn --marketplace judzos/claude-learn
```

![learn: probe, plan, checked steps, knowledge graph](demo/learn-demo.gif)

A learning harness for Claude Code: it measures where your understanding ends, plans a dependency map from there to your goal, and teaches one reasoning step at a time, checking each step before building on it. Practice sessions make what you learned come to mind without being named, and a knowledge graph in your Obsidian vault carries it across sessions.

## A library that grows with you

Start with a question, a book or a problem you want to solve. Two people can install the same plugin and end up with entirely different libraries. Each lesson leaves a record in your own files. You can choose the learning folder with `learnDir`.

## Get the Learn app

[Open on mobile or desktop](https://judzos.github.io/claude-learn/app/) · [Install on your home screen](https://judzos.github.io/claude-learn/app/#install) · [Download for Linux](https://github.com/judzos/claude-learn/releases/download/learn-v0.1.0/learn-linux.tar.gz) · [Linux setup](workspace/README.md#linux-desktop)

The Linux app lets you switch between **Codex**, **Claude** and **Local only** inside a lesson. The web app works offline after first load with starter readings, quizzes, notes and a personal map. Transfer your lessons with a backup. Desktop agents and your private Symposium checkout stay on your machine.

## Run from source

The experimental [Learn app](workspace/README.md) brings **Lessons**, **Explore** and **Atlas** together. Start with a question, follow the works behind a Symposium page, or pick up from your last answer. A saved probe helps your next teacher start at the right step. The existing Claude Code plugin works independently.

From the repository root with Node 24 or newer, run

```sh
npm ci --prefix workspace
node workspace/app.mjs
```

Open [Learn on this computer](http://127.0.0.1:4317/). To include a local Symposium checkout, start with `node workspace/app.mjs --symposium /path/to/content`. The [workspace guide](workspace/README.md) explains folder selection, offline use, and changing agents. [Atlas](ATLAS.md) explains the recall model.

## Try it in the browser

The [site](https://judzos.github.io/claude-learn/) has the lesson's opening question as a working quiz, and charts you can drag: why a 99% test can mean 9%, how the probe brackets your edge, the hint ladder, and the knowledge graph a lesson leaves behind.

| | |
| --- | --- |
| [![The probe question, with your pick plotted against how sure you were](docs/media/site-probe.jpg)](https://judzos.github.io/claude-learn/#try) | [![1000 people as dots, and the chance a positive is real across base rates](docs/media/site-explorer.jpg)](https://judzos.github.io/claude-learn/#bayes) |

## What's in it

**Commands and skills**

- `/learn:teach <topic>` runs a lesson in three phases:
  1. **Probe.** Claude makes your goal concrete, then binary-searches each strand the lesson depends on until it finds a floor you get right and a ceiling where your understanding runs out. It records the result with `probe_done`.
  2. **Plan.** Claude writes the dependency map (`plan`) and presents it, then waits for your go-ahead.
  3. **Teach.** Each step runs predict, teach, check. Every quiz is tagged with its plan node, so the map tracks where you are.
- `/learn:practice [topic]` runs practice problems. Claude solves each problem before posing it, and the model solution stays hidden until the problem is concluded. Hints climb a six-rung ladder, one rung per request, and anything missed is retested in a fresh form before the session ends.
- `/learn:guide <subject> [files…]` builds a study guide website for a whole subject, test or course, as one HTML file that opens offline:
  - **What goes in.** Claude reads everything you point it at (outlines, slides, PDFs, past tests) plus your knowledge graph, then asks how detailed you want it and whether you want diagrams, a day-by-day plan, a timed mock test or flashcards.
  - **What's in a module.** The idea, the formulas or key facts, the method, worked examples revealed step by step, common mistakes, check-yourself questions with instant feedback (multiple choice, numeric, free recall), and practice problems with hidden solutions. Claude solves every question before writing it in.
  - **The progress map.** The home page maps the subject's ideas by what builds on what. Ideas already in your knowledge graph show green, new ones dashed, and modules you mark done get a tick. Progress saves in your browser.
  - **Where it goes.** The guide lands in `<learning folder>/guides/<subject>.html` and opens in your browser. Running the command again on the same subject refreshes the guide and keeps your progress.
- `/map` shows the lesson's plan map: a pane where the terminal is wide enough, otherwise text. The status line also shows the current node.
- `/graph` extracts what this session taught into the knowledge graph, and `/graph-import <note.md>` imports your own notes. Both run in the background.
- `/md-log <note.md>` and `/md-unlog` mirror the session into a note as Obsidian callouts, and stop it. `/learn:teach` and `/learn:practice` start a lesson note on their own and open it in Obsidian.
- `/learn` prints a summary of the commands.

**Tools Claude uses**

- `quiz`: graded multiple choice. You see ✓/✗, the correct answer and the explanation as soon as you answer. "I don't know" is always offered, and options are shuffled. After a graded pick, a second short popup asks how sure you are (or type a percentage). Then, after every answer, "I don't know" included, a third asks what you were thinking: type it, pick "I was guessing", or "Nothing to add". The answer is revealed after that.
- `explain`: free recall. You answer in your own words, and Claude grades you against an answer it committed to before asking.
- `probe_done`, `plan`, `problem`, `conclude`: the probe hand-off, the plan map and the practice problems.
- `guide_paths`: where a study guide and its sources live in the learning folder.
- `graph_sessions`, `graph_propositions`, `graph_find`, `graph_extract`: reading the knowledge graph and adding to it.

**Agents**

- `learn:researcher`: background fact-checks.
- `learn:demo-maker`: interactive HTML demos. It tests each one in headless Chrome and looks at a screenshot before handing it over.
- `learn:svg-maker` and `learn:mermaid-maker`: figures and diagrams. Each renders its picture and looks at it before returning.

## The knowledge graph

The graph lives in `<learning folder>/graph/`. The learning folder defaults to `~/Desktop/learn` and can be changed in the plugin settings.

- `nodes.jsonl` and `chains.jsonl` follow the [LearnHarness](https://github.com/amosblomqvist/learnharness) graph format. Propositions are true ideas about the world. Chains are premises that *jointly* entail a conclusion.
- Every proposition also gets a note in `graph/propositions/`, linked to the propositions it follows from and to the lesson note it was learned in, so Obsidian's graph view shows the structure.
- Extraction uses the model set in the plugin's `graphModel` setting (`sonnet` by default). New findings are linked to propositions you already have, so the same idea learned twice becomes one node.

## Install

At the prompt of a terminal session:

```
/plugin install learn --marketplace judzos/claude-learn
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```bash
claude plugin install learn --marketplace judzos/claude-learn
```

In the desktop app, where `/plugin` doesn't run: click + next to the prompt box, then Plugins, Add marketplace with `judzos/claude-learn`, then Add plugin.

Diagrams need `rsvg-convert` (or ImageMagick) for SVG, and Node for Mermaid (`npx @mermaid-js/mermaid-cli`). Demos need Node and Chrome or Chromium; puppeteer's downloaded Chrome works too.

## Using it

1. Run `/learn:teach <topic>`. The lesson note opens in Obsidian and fills in as you go.
2. Answer the probe honestly. "I don't know" is information, not a failure.
3. When the lesson wraps up, Claude adds it to your knowledge graph. Run `/graph` yourself at any point.
4. Later, run `/learn:practice <topic>`.
5. Before a test, run `/learn:guide <test or course>` and point it at the outline.

## Credits and license

The method builds on ideas from [LearnHarness](https://github.com/amosblomqvist/learnharness).

[AGPL-3.0](LICENSE). Some prompts and code are adapted from LearnHarness, © Amos Blomqvist, licensed under the AGPL-3.0. The files that carry adapted material say so at the top.
