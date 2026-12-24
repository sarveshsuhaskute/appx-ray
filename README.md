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

5. Choose **lru-cache (npm)**, **Buggy (7.1.3)**. With 1 extra state no bug is found. With 2 extra
   states the real bug of a published package appears.
6. Press **Compare** to see what two ways of using a counterexample cost on every app.
7. After a run, open **Decidability** in the theory panel. It describes an app that would have fooled
   that very run.

Use the left and right arrow keys to move one step at a time.

## The sample apps

Each app exists in a correct and a buggy version.

| App | Actions | States (correct / buggy) | Bug |
|---|---|---|---|
| OTP login | request, wrong, correct, resend, logout | 6 / 6 | `resend` unlocks a locked account |
| Vending machine | coin5, coin10, buy, refund | 6 / 6 | `refund` pays out but keeps the balance |
| Shopping cart | add, remove, coupon, checkout, pay | 6 / 7 | The coupon stays after the item is removed |

## A real package: lru-cache

The three apps above were written for this project, and so were their bugs. To test AppX-Ray on
software from elsewhere, it is also connected to [lru-cache](https://github.com/isaacs/node-lru-cache),
an npm package by Isaac Z. Schlueter. Two published releases are used unchanged: 7.1.3 and 7.2.3.
Only a small adapter was written (`src/apps/external/lruCache.ts`). It passes each action on and turns
the result into a message.

| Actions | States (7.2.3 / 7.1.3) | Bug in 7.1.3 |
|---|---|---|
| set A, set B, get A, delete A | 4 / 9 | After `set A, delete A, set A, set B`, asking for A returns the value of B |

**How it was found.** AppX-Ray learned many published releases of five npm packages, and the machines
were compared with each other. lru-cache 7.0.0 behaved differently from the other releases tried. A
direct check then showed the same wrong answer in every 7.0 and 7.1 release, and in no later release
tried (all of 7.2 and 7.3, and 11.6.6). That first search used seven actions and three keys. The four
actions here were chosen afterwards, because they still show the bug and keep the diagram readable.

**The cause.** Deleting the last key resets the cache and then also marks its slot as free. The next key
uses that slot, and so does the one after it. Release 7.2.0 no longer marks the slot in that case.

**The bound matters.** With the default of 1 extra state, the learner stops at 4 states and the bug is
missed. The guarantee is not broken: it covers apps with at most 5 states, and this one has 9. With
2 extra states, or with random testing, all 9 states and the bug are found.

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
| `src/apps` | The apps. `types.ts` is the public interface, `internal/` holds the hidden state of the three sample apps, `external/` is the adapter for lru-cache |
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

### Two ways to use a counterexample (`counterexample.ts`)

Step 5 can be done in two ways. Choose one under **Columns** in the interface.

- **All suffixes** (default, after Maler and Pnueli). Every suffix becomes a column. This is simple, but
  most of the new columns separate nothing, and each one costs a query for every row.
- **One suffix** (Rivest and Schapire). The first i actions of the counterexample are replaced by the
  access word of the state that the guess has reached by then. For i = 0 the app contradicts the guess,
  and just before the last action it agrees with it. Binary search finds a place where the answer flips,
  with about log2(m) queries. The rest of the word from there is the only new column.

With one suffix, E no longer contains every suffix of its words. A guess can then contradict its own
table, so the table is checked before the app is tested. This happened 21 times while learning 1500 random
machines, and never with all suffixes.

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
| lru-cache 7.2.3 | 4 | 1 | 68 | 208 | none |
| lru-cache 7.1.3 | 4 (wrong) | 1 | 68 | 208 | missed |
| lru-cache 7.1.3, 2 extra states | 9 | 2 | 211 | 2559 | set A, delete A, set A, set B, get A |

With 0 extra states, five of the six sample versions are learned wrongly. For the buggy cart, the wrong
machine is identical to the correct specification, so its bug is missed.

### One suffix against all suffixes

Total queries over the eight app versions, from the **Compare** button:

| Testing | Learning queries (all → one) | Change | All queries (all → one) | Change |
|---|---|---|---|---|
| W-method, 1 extra state | 1402 → 1047 | −25% | 5310 → 5304 | 0% |
| W-method, 2 extra states | 1545 → 1128 | −27% | 26233 → 26617 | +1% |
| Random, default | 1938 → 1206 | −38% | 7947 → 7251 | −9% |

Both methods learn machines of the same size. One suffix clearly saves learning queries, but with the
W-method the total hardly changes. Testing asks most of the queries, and it finds fewer answers in the
cache when learning has asked less. Random counterexamples are longer, so there is more to save.

## Decidability: what can be answered at all

A question is decidable if some algorithm always stops with the right answer. "Do these two describe the
same behaviour?" depends on what is being compared:

| Compared | Equivalence | Why |
|---|---|---|
| Finite automata, Mealy machines | Decidable | The product has at most n · m pairs, so the search ends |
| Deterministic pushdown automata | Decidable | Sénizergues, 2001 |
| Context-free grammars | Undecidable | Already "does it generate every word?" is undecidable |
| Turing machines | Undecidable | It would solve the halting problem, see below |

**Why it is undecidable for Turing machines.** Suppose an algorithm could decide it. Given any machine M
and input w, build N: ignore the input, run M on w, then accept. N accepts everything if M halts on w, and
nothing otherwise. Comparing N with a machine that accepts everything would therefore decide whether M
halts on w, which is impossible.

**Why AppX-Ray can answer it.** The learned machine and the specification are both finite, so the bug
finder always ends with the right answer about those two machines.

**Why a black box is different.** Here the machine is not given, only its answers. If every query has at
most L actions, the app below gives exactly the same answers and is still a different app
(`src/core/impostor.ts`):

- For the first L actions after a reset, answer like the learned machine.
- From action L + 1 on, answer wrongly.

It only counts up to L, so it is finite. The tests build it for every app and learn it again: AppX-Ray asks
the same questions, gets the same answers and learns the same machine. For the buggy OTP login, with
queries of at most 9 actions, it has 48 states. This does not break the guarantee, which covers only 7. It
shows that a bound on the number of states is necessary, not a weakness of this program.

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
- **Real software needs an adapter, and somebody has to choose the actions.** A bug that needs an action
  outside the chosen list cannot be found. For lru-cache, only four actions on two keys are learned, not
  the whole package.
- **Only one real target so far.** It is a library that runs inside the same program. An app behind a
  network or a screen would work the same way, but every reset would be much slower.

## Tests

`npm test` checks, among other things, that:

- every learned machine is equivalent to the app's real machine and is minimal
- both versions of OTP login have exactly 6 learned states
- the shortest OTP bug sequence is `request, wrong, wrong, wrong, resend`
- correct versions report no bugs
- the W-method finds every fault within its bound on hundreds of altered random machines
- both ways of using a counterexample learn every app and 500 random machines exactly
- an impostor app passes every run unnoticed, and is always larger than the guaranteed bound
- the learner never uses anything except the public interface of an app
- the lru-cache bug exists in the published package without any code of this project, and is found with
  2 extra states but missed with 1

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
- R. L. Rivest and R. E. Schapire, "Inference of finite automata using homing sequences", *Information and
  Computation* 103(2), 1993, pp. 299–347. Finding one useful suffix by binary search.
- G. Sénizergues, "L(A)=L(B)? Decidability results from complete formal systems", *Theoretical Computer
  Science* 251(1–2), 2001, pp. 1–166. Equivalence of deterministic pushdown automata.
- M. Shahbaz and R. Groz, "Inferring Mealy machines", *FM 2009: Formal Methods*, LNCS 5850, 2009,
  pp. 207–222. L\* for Mealy machines.

The package under test, **lru-cache**, is by Isaac Z. Schlueter (ISC licence).

Built with TypeScript, Express, React, Vite, Cytoscape.js and Vitest.
