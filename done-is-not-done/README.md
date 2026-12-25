# The AI fixed it. A restart broke it again.

An AI agent fixes a broken checkout on the **running server**. It tests the fix,
it works, and the agent says "Done". But it never saved the fix in the config file.
So the next restart brings the old problem back.

It is like editing a document and closing it without saving.

## Run it

You need Node 22.18 or later.

```sh
npm install
npm run demo        # scripted agent: free, no API key, same result every time
npm test
npm run typecheck
```

```
--- TRUST THE AGENT ---
Before the fix:     0 of 20 orders paid
  Agent fixes the running shop
  Agent says "Done"
After the fix:      20 of 20 orders paid
After a restart:    0 of 20 orders paid

--- WITH A RESTART CHECK ---
Before the fix:     0 of 20 orders paid
  Agent fixes the running shop
  Agent says "Done"
  Same test on a fresh copy: FAIL  a customer can pay (payment service answered 503)
  Not done yet: sent back to the agent
  Agent saves the fix in config.json
  Same test on a fresh copy: PASS  a customer can pay (paid)
After the fix:      20 of 20 orders paid
After a restart:    20 of 20 orders paid
```

(Shortened.)

## The restart check

Before you accept "Done":

1. Start a second copy of the server from the saved files.
2. Run the same test on the copy.
3. If it fails, send the result back to the agent.

The running server is not touched. The code is `restartCheck` in `src/world.ts`.

## What is real and what isn't

- The shop is a real HTTP server in its own process, and the restarts are real.
- The agent in `npm run demo` is **scripted**. It is written to forget to save the
  fix, and to save it when the check fails. It shows the problem. It doesn't show
  how often a real model makes this mistake.
- The shop, the orders and the payment services are fake and run on your computer.

### With a real Claude model

This uses your API credits.

```sh
cp .env.example .env                     # then put your key in .env
npm run claude -- --runs 10              # does the fix survive a restart?
npm run claude -- --runs 10 --check      # the same, with the restart check
```

The project's README tells Claude that a live change doesn't change `config.json`,
so it has a fair chance. There is no saved result from a real model here yet.

## Limits

A restart check only finds problems that a restart shows. It won't find late data,
heavy traffic or a job that runs once a month. In a real system, give the copy test
services, so it can't charge anyone.

## Where the idea comes from

The [Production Engineering Benchmark](https://arxiv.org/abs/2612.37838) (Arcfront,
December 2026) checks agents' work again after restarts, scheduled jobs and late
data. When agents reported the work as done, 76% of runs scored below 0.5. This demo
is a small example of the same idea. It doesn't use their code or tasks.
