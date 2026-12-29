# Project instructions

## Branch

Always work on the `main` branch, in the main folder. Do not create a git worktree or a feature branch, even though the global rules say to use a worktree. This overrides them.

## Icons

Never use emoji (e.g. 🎉) for icons in UI copy or anywhere else. Always use an SVG icon instead (e.g. from `lucide-react`, already used throughout the app).

## Before every commit

Do not build after each code change. Only when committing, run lint fix then build and make sure there are no errors:

```
pnpm lint --fix && pnpm build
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

Every page, in the IMIAH app and the Dad and Mom sub apps, uses the same header. Do not add an icon next to the title.

- Root div: `fade-in` class and `px-4 pt-6` padding.
- Title: `<h1 className="text-2xl font-extrabold text-app-text">`.
- Subtitle (optional): `<p className="text-sm text-textMuted mt-1">`.

## Sub app theme colors

`AppShell` sets `data-theme` on `<html>` (so popups portaled to `<body>` get it too). A theme only changes colors, not the component design. The palettes are the CSS variables in `src/index.css`, and `tailwind.config.js` colors read them. The main app keeps the default peach and cream palette.

- **Dad (`data-theme="gym"`):** dark purple. Near-black navy background, magenta to violet gradient, violet accent. Active tab: the default soft pill.
- **Mom (`data-theme="finance"`):** black and lime. Black background with a dark green glow at the top, lime accent. Active tab: solid lime pill with dark text.

Rules for both:

- Use theme color classes (`bg-surface`, `text-app-text`, `text-textMuted`, `peachDark`, `peachLight`, ...). The `peach*` names are accent roles, not the actual color.
- Never hardcode hex or `rgba()` in Dad pages, Mom pages or shared components.
- Never use `bg-white` for cards (use `bg-surface`), or the theme cannot change them.
- On a solid lime fill (`bg-peach`, `bg-peachDark`) in Mom pages, use dark text (`text-pageBottom`), not white, which is unreadable on lime.
- For a colored shadow use `rgb(var(--c-peachDark)/0.3)`.
- When a theme's colors change, update its line above too.

## Mom sub app

The Mom pages (`mom`, `momIncome`, `momEvents` = Overall, `expense`, `bank`, `stock`, `rsu`) are a finance sub app, listed in `isMomPage` (`src/lib/momPage.ts`). Its bottom bar in `BottomNav` has 4 columns: Apps (a menu to switch app: IMIAH, Mom, Dad; `appOptions`), an Overall dropdown (`overallOptions`: Assets, Income, Coming up), Expense and a Wallet dropdown (`walletOptions`: Banks, Stocks, RSU). Colors: see `Sub app theme colors` above. Bank (`src/screens/Mom/BankScreen.tsx`) holds bank accounts with three actions, Deposit, Transfer (to another account, or to Other outside the app, which only takes the money out; with a VND-per-SGD rate between regions; saved as a minus and a plus `transfer` deposit) and Move to saving (rate, period, split into equal parts, taken from the account balance unless "Deduct from account" is set to No (`noDeduct`; closing it still pays into the account); a saving can be closed early with the interest received, and "Add to account" set to No keeps that money out of the balance (`closed.noCredit`)), saved in `localStorage` key `mom-bank-accounts` (logic in `src/lib/momBank.ts`, bank list in `src/data/banks.ts`, logos in `public/banks/`); the `Changing saved data` rules apply. Auto add (`incomes`: monthly fixed income; `interest`: account rate paid daily, weekly or monthly) is added to `deposits` by `postDue` when the Bank page is opened, including missed dates. The account history is hidden in the UI only (`SHOW_HISTORY = false` in `BankScreen.tsx`): keep it working, so every new action that moves money must still be saved and added to the history list. Stocks (`src/screens/Mom/StockScreen.tsx`) buys VN HOSE, Nasdaq and NYSE stocks by shares or by money (buy price pre-filled, editable), sells all or part of a buy the same two ways (a part sale splits the buy, `sellLot`); every buy and sell picks a bank account (VN for HOSE, Singapore for US stocks, where the SGD amount is typed), and the money moved is read from the lots (`tradesOf`) into the account balance and history, saved in `localStorage` key `mom-stocks` (logic in `src/lib/momStock.ts`, symbol list in `src/data/stocks.json`); the page shows one card per stock code still held, grouped by exchange with a filter; value, profit and the buy list count only shares still held (`historyOf`), the chart also marks sales; the sell form never pre-picks an account and also offers Other (money kept outside the app, no `accountId`; same for RSU); daily prices are mocked in `getPrices` until the real API is given. The `Changing saved data` rules apply. RSU (`src/screens/Mom/RsuScreen.tsx`) holds company shares (always SE on NYSE, in USD, `COMPANY`; no stock picker), one entry per vest date (shares after tax, vest date, price on that day; a new entry cannot be in the future, `price` not set means the API price, `vestPriceOf`); it vests by date on its own (no user action), prices come from the same `getPrices` as Stocks; locked until that date, then pooled per stock into one card and sold by number of shares, oldest vest first (`sellRsus`), into a Singapore (US) or VN (HOSE) account like Stocks; one history list below shows vests (full count, `rsuHistory`) and sales, deleting a sale returns its shares, a vest with sold parts cannot be edited or deleted; saved in `localStorage` key `mom-rsu` (logic in `src/lib/momStock.ts`; `loadHoldings` gives Bank both lots and RSUs). Overall (`src/screens/Mom/OverallScreen.tsx`, math in `src/lib/momOverall.ts`) is the dashboard, split by its `view` prop into 3 pages: total assets (bank balance, open savings principal, held stocks and vested RSU at today's price; unvested RSU shown apart), a donut of those four (colors `chart1`-`chart4`), expected income per month and year (fixed income, account and saving interest, plus sales of the last 12 months: stock profit (losses subtract) and RSU sale money; the `mom-count-unsold` toggle (off by default) adds held lots' profit x 365 / max(365, days held) and unsold RSUs vested in the last 12 months at the vest day price; a year is 12 months of each, except a saving counts only its own period, up to 12 months, with no renewal assumed; a month is always the year / 12) spending by category, taken off the income total (average month since the first expense, at most 12 months) and the events of the next 12 months. It shows VND, SGD, USD or Original (each amount in its own currency) (`mom-currency`), with rates typed by the user (`mom-rates`, logged as area `rates`). It posts due income like Bank (`src/lib/momPost.ts`). Expense (`src/screens/Mom/ExpenseScreen.tsx`) adds, edits and deletes expenses (date, bank account, category, amount in the account's currency), saved in `localStorage` key `mom-expenses` (logic in `src/lib/momExpense.ts`); the money is not written into the account, it is read through `tradesOf` (`loadHoldings` includes expenses) into the balance and history. Plan: Bank also holds cards; Overall subtracts card debt.

### Mom history log

Every change to Mom saved data must be logged. This applies to every future Mom feature.

- `record(area, before, after)` in `src/lib/history.ts` compares the two lists by item `id` and saves what was added, edited or deleted to `localStorage` key `mom-history`. Lists inside an item are logged item by item.
- A new action on Bank, Stocks or RSU: save through `store` (`BankScreen.tsx`) or `update` (`StockScreen.tsx`, `RsuScreen.tsx`), which already log. Never call `localStorage.setItem` around them.
- A new kind of saved data (e.g. cards): call `record` right after saving, with a new `area` name. Every item needs a unique `id`.
- The log is not shown in the UI yet.

## Dad sub app

The Dad pages (`new` = Overall, `diet`, `workout`) are a sub app inside IMIAH, in `src/screens/Dad/`.

- **Pages:** `isDadPage` in `src/lib/dadPage.ts` lists them. Add a new Dad page there, in the `Page` type, and in the `pages` record in `src/App.tsx`.
- **Bottom bar:** on a Dad page, `BottomNav` shows an Apps menu (`appOptions`: IMIAH, Mom, Dad) and `dadTabs` (Overall, Diet, Workout) instead of the normal bar. Add a new Dad tab to `dadTabs`. The bar has 4 columns, so a 5th tab needs a layout change.
- **Theme:** see `Sub app theme colors` above.
- **Saved data:** the Dad roll history is in `localStorage` key `dad-eat-history`. The `Changing saved data` rules apply.
- **Placeholders:** Overall is a `SoonScreen` placeholder until built. Diet holds the meal roll (a button opens a full page modal). Workout logs rep counts, finish time (filled in on edit), walking km, weight, height and age (from the birthday set on the page, key `dad-birthday`) per session (several a day are fine) (calories and the "Pick for me" rules in `src/lib/dadWorkout.ts`), saved in `localStorage` key `dad-workout-history`.
