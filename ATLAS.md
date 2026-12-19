# Atlas

Open **Atlas** in the [Learn app](workspace/README.md) to see the map built from your lessons, then select a concept to return to it. The [standalone design study](demo/atlas/index.html) uses sample history, shares the recall model and runs offline.

## What could you learn here?

Start with a specific goal or follow an idea from something you read. The same starting library might lead a pianist from rhythm to the physics of sound and a programmer from text prediction to information theory. Where you go determines which sources, lessons and questions accumulate in your workspace.

A reading should take you to its author and original work. A lesson should let you test the idea in your own words. Move from either one to the map, follow a prerequisite and come back to the question you left open. You choose the agent. The learning history belongs to you.

## Where did I leave off?

Suppose you spent three evenings trying to understand how GPT produces text. Last time you got as far as attention. You could explain tokenization, guessed your way through embeddings and have yet to try explaining a transformer block.

**Coverage** remembers the route through your goal. It distinguishes reading, receiving a lesson and material still ahead. Even after a long break you can find the last lesson and see what remains.

**Recall** estimates what you can explain now. A faint trace might mean a single reading or a long gap since practice. Select the concept to see which. Stronger evidence comes from using an idea independently on different days. Confident mistakes invite a new question. Optional flashcards are one way to practice. A conversation, an explanation or a worked problem can serve the same purpose.

Connections have meanings. The map in the demo shows one possible order for learning the ideas behind GPT-2. An arrow points from a prerequisite toward a step that uses it. Other reading paths are possible. A citation or backlink by itself establishes no such prerequisite.

A harder exercise can reinforce earlier ideas when the answer actually uses them. In the demo, a confident correct answer about context and token embeddings gives a little extra support to embeddings. The related causal mask receives none from that question. No single answer lights up an entire branch.

### Try the design study

Open `demo/atlas/index.html` from a local checkout. Select **Recall**, drag the time control forward and switch to **Coverage**. Return to today and select **Self-attention**. Try a check, inspect **Embeddings**, then move time forward again.

The time control simulates a break. Its weights illustrate a design, without claiming to measure anyone’s memory. The sample checks are short and repeatable so you can test the interface. A real lesson would vary the problems and preserve prior answers and corrections. Refreshing the standalone demo restores the sample data.

The example draws on [Radford and colleagues on GPT-2](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) and Grant Sanderson’s explanations of [transformers](https://www.3blue1brown.com/lessons/gpt/) and [attention](https://www.3blue1brown.com/lessons/attention/).

## Take the whole workspace with you

The proposed app lives on your device. Your library lives in a folder you choose. Each workspace starts independently, with room for a new field, your own notes or an existing wiki.

```text
My learning/
  workspace.json      Identity, format version and preferences
  library/            Readings, author records and source references
  lessons/            Lesson history, plans, responses and resume points
  practice/           Attempts, hints, confidence and review history
  graph/              Concepts, prerequisites and links to the evidence
  notes/              Your written and dictated thoughts
  guides/             Portable study guides
  assets/             Diagrams and other local material
```

The goal is to copy or sync the folder, install the app on another computer and choose **Open existing workspace**. A private Git repository could carry the files if you choose to use one. Syncing or publishing would always be a separate decision. Device credentials would stay outside the library. Search indexes and other caches could be rebuilt. The app should show any missing files and preserve both versions of conflicting work.

The current plugin already writes Markdown, guides and graph files. Some lesson state still lives in the Claude session, guide progress can live in the browser and notes can live in another vault. Moving the existing learning folder alone does not transfer all of that state. The new app builds Atlas from workspace events. Migration of earlier plugin sessions and automatic sync remain future work.
