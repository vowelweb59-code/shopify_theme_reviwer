// The script the owner pastes into Google Ads (Tools > Bulk actions > Scripts), in the MANAGER account to cover every account under it, or in a single
// account. It writes campaign cost by month to a Google Sheet, which the app reads every day (lib/ads/sheetSpend.ts). Shown in Settings > Google Ads.
// Written against the Google Ads scripts API (AdsApp.search with GAQL); not yet run in a real account.
export const ADS_SPEND_SCRIPT = `// Writes campaign cost by month to a Google Sheet for the Shopify Theme Auditor (Cost vs Earning).
// 1. Create an empty Google Sheet and share it with the Google account connected in the app (Settings > Service Chat). Paste its address below.
// 2. Run once (Authorize), check the "Spend" and "Accounts" tabs fill, then set the schedule to Daily.
var SHEET_URL = 'PASTE_THE_SHEET_ADDRESS_HERE';
var MONTHS_BACK = 48; // the first run reads all history; set to 3 afterwards so a run is quick
var LOG = [];
var COVERED = {}; // the accounts this run read, so only their rows in the sheet are replaced

function log(message) {
  Logger.log(message);
  LOG.push([Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd HH:mm:ss'), String(message)]);
}

// Several scripts (one per account, no manager account) can share one sheet: each run replaces only its own accounts' rows.
// Every run also adds to a "Log" tab saying what it read and what failed, so an empty "Spend" tab can be explained.
function main() {
  if (SHEET_URL.indexOf('PASTE_') === 0) throw new Error('Set SHEET_URL at the top of the script to the Google Sheet address.');
  try {
    run();
  } catch (e) {
    log('ERROR: ' + e);
    writeLog();
    throw e;
  }
  writeLog();
}

function run() {
  var rows = [['Month', 'Account', 'Currency', 'Campaign', 'Cost']];
  var info = [['Account', 'Currency', 'Lifetime spend', 'Balance', 'Balance note', 'Updated', 'This month spend', 'This month budget']];
  var to = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  var d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - MONTHS_BACK);
  var from = Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
  var query =
    "SELECT campaign.name, segments.month, metrics.cost_micros FROM campaign " +
    "WHERE segments.date BETWEEN '" + from + "' AND '" + to + "' AND metrics.cost_micros > 0";
  if (typeof AdsManagerApp !== 'undefined') {
    var accounts = AdsManagerApp.accounts().get();
    log('Manager account: ' + accounts.totalNumEntities() + ' accounts under it');
    while (accounts.hasNext()) {
      AdsManagerApp.select(accounts.next());
      collect(query, rows);
      collectInfo(info, rows, to.substring(0, 7));
    }
  } else {
    log('Single account: ' + AdsApp.currentAccount().getName());
    collect(query, rows);
    collectInfo(info, rows, to.substring(0, 7));
  }
  write(rows, info);
  log('Wrote ' + (rows.length - 1) + ' spend rows and ' + (info.length - 1) + ' accounts.');
}

function collect(query, rows) {
  var account = AdsApp.currentAccount();
  COVERED[account.getName()] = true;
  var before = rows.length;
  try {
    var result = AdsApp.search(query);
    while (result.hasNext()) {
      var r = result.next();
      rows.push([String(r.segments.month).substring(0, 7), account.getName(), account.getCurrencyCode(), r.campaign.name, Number(r.metrics.costMicros) / 1000000]);
    }
    log(account.getName() + ': ' + (rows.length - before) + ' spend rows');
  } catch (e) {
    log('Skipped ' + account.getName() + ': ' + e); // a manager account has no campaigns
  }
}

// Lifetime spend and the account's balance. Balance exists only for accounts with an approved account budget (monthly invoicing or a prepaid
// budget): spending limit minus what has been served. Automatic-payment (card) accounts have none, so the note says so.
function collectInfo(info, rows, thisMonth) {
  var account = AdsApp.currentAccount();
  COVERED[account.getName()] = true;
  var lifetime = '';
  var balance = '';
  var note = '';
  try {
    var life = AdsApp.search('SELECT metrics.cost_micros FROM customer');
    if (life.hasNext()) lifetime = Number(life.next().metrics.costMicros) / 1000000;
  } catch (e) {
    log('No lifetime spend for ' + account.getName() + ': ' + e); // a manager account has no spend of its own
    return;
  }
  try {
    var b = AdsApp.search(
      'SELECT account_budget.approved_spending_limit_micros, account_budget.approved_spending_limit_type, account_budget.amount_served_micros ' +
      "FROM account_budget WHERE account_budget.status = 'APPROVED' ORDER BY account_budget.approved_start_date_time DESC LIMIT 1"
    );
    if (b.hasNext()) {
      var ab = b.next().accountBudget;
      var served = Number(ab.amountServedMicros) / 1000000;
      if (ab.approvedSpendingLimitMicros !== undefined && ab.approvedSpendingLimitMicros !== null && String(ab.approvedSpendingLimitType) !== 'INFINITE') {
        balance = Number(ab.approvedSpendingLimitMicros) / 1000000 - served;
        note = 'Spending limit minus served';
      } else {
        note = 'No spending limit on the account budget';
      }
    } else {
      note = 'Automatic payments: no balance';
    }
  } catch (e) {
    note = 'Balance not readable: ' + e;
  }
  var monthSpend = 0;
  for (var i = 0; i < rows.length; i++) if (rows[i][0] === thisMonth && rows[i][1] === account.getName()) monthSpend += Number(rows[i][4]);
  info.push([account.getName(), account.getCurrencyCode(), lifetime, balance, note, Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd'), monthSpend, monthBudget(thisMonth)]);
}

// This month's budget: the daily budgets of the enabled campaigns (a budget shared by several campaigns counts once) times the days in the month.
function monthBudget(thisMonth) {
  try {
    var result = AdsApp.search(
      'SELECT campaign_budget.id, campaign_budget.amount_micros, campaign_budget.period FROM campaign ' +
      "WHERE campaign.status = 'ENABLED' AND campaign_budget.status = 'ENABLED'"
    );
    var seen = {};
    var daily = 0;
    while (result.hasNext()) {
      var b = result.next().campaignBudget;
      if (seen[b.id] || String(b.period) !== 'DAILY') continue;
      seen[b.id] = true;
      daily += Number(b.amountMicros) / 1000000;
    }
    var parts = thisMonth.split('-');
    return daily * new Date(Date.UTC(Number(parts[0]), Number(parts[1]), 0)).getUTCDate();
  } catch (e) {
    log('No budget for ' + AdsApp.currentAccount().getName() + ': ' + e);
    return '';
  }
}

function writeLog() {
  var sheet = SpreadsheetApp.openByUrl(SHEET_URL);
  var tab = sheet.getSheetByName('Log') || sheet.insertSheet('Log');
  var old = tab.getLastRow() > 1 ? tab.getRange(2, 1, tab.getLastRow() - 1, 2).getValues() : [];
  var all = [['Time (UTC)', 'Message']].concat([].concat(old, LOG).slice(-300));
  tab.clear();
  tab.getRange(1, 1, all.length, 2).setValues(all);
}

function write(rows, info) {
  var sheet = SpreadsheetApp.openByUrl(SHEET_URL);
  merge(sheet, 'Spend', rows, 1, true);
  merge(sheet, 'Accounts', info, 0, false);
}

// Keeps the other accounts' rows already in the tab and replaces the rows of the accounts this run covered.
function merge(sheet, name, fresh, accountColumn, textFirstColumn) {
  var tab = sheet.getSheetByName(name) || sheet.insertSheet(name);
  var width = fresh[0].length;
  var old = tab.getLastRow() > 1 ? tab.getRange(2, 1, tab.getLastRow() - 1, width).getValues() : [];
  var kept = [];
  for (var i = 0; i < old.length; i++) if (!COVERED[old[i][accountColumn]]) kept.push(old[i]);
  var all = [fresh[0]].concat(kept, fresh.slice(1));
  tab.clear();
  if (textFirstColumn) tab.getRange(1, 1, all.length, 1).setNumberFormat('@'); // keep 2026-11 as text, not a date
  tab.getRange(1, 1, all.length, width).setValues(all);
}
`;
