// The script the owner pastes into Google Ads (Tools > Bulk actions > Scripts), in the MANAGER account to cover every account under it, or in a single
// account. It writes campaign cost by month to a Google Sheet, which the app reads every day (lib/ads/sheetSpend.ts). Shown in Settings > Google Ads.
// Written against the Google Ads scripts API (AdsApp.search with GAQL); not yet run in a real account.
export const ADS_SPEND_SCRIPT = `// Writes campaign cost by month to a Google Sheet for the Shopify Theme Auditor (Cost vs Earning).
// 1. Create an empty Google Sheet and share it with the Google account connected in the app (Settings > Service Chat). Paste its address below.
// 2. Run once (Authorize), check the "Spend" and "Accounts" tabs fill, then set the schedule to Daily.
var SHEET_URL = 'PASTE_THE_SHEET_ADDRESS_HERE';
var MONTHS_BACK = 48; // the first run reads all history; set to 3 afterwards so a run is quick

function main() {
  var rows = [['Month', 'Account', 'Currency', 'Campaign', 'Cost']];
  var info = [['Account', 'Currency', 'Lifetime spend', 'Balance', 'Balance note', 'Updated']];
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
    while (accounts.hasNext()) {
      AdsManagerApp.select(accounts.next());
      collect(query, rows);
      collectInfo(info);
    }
  } else {
    collect(query, rows);
    collectInfo(info);
  }
  write(rows, info);
  Logger.log('Wrote ' + (rows.length - 1) + ' spend rows and ' + (info.length - 1) + ' accounts.');
}

function collect(query, rows) {
  var account = AdsApp.currentAccount();
  try {
    var result = AdsApp.search(query);
    while (result.hasNext()) {
      var r = result.next();
      rows.push([String(r.segments.month).substring(0, 7), account.getName(), account.getCurrencyCode(), r.campaign.name, Number(r.metrics.costMicros) / 1000000]);
    }
  } catch (e) {
    Logger.log('Skipped ' + account.getName() + ': ' + e); // a manager account has no campaigns
  }
}

// Lifetime spend and the account's balance. Balance exists only for accounts with an approved account budget (monthly invoicing or a prepaid
// budget): spending limit minus what has been served. Automatic-payment (card) accounts have none, so the note says so.
function collectInfo(info) {
  var account = AdsApp.currentAccount();
  var lifetime = '';
  var balance = '';
  var note = '';
  try {
    var life = AdsApp.search('SELECT metrics.cost_micros FROM customer');
    if (life.hasNext()) lifetime = Number(life.next().metrics.costMicros) / 1000000;
  } catch (e) {
    return; // a manager account has no spend of its own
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
  info.push([account.getName(), account.getCurrencyCode(), lifetime, balance, note, Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd')]);
}

function write(rows, info) {
  var sheet = SpreadsheetApp.openByUrl(SHEET_URL);
  var tab = sheet.getSheetByName('Spend') || sheet.insertSheet('Spend');
  tab.clear();
  tab.getRange(1, 1, rows.length, 1).setNumberFormat('@'); // keep 2026-11 as text, not a date
  tab.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  var accounts = sheet.getSheetByName('Accounts') || sheet.insertSheet('Accounts');
  accounts.clear();
  accounts.getRange(1, 1, info.length, info[0].length).setValues(info);
}
`;
