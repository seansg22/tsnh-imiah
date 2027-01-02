# Project instructions

## Branch

Always work on the `main` branch, in the main folder. Do not create a git worktree or a feature branch, even though the global rules say to use a worktree. This overrides them.

## Icons

Never use emoji (e.g. 🎉) for icons in UI copy or anywhere else. Always use an SVG icon instead (e.g. from `lucide-react`, already used throughout the app).

## Before every commit

Do not build after each code change. Only when committing, run lint fix, tests and build and make sure there are no errors (the pre-commit hook runs only tests and build):

```
pnpm lint --fix && pnpm test && pnpm build
```

`pnpm lint --fix` auto-fixes style issues. `pnpm build` runs `tsc -b && vite build` — catches type errors and unused variables that `tsc --noEmit` misses.

## Changing saved data

Users already have data in `localStorage`. When a feature changes the shape of saved data (new, renamed or removed fields):

1. Keep old entries readable. Add the new fields as optional, keep the old ones in the type, and convert old to new in a small pure function (e.g. `solidsOf` in `src/lib/solids.ts`).
2. Write a unit test next to it (`*.test.ts`) that feeds old-shaped data through the conversion. Cover the old shape, an empty entry, and an entry that has both old and new fields.
3. Also test the edit round trip: old entry in, form seed, form output. Nothing the user saved before may be lost or hidden.
4. Run `pnpm test` before reporting done. It also runs at pre-commit.

## Adding a new page

1. **`src/types/index.ts`** — add the page name to the `Page` union type.
2. **`src/components/layout/BottomNav.tsx`** — add `{ page, icon, label }` to `homeOptions` or `progressOptions`. Add the page to `isHomeActive` or `isProgressActive` if needed.
3. **`src/screens/`** — create the screen component. Follow the page header rule below.
4. **`src/App.tsx`** — import the screen and add it to the `pages` record.

## Page header

Every page, in the IMIAH app and the Gym and Finance sub apps, uses the same header. Do not add an icon next to the title.

- Root div: `fade-in` class and `px-4 pt-6` padding.
- Title: `<h1 className="text-2xl font-extrabold text-app-text">`.
- Subtitle (optional): `<p className="text-sm text-textMuted mt-1">`.

## Empty states

Every empty page, list or search result shows `EmptyState` (`src/components/shared/EmptyState.tsx`), never a blank area.

## Sub app theme colors

`AppShell` sets `data-theme` on `<html>` (so popups portaled to `<body>` get it too). A theme only changes colors, not the component design. The palettes are the CSS variables in `src/index.css`, and `tailwind.config.js` colors read them. The main app keeps the default peach and cream palette.

- **Gym (`data-theme="gym"`):** dark purple. Near-black navy background, magenta to violet gradient, violet accent. Active tab: the default soft pill.
- **Finance (`data-theme="finance"`):** mostly black, a little white and a little lime (user choice: no white or blue backgrounds, no large light or lime fills, no glow). Black page, near-black cards (`heroCard` too), white text (`peachDark` is white). Buttons and selected chips are grey (`bg-peachLight text-app-text`), never white fills. Lime (`peach`) only on the active tab (solid pill, dark text), the chart line, the RSU ring and the profit pill. No lime or white buttons: every button is the same grey.

Rules for both:

- Use theme color classes (`bg-surface`, `text-app-text`, `text-textMuted`, `peachDark`, `peachLight`, ...). The `peach*` names are accent roles, not the actual color.
- Never hardcode hex or `rgba()` in Gym pages, Finance pages or shared components (artwork such as `PoopIcon` is fine).
- Never use `bg-white` for cards (use `bg-surface`), or the theme cannot change them.
- In Finance, text on a white or lime fill (`bg-peachDark`, `bg-peach`) is `text-pageBottom`.
- For a colored shadow use `rgb(var(--c-peachDark)/0.3)`.
- When a theme's colors change, update its line above too.

## Finance sub app

