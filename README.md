# AppX-Ray

AppX-Ray learns the hidden state machine of an app only by using it: it performs actions and reads
the messages that come back. It then compares the learned machine with the correct specification and
shows the shortest sequence of actions that exposes a bug.

Theory of Computation course project by Sarvesh Suhas Kute.

## Setup

You need [Node.js](https://nodejs.org) 22.18 or newer. The project was developed on macOS with Node 24.

```bash
npm install
npm run dev
```

Then open <http://localhost:3000>. After installation, no internet connection is needed.

| Command | What it does |
|---|---|
| `npm run dev` | Start the server and the interface |
| `npm start` | Build the interface, then serve the built version |
| `npm test` | Run all tests |
| `npm run typecheck` | Check the types without running anything |

If port 3000 is taken, choose another one with `PORT=3001 npm run dev`.

## A short demo

1. Choose **OTP login**, **Buggy**, and press **Learn**. The diagram and the table grow step by step.
2. Pause at step 20. The first guess has only 3 states, and a counterexample proves it wrong.
3. Press **Find bugs**. The path `request, wrong, wrong, wrong, resend` turns red: a locked account
   can be unlocked by asking for a new code.
4. Set **Extra states** to 0 and learn again. The machine is now wrong, and **Find bugs** reports a
   false alarm instead of blaming the app.

Use the left and right arrow keys to move one step at a time.

## The sample apps

Each app exists in a correct and a buggy version.

| App | Actions | States (correct / buggy) | Bug |
|---|---|---|---|
| OTP login | request, wrong, correct, resend, logout | 6 / 6 | `resend` unlocks a locked account |
| Vending machine | coin5, coin10, buy, refund | 6 / 6 | `refund` pays out but keeps the balance |
| Shopping cart | add, remove, coupon, checkout, pay | 6 / 7 | The coupon stays after the item is removed |

## Architecture

```mermaid
flowchart LR
  UI["Interface<br/>src/client"] <-->|JSON| API["Server<br/>src/server"]
  API --> L["Learner and testing<br/>src/core"]
  API --> B["Bug finder<br/>src/bugfinder"]
  L -->|"actions, reset, perform"| APP["Apps<br/>src/apps"]
  B -->|replay| APP
  B --> P["Product search<br/>src/core/product.ts"]
  S["Specifications<br/>src/specs"] --> B
```

| Folder | Contents |
|---|---|
| `src/apps` | The three apps. `types.ts` is the public interface, `internal/` holds the hidden state |
| `src/core` | All automata algorithms, written from scratch without an automata library |
| `src/specs` | The correct behaviour of each app, written by hand as a Mealy machine |
| `src/bugfinder` | Comparison, replay on the real app, and the explanation in plain English |
| `src/server` | Express API. Finished runs are kept in memory only |
| `src/client` | React interface. Cytoscape.js draws the state diagram |
| `tests` | Vitest tests. `helpers/groundTruth.ts` is the answer key, used by tests only |

### Keeping the box black

An app offers three things: its list of actions, `reset()`, and `perform(action)`, which returns a
message. The learner gets nothing else. `tests/separation.test.ts` enforces this in two ways:

- It reads the imports of the learner, the specifications and the bug finder, and fails if any of
  them reaches inside an app. The learner may not import the specifications either.
- It learns every app through a wrapper that throws an error on any other access.

### The replay is a recording

The server finishes learning first and records every step. The interface plays back that recording.
No learned machine is stored in advance.

## Algorithms

### Mealy machines (`mealy.ts`)

A Mealy machine gives an output on every transition. This fits an app better than a DFA, which only
accepts or rejects at the end.

### L\* for Mealy machines (`table.ts`, `lstar.ts`)

The learner keeps an observation table:

- **S**: one access word for each state found so far
- **S.A**: every word of S followed by one more action
- **E**: suffixes, the experiments that are tried after each word

A cell holds the outputs the app gives for the suffix. Two words with equal rows are treated as the
same state.

1. Start with S = {ε} and E = all single actions.
2. Fill the table. Reset the app before every query, and answer repeated queries from a cache.
3. If a row of S.A equals no row of S, the table is not closed. Move that row into S as a new state.
4. When the table is closed, build a machine from it and test that machine.
5. If testing finds a counterexample, add all its suffixes to E and go back to step 2.

A word enters S only if its row is new, so the rows of S are always distinct. The consistency check
of the original algorithm can therefore never fail and is not needed. The result is always minimal,
because every two states are separated by some suffix in E.

With n states, |A| actions and counterexamples of at most m actions, learning needs at most
(n·|A| + 1) · (|A| + (n − 1)·m) queries, because each counterexample leads to at least one new state.

### Equivalence testing (`wmethod.ts`, `randomTest.ts`)

A real app cannot answer "is my guess right?", so the guess is tested.

- **W-method** (default, k = 1 extra state). It runs every word of P · A^0..k · W. P takes every
  transition, A^0..k walks up to k steps further, and W tells the states apart.
- **Random testing**. It runs seeded random words, so a run can be repeated exactly.

### Partition refinement (`minimise.ts`)

A separate check of minimality. States are grouped by their outputs, and a group is split whenever
its members move to different groups. The learned machine must have exactly one state per group.

### Bug finder (`product.ts`, `findBug.ts`)

The learned machine and the specification run side by side. Breadth-first search over their pairs of
states finds a shortest word on which they answer differently. There are at most n · m pairs for
machines with n and m states. The word is then replayed on the real app, and a bug is reported only
if the app itself gives the wrong answer.

## Results

Measured with the default settings (W-method, 1 extra state). The numbers are the same on every run.

| App | States | Rounds | Learning queries | Testing queries | Shortest bug sequence |
|---|---|---|---|---|---|
| OTP, correct | 6 | 2 | 212 | 667 | none |
| OTP, buggy | 6 | 2 | 212 | 667 | request, wrong, wrong, wrong, resend |
| Vending, correct | 6 | 3 | 202 | 376 | none |
| Vending, buggy | 6 | 3 | 202 | 376 | coin5, refund, coin5 |
| Cart, correct | 6 | 1 | 155 | 625 | none |
| Cart, buggy | 7 | 2 | 283 | 781 | add, coupon, remove, add, coupon |

With 0 extra states, five of these six versions are learned wrongly. For the buggy cart, the wrong
machine is identical to the correct specification, so its bug is missed.

## Limitations

- **The result is not an absolute proof.** If the learned machine has n states and passes the W-method
  with k extra states, it is correct provided the real app has at most n + k states. A larger app could
  still hide a difference.
- **Random testing guarantees nothing.** It gives evidence only, whatever the size of the app.
- **"No bug found" has the same limit.** It means that the learned machine matches the specification.
  It says nothing about mistakes in the specification itself.
- **"Shortest" is relative to the learned machine.** If that machine is incomplete, a shorter sequence
  may exist.
- **One bug at a time.** The search stops at the first difference.
- **Apps must be deterministic, finite and resettable.** Timers, randomness and unlimited counters are
  not supported. The learner stops with an error if it sees two different answers to the same word,
  or more than 100 states.
- **The W-method grows quickly.** The number of tests grows roughly like |A|^k, so the interface
  allows at most 3 extra states.
- **The apps are small models written for this project.** Connecting a real app would need an adapter
  that provides the same three functions.

## Tests

`npm test` checks, among other things, that:

- every learned machine is equivalent to the app's real machine and is minimal
- both versions of OTP login have exactly 6 learned states
- the shortest OTP bug sequence is `request, wrong, wrong, wrong, resend`
- correct versions report no bugs
- the W-method finds every fault within its bound on hundreds of altered random machines
- the learner never uses anything except the public interface of an app

## Credits

The learning algorithm is **L\*** by Dana Angluin:

- D. Angluin, "Learning regular sets from queries and counterexamples", *Information and Computation*
  75(2), 1987, pp. 87–106.

Other ideas used here:

- T. S. Chow, "Testing software design modeled by finite-state machines", *IEEE Transactions on Software
  Engineering* SE-4(3), 1978, pp. 178–187. The W-method.
- E. F. Moore, "Gedanken-experiments on sequential machines", *Automata Studies*, Princeton University
  Press, 1956, pp. 129–153. Partition refinement.
- O. Maler and A. Pnueli, "On the learnability of infinitary regular sets", *Information and Computation*
  118(2), 1995, pp. 316–326. Adding the suffixes of a counterexample to E.
- M. Shahbaz and R. Groz, "Inferring Mealy machines", *FM 2009: Formal Methods*, LNCS 5850, 2009,
  pp. 207–222. L\* for Mealy machines.

Built with TypeScript, Express, React, Vite, Cytoscape.js and Vitest.
