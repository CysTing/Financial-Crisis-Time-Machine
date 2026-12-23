# Financial Time Machine · browser edition

[Open the simulator](https://cysting.github.io/Financial-Crisis-Time-Machine/) · [Release and coverage manifest](https://cysting.github.io/Financial-Crisis-Time-Machine/coverage.json) · [Original Streamlit app](https://cysting-financial-crisis.streamlit.app/)

## Play the first fork

Hold the left mouse button and drag either clock on the home screen, or drag with one finger on a touchscreen. The sky hand and its reflection turn together. Hovering leaves the hands alone. After you let go, they resume a slow sweep from that position. Turning the hands leaves your date, portfolio and campaign untouched. Reduced motion turns off the automatic sweep.

Select **2008 · Financial crisis**, **2020 · Pandemic** or **2022 · Rate shock** on the circular timeline. Use Tab and the arrow keys to move between years. **All crises** returns to the timeline. Each scene is an illustration of the period. The line across the dial uses the first instrument's closing prices through your selected day.

On the opening screen, waves break against the exchange. In 2008, lightning precedes two stages of falling masonry. The damage remains until you leave the scene. In 2020, rain moves across the runway lights. In 2022, smoke rises from the oil fields. The scenery pauses while the tab is hidden.

Click the date or drag the marker to change the starting day. Hover over the ring, drag it or focus it with Tab to see the exact price. **Historical** opens the data and date controls. Pricing, fills and saved runs are independent of the scene and sound settings.

For a first fork, choose **2008**, **Sandbox** and **Rewind to 2008**. The clock runs backwards before the chart, inspector and timeline appear separately and assemble. Pause or skip either sequence. **Back** or Escape during the rewind returns to setup without creating a run. Reduced motion skips both sequences and holds the scene still. Sound is optional, with separate music and effects levels.

1. At 15 September, choose **Fork here → All cash → Create timeline**. The new path still owns its investments until the next close.
2. Select **Next day**. The original portfolio stays invested. The other path sells at the 16 September close and pays fees.
3. Advance to 30 September. On the historical setting with $100,000 initial funding and 5 bps per side, cash is ahead by $2,989.36. The older synthetic demo gives roughly $5,382. Open the gap for attribution. A different decision date or starting balance changes the result.
4. Use **Lab** to switch between Parallel Timelines, Market Analysis, Risk Laboratory, Portfolio Anatomy, Investment Performance and Historical Events. The date control also works without pointing at the chart.

**Read any chart.** Choose **Values** in Replay or the Lab and move the observation slider with the arrow keys. Time charts show values, holdings and trades at a close. The correlation matrix steps through assets and the distribution steps through return buckets. On a phone, collapse the inspector to enlarge the chart. Reports separate gross deposits, paid withdrawals, unpaid amounts, investment results and savings interest.

**Compare and rewind.** Open the large dollar gap to review both balances, drawdowns, the first different fill and each contribution to the gap. Select the fill date to inspect it. The dashed drawdown follows the comparison path. A new fork compares with its parent. With three or more paths, use **Compare with** to choose another. The selected pair travels with your save.

Open **Inspect** under the curved timeline to move ahead by a week, month or year. The replay processes each intervening session and pauses if a withdrawal needs manual funding. Select an earlier date in Sandbox or Personal mode and choose **Rewind into a new run** to continue from there with a copy of the active path. Future decisions are left in the original run. A simple fork at a past close instead recalculates through the current date.

Hardcore locks decisions to the latest close and disables branching. Finish the run or abandon it without a score before opening a Sandbox copy. It is a local challenge. Anyone with access to the static files can inspect data or modify their own saves. There is no competitive verification.

## What the numbers mean

- The crisis dial defaults to **Historical**. Each campaign uses stored daily closes for VTSMX (US stocks), VBTLX (US bonds), MSFT, JPM, KO and JNJ. The balanced path holds the two funds. Distributions credit cash to existing holders on the recorded event date, which may differ from the payment date. Portfolio decisions, fractional fills and fees are simulated. The three fixed windows cover 2007–10, 2019–21 and 2021–23. These six surviving securities represent a limited investment set. **Campaign data → Synthetic demo** retains the original Python fixtures and old demo saves.
- The engine queues a close-based decision for the next eligible close. Existing units earn the movement to the fill. A new manual instruction can replace a pending target. Rebalances sell before buying, allow fractional units and charge the configured basis points per side. No borrowing, tax or spread model is included. The initial benchmark buys the first symbol. Uninvested cash may earn a fixed savings rate.
- Scheduled deposits and withdrawals affect net contributions. A new instruction for the selected close uses the balance after any fills already displayed. Legacy saves retain their original scheduling convention. Performance compounds returns with incoming cash added to the opening denominator and external flows removed from the change in value. Drawdown is relative to the compounded high. Withdrawals reserve cash first. Shortfalls can trigger proportional or ordered sales, wait for manual funding or wait for cash. The funding preview estimates sales and fees using current holdings. For Priority and Manual sales, swap assets at any rank to set the full liquidation order. If several requests accumulate, the first outstanding policy governs the queue.
- The two rule editors share up to eight comparisons using close, moving average, RSI or a numeric level. Use above, below, crossesAbove or crossesBelow with parentheses, && and ||. For example, `crossesBelow(close(VTSMX), sma(close(VTSMX), 50))` can target cash. Choose an evaluation schedule and an optional return condition. Rules cannot execute scripts. A rule evaluates at a close, so sustained conditions can request a target on consecutive dates.
- Risk statistics annualize monthly, US-session and daily observations by 12, 252 and 365 respectively. Recovery counts sessions below peak. Distribution groups returns by nearest bucket. Risk statistics use sample volatility and a zero reference rate for Sharpe. The challenge weights preservation and drawdown at 35% each, then Sharpe and benchmark-relative return at 15% each. Prices, benchmarks and scores are educational simulations. They are unsuitable for making live trading decisions.

## Free coverage and source register

The release manifest lists the build commit, input hashes, session counts and the latest catalogue date for each US entry. No account, paid feed or API key is required. The US price cutoff is **31 December 2025**. There is no scheduled refresh. Other asset classes and private imports have their own ranges starting no earlier than 1970. Select **Use verified overlap** to choose the longest uninterrupted shared window, then **Verify selected dates** before investing.

| Source | What ships | Use and limits |
| --- | --- | --- |
| Original project | demo-1, dated events, US session calendar | Three synthetic campaigns. News includes source links. The calendar in this snapshot ends 18 December 2026. |
| [securities-js market-data](https://github.com/securities-js/market-data) | 190 US archive entries including inactive symbols. We converted legacy years to compact daily rows and kept recorded splits. The three historical campaigns are bundled. Some other years are read on demand from [one fixed revision](https://github.com/securities-js/market-data/tree/f6a731c6b08b6271fa36874d54fa2898e7b1efca). | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Converted to USD daily bars where available. A catalogue entry does not guarantee complete sessions. GitHub serves the static files. For 32 entries some years depend on the upstream archive remaining reachable. The manifest lists those entries under externalYears. |
| [Coin Metrics community data](https://github.com/coinmetrics/data) | Daily PriceUSD for BTC, ETH, LTC, DOGE, ADA, XRP, XLM, BNB, LINK, DOT, XMR and BCH with differing ranges. SOL and AVAX only have seven daily ReferenceRateUSD observations on 18–24 May 2026 | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Noncommercial use only. Extracted positive daily observations and converted them to date/price JSON. |
| [DataHub gold](https://github.com/datasets/gold-prices) and [US EIA WTI via DataHub](https://github.com/datasets/oil-prices) | Monthly USD averages per troy ounce from January 1970 and per barrel from January 1986 through November 2026 | Public data converted to month-end benchmark observations. These are hypothetical units. No physical delivery or futures rolls are modelled. Run them separately from daily assets. |
| [AlyawmGold silver](https://doi.org/10.5281/zenodo.23738959) | Monthly silver USD per troy ounce, 1970 to September 2026 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), converted to month-end dates. |
| [S&P 500 directory](https://github.com/datasets/s-and-p-500-companies) and [Nasdaq listings](https://github.com/datasets/nasdaq-listings) | Search and ticker matching | Selected S&P fields from Wikipedia via DataHub under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The Nasdaq tab requests a fixed directory from GitHub. |

**Directory audit.** 118 entries have all 250 closes in 2025. The indexed names match 42 of 503 S&P share classes and 19 of 5,604 Nasdaq-listed securities, including funds. This gives 48 distinct matches because 13 occur in both directories. These are ticker matches against the snapshots identified in the manifest. They cannot establish the company identity or historical membership of a reused ticker.

The catalogue is **incomplete**. There is no verified point-in-time S&P 500 or Nasdaq membership history, complete delisting database, universal US exchange feed or comprehensive sector mapping. Missing observations stop the replay setup. Personal public US replays chain recorded split ratios forward and use price returns only. No inferred delisting payouts or symbol changes. Check the underlying series before comparing periods that include corporate actions. Use a permitted private CSV to fill gaps. A bond yield alone is insufficient to model investment returns.

**Search and identity.** [Instrument records](public/instruments.json) contain 190 archive IDs. 112 have single-listing name links from the [pinned securities-js archive](https://github.com/securities-js/market-data/tree/f6a731c6b08b6271fa36874d54fa2898e7b1efca), extracted under CC BY 4.0. Name and venue are hints. Some archive listing dates are later than the first quote. No ticker histories are joined automatically. **Earlier histories** shows usable series ending before 2025. **Bonds** includes total bond and long-term investment-grade fund series. Treasury maturity ETFs, LQD, HYG, gold-backed GLD and commodity fund DBC have CSV shortcuts only. A daily benchmark, a fund and a yield represent different exposures.

**Transfer size.** The release manifest includes each stock file's gzip size, hash, bundled row count, split count and additional years requested at a fixed revision. Example gzip sizes in bytes are 134,888 for MSFT, 71,979 for inactive YHOO and 61,247 for BTC. The BND fund file is only 117 bytes compressed because its daily prices come from the pinned external archive. No live quote requests or scheduled refreshes are used.

### Private histories and portability

Use **Personal simulator → Private CSV → Download template**. Use **Map CSV columns** for nonstandard headers. Choose US, daily or per-symbol calendars and select Close or Adj Close. Non-USD imports use a user-provided constant conversion rate. For historical FX changes, convert each row before importing. Import 1–30 symbols. Keep dates unique and increasing within each symbol and include all required sessions. Select **Use shared history** for the longest shared period without missing sessions. The upload stays in browser memory and local IndexedDB. Browser data can be cleared or evicted.

```csv
Date,Symbol,Open,High,Low,Close,Volume
2024-01-02,TEST,10,11,9,10,100
2024-01-03,TEST,10,12,9,11,110
2024-01-04,TEST,11,12,10,11,140
```

Only Date, Symbol and the selected price field are needed. For candles provide all three of Open, High and Low alongside Close. Volume is optional. Use distinct IDs for reused tickers. A final Settlement column may specify a confirmed cash payout per unit including zero on the last quoted date. Supply a positive price on that date. Adjusted data should already reflect the events intended for simulation.

The optional **SecurityID** column identifies one security throughout a rename. Keep the ID stable and enter the dated ticker in Symbol. Assign a different ID when a ticker is reused. Optional Exchange, Sector and Membership fields describe the observation on each row. The price preview and **Values → Holdings and instrument details** show the dated labels. Portfolio Anatomy groups private positions by their dated Sector. Missing classifications remain unknown. The save fingerprint includes these fields when present.

**Report → Download save** exports a version 2 JSON decision record. The trade journal and performance CSV are separate exports. On the other device choose **Saved runs**, select the JSON and, for a private import, the matching original CSV. Restore creates a fresh slot. Price version mismatches are rejected. Keep the original data and save together. For complete removal of cached histories clear site data after backing up any runs you want to keep.

## Build, test and publish

Use Node 24 and pnpm 11.25.0 in this directory.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
node tests/reveal.mjs
pnpm dev
```

The simulator and opening tests use a local production preview with the repository base path. Set SITE_URL to exercise a deployed site, BROWSER to firefox or webkit after installing that engine, or CHANNEL to msedge for installed Edge. Unit tests compare 1,008 synthetic closing balances per strategy and 582 fills across six strategies with the Python fixture and exercise fills, rules, fees, holidays, settlements and withdrawals.

[Pages CI](../.github/workflows/pages.yml) builds and tests changes to web on pull requests. A main push affecting web or the workflow publishes only the tested dist directory. The original Python application remains independently deployable. To roll back, restore web and the Pages workflow from the last verified release commit together on a new branch, rerun checks and merge to main. Confirm coverage.json reports the new commit, then repeat the first fork and save transfer on the public URL.

The public stock snapshot is fixed. To reproduce it from the repository root run `python web/tools/coverage.py --cache PATH` then `python web/tools/instruments.py --cache PATH` and `python web/tools/campaigns.py`. Rebuild the synthetic trade ledger separately with `python web/tools/parity.py`. Use an empty cache outside the repository. Regeneration reads the pinned revisions. No data download runs during a normal build. Other data refreshes are manual. From the repository root, tools under web/tools regenerate fixtures, archive files and monthly benchmarks. Run fixtures.py in the existing Python project environment. Review provider permissions, gaps, timestamps and checksums before accepting refreshes. Bump the demo identifier on changes to scenarios. Retain the last verified release when a feed fails. Never publish user CSVs, saves, provider keys or private caches.

Cinzel, Orbitron and Exo 2 are served locally. See [bundled notices](public/licenses/) and the [GSAP license](https://gsap.com/standard-license/).