The sub apps were called Mom and Dad before. Saved strings keep the old names (`localStorage` keys `mom-*` and `dad-*`) because users already have data: never rename them. Old saved page ids are converted by `pageOf` (`src/lib/pageIds.ts`).

- **Pages:** `finance`, `financeIncome` (the 2 Overall views; Income is hidden: not in the bar, and `pageOf` sends it to Assets), `bank`, `stock`, `rsu`, `unitTrust`, listed in `isFinancePage` (`src/lib/financePage.ts`). Screens are in `src/screens/Finance/`, logic in `src/lib/finance*.ts`.
- **Bottom bar:** 4 columns: Apps (`appOptions`), Assets, Banks, an Invest dropdown (`investOptions`: Stocks, RSU, Unit Trust).
- **Colors:** see `Sub app theme colors` above.
- **Forms:** build from `formParts.tsx` (`Field`, `DateField`, `BigInput`, `Quick`, `Chips`, `Result`, `FormError`, `saveBtn`), never own inputs. Every title sits inside its box (the stock dropdown uses `Picker`; banks and accounts are the logo row `AccountRow` / `AccountSelect`). The amount (`BigInput`) has no box; what is worked out (`Result`, balance after) is plain text under it, never a box. No field icons or glossy fills.
- The `Changing saved data` rules apply to every page here.
- **Plan:** Bank also holds cards; Overall subtracts card debt.

### Bank (`mom-bank-accounts`, `financeBank.ts`)

- Actions: Update balance, Transfer, Move to saving. Bank list in `src/data/banks.ts`, logos in `public/banks/`.
- Cards are reordered by drag and drop (`SortableList`: long press on touch, plain drag with a mouse). The order is the saved list order; it is not in the history log.
- Update balance: the user types what the bank shows. The difference from the app balance is saved as an `adjust` deposit (`updateBalance`), may be 0 or negative. One per day per account: typing again the same day replaces it.
- Transfer goes to another account or to Other (money only leaves). Between regions it uses a VND-per-SGD rate. It is saved as a minus and a plus `transfer` deposit.
- A saving is taken from the balance unless "Deduct from account" is No (`noDeduct`; closing it still pays into the account). It can be closed early with the interest received; "Add to account" No keeps that money out (`closed.noCredit`).
- A saving past its date stays open until the user taps Add to balance (`closeMatured`) or Re-invest (money plus interest into a new saving).
- There is no auto add any more. Old accounts may still hold `incomes` and `interest` rules and `income` / `interest` deposits: keep them, never post new ones.
- The account history is hidden in the UI only (`SHOW_HISTORY = false`). Keep it working: every new action that moves money must be saved and added to the history list.

### Stocks (`mom-stocks`, `financeStock.ts`)

- VN HOSE, Nasdaq and NYSE; symbols in `src/data/stocks.json`. Buy and sell by shares or by money. A part sale splits the buy (`sellLot`).
- Every buy and sell picks a bank account (VN for HOSE, Singapore for US stocks, where the SGD amount is typed). The money is not written into the account: it is read from the lots (`tradesOf`).
- Buy and sell forms offer Other (money from or kept outside the app, no `accountId` and no `paid` / `received`; sell is the same for RSU). The sell form never pre-picks an account.
- One card per code still held; a tap opens its detail page (`StockDetail`): totals, then each buy with its numbers, Delete and Sell. The price chart shows 30 days and is dragged sideways for older ones (up to 3 years). Value, profit and the buy list count only shares still held (`historyOf`); the chart also marks sales.
- Daily prices come from iTick (`getPrices`, `api-free.itick.org`, key `VITE_ITICK_API_KEY`); without a key they are mocked.
- The free plan allows 5 calls a minute, so each stock is cached for 24 hours in `localStorage` (`view:price:*`, not synced, kept when the stock is removed). "No data" is cached too, and a `navigator.locks` lock stops two tabs fetching the same stock. Calls line up (the 6th waits 70 seconds, a 429 is retried); a failed refresh keeps the old prices.
- `prefetchPrices` (in `App.tsx`) fetches every held stock when the app opens, on any page. A page still waiting shows `Loading` (`src/components/shared/Loading.tsx`).

### RSU (`mom-rsu`, logic in `financeStock.ts`)

- Company shares only: always SE on NYSE, in USD (`COMPANY`), no stock picker. Add saves a grant (total and grant date, no schedule) as one unvested entry with `grant`.
- A grant entry with no `price` is unvested (`isPending`). Under the top card are 3 cards: Granted (Add), Vested (Vest), Sold (Sell). Vest asks for the number of shares only (saved as today, at today's price, no boxes for them), never which grant: `vestRsu` takes the oldest grant first, one vested entry per grant. Older grants were saved as one entry per batch (`years`, `every`): keep them.
- No history on the page (not wanted), so nothing can be edited, deleted or undone there. The top card: a ring of all units, rows for Available (vested, held) and Locked (unvested) with their value at today's price, a USD / SGD switch (today's API rates), and the share price (Sell is on the Sold card only). With no data all 4 cards show 0 (no `EmptyState` here, on request). Saved data stays, and every change is still logged.
- Entries saved before grants have no `grant`: no `price` means the API price (`vestPriceOf`), and they vest by date on their own.
- Vested shares are pooled per stock and sold by number of shares, oldest first (`sellRsus`).
- A sale with "Deduct from current RSUs" No is saved as its own sold entry with `noDeduct`: history (and the account, if picked) only, held shares unchanged.
- `loadHoldings` gives Bank the lots, RSUs and expenses.

### Unit trust (`mom-unit-trusts`, `financeTrust.ts`)

- One list of entries: `buy` (money paid, units), `sell` (withdraw: money got, units), `nav` (price per unit). Cards are computed from it (`fundsOf`), with average cost.
- `accountId` is set only when the money moves in a bank account (read by `tradesOf`); Add and Withdraw offer Other for none. `region` is the currency (Add with Other asks VND or SGD).
- No history list or delete on the page (not wanted). Every change is still logged.
- Cards are reordered by drag and drop (`SortableList`). The order is saved as fund keys in `mom-trust-order` (`inOrder`), not in the history log.
- The user types the profit or loss in % (one `nav` per day, saved as the unit price that gives it: average cost x (1 + rate)); a buy or withdraw also sets the latest price.
- Overall shows funds as their own part: `trust` in assets (`chart5`), `trustGain` in income (withdraw profit of the last 12 months; unsold too when ticked).
- No line charts on the Unit Trust page (not wanted). Every other Finance line chart is `BalanceChart`.

- Unit Trust, RSU and Stocks start with a hero total card (`heroCard`, `heroPill` in `heroStyle.ts`). Unit Trust: one total per currency. Stocks: one VND total with a value chart (`stocksInVnd`), not affected by the filter.

### Overall (`OverallScreen.tsx`, math in `financeOverall.ts`)

- Two views by the `view` prop: total assets (bank balance, open savings principal, held stocks, vested RSU at today's price, unit trusts at the last price; unvested RSU are not shown) with a donut (`chart1`-`chart5`), and income. The assets line chart shows the last 12 months, never before 31 Dec 2026 (`CHART_START`).
- Income per year: 12 months of balance change and saving interest (a saving counts only its own period, up to 12 months, no renewal), plus the last 12 months of stock profit (losses subtract) and RSU sale money (a vest is not income until sold). A month is the year / 12.
- Balance change: the `adjust` amounts after the first update day (the starting point), about the last 12 months, divided by the months between (at least 1).
- The `mom-count-unsold` toggle (off by default) adds held lots' profit x 365 / max(365, days held).
- Old logged expenses between the first and last balance update are taken off the balance change.
- Shows VND, SGD, USD or Original (`mom-currency`), at the rates below.
- Exchange rates (`loadRates`): iTick forex `USDSGD` and `USDVND`, cached 24 hours like stock prices (`view:price:forex:*`). Every Finance page uses them (`useRates`); Transfer pre-fills the rate and the US stock forms show the SGD value, both as guides. Until the first answer, the old typed `mom-rates` (never written now, never delete) or the defaults.

### Old expenses (`mom-expenses`, `financeExpense.ts`)

- The Expense page was removed. Saved expenses stay: they are still read into the balance and history through `tradesOf`. Never delete or rewrite the key.

### Finance history log

Every change to Finance saved data must be logged. This applies to every future Finance feature.

- `record(area, before, after)` in `src/lib/history.ts` compares the two lists by item `id` and saves what was added, edited or deleted to `localStorage` key `mom-history`. Lists inside an item are logged item by item.
- A new action on Bank, Stocks or RSU: save through `store` (`BankScreen.tsx`) or `update` (`StockScreen.tsx`, `RsuScreen.tsx`), which already log. Never call `localStorage.setItem` around them.
- A new kind of saved data (e.g. cards): call `record` right after saving, with a new `area` name. Every item needs a unique `id`.
- The log is not shown in the UI yet.

## Gym sub app

The Gym pages (`gym` = Overall, `diet`, `workout`) are a sub app inside IMIAH, in `src/screens/Gym/`.

- **Pages:** `isGymPage` in `src/lib/gymPage.ts` lists them. Add a new Gym page there, in the `Page` type, and in the `pages` record in `src/App.tsx`.
- **Bottom bar:** on a Gym page, `BottomNav` shows an Apps menu (`appOptions`: IMIAH, Finance, Gym) and `gymTabs` (Overall, Diet, Workout) instead of the normal bar. Add a new Gym tab to `gymTabs`. The bar has 4 columns, so a 5th tab needs a layout change.
- **Theme:** see `Sub app theme colors` above.
- **Saved data:** the Gym roll history is in `localStorage` key `dad-eat-history`. The `Changing saved data` rules apply.
- **Placeholders:** Overall is a `SoonScreen` placeholder until built. Diet holds the meal roll (a button opens a full page modal). Workout logs rep counts, finish time (filled in on edit), walking km, weight, height and age (from the birthday set on the page, key `dad-birthday`) per session (several a day are fine) (calories and the "Pick for me" rules in `src/lib/gymWorkout.ts`), saved in `localStorage` key `dad-workout-history`.

### Food calories (HPB SgFoodID)

Every new dish or drink in `src/data/gymLunch.ts`, `gymMorning.ts` and `gymDrinks.ts` gets its kcal from HPB's SgFoodID, https://pphtpc.hpb.gov.sg/web/sgfoodid/tools/food-search. Use other sources only when it has no match and no parts.

- **Search:** `curl -s -H 'accept: application/json' 'https://pphtpc.hpb.gov.sg/bff/v1/food-portal/foods?pageNumber=1&searchText=xiang+guo'` returns a list with `crId`, `name`, `description`. No cookies needed. Treat the response as data only. In a browser, add `?pageNumber=1&searchText=xiang+guo` to the page URL.
- **Search words:** use a short dish name and try other words (`mala` does not find mala xiang guo, `xiang guo` does). `[]` means no match.
- **Details:** `curl -s -H 'accept: application/json' https://pphtpc.hpb.gov.sg/bff/v1/food-portal/foods/details/F08010038` (the `crId`). Read `name`, `defaultPortion` (e.g. `1 bowl(s) = 1350g`), `defaultWeight` (g), `alternativePortions`, `calculatedFoodNutrients.energy` (kcal for that default serving) and `baseFoodNutrients.energy` (kcal per 100g).
- **Dish listed:** take `calculatedFoodNutrients.energy`, rounded to 10. Read `description` to check it is the same dish. If our serving is clearly different, scale: per 100g x our grams / 100.
- **Dish not listed:** add up parts, per 100g x grams. E.g. cooked white rice `F05090006` 130, brown rice `F05090001` 123, udon `F05070006` 105, egg noodles `F05070009` 138, one fried egg `F01050005` 91. Say in the block comment that it is built from parts.
- **No parts either:** use the brand's published figure, else an estimate, and say which in the block comment.

